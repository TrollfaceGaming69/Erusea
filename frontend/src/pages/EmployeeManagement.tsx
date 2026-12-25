import { ChevronDown, Search } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import ManageEmployee, {
  type AttendanceRecord,
  type Employee,
  type EmployeePermission,
  type ManageEmployeeErrors,
  type ShiftDay,
} from "../components/overlays/ManageEmployee"
import {
  ApiError,
  approveApplicant,
  declineApplicant,
  fetchApplicants,
  fetchEmployees,
  updateEmployee,
  type ApiApplicant,
  type ApiEmployee,
  type ApiShift,
} from "../lib/api"

const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]

const roleFilters = ["All Roles", "Cashier", "Stock Keeper", "Manager", "No role yet"] as const

type RoleFilter = (typeof roleFilters)[number]

// The API lists only working days, so every other day is shown as a day off.
const toShiftDays = (apiShifts: ApiShift[]): ShiftDay[] =>
  weekdays.map((day) => {
    const shift = apiShifts.find((item) => item.day === day)
    return shift
      ? { day, start: shift.start_time, end: shift.end_time, off: false }
      : { day, start: "", end: "", off: true }
  })

// The overlay's days, sent back as the working days only
const toApiShifts = (shifts: ShiftDay[]): ApiShift[] =>
  shifts
    .filter((shift) => !shift.off)
    .map((shift) => ({ day: shift.day, start_time: shift.start, end_time: shift.end }))

// "2026-12-01T09:30:00.000000Z" -> "2026-12-01"
const formatDate = (isoDate: string) => isoDate.slice(0, 10)

const toEmployee = (apiEmployee: ApiEmployee): Employee => ({
  shifts: toShiftDays(apiEmployee.shifts),
  permissions: apiEmployee.permissions as EmployeePermission[],
  attendance: apiEmployee.attendance.map(
    (record): AttendanceRecord => ({
      date: record.date,
      checkIn: record.check_in,
      checkOut: record.check_out,
      status: record.status,
    })
  ),
  id: apiEmployee.id,
  name: apiEmployee.name,
  email: apiEmployee.email,
  role: apiEmployee.role,
  status: apiEmployee.status,
  phone: apiEmployee.phone_num ?? "",
  joinDate: formatDate(apiEmployee.joined_at),
})

const getInitials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join("")

const errorMessage = (error: unknown) =>
  error instanceof ApiError ? error.message : "Something went wrong. Please try again."

const EmployeeManagement = () => {
  const [employees, setEmployees] = useState<Employee[]>([])
  const [applicants, setApplicants] = useState<ApiApplicant[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [applicantError, setApplicantError] = useState<string | null>(null)
  // The applicant whose Accept or Decline request is in progress
  const [busyApplicantId, setBusyApplicantId] = useState<number | null>(null)
  const [managingEmployeeId, setManagingEmployeeId] = useState<number | null>(null)
  const managingEmployee = employees.find((employee) => employee.id === managingEmployeeId)
  const closeManageEmployee = () => setManagingEmployeeId(null)
  const [search, setSearch] = useState("")
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("All Roles")
  const [isRoleMenuOpen, setIsRoleMenuOpen] = useState(false)
  const roleMenuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let isCurrent = true

    Promise.all([fetchEmployees(), fetchApplicants()])
      .then(([apiEmployees, apiApplicants]) => {
        if (!isCurrent) return
        setEmployees(apiEmployees.map(toEmployee))
        setApplicants(apiApplicants)
      })
      .catch((error: unknown) => {
        if (isCurrent) setLoadError(errorMessage(error))
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false)
      })

    return () => {
      isCurrent = false
    }
  }, [])

  // Close the role menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (roleMenuRef.current && !roleMenuRef.current.contains(event.target as Node)) {
        setIsRoleMenuOpen(false)
      }
    }
    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [])

  const activeCount = employees.filter((employee) => employee.status === "Active").length
  const inactiveCount = employees.length - activeCount

  const query = search.trim().toLowerCase()
  const filteredEmployees = employees.filter((employee) => {
    const matchesSearch =
      employee.name.toLowerCase().includes(query) || employee.email.toLowerCase().includes(query)
    const matchesRole =
      roleFilter === "All Roles" ||
      (roleFilter === "No role yet" ? !employee.role : employee.role === roleFilter)
    return matchesSearch && matchesRole
  })

  const acceptApplicant = async (applicant: ApiApplicant) => {
    setBusyApplicantId(applicant.id)
    setApplicantError(null)
    try {
      const apiEmployee = await approveApplicant(applicant.id)
      setApplicants((prev) => prev.filter((item) => item.id !== applicant.id))
      setEmployees((prev) => [...prev, toEmployee(apiEmployee)])
    } catch (error) {
      setApplicantError(errorMessage(error))
    } finally {
      setBusyApplicantId(null)
    }
  }

  const rejectApplicant = async (applicant: ApiApplicant) => {
    setBusyApplicantId(applicant.id)
    setApplicantError(null)
    try {
      await declineApplicant(applicant.id)
      setApplicants((prev) => prev.filter((item) => item.id !== applicant.id))
    } catch (error) {
      setApplicantError(errorMessage(error))
    } finally {
      setBusyApplicantId(null)
    }
  }

  // Saves the role, phone number, shifts and permissions to the backend.
  const saveEmployee = async (updated: Employee): Promise<ManageEmployeeErrors | null> => {
    try {
      const apiEmployee = await updateEmployee(updated.id, {
        ...(updated.role ? { role: updated.role } : {}),
        phone_num: updated.phone || null,
        shifts: toApiShifts(updated.shifts),
        permissions: updated.permissions,
      })
      setEmployees((prev) =>
        prev.map((employee) =>
          employee.id === updated.id ? toEmployee(apiEmployee) : employee
        )
      )
      closeManageEmployee()
      return null
    } catch (error) {
      if (error instanceof ApiError && Object.keys(error.fieldErrors).length > 0) {
        const shiftError = Object.entries(error.fieldErrors).find(([field]) => field.startsWith("shifts"))?.[1]
        const permissionError = Object.entries(error.fieldErrors).find(([field]) => field.startsWith("permissions"))?.[1]
        return {
          role: error.fieldErrors.role ?? permissionError,
          phone: error.fieldErrors.phone_num,
          form: shiftError,
        }
      }
      return { form: errorMessage(error) }
    }
  }

  return (
    <div className="mt-5 h-fit w-full">
      <div className="flex flex-col gap-2">
        <h1 className="font-medium text-xl">Employee Management</h1>
        <p className="text-textsecondary text-sm">Manage your staff roles and schedules.</p>
      </div>

      <div className="border border-stroke rounded-xl bg-containerbg flex justify-start px-5 py-5 gap-8 mt-5">
        <div className="flex justify-between items-center gap-2">
          <div className="h-2 w-2 bg-accent rounded-full"/>
          <p className="text-textsecondary text-sm font-medium">Total Employees</p>
          <p className="text-accent text-sm font-bold">{employees.length}</p>
        </div>

        <div className="flex justify-between items-center gap-2">
          <div className="h-2 w-2 bg-primarygreen rounded-full"/>
          <p className="text-textsecondary text-sm font-medium">Active</p>
          <p className="text-primarygreen text-sm font-bold">{activeCount}</p>
        </div>

        <div className="flex justify-between items-center gap-2">
          <div className="h-2 w-2 bg-alert rounded-full"/>
          <p className="text-textsecondary text-sm font-medium">Inactive</p>
          <p className="text-alert text-sm font-bold">{inactiveCount}</p>
        </div>
      </div>

      <section
        aria-labelledby="applicants-title"
        className="flex flex-col p-6 border border-stroke rounded-xl bg-containerbg mt-5"
      >
        <div className="flex justify-between items-center">
          <h2 id="applicants-title" className="text-xl font-medium">Pending Applicants</h2>
          <p className="text-alert bg-alertfill px-2.5 py-1 rounded-full text-sm">
            {applicants.length} waiting
          </p>
        </div>
        <p className="text-textsecondary text-sm mt-2">
          People who registered with your store code. Accept them to add them to your employee list.
        </p>

        {applicantError && (
          <p role="alert" className="text-warning text-sm mt-4">{applicantError}</p>
        )}

        {!isLoading && !loadError && applicants.length === 0 ? (
          <p className="text-textsecondary text-sm mt-5">No one is waiting for approval.</p>
        ) : (
          <ul aria-label="Pending applicants" className="flex flex-col gap-3 mt-5">
            {applicants.map((applicant) => {
              const isBusy = busyApplicantId === applicant.id
              return (
                <li
                  key={applicant.id}
                  className="border-stroke border rounded-xl flex justify-between items-center gap-4 p-4"
                >
                  <div className="flex items-center space-x-3">
                    <div className="w-10 h-10 rounded-full bg-secaccent text-accent flex items-center justify-center font-bold text-sm">
                      {getInitials(applicant.name)}
                    </div>
                    <div>
                      <p className="font-medium text-sm">{applicant.name}</p>
                      <p className="text-textsecondary text-xs">{applicant.email}</p>
                      <p className="text-textsecondary text-xs">Registered on {formatDate(applicant.applied_at)}</p>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      aria-label={`Decline ${applicant.name}`}
                      disabled={busyApplicantId !== null}
                      onClick={() => void rejectApplicant(applicant)}
                      className="border border-warning text-warning rounded-lg px-5 py-2 text-sm cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      Decline
                    </button>
                    <button
                      type="button"
                      aria-label={`Accept ${applicant.name}`}
                      disabled={busyApplicantId !== null}
                      onClick={() => void acceptApplicant(applicant)}
                      className="bg-accent text-white rounded-lg px-5 py-2 text-sm cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isBusy ? "Saving…" : "Accept"}
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <div className="flex flex-col p-6 border border-stroke rounded-xl bg-containerbg mt-5">
        <h1 className="text-xl font-medium">Employee List</h1>

        <div className="flex justify-between gap-6">
          <div className="flex gap-2 px-3 py-3 bg-containerbg rounded-xl border-stroke border mt-5 mb-10 grow items-center">
            <Search className="text-textsecondary" size={16}/>
            <input
              type="text"
              placeholder="Search by name or email…"
              aria-label="Search by name or email"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="w-full bg-transparent text-[16px] fhd:text-sm outline-none placeholder:text-textsecondary"
            />
          </div>

          <div ref={roleMenuRef} className="relative flex mt-5 mb-10">
            <button
              type="button"
              aria-haspopup="listbox"
              aria-expanded={isRoleMenuOpen}
              onClick={() => setIsRoleMenuOpen((isOpen) => !isOpen)}
              className="flex gap-2 p-3 bg-containerbg rounded-xl border border-stroke items-center cursor-pointer"
            >
              <span className="text-sm font-medium whitespace-nowrap">{roleFilter}</span>
              <ChevronDown size={16} aria-hidden="true"/>
            </button>

            {isRoleMenuOpen && (
              <div
                role="listbox"
                aria-label="Filter by role"
                className="absolute top-full right-0 mt-1 z-10 w-44 overflow-hidden rounded-xl border border-stroke bg-containerbg shadow-lg"
              >
                {roleFilters.map((option) => (
                  <button
                    key={option}
                    type="button"
                    role="option"
                    aria-selected={option === roleFilter}
                    onClick={() => {
                      setRoleFilter(option)
                      setIsRoleMenuOpen(false)
                    }}
                    className={`block w-full px-4 py-3 text-left text-sm cursor-pointer hover:bg-secaccent ${
                      option === roleFilter ? "bg-secaccent text-accent font-medium" : ""
                    }`}
                  >
                    {option}
                  </button>
                ))}
              </div>
            )}
          </div>

        </div>

        {isLoading ? (
          <p className="text-textsecondary text-sm text-center py-6">Loading employees…</p>
        ) : loadError ? (
          <p role="alert" className="text-warning text-sm text-center py-6">{loadError}</p>
        ) : employees.length === 0 ? (
          <p className="text-textsecondary text-sm text-center py-6">
            No employees yet. Share your store code so they can register, then accept them above.
          </p>
        ) : filteredEmployees.length === 0 ? (
          <p className="text-textsecondary text-sm text-center py-6">No employees match your search.</p>
        ) : (
        <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
            <thead>
                <tr className="border-b border-gray-200 text-xs font-semibold text-gray-400 uppercase tracking-wider">
                    <th className="py-3 px-6">Employee</th>
                    <th className="py-3 px-6">Role</th>
                    <th className="py-3 px-6">Status</th>
                    <th className="py-3 px-6">Phone</th>
                    <th className="py-3 px-6">Join Date</th>
                    <th className="py-3 px-6">Action</th>
                </tr>
            </thead>

            <tbody className="divide-y divide-stroke text-sm text-gray-700">
                {filteredEmployees.map((employee) => (
                <tr key={employee.id} className="hover:bg-gray-50 transition-colors">
                    <td className="py-4 px-6 flex items-center space-x-3">
                        <div className="w-10 h-10 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-sm">
                            {getInitials(employee.name)}
                        </div>
                        <div>
                            <div className="font-medium text-gray-900">{employee.name}</div>
                            <div className="text-gray-400 text-xs">{employee.email}</div>
                        </div>
                    </td>
                    <td className="py-4 px-6">
                        {employee.role ? (
                          <span className="px-3 py-1 text-xs font-medium bg-secgreen text-primarygreen rounded-full">
                              {employee.role}
                          </span>
                        ) : (
                          <span className="px-3 py-1 text-xs font-medium bg-stroke/40 text-textsecondary rounded-full">
                              No role yet
                          </span>
                        )}
                    </td>
                    <td className="py-4 px-6">
                        <span
                          className={`px-3 py-1 text-xs font-medium rounded-full ${
                            employee.status === "Active"
                              ? "bg-secgreen text-primarygreen"
                              : "bg-alertfill text-alert"
                          }`}
                        >
                            {employee.status}
                        </span>
                    </td>
                    <td className="py-4 px-6 text-gray-600">{employee.phone || "—"}</td>
                    <td className="py-4 px-6 text-gray-600">{employee.joinDate}</td>
                    <td className="py-4 px-6">
                        <button
                          type="button"
                          aria-label={`Manage ${employee.name}`}
                          onClick={() => setManagingEmployeeId(employee.id)}
                          className="text-blue-600 font-medium cursor-pointer"
                        >
                          Manage
                        </button>
                    </td>
                </tr>
                ))}
            </tbody>
        </table>
    </div>
        )}
      </div>

      {managingEmployee && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={closeManageEmployee}
        >
          <div
            aria-modal="true"
            aria-labelledby="manage-employee-title"
            className="max-h-full max-w-full overflow-auto"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
          >
            <ManageEmployee
              key={managingEmployee.id}
              employee={managingEmployee}
              onClose={closeManageEmployee}
              onSave={saveEmployee}
            />
          </div>
        </div>
      )}
    </div>
  )
}

export default EmployeeManagement