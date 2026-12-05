import { ArrowLeft } from "lucide-react";
import { useRef, useState, type FormEvent, type KeyboardEvent } from "react";

const roleOptions = ["Cashier", "Stock Keeper", "Manager"] as const;
const permissionOptions = [
  "Manage Transaction",
  "Manage Inventory",
  "View Finance",
  "Manage Employees",
] as const;

export type EmployeeRole = (typeof roleOptions)[number];
export type EmployeePermission = (typeof permissionOptions)[number];

export type ShiftDay = {
  day: string; // full day name, e.g. "Monday"
  start: string; // 24-hour "HH:MM"
  end: string;
  off: boolean;
};

export type AttendanceRecord = {
  date: string; // "YYYY-MM-DD"
  checkIn: string | null;
  checkOut: string | null;
  status: "present" | "late" | "absent";
};

export type Employee = {
  id: number;
  name: string;
  email: string;
  role: EmployeeRole | null; // null until the admin picks one
  status: "Active" | "Inactive";
  phone: string; // "" when not set
  joinDate: string;
  shifts: ShiftDay[];
  permissions: EmployeePermission[];
  attendance: AttendanceRecord[];
};

/** Messages from saving, shown in the overlay. */
export type ManageEmployeeErrors = {
  role?: string;
  phone?: string;
  form?: string;
};

type ManageEmployeeProps = {
  employee: Employee;
  onClose: () => void;
  // Resolves with null once saved, or with the errors to show
  onSave: (employee: Employee) => Promise<ManageEmployeeErrors | null>;
};

const PHONE_MAX_LENGTH = 20;
const PHONE_PATTERN = /^\+?[0-9]+([ -][0-9]+)*$/;

// Same rule and messages as the backend
const validatePhone = (phone: string) => {
  const trimmed = phone.trim();
  if (trimmed === "") return undefined;
  if (trimmed.length > PHONE_MAX_LENGTH) {
    return `Phone number must not be longer than ${PHONE_MAX_LENGTH} characters`;
  }
  if (!PHONE_PATTERN.test(trimmed)) {
    return "Phone number may only contain digits, spaces and dashes, with an optional + at the start";
  }
  return undefined;
};

const tabs = [
  { id: "shift", label: "Shift" },
  { id: "role", label: "Role" },
  { id: "attendance", label: "Attendance" },
] as const;

type TabId = (typeof tabs)[number]["id"];

const attendanceStatuses: Record<
  AttendanceRecord["status"],
  { label: string; className: string }
> = {
  present: { label: "Present", className: "bg-secgreen text-primarygreen" },
  late: { label: "Late", className: "bg-alertfill text-alert" },
  absent: { label: "Absent", className: "bg-secwarning text-warning" },
};

const attendanceSummaryOrder: AttendanceRecord["status"][] = [
  "present",
  "late",
  "absent",
];

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

// Day label, start, end and off columns; shared by the header and day rows.
const shiftGrid =
  "grid grid-cols-[3.75rem_1fr_1fr_2.5rem] items-center gap-x-2 px-4";

const getInitials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join("");

// "0800" -> "08:00"
const formatTime = (value: string) => {
  const digits = value.replace(/\D/g, "").slice(0, 4);
  return digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits;
};

const validateShifts = (shifts: ShiftDay[]) => {
  const errors: Record<string, string> = {};
  for (const shift of shifts) {
    if (shift.off) continue;
    if (!TIME_PATTERN.test(shift.start) || !TIME_PATTERN.test(shift.end)) {
      errors[shift.day] = "Enter both times as HH:MM (24-hour)";
    } else if (shift.end <= shift.start) {
      errors[shift.day] = "End time must be after start time";
    }
  }
  return errors;
};

const NotRecorded = () => (
  <>
    <span aria-hidden="true">—</span>
    <span className="sr-only">Not recorded</span>
  </>
);

const ManageEmployee = ({ employee, onClose, onSave }: ManageEmployeeProps) => {
  const [activeTab, setActiveTab] = useState<TabId>("shift");
  const [shifts, setShifts] = useState(employee.shifts);
  const [role, setRole] = useState(employee.role);
  const [permissions, setPermissions] = useState(employee.permissions);
  const [phone, setPhone] = useState(employee.phone);
  const [shiftErrors, setShiftErrors] = useState<Record<string, string>>({});
  const [saveErrors, setSaveErrors] = useState<ManageEmployeeErrors>({});
  const [isSaving, setIsSaving] = useState(false);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const updateShift = (day: string, changes: Partial<ShiftDay>) => {
    setShifts((prev) =>
      prev.map((shift) => (shift.day === day ? { ...shift, ...changes } : shift))
    );
    if (shiftErrors[day]) {
      setShiftErrors((prev) => {
        const next = { ...prev };
        delete next[day];
        return next;
      });
    }
  };

  // Keeps permissions in the same order as the options.
  const togglePermission = (permission: EmployeePermission) => {
    setPermissions((prev) =>
      permissionOptions.filter((option) =>
        option === permission ? !prev.includes(option) : prev.includes(option)
      )
    );
  };

  // Arrow keys, Home and End move between tabs, as in the ARIA tabs pattern.
  const handleTabKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    index: number
  ) => {
    const lastIndex = tabs.length - 1;
    const targetIndexByKey: Record<string, number | undefined> = {
      ArrowRight: index === lastIndex ? 0 : index + 1,
      ArrowLeft: index === 0 ? lastIndex : index - 1,
      Home: 0,
      End: lastIndex,
    };
    const targetIndex = targetIndexByKey[event.key];
    if (targetIndex === undefined) return;
    event.preventDefault();
    setActiveTab(tabs[targetIndex].id);
    tabRefs.current[targetIndex]?.focus();
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (isSaving) return;

    const errors = validateShifts(shifts);
    setShiftErrors(errors);
    if (Object.keys(errors).length > 0) {
      setActiveTab("shift");
      return;
    }

    const phoneError = validatePhone(phone);
    setSaveErrors({ phone: phoneError });
    if (phoneError) {
      setActiveTab("role");
      return;
    }

    setIsSaving(true);
    const result = await onSave({
      ...employee,
      shifts,
      role,
      permissions,
      phone: phone.trim(),
    });
    setIsSaving(false);

    if (result) {
      setSaveErrors(result);
      if (result.role || result.phone) setActiveTab("role");
    }
  };

  return (
    <form
      noValidate
      onSubmit={(event) => void handleSubmit(event)}
      className="w-lg rounded-xl bg-containerbg"
    >
      <div className="flex items-center gap-3 border-b border-stroke px-5 py-7">
        <button
          type="button"
          aria-label="Close manage employee overlay"
          onClick={onClose}
          className="cursor-pointer text-textsecondary"
        >
          <ArrowLeft size={32} strokeWidth={1.75} />
        </button>
        <h1 id="manage-employee-title" className="text-xl font-medium">
          Manage Employee
        </h1>
      </div>

      <div className="px-6 pt-10 pb-5">
        <div
          role="tablist"
          aria-label="Employee settings"
          className="grid grid-cols-3 gap-2.5"
        >
          {tabs.map(({ id, label }, index) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                ref={(element) => {
                  tabRefs.current[index] = element;
                }}
                type="button"
                role="tab"
                id={`manage-employee-tab-${id}`}
                aria-selected={isActive}
                aria-controls={`manage-employee-panel-${id}`}
                tabIndex={isActive ? 0 : -1}
                onClick={() => setActiveTab(id)}
                onKeyDown={(event) => handleTabKeyDown(event, index)}
                className={`h-9.5 rounded-md text-sm cursor-pointer ${
                  isActive
                    ? "bg-accent text-white"
                    : "text-textprimary hover:text-accent"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div className="mt-10 flex flex-col items-start gap-2">
          <div className="flex items-center gap-2.5">
            <div
              aria-hidden="true"
              className="flex size-9 items-center justify-center rounded-full bg-accent text-xs font-semibold text-white"
            >
              {getInitials(employee.name)}
            </div>
            <div>
              <p className="text-sm font-medium">{employee.name}</p>
              <p className="text-xs text-textsecondary">{employee.email}</p>
            </div>
          </div>
          <span
            className={`rounded px-2 py-0.5 text-[10px] ${
              role
                ? "bg-secgreen text-primarygreen"
                : "bg-stroke/40 text-textsecondary"
            }`}
          >
            {role ?? "No role yet"}
          </span>
          <span
            className={`rounded px-2 py-0.5 text-[10px] ${
              employee.status === "Active"
                ? "bg-secgreen text-primarygreen"
                : "bg-alertfill text-alert"
            }`}
          >
            {employee.status}
          </span>
        </div>

        <div
          role="tabpanel"
          id={`manage-employee-panel-${activeTab}`}
          aria-labelledby={`manage-employee-tab-${activeTab}`}
          tabIndex={0}
          className="mt-12"
        >
          {activeTab === "shift" && (
            <>
              <h2 className="text-sm">Weekly Shift</h2>
              <div
                aria-hidden="true"
                className={`${shiftGrid} mt-3 text-[10px] font-semibold uppercase text-textsecondary`}
              >
                <span />
                <span className="text-center">Start</span>
                <span className="text-center">End</span>
                <span className="text-center">Off</span>
              </div>

              <ul className="mt-2 flex flex-col gap-1.5">
                {shifts.map((shift) => {
                  const error = shiftErrors[shift.day];
                  const timeInputClass = `h-8 w-full rounded-md border bg-containerbg px-3 text-xs text-textsecondary placeholder:text-stroke disabled:cursor-not-allowed disabled:bg-stroke/40 ${
                    error ? "border-warning" : "border-stroke"
                  }`;
                  return (
                    <li key={shift.day}>
                      <div
                        className={`${shiftGrid} h-11 rounded-md ${
                          shift.off ? "bg-stroke/40" : "bg-bg"
                        }`}
                      >
                        <span
                          className={`text-sm ${
                            shift.off ? "text-textsecondary/60" : ""
                          }`}
                        >
                          {shift.day.slice(0, 3)}
                        </span>
                        <input
                          type="text"
                          inputMode="numeric"
                          autoComplete="off"
                          aria-label={`${shift.day} start time`}
                          placeholder={shift.off ? "" : "HH:MM"}
                          disabled={shift.off}
                          value={shift.off ? "" : shift.start}
                          onChange={(event) =>
                            updateShift(shift.day, {
                              start: formatTime(event.target.value),
                            })
                          }
                          className={timeInputClass}
                        />
                        <input
                          type="text"
                          inputMode="numeric"
                          autoComplete="off"
                          aria-label={`${shift.day} end time`}
                          placeholder={shift.off ? "" : "HH:MM"}
                          disabled={shift.off}
                          value={shift.off ? "" : shift.end}
                          onChange={(event) =>
                            updateShift(shift.day, {
                              end: formatTime(event.target.value),
                            })
                          }
                          className={timeInputClass}
                        />
                        <input
                          type="checkbox"
                          aria-label={`${shift.day} off`}
                          checked={shift.off}
                          onChange={(event) =>
                            updateShift(shift.day, { off: event.target.checked })
                          }
                          className="mx-auto size-4.5 cursor-pointer appearance-none rounded-full border border-textprimary checked:border-accent checked:bg-accent checked:shadow-[inset_0_0_0_3px_white]"
                        />
                      </div>
                      {error && (
                        <p className="mt-1 px-4 text-xs text-warning">{error}</p>
                      )}
                    </li>
                  );
                })}
              </ul>

              <p className="mt-3.5 text-[10px] text-textsecondary">
                Toggle &quot;Off&quot; to mark a day as rest day
              </p>
            </>
          )}

          {activeTab === "role" && (
            <>
              <h2 id="manage-employee-role-label" className="text-sm">
                Role
              </h2>
              <div
                role="group"
                aria-labelledby="manage-employee-role-label"
                className="mt-3 grid grid-cols-3 gap-5"
              >
                {roleOptions.map((option) => {
                  const isSelected = role === option;
                  return (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => {
                        setRole(option);
                        setSaveErrors((prev) => ({ ...prev, role: undefined }));
                      }}
                      className={`h-9 rounded-md border text-sm cursor-pointer ${
                        isSelected
                          ? "border-accent bg-accent text-white"
                          : "border-stroke hover:border-accent"
                      }`}
                    >
                      {option}
                    </button>
                  );
                })}
              </div>

              <h2 id="manage-employee-permission-label" className="mt-10 text-sm">
                Permission
              </h2>
              <div
                role="group"
                aria-labelledby="manage-employee-permission-label"
                className="mt-3 grid grid-cols-3 gap-x-3.5 gap-y-2.5"
              >
                {permissionOptions.map((permission) => {
                  const isSelected = permissions.includes(permission);
                  return (
                    <button
                      key={permission}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => togglePermission(permission)}
                      className={`h-9 rounded-md border px-1 text-xs cursor-pointer ${
                        isSelected
                          ? "border-accent bg-accent text-white"
                          : "border-stroke hover:border-accent"
                      }`}
                    >
                      {permission}
                    </button>
                  );
                })}
              </div>
              {saveErrors.role && (
                <p className="mt-2 text-xs text-warning">{saveErrors.role}</p>
              )}

              <label
                htmlFor="manage-employee-phone"
                className="mt-10 block text-sm"
              >
                Phone Number
              </label>
              <input
                id="manage-employee-phone"
                type="tel"
                autoComplete="off"
                placeholder="+62 812-3456-789"
                aria-invalid={Boolean(saveErrors.phone)}
                aria-describedby={
                  saveErrors.phone ? "manage-employee-phone-error" : undefined
                }
                value={phone}
                onChange={(event) => {
                  setPhone(event.target.value);
                  setSaveErrors((prev) => ({ ...prev, phone: undefined }));
                }}
                className={`mt-3 h-9 w-full rounded-md border px-3 text-sm placeholder:text-textsecondary ${
                  saveErrors.phone ? "border-warning" : "border-stroke"
                }`}
              />
              {saveErrors.phone && (
                <p
                  id="manage-employee-phone-error"
                  className="mt-2 text-xs text-warning"
                >
                  {saveErrors.phone}
                </p>
              )}
            </>
          )}

          {activeTab === "attendance" && (
            <>
              <h2 className="text-sm">Attendance History</h2>
              <ul aria-label="Attendance summary" className="mt-3 flex gap-4">
                {attendanceSummaryOrder.map((status) => {
                  const { label, className } = attendanceStatuses[status];
                  const count = employee.attendance.filter(
                    (record) => record.status === status
                  ).length;
                  return (
                    <li
                      key={status}
                      className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 ${className}`}
                    >
                      <span className="text-lg font-bold">{count}</span>
                      <span className="text-[10px]">{label}</span>
                    </li>
                  );
                })}
              </ul>

              {employee.attendance.length === 0 ? (
                <p className="mt-6 text-center text-xs text-textsecondary">
                  No attendance recorded yet
                </p>
              ) : (
                <table className="-mx-3 mt-5 w-[calc(100%+1.5rem)] table-fixed border-separate border-spacing-x-3 border-spacing-y-0 text-left text-xs">
                  <thead>
                    <tr className="text-[10px] uppercase text-textsecondary">
                      {["Date", "Check In", "Check Out", "Status"].map(
                        (heading) => (
                          <th
                            key={heading}
                            scope="col"
                            className="border-b border-stroke pb-2.5 font-semibold"
                          >
                            {heading}
                          </th>
                        )
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {employee.attendance.map((record) => {
                      const { label, className } =
                        attendanceStatuses[record.status];
                      return (
                        <tr key={record.date}>
                          <td className="border-b border-stroke py-3">
                            {record.date}
                          </td>
                          <td className="border-b border-stroke py-3 text-textsecondary">
                            {record.checkIn ?? <NotRecorded />}
                          </td>
                          <td className="border-b border-stroke py-3 text-textsecondary">
                            {record.checkOut ?? <NotRecorded />}
                          </td>
                          <td className="border-b border-stroke py-3">
                            <span
                              className={`rounded px-2 py-0.5 text-[10px] ${className}`}
                            >
                              {label}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </>
          )}
        </div>

        {saveErrors.form && (
          <p role="alert" className="mt-6 text-center text-xs text-warning">
            {saveErrors.form}
          </p>
        )}

        <button
          type="submit"
          disabled={isSaving}
          className="mt-10 h-12.5 w-full rounded-lg bg-accent text-lg text-white cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSaving ? "Saving…" : "Save all changes"}
        </button>
      </div>
    </form>
  );
};

export default ManageEmployee;
