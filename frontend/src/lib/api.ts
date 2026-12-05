import axios, { isAxiosError } from "axios"

/**
 * Client for the Laravel API (see backend/docs/api.md).
 *
 * Requests use relative URLs, so the Vite dev server's proxy forwards them to
 * the backend and the browser treats them as same-origin. Logging in sets a
 * session cookie that axios sends back on every later request.
 */
const http = axios.create({
  withCredentials: true,
  withXSRFToken: true,
  headers: { Accept: "application/json" },
})

export type ApiStore = {
  id: number
  store_name: string
  store_code: string
  store_category: string
  currency: string
}

export type ApiAdmin = {
  id: number
  name: string
  email: string
  store: ApiStore | null
}

/** An employee's own account. "pending" until the store's admin approves it. */
export type ApiUser = {
  id: number
  name: string
  email: string
  status: "pending" | "approved"
  role: string | null
  phone_num: string | null
  store: ApiStore
}

export type ApiApplicant = {
  id: number
  name: string
  email: string
  applied_at: string
}

/** A day the employee works. Days not listed are days off. Times are "HH:MM". */
export type ApiShift = {
  day: string
  start_time: string
  end_time: string
}

/** One day of attendance in the store's local time. Times are "HH:MM". */
export type ApiAttendance = {
  date: string
  check_in: string | null
  check_out: string | null
  status: "present" | "late" | "absent"
}

/** An employee as their store's admin sees them. */
export type ApiEmployee = {
  id: number
  name: string
  email: string
  role: "Cashier" | "Stock Keeper" | "Manager" | null
  phone_num: string | null
  status: "Active" | "Inactive"
  joined_at: string
  shifts: ApiShift[]
  permissions: string[]
  attendance: ApiAttendance[]
}

export type AccountDetails = {
  name: string
  email: string
  password: string
  password_confirmation: string
}

export type Credentials = {
  email: string
  password: string
  remember?: boolean
}

export type StoreDetails = {
  store_name: string
  store_category: string
  currency: string
  store_code: string
}

/** Fields left out stay as they are. shifts and permissions replace the saved lists. */
export type EmployeeChanges = {
  role?: NonNullable<ApiEmployee["role"]>
  phone_num?: string | null
  shifts?: ApiShift[]
  permissions?: string[]
}

const CONNECTION_ERROR_MESSAGE = "Couldn't reach the server. Check your connection and try again."
const FALLBACK_ERROR_MESSAGE = "Something went wrong. Please try again."

/**
 * Every failed request throws this. `status` is null when the server couldn't
 * be reached. `fieldErrors` holds the first message for each invalid field
 * of a 422 response, keyed by the API's field name.
 */
export class ApiError extends Error {
  readonly status: number | null
  readonly fieldErrors: Record<string, string>

  constructor(status: number | null, message: string, fieldErrors: Record<string, string> = {}) {
    super(message)
    this.name = "ApiError"
    this.status = status
    this.fieldErrors = fieldErrors
  }
}

type ErrorBody = {
  message?: unknown
  errors?: Record<string, unknown>
}

const toApiError = (error: unknown): ApiError => {
  if (!isAxiosError(error) || !error.response) {
    return new ApiError(null, CONNECTION_ERROR_MESSAGE)
  }

  const body = (error.response.data ?? {}) as ErrorBody
  const fieldErrors: Record<string, string> = {}
  for (const [field, messages] of Object.entries(body.errors ?? {})) {
    if (Array.isArray(messages) && typeof messages[0] === "string") {
      fieldErrors[field] = messages[0]
    }
  }

  const message = typeof body.message === "string" && body.message ? body.message : FALLBACK_ERROR_MESSAGE
  return new ApiError(error.response.status, message, fieldErrors)
}

const request = async <T>(send: () => Promise<{ data: { data: T } }>): Promise<T> => {
  try {
    return (await send()).data.data
  } catch (error) {
    throw toApiError(error)
  }
}

let csrfCookieRequest: Promise<unknown> | null = null

/**
 * Get the XSRF-TOKEN cookie once per page load, before the first request
 * that changes data. axios then sends it back as the X-XSRF-TOKEN header.
 */
const ensureCsrfCookie = async () => {
  csrfCookieRequest ??= http.get("/sanctum/csrf-cookie").catch((error: unknown) => {
    csrfCookieRequest = null
    throw toApiError(error)
  })
  await csrfCookieRequest
}

const send = async <T>(method: "post" | "patch", url: string, body?: object): Promise<T> => {
  await ensureCsrfCookie()
  return request<T>(() => http[method](url, body))
}

export const registerAdmin = (details: AccountDetails) => send<ApiAdmin>("post", "/api/admin/register", details)

export const loginAdmin = (credentials: Credentials) => send<ApiAdmin>("post", "/api/admin/login", credentials)

export const createStore = (details: StoreDetails) => send<ApiStore>("post", "/api/admin/store", details)

export const fetchApplicants = () => request<ApiApplicant[]>(() => http.get("/api/admin/applicants"))

export const approveApplicant = (id: number) => send<ApiEmployee>("post", `/api/admin/applicants/${id}/approve`)

export const declineApplicant = (id: number) => send<null>("post", `/api/admin/applicants/${id}/decline`)

export const fetchEmployees = () => request<ApiEmployee[]>(() => http.get("/api/admin/employees"))

export const updateEmployee = (id: number, changes: EmployeeChanges) =>
  send<ApiEmployee>("patch", `/api/admin/employees/${id}`, changes)

export const logoutAdmin = () => send<null>("post", "/api/admin/logout")

export const registerEmployee = (details: AccountDetails & { store_code: string }) =>
  send<ApiUser>("post", "/api/user/register", details)

export const loginEmployee = (credentials: Credentials) => send<ApiUser>("post", "/api/user/login", credentials)

export const logoutEmployee = () => send<null>("post", "/api/user/logout")
