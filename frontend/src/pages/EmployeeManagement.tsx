import { ChevronDown, Search } from "lucide-react"
import { useState } from "react"
import ManageEmployee, {
  type Employee,
  type ShiftDay,
} from "../components/overlays/ManageEmployee"

const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]

// Start and end time for each weekday, Monday first; null marks a day off.
const createShifts = (times: ([string, string] | null)[]): ShiftDay[] =>
  weekdays.map((day, index) => {
    const time = times[index] ?? null
    return { day, start: time?.[0] ?? "", end: time?.[1] ?? "", off: time === null }
  })

// Dummy employees until employees come from the backend.
const initialEmployees: Employee[] = [
  {
    id: 1,
    name: "Supardi",
    email: "rina@ambashop.id",
    role: "Cashier",
    status: "Active",
    phone: "+62 811-2345-678",
    joinDate: "2022-03-15",
    shifts: createShifts([
      ["08:00", "16:00"],
      ["08:00", "16:00"],
      ["08:00", "16:00"],
      ["08:00", "16:00"],
      ["08:00", "16:00"],
      ["08:00", "13:00"],
      null,
    ]),
    permissions: ["Manage Transaction"],
    attendance: [
      { date: "2026-09-08", checkIn: "07:58", checkOut: "16:02", status: "present" },
      { date: "2026-09-07", checkIn: "08:25", checkOut: "16:00", status: "late" },
      { date: "2026-09-06", checkIn: "08:00", checkOut: "13:01", status: "present" },
      { date: "2026-09-05", checkIn: "07:55", checkOut: "16:00", status: "present" },
      { date: "2026-09-04", checkIn: "08:01", checkOut: "16:05", status: "present" },
    ],
  },
  {
    id: 2,
    name: "Budi Santoso",
    email: "budi@ambashop.id",
    role: "Cashier",
    status: "Active",
    phone: "+62 812-3456-789",
    joinDate: "2023-01-10",
    shifts: createShifts([
      ["08:00", "13:00"],
      ["08:00", "13:00"],
      ["08:00", "13:00"],
      ["08:00", "13:00"],
      ["13:00", "19:30"],
      null,
      null,
    ]),
    permissions: ["Manage Transaction"],
    attendance: [
      { date: "2026-09-08", checkIn: "13:00", checkOut: "21:02", status: "present" },
      { date: "2026-09-07", checkIn: "13:05", checkOut: "21:10", status: "present" },
      { date: "2026-09-06", checkIn: "13:00", checkOut: "21:00", status: "present" },
      { date: "2026-09-05", checkIn: "13:00", checkOut: "21:00", status: "present" },
      { date: "2026-09-04", checkIn: null, checkOut: null, status: "absent" },
    ],
  },
]

const getInitials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join("")

const EmployeeManagement = () => {
  const [employees, setEmployees] = useState(initialEmployees)
  const [managingEmployeeId, setManagingEmployeeId] = useState<number | null>(null)
  const managingEmployee = employees.find((employee) => employee.id === managingEmployeeId)
  const closeManageEmployee = () => setManagingEmployeeId(null)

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
          <p className="text-accent text-sm font-bold">1</p>
        </div>

        <div className="flex justify-between items-center gap-2">
          <div className="h-2 w-2 bg-primarygreen rounded-full"/>
          <p className="text-textsecondary text-sm font-medium">Active</p>
          <p className="text-primarygreen text-sm font-bold">1</p>
        </div>

        <div className="flex justify-between items-center gap-2">
          <div className="h-2 w-2 bg-alert rounded-full"/>
          <p className="text-textsecondary text-sm font-medium">On Leave</p>
          <p className="text-alert text-sm font-bold">1</p>
        </div>
      </div>

      <div className="flex flex-col p-6 border border-stroke rounded-xl bg-containerbg mt-5">
        <h1 className="text-xl font-medium">Employee List</h1>

        <div className="flex justify-between gap-6">
          <div className="flex gap-2 px-3 py-3 bg-containerbg rounded-xl border-stroke border mt-5 mb-10 grow items-center">
            <Search className="text-textsecondary" size={16}/>
            <p className="text-textsecondary text-[16px] fhd:text-sm">Search by name or email…</p>
          </div>
        
          <div className="flex gap-2 p-3 bg-containerbg rounded-xl border border-stroke mt-5 mb-10 items-center cursor-pointer">
              <p className="text-sm font-medium">All Roles</p>
              <ChevronDown size={16}/>
          </div>

        </div>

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
                {employees.map((employee) => (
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
                        <span className="px-3 py-1 text-xs font-medium bg-secgreen text-primarygreen rounded-full">
                            {employee.role}
                        </span>
                    </td>
                    <td className="py-4 px-6">
                        <span className="px-3 py-1 text-xs font-medium bg-secgreen text-primarygreen rounded-full">
                            {employee.status}
                        </span>
                    </td>
                    <td className="py-4 px-6 text-gray-600">{employee.phone}</td>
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
              onSave={(updated) => {
                setEmployees((prev) =>
                  prev.map((employee) => (employee.id === updated.id ? updated : employee))
                )
                closeManageEmployee()
              }}
            />
          </div>
        </div>
      )}
    </div>
  )
}

export default EmployeeManagement
