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

/**
 * An employee's own account. "pending" until the store's admin approves it.
 * "permissions" lists what the admin has allowed, such as "Manage Inventory".
 */
export type ApiUser = {
  id: number
  name: string
  email: string
  status: "pending" | "approved"
  role: string | null
  phone_num: string | null
  permissions: string[]
  store: ApiStore
}

/** A product category. "img_url" is its ImageKit URL, or null without an image. */
export type ApiCategory = {
  id: number
  category_name: string
  unit: string
  desc: string | null
  img_url: string | null
}

/** A product with its price, stock and unit. "id_cat" is its category's ID. */
export type ApiProduct = {
  id: number
  id_cat: number
  product_name: string
  desc: string | null
  img_url: string | null
  price: number
  stock: number
  measurement_unit: string
}

/**
 * The fields of a category form. When editing, fields left out stay as they
 * are. "image" uploads a new image; "remove_image" clears the current one.
 */
export type CategoryInput = {
  category_name?: string
  unit?: string
  desc?: string | null
  image?: File | null
  remove_image?: boolean
}

/** The fields of a product form, with the same rules as CategoryInput. */
export type ProductInput = {
  id_cat?: number
  product_name?: string
  price?: number
  stock?: number
  measurement_unit?: string
  desc?: string | null
  image?: File | null
  remove_image?: boolean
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

/** One line item inside a saved transaction. */
export type ApiTransactionItem = {
  name: string
  unit: string
  unit_price: number
  quantity: number
  subtotal: number
  img_url: string | null
}

/** A completed sale returned by the transactions endpoints. */
export type ApiTransaction = {
  code: string
  transaction_date: string
  payment_method: "cash" | "debit"
  cashier_name: string
  subtotal: number
  tax: number
  total: number
  items?: ApiTransactionItem[]
}

export type ApiTransactionPage = {
  data: ApiTransaction[]
  meta: {
    current_page: number
    last_page: number
    per_page: number
    total: number
  }
}

export type ApiTransactionSummary = {
  today_total: number
  today_count: number
  recent: ApiTransaction[]
}

export type TransactionFilters = {
  search?: string
  method?: "cash" | "debit"
  range?: "day" | "week" | "month"
  page?: number
}

export type CreateTransactionInput = {
  transaction_code: string
  payment_method: "cash" | "debit"
  items: { id_product: number; quantity: number }[]
  total: number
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
  readonly body: Record<string, unknown>

  constructor(
    status: number | null,
    message: string,
    fieldErrors: Record<string, string> = {},
    body: Record<string, unknown> = {}
  ) {
    super(message)
    this.name = "ApiError"
    this.status = status
    this.fieldErrors = fieldErrors
    this.body = body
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
  return new ApiError(error.response.status, message, fieldErrors, body as Record<string, unknown>)
}

const request = async <T>(send: () => Promise<{ data: { data: T } }>): Promise<T> => {
  try {
    return (await send()).data.data
  } catch (error) {
    throw toApiError(error)
  }
}

const requestBody = async <T>(send: () => Promise<{ data: T }>): Promise<T> => {
  try {
    return (await send()).data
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

const send = async <T>(method: "post" | "patch" | "delete", url: string, body?: object | FormData): Promise<T> => {
  await ensureCsrfCookie()
  return request<T>(() => (method === "delete" ? http.delete(url) : http[method](url, body)))
}

/**
 * Build the multipart body for a category or product form. Fields left out
 * are not sent, null becomes an empty value (which Laravel reads as null),
 * and true/false become "1"/"0", which Laravel's boolean rule accepts.
 *
 * Editing sets "_method=PATCH" and is sent as POST, because PHP only reads
 * uploaded files from POST requests.
 */
export const toFormData = (fields: Record<string, string | number | boolean | File | null | undefined>, method?: "PATCH") => {
  const body = new FormData()
  if (method) body.append("_method", method)

  for (const [name, value] of Object.entries(fields)) {
    if (value === undefined) continue
    if (value instanceof File) body.append(name, value)
    else if (typeof value === "boolean") body.append(name, value ? "1" : "0")
    else body.append(name, value === null ? "" : String(value))
  }

  return body
}

/**
 * The API prefix of whoever is logged in. Admins and employees reach the
 * same inventory endpoints under their own prefix.
 */
export const inventoryBase = () => (sessionStorage.getItem("role") === "user" ? "/api/user" : "/api/admin")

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

export const fetchAdminMe = () => request<ApiAdmin>(() => http.get("/api/admin/me"))

export const registerEmployee = (details: AccountDetails & { store_code: string }) =>
  send<ApiUser>("post", "/api/user/register", details)

export const loginEmployee = (credentials: Credentials) => send<ApiUser>("post", "/api/user/login", credentials)

export const logoutEmployee = () => send<null>("post", "/api/user/logout")

export const fetchMe = () => request<ApiUser>(() => http.get("/api/user/me"))

export const fetchCategories = () => request<ApiCategory[]>(() => http.get(`${inventoryBase()}/categories`))

export const createCategory = (input: CategoryInput) =>
  send<ApiCategory>("post", `${inventoryBase()}/categories`, toFormData(input))

export const updateCategory = (id: number, input: CategoryInput) =>
  send<ApiCategory>("post", `${inventoryBase()}/categories/${id}`, toFormData(input, "PATCH"))

/** Also deletes the category's products, and every image they used. */
export const deleteCategory = (id: number) => send<null>("delete", `${inventoryBase()}/categories/${id}`)

export const fetchProducts = () => request<ApiProduct[]>(() => http.get(`${inventoryBase()}/products`))

export const createProduct = (input: ProductInput) =>
  send<ApiProduct>("post", `${inventoryBase()}/products`, toFormData(input))

export const updateProduct = (id: number, input: ProductInput) =>
  send<ApiProduct>("post", `${inventoryBase()}/products/${id}`, toFormData(input, "PATCH"))

export const deleteProduct = (id: number) => send<null>("delete", `${inventoryBase()}/products/${id}`)

export const fetchTransactions = (filters: TransactionFilters = {}) => {
  const params: Record<string, string | number> = {}
  if (filters.search) params.search = filters.search
  if (filters.method) params.method = filters.method
  if (filters.range) params.range = filters.range
  if (filters.page !== undefined) params.page = filters.page

  return requestBody<ApiTransactionPage>(() => http.get(`${inventoryBase()}/transactions`, { params }))
}

export const fetchTransactionSummary = () =>
  request<ApiTransactionSummary>(() => http.get(`${inventoryBase()}/transactions/summary`))

export const fetchTransaction = (code: string) =>
  request<ApiTransaction>(() => http.get(`${inventoryBase()}/transactions/${encodeURIComponent(code)}`))

export const deleteTransaction = (code: string) =>
  send<null>("delete", `${inventoryBase()}/transactions/${encodeURIComponent(code)}`)

export const createTransaction = (order: CreateTransactionInput) =>
  send<ApiTransaction>("post", "/api/user/transactions", order)