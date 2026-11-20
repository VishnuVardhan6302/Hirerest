import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Plus,
  Search,
  Pencil,
  Trash2,
  X,
  Download,
  Wallet,
  Users,
  History,
  Eye,
  UserRound,
  CalendarDays,
  IndianRupee,
  Check,
} from "lucide-react";
import "./index.css";

const API_BASE = "http://localhost:8080/api";

const getToken = () =>
  localStorage.getItem("hirenestToken") ||
  sessionStorage.getItem("hirenestToken") ||
  localStorage.getItem("token") ||
  sessionStorage.getItem("token") ||
  localStorage.getItem("accessToken") ||
  sessionStorage.getItem("accessToken") ||
  localStorage.getItem("jwtToken") ||
  sessionStorage.getItem("jwtToken");

async function api(path, options = {}) {
  const token = getToken();
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      Accept: "application/json",
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });

  if (!response.ok) {
    const body = await response.text();
    let message = body;

    try {
      const parsed = JSON.parse(body);
      message = parsed.message || parsed.error || parsed.detail || body;
    } catch {
      // Response is not JSON.
    }

    if (response.status === 401) {
      message = "Please log in again.";
    }

    if (response.status === 403) {
      message = "You do not have permission for this action.";
    }

    throw new Error(message || `Request failed (${response.status})`);
  }

  if (response.status === 204) return null;

  return response.json();
}

const formatMoney = (value, currency = "INR") => {
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(Number(value) || 0);
  } catch {
    return `${currency} ${value}`;
  }
};

const exportCsv = (filename, headers, rows) => {
  const escapeCsv = (value) =>
    `"${String(value ?? "").replace(/"/g, '""')}"`;

  const csv = [headers, ...rows]
    .map((row) => row.map(escapeCsv).join(","))
    .join("\r\n");

  const url = URL.createObjectURL(
    new Blob(["\uFEFF", csv], {
      type: "text/csv;charset=utf-8;",
    })
  );

  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();

  URL.revokeObjectURL(url);
};

const emptyForm = {
  employeeId: "",
  salary: "",
  frequency: "MONTHLY",
  effectiveDate: "",
  currency: "INR",
};

const sortRecords = (items) =>
  [...items].sort(
    (a, b) =>
      String(b.effectiveDate || "").localeCompare(
        String(a.effectiveDate || "")
      ) ||
      Number(b.id || 0) - Number(a.id || 0)
  );

const getEmployeeId = (employee) =>
  String(employee?.employeeId ?? "").trim();

const getEmployeeName = (employee) =>
  String(employee?.fullName ?? employee?.name ?? "").trim();

export default function Salary() {
  const navigate = useNavigate();

  const [records, setRecords] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState("current");
  const [modal, setModal] = useState("");
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [showEmployeeSuggestions, setShowEmployeeSuggestions] =
    useState(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const data = await api("/salary");

      setRecords(
        Array.isArray(data)
          ? data
          : Array.isArray(data?.content)
          ? data.content
          : []
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadEmployees = useCallback(async () => {
    try {
      const data = await api("/employees");

      const employeeList = Array.isArray(data)
        ? data
        : Array.isArray(data?.content)
        ? data.content
        : Array.isArray(data?.data)
        ? data.data
        : [];

      setEmployees(employeeList);
    } catch (err) {
      console.error("Unable to load employees:", err);
    }
  }, []);

  useEffect(() => {
    load();
    loadEmployees();
  }, [load, loadEmployees]);

  const selectedEmployee = useMemo(
    () =>
      employees.find(
        (employee) =>
          getEmployeeId(employee).toLowerCase() ===
          String(form.employeeId || "")
            .trim()
            .toLowerCase()
      ) || null,
    [employees, form.employeeId]
  );

  const employeeName = getEmployeeName(selectedEmployee);

  const filteredEmployees = useMemo(() => {
    const term = String(form.employeeId || "")
      .trim()
      .toLowerCase();

    if (!term) return [];

    return employees
      .filter((employee) => {
        const id = getEmployeeId(employee).toLowerCase();
        const name = getEmployeeName(employee).toLowerCase();

        return id.includes(term) || name.includes(term);
      })
      .slice(0, 7);
  }, [employees, form.employeeId]);

  const current = useMemo(() => {
    const byEmployee = new Map();

    for (const record of sortRecords(records)) {
      const employeeKey = String(record.employeeId ?? "");

      if (!byEmployee.has(employeeKey)) {
        byEmployee.set(employeeKey, record);
      }
    }

    return [...byEmployee.values()];
  }, [records]);

  const shown = useMemo(() => {
    const source =
      tab === "current" ? current : sortRecords(records);

    const term = search.trim().toLowerCase();

    return source.filter((record) => {
      const employee = employees.find(
        (item) =>
          getEmployeeId(item).toLowerCase() ===
          String(record.employeeId ?? "").toLowerCase()
      );

      return (
        String(record.employeeId ?? "")
          .toLowerCase()
          .includes(term) ||
        getEmployeeName(employee).toLowerCase().includes(term)
      );
    });
  }, [tab, current, records, search, employees]);

  const monthlyPayroll = current.reduce(
    (sum, record) =>
      sum +
      (String(record.currency || "INR").toUpperCase() === "INR"
        ? Number(record.salary || 0) *
          (String(record.frequency).toUpperCase() === "YEARLY"
            ? 1 / 12
            : 1)
        : 0),
    0
  );

  const openAdd = () => {
    setSelected(null);
    setForm({ ...emptyForm });
    setFormError("");
    setShowEmployeeSuggestions(false);
    setModal("add");
  };

  const openEdit = (record) => {
    setSelected(record);

    setForm({
      employeeId: String(record.employeeId ?? ""),
      salary: String(record.salary ?? ""),
      frequency: record.frequency || "MONTHLY",
      effectiveDate: record.effectiveDate || "",
      currency: record.currency || "INR",
    });

    setFormError("");
    setShowEmployeeSuggestions(false);
    setModal("edit");
  };

  const close = () => {
    if (!busy) {
      setModal("");
      setSelected(null);
      setFormError("");
      setShowEmployeeSuggestions(false);
    }
  };

  const selectEmployee = (employee) => {
    setForm((previous) => ({
      ...previous,
      employeeId: getEmployeeId(employee),
    }));

    setShowEmployeeSuggestions(false);
  };

  const save = async (event) => {
    event.preventDefault();
    setFormError("");

    if (
      !form.employeeId.trim() ||
      !(Number(form.salary) > 0) ||
      !form.effectiveDate ||
      !form.currency.trim()
    ) {
      setFormError(
        "Complete all required fields with a valid salary amount."
      );
      return;
    }

    if (!selectedEmployee) {
      setFormError(
        "Please select a valid employee from the Employee ID suggestions."
      );
      return;
    }

    const payload = {
      employeeId: form.employeeId.trim(),
      salary: Number(form.salary),
      frequency: form.frequency,
      effectiveDate: form.effectiveDate,
      currency: form.currency.trim().toUpperCase(),
    };

    try {
      setBusy(true);

      await api(
        modal === "edit"
          ? `/salary/${selected.id}`
          : "/salary",
        {
          method: modal === "edit" ? "PUT" : "POST",
          body: JSON.stringify(payload),
        }
      );

      setModal("");
      setSelected(null);
      setForm({ ...emptyForm });
      setShowEmployeeSuggestions(false);

      await load();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (record) => {
    if (
      !window.confirm(
        `Delete salary record #${record.id} for ${record.employeeId}? Only Admin can delete.`
      )
    ) {
      return;
    }

    try {
      setBusy(true);
      setError("");

      await api(`/salary/${record.id}`, {
        method: "DELETE",
      });

      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const employeeNameForRecord = (record) => {
    const employee = employees.find(
      (item) =>
        getEmployeeId(item).toLowerCase() ===
        String(record.employeeId ?? "").toLowerCase()
    );

    return getEmployeeName(employee) || "—";
  };
    return (
    <div className="salary-page">
      <button
        className="salary-back-link"
        type="button"
        onClick={() => navigate("/employee-finance")}
      >
        <ArrowLeft size={16} /> Back to Employee Finance
      </button>

      <div className="salary-breadcrumb">
        HIRENEST / EMPLOYEE FINANCE / SALARY
      </div>

      <div className="salary-header">
        <div>
          <h1>Salary Management</h1>
          <p>Manage employee salaries, revisions, and salary history.</p>
        </div>

        <button
          className="salary-primary-btn"
          type="button"
          onClick={openAdd}
        >
          <Plus size={16} /> Add Salary
        </button>
      </div>

      <div className="salary-summary-grid">
        <SummaryCard
          icon={<Wallet />}
          color="green"
          title="Estimated Monthly Payroll (INR)"
          value={formatMoney(monthlyPayroll)}
          detail="Current salary records"
        />

        <SummaryCard
          icon={<Users />}
          color="blue"
          title="Employees with Salary"
          value={current.length}
          detail="Unique employee IDs"
        />

        <SummaryCard
          icon={<Wallet />}
          color="purple"
          title="Salary Records"
          value={records.length}
          detail="All revisions"
        />

        <SummaryCard
          icon={<History />}
          color="orange"
          title="Previous Records"
          value={records.length - current.length}
          detail="Historical revisions"
        />
      </div>

      <div className="salary-tabs">
        <button
          className={tab === "current" ? "active" : ""}
          type="button"
          onClick={() => setTab("current")}
        >
          Salary List
        </button>

        <button
          className={tab === "history" ? "active" : ""}
          type="button"
          onClick={() => setTab("history")}
        >
          <History size={15} /> Salary History
        </button>
      </div>

      <section className="salary-table-card">
        <div className="salary-table-heading">
          <div>
            <h2>
              {tab === "current"
                ? "Current Salaries"
                : "All Salary Records"}
            </h2>
            <p>Data loaded from Spring Boot</p>
          </div>

          <button
            className="salary-export-btn"
            type="button"
            onClick={() =>
              exportCsv(
                "salary-records.csv",
                [
                  "Record ID",
                  "Employee ID",
                  "Employee Name",
                  "Salary",
                  "Frequency",
                  "Effective Date",
                  "Currency",
                ],
                shown.map((record) => [
                  record.id,
                  record.employeeId,
                  employeeNameForRecord(record),
                  record.salary,
                  record.frequency,
                  record.effectiveDate,
                  record.currency,
                ])
              )
            }
          >
            <Download size={15} /> Export CSV
          </button>
        </div>

        <div className="salary-filter-bar">
          <div className="salary-search">
            <Search size={16} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search employee ID or name..."
            />
          </div>

          <button
            className="salary-secondary-btn"
            type="button"
            onClick={load}
            disabled={loading}
          >
            Refresh
          </button>
        </div>

        {error && (
          <p role="alert" className="salary-error-message">
            {error}
          </p>
        )}

        <div className="salary-table-wrapper">
          <table className="salary-table">
            <thead>
              <tr>
                <th>RECORD ID</th>
                <th>EMPLOYEE ID</th>
                <th>SALARY</th>
                <th>FREQUENCY</th>
                <th>EFFECTIVE DATE</th>
                <th>CURRENCY</th>
                <th>ACTIONS</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="7" className="salary-table-empty">
                    Loading salaries...
                  </td>
                </tr>
              ) : shown.length === 0 ? (
                <tr>
                  <td colSpan="7" className="salary-table-empty">
                    No salary records found.
                  </td>
                </tr>
              ) : (
                shown.map((record) => (
                  <tr key={record.id}>
                    <td>#{record.id}</td>

                    <td>
                      <span className="salary-employee-code">
                        {record.employeeId}
                      </span>
                    </td>

                    <td className="salary-net-amount">
                      {formatMoney(record.salary, record.currency)}
                    </td>

                    <td>{record.frequency}</td>
                    <td>{record.effectiveDate}</td>
                    <td>{record.currency}</td>

                    <td>
                      <div className="salary-actions">
                        <button
                          className="salary-action-btn edit"
                          type="button"
                          title="Edit"
                          aria-label="Edit salary"
                          onClick={() => openEdit(record)}
                        >
                          <Pencil size={15} />
                        </button>

                        <button
                          className="salary-action-btn view"
                          type="button"
                          title="View"
                          aria-label="View salary"
                          onClick={() => {
                            setSelected(record);
                            setModal("view");
                          }}
                        >
                          <Eye size={15} />
                        </button>

                        <button
                          className="salary-action-btn delete"
                          type="button"
                          title="Delete (Admin only)"
                          aria-label="Delete salary"
                          disabled={busy}
                          onClick={() => remove(record)}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="salary-table-footer">
          Showing {shown.length} record(s)
        </div>
      </section>

      {modal && (
        <div
          className="salary-modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) close();
          }}
        >
          <div
            className="salary-premium-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="salary-modal-title"
          >
            <div className="salary-premium-modal-header">
              <div className="salary-modal-title-section">
                <div className="salary-modal-icon">
                  <Wallet size={22} />
                </div>

                <div>
                  <span className="salary-modal-eyebrow">
                    HIRENEST · EMPLOYEE FINANCE
                  </span>

                  <h2 id="salary-modal-title">
                    {modal === "view"
                      ? "Salary Details"
                      : modal === "edit"
                      ? "Edit Salary"
                      : "Add Salary"}
                  </h2>

                  <p>
                    {modal === "view"
                      ? "Review the employee salary record."
                      : "Enter employee and salary information below."}
                  </p>
                </div>
              </div>

              <button
                className="salary-modal-close"
                type="button"
                onClick={close}
                disabled={busy}
                aria-label="Close modal"
              >
                <X size={20} />
              </button>
            </div>

            {modal === "view" ? (
              <div className="salary-view-details">
                <div className="salary-view-employee">
                  <div className="salary-view-avatar">
                    {employeeNameForRecord(selected || {})
                      .charAt(0)
                      .toUpperCase()}
                  </div>

                  <div>
                    <strong>
                      {employeeNameForRecord(selected || {})}
                    </strong>
                    <span>{selected?.employeeId}</span>
                  </div>
                </div>

                <div className="salary-view-grid">
                  <Detail
                    label="Record ID"
                    value={`#${selected?.id ?? "—"}`}
                  />

                  <Detail
                    label="Salary Amount"
                    value={formatMoney(
                      selected?.salary,
                      selected?.currency
                    )}
                  />

                  <Detail
                    label="Frequency"
                    value={selected?.frequency || "—"}
                  />

                  <Detail
                    label="Effective Date"
                    value={selected?.effectiveDate || "—"}
                  />

                  <Detail
                    label="Currency"
                    value={selected?.currency || "—"}
                  />
                </div>

                <div className="salary-modal-footer">
                  <button
                    type="button"
                    className="salary-secondary-btn"
                    onClick={close}
                  >
                    Close
                  </button>

                  <button
                    type="button"
                    className="salary-primary-btn"
                    onClick={() => openEdit(selected)}
                  >
                    Edit Salary <Pencil size={15} />
                  </button>
                </div>
              </div>
            ) : (
              <form className="salary-premium-form" onSubmit={save}>
                <div className="salary-form-section-title">
                  <span>EMPLOYEE INFORMATION</span>
                  <span className="salary-form-step">01</span>
                </div>

                <div className="salary-form-field salary-autocomplete-wrapper">
                  <label htmlFor="salary-employee-id">
                    <UserRound size={15} />
                    Employee ID
                    <span className="salary-required">*</span>
                  </label>

                  <input
                    id="salary-employee-id"
                    type="text"
                    className="salary-premium-input"
                    placeholder="Type employee ID or name..."
                    value={form.employeeId}
                    autoComplete="off"
                    disabled={busy || modal === "edit"}
                    onFocus={() =>
                      setShowEmployeeSuggestions(true)
                    }
                    onChange={(event) => {
                      setForm((previous) => ({
                        ...previous,
                        employeeId: event.target.value,
                      }));

                      setShowEmployeeSuggestions(true);
                    }}
                    onBlur={() => {
                      window.setTimeout(
                        () => setShowEmployeeSuggestions(false),
                        120
                      );
                    }}
                  />

                  {showEmployeeSuggestions &&
                    modal !== "edit" &&
                    filteredEmployees.length > 0 && (
                      <div className="salary-suggestions-dropdown">
                        {filteredEmployees.map((employee) => (
                          <button
                            type="button"
                            key={
                              employee.id ?? getEmployeeId(employee)
                            }
                            className="salary-suggestion-item"
                            onMouseDown={(event) =>
                              event.preventDefault()
                            }
                            onClick={() =>
                              selectEmployee(employee)
                            }
                          >
                            <div className="salary-suggestion-avatar">
                              {getEmployeeName(employee)
                                .charAt(0)
                                .toUpperCase() || "E"}
                            </div>

                            <div className="salary-suggestion-details">
                              <strong>
                                {getEmployeeId(employee)}
                              </strong>
                              <span>
                                {getEmployeeName(employee) ||
                                  "Name unavailable"}
                              </span>
                            </div>

                            <Check
                              size={16}
                              className="salary-suggestion-check"
                            />
                          </button>
                        ))}
                      </div>
                    )}

                  {showEmployeeSuggestions &&
                    form.employeeId.trim() &&
                    filteredEmployees.length === 0 &&
                    modal !== "edit" && (
                      <div className="salary-suggestions-empty">
                        No matching employees found
                      </div>
                    )}

                  <small>
                    Choose an employee from the suggestions to fill
                    their name.
                  </small>
                </div>

                <div className="salary-form-field">
                  <label htmlFor="salary-employee-name">
                    <Users size={15} /> Employee Name
                  </label>

                  <input
                    id="salary-employee-name"
                    type="text"
                    className="salary-premium-input salary-readonly-input"
                    value={employeeName}
                    placeholder="Employee name will appear automatically"
                    readOnly
                  />

                  {form.employeeId && !selectedEmployee && (
                    <small className="salary-field-hint">
                      Select a valid Employee ID from the dropdown.
                    </small>
                  )}
                </div>

                <div className="salary-form-section-title salary-form-section-spaced">
                  <span>SALARY DETAILS</span>
                  <span className="salary-form-step">02</span>
                </div>

                <div className="salary-form-grid">
                  <div className="salary-form-field">
                    <label htmlFor="salary-amount">
                      <IndianRupee size={15} />
                      Salary Amount
                      <span className="salary-required">*</span>
                    </label>

                    <div className="salary-amount-input-wrap">
                      <span>₹</span>

                      <input
                        id="salary-amount"
                        type="number"
                        className="salary-premium-input"
                        min="0.01"
                        step="0.01"
                        placeholder="Enter salary amount"
                        value={form.salary}
                        disabled={busy}
                        onChange={(event) =>
                          setForm((previous) => ({
                            ...previous,
                            salary: event.target.value,
                          }))
                        }
                        required
                      />
                    </div>
                  </div>

                  <div className="salary-form-field">
                    <label htmlFor="salary-effective-date">
                      <CalendarDays size={15} />
                      Effective Date
                      <span className="salary-required">*</span>
                    </label>

                    <input
                      id="salary-effective-date"
                      type="date"
                      className="salary-premium-input"
                      value={form.effectiveDate}
                      disabled={busy}
                      onChange={(event) =>
                        setForm((previous) => ({
                          ...previous,
                          effectiveDate: event.target.value,
                        }))
                      }
                      required
                    />
                  </div>

                  <div className="salary-form-field">
                    <label htmlFor="salary-currency">
                      <IndianRupee size={15} />
                      Currency
                      <span className="salary-required">*</span>
                    </label>

                    <input
                      id="salary-currency"
                      type="text"
                      className="salary-premium-input"
                      value={form.currency}
                      maxLength={3}
                      disabled={busy}
                      onChange={(event) =>
                        setForm((previous) => ({
                          ...previous,
                          currency: event.target.value.toUpperCase(),
                        }))
                      }
                      required
                    />
                  </div>

                  <div className="salary-form-field">
                    <label htmlFor="salary-frequency">
                      <History size={15} />
                      Frequency
                      <span className="salary-required">*</span>
                    </label>

                    <select
                      id="salary-frequency"
                      className="salary-premium-input salary-premium-select"
                      value={form.frequency}
                      disabled={busy}
                      onChange={(event) =>
                        setForm((previous) => ({
                          ...previous,
                          frequency: event.target.value,
                        }))
                      }
                      required
                    >
                      <option value="MONTHLY">Monthly</option>
                      <option value="YEARLY">Yearly</option>
                    </select>
                  </div>
                </div>

                {formError && (
                  <p className="salary-form-error" role="alert">
                    {formError}
                  </p>
                )}

                <div className="salary-modal-footer">
                  <button
                    type="button"
                    className="salary-secondary-btn"
                    onClick={close}
                    disabled={busy}
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    className="salary-primary-btn salary-save-btn"
                    disabled={busy}
                  >
                    {busy
                      ? "Saving..."
                      : modal === "edit"
                      ? "Save Changes"
                      : "Save Salary"}

                    {!busy && <Check size={16} />}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function SummaryCard({ title, value, icon, detail, color }) {
  return (
    <div className="salary-summary-card">
      <div className={`salary-summary-icon ${color}`}>
        {icon}
      </div>

      <div>
        <p>{title}</p>
        <h2>{value}</h2>
        <span>{detail}</span>
      </div>
    </div>
  );
}

function Detail({ label, value }) {
  return (
    <div className="salary-detail-item">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}