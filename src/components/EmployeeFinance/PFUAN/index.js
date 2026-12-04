import React, {
  useState,
  useEffect,
  useMemo,
  useCallback,
} from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import "./index.css";

const API_URL = "http://localhost:8080/api/pf";

const getToken = () =>
  localStorage.getItem("hirenestToken") ||
  sessionStorage.getItem("hirenestToken") ||
  localStorage.getItem("token") ||
  sessionStorage.getItem("token");

const emptyForm = {
  employeeId: "",
  employeeName: "",
  pfAccountNumber: "",
  uan: "",
  pfStatus: "ACTIVE",
  uanStatus: "NOT_GENERATED",
};

function StatusBadge({ status }) {
  const normalized = (status || "UNKNOWN").toLowerCase();

  return (
    <span className={`pf-status pf-status--${normalized}`}>
      <span className="pf-status-dot" />
      {status || "Unknown"}
    </span>
  );
}

export default function PFUAN() {
  const navigate = useNavigate();

  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [apiError, setApiError] = useState("");
  const [search, setSearch] = useState("");
  const [pfFilter, setPfFilter] = useState("ALL");
  const [uanFilter, setUanFilter] = useState("ALL");
  const [showForm, setShowForm] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [formError, setFormError] = useState("");

  // Fetch PF/UAN records from backend
  const fetchRecords = useCallback(async () => {
    setLoading(true);
    setApiError("");

    try {
      const token = getToken();

      const response = await fetch(API_URL, {
        method: "GET",
        headers: {
          Accept: "application/json",
          ...(token
            ? { Authorization: `Bearer ${token}` }
            : {}),
        },
      });

      if (!response.ok) {
        throw new Error(
          `Unable to fetch PF records (${response.status}).`
        );
      }

      const data = await response.json();

      const list = Array.isArray(data)
        ? data
        : data.content || data.data || data.records || [];

      if (!Array.isArray(list)) {
        throw new Error("Unexpected PF API response format.");
      }

      setRecords(
        list.map((item) => ({
          ...item,
          id: item.id,

          employeeId:
            item.employeeId ??
            item.employee?.employeeId ??
            item.employee?.id ??
            "",

          employeeName:
            item.employeeName ??
            item.employee?.fullName ??
            item.employee?.name ??
            "",

          department:
            item.department ??
            item.domainName ??
            item.employee?.domain?.name ??
            "",

          pfAccountNumber: item.pfAccountNumber ?? "",
          uan: item.uan ?? "",
          pfStatus: item.pfStatus ?? "ACTIVE",
          uanStatus: item.uanStatus ?? "PENDING",
        }))
      );
    } catch (error) {
      setApiError(
        error.message || "Unable to connect to the backend."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRecords();
  }, [fetchRecords]);

  // Search and filter records
  const filteredRecords = useMemo(() => {
    const query = search.trim().toLowerCase();

    return records.filter((record) => {
      const matchesSearch = [
        record.employeeId,
        record.employeeName,
        record.pfAccountNumber,
        record.uan,
      ].some((value) =>
        String(value || "").toLowerCase().includes(query)
      );

      const matchesPf =
        pfFilter === "ALL" || record.pfStatus === pfFilter;

      const matchesUan =
        uanFilter === "ALL" || record.uanStatus === uanFilter;

      return matchesSearch && matchesPf && matchesUan;
    });
  }, [records, search, pfFilter, uanFilter]);

  // Dashboard summary counts
  const activePfCount = records.filter(
    (record) => record.pfStatus === "ACTIVE"
  ).length;

  const verifiedUanCount = records.filter(
    (record) => record.uanStatus === "VERIFIED"
  ).length;

  const pendingUanCount = records.filter(
    (record) => record.uanStatus === "PENDING"
  ).length;

  // Open Add form
  const openAddForm = () => {
    setSelectedRecord(null);
    setForm({ ...emptyForm });
    setFormError("");
    setShowForm(true);
  };

  // Open Edit form with selected record data
  const openEditForm = (record) => {
    setSelectedRecord(record);

    setForm({
      employeeId: record.employeeId ?? "",
      employeeName: record.employeeName ?? "",
      pfAccountNumber: record.pfAccountNumber ?? "",
      uan: record.uan ?? "",
      pfStatus: record.pfStatus ?? "ACTIVE",
      uanStatus: record.uanStatus ?? "PENDING",
    });

    setFormError("");
    setShowForm(true);
  };

  // Close form
  const closeForm = () => {
    setShowForm(false);
    setSelectedRecord(null);
    setForm({ ...emptyForm });
    setFormError("");
  };

  // Handle form input changes
  const handleChange = (event) => {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  // Add or Update PF/UAN record
  const handleSubmit = async (event) => {
    event.preventDefault();
    setFormError("");

    if (
      !form.employeeId.trim() ||
      !form.pfAccountNumber.trim() ||
      !/^\d{12}$/.test(form.uan.trim())
    ) {
      setFormError(
        "Enter an employee ID, PF account number and valid 12-digit UAN."
      );
      return;
    }

    setSubmitting(true);

    try {
      const token = getToken();

      const response = await fetch(
        selectedRecord
          ? `${API_URL}/${encodeURIComponent(selectedRecord.id)}`
          : API_URL,
        {
          method: selectedRecord ? "PUT" : "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
            ...(token
              ? { Authorization: `Bearer ${token}` }
              : {}),
          },
          body: JSON.stringify({
            employeeId: form.employeeId.trim(),
            pfAccountNumber: form.pfAccountNumber.trim(),
            uan: form.uan.trim(),
            pfStatus: form.pfStatus,
            uanStatus: form.uanStatus,
          }),
        }
      );

      if (!response.ok) {
        const message = await response.text();

        throw new Error(
          message ||
            `Failed to save PF record (${response.status}).`
        );
      }

      closeForm();
      await fetchRecords();
    } catch (error) {
      setFormError(
        error.message || "Failed to save PF details."
      );
    } finally {
      setSubmitting(false);
    }
  };

  // Delete record from backend
  const handleDelete = async (record) => {
    const confirmed = window.confirm(
      `Remove the PF/UAN record for ${record.employeeId}?`
    );

    if (!confirmed) return;

    if (record.id == null) {
      setApiError(
        "This record has no backend ID and cannot be deleted."
      );
      return;
    }

    setApiError("");

    try {
      const token = getToken();

      const response = await fetch(
        `${API_URL}/${encodeURIComponent(record.id)}`,
        {
          method: "DELETE",
          headers: {
            ...(token
              ? { Authorization: `Bearer ${token}` }
              : {}),
          },
        }
      );

      if (!response.ok) {
        const message = await response.text();

        throw new Error(
          message ||
            `Failed to delete PF record (${response.status}).`
        );
      }

      await fetchRecords();
    } catch (error) {
      setApiError(
        error.message || "Failed to delete PF record."
      );
    }
  };

  // Export filtered records to CSV
  const handleExport = () => {
    const columns = [
      "Employee ID",
      "Employee Name",
      "PF Account Number",
      "UAN",
      "PF Status",
      "UAN Status",
    ];

    const rows = filteredRecords.map((record) => [
      record.employeeId,
      record.employeeName,
      record.pfAccountNumber,
      record.uan,
      record.pfStatus,
      record.uanStatus,
    ]);

    const csv = [columns, ...rows]
      .map((row) =>
        row
          .map(
            (value) =>
              `"${String(value ?? "").replace(/"/g, '""')}"`
          )
          .join(",")
      )
      .join("\n");

    const url = URL.createObjectURL(
  new Blob(["\uFEFF" + csv], {
    type: "text/csv;charset=utf-8;",
  })
);
    const link = document.createElement("a");
    link.href = url;
    link.download = "pf-uan-records.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };
    return (
    <main className="pf-page">
      <div className="pf-page-header">
        <button
  type="button"
  className="pf-back-button"
  onClick={() => navigate("/employee-finance")}
>
  <ArrowLeft size={16} />
  Back to Employee Finance
</button>

        <div className="pf-header-content">
          <div>
            <h1>PF &amp; UAN Management</h1>
            <p>
              Manage employee provident fund and UAN details.
            </p>
          </div>

          <div className="pf-header-actions">
            <button
              className="pf-secondary-button"
              onClick={handleExport}
            >
              Export CSV
            </button>

            <button
              className="pf-primary-button"
              onClick={openAddForm}
            >
              + Add PF Record
            </button>
          </div>
        </div>
      </div>

      {apiError && (
        <div className="pf-error-banner" role="alert">
          {apiError}
        </div>
      )}

      <div className="pf-summary-grid">
        <div className="pf-summary-card">
          <span>Total Records</span>
          <strong>{records.length}</strong>
        </div>

        <div className="pf-summary-card">
          <span>Active PF</span>
          <strong>{activePfCount}</strong>
        </div>

        <div className="pf-summary-card">
          <span>Verified UAN</span>
          <strong>{verifiedUanCount}</strong>
        </div>

        <div className="pf-summary-card">
          <span>Pending UAN</span>
          <strong>{pendingUanCount}</strong>
        </div>
      </div>

      <section className="pf-table-card">
        <div className="pf-table-header">
          <div>
            <h2>Employee PF Records</h2>
            <p>View and manage employee PF/UAN information.</p>
          </div>
        </div>

        <div className="pf-filter-row">
          <input
            type="text"
            className="pf-search-input"
            placeholder="Search employee ID, name, PF number or UAN..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />

          <label className="pf-filter-label">
            PF Status
            <select
              value={pfFilter}
              onChange={(event) => setPfFilter(event.target.value)}
            >
              <option value="ALL">All statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </label>

          <label className="pf-field">
  <span>UAN Status</span>
  <select
    name="uanStatus"
    value={form.uanStatus}
    onChange={handleChange}
  >
    <option value="NOT_GENERATED">Not Generated</option>
    <option value="ACTIVE">Active</option>
    <option value="INACTIVE">Inactive</option>
  </select>
</label>
        </div>

        <div className="pf-table-scroll">
          <table className="pf-table">
            <thead>
              <tr>
                <th>EMPLOYEE</th>
                <th>PF ACCOUNT NUMBER</th>
                <th>UAN</th>
                <th>PF STATUS</th>
                <th>UAN STATUS</th>
                <th className="pf-action-heading">ACTIONS</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="6">
                    <div className="pf-empty-state">
                      <strong>Loading PF &amp; UAN records...</strong>
                    </div>
                  </td>
                </tr>
              ) : filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan="6">
                    <div className="pf-empty-state">
                      <span>⌕</span>
                      <strong>
                        {apiError
                          ? "Unable to load records"
                          : "No records found"}
                      </strong>

                      <p>
                        {apiError
                          ? "Check the backend connection and try again."
                          : "Try another search or change your status filters."}
                      </p>

                      {apiError && (
                        <button
                          className="pf-secondary-button"
                          onClick={fetchRecords}
                        >
                          Retry
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                filteredRecords.map((record) => (
                  <tr key={record.id ?? record.employeeId}>
                    <td>
                      <div className="pf-employee-cell">
                        <div className="details-container">
                          <span className="pf-avatar">
                            {(
                              record.employeeName ||
                              record.employeeId ||
                              "?"
                            )
                              .trim()
                              .split(/\s+/)
                              .map((part) => part[0])
                              .join("")
                              .slice(0, 2)
                              .toUpperCase()}
                          </span>

                          <span className="details">
                            <strong>
                              {record.employeeName || "—"}
                            </strong>

                            <small>
                              {record.employeeId || "—"}
                            </small>
                          </span>
                        </div>
                      </div>
                    </td>

                    <td className="pf-mono">
                      {record.pfAccountNumber || "—"}
                    </td>

                    <td className="pf-mono">
                      {record.uan || "—"}
                    </td>

                    <td>
                      <StatusBadge status={record.pfStatus} />
                    </td>

                    <td>
                      <StatusBadge status={record.uanStatus} />
                    </td>

                    <td>
                      <div className="pf-row-actions">
                        {/* VIEW */}
                        <button
                          className="pf-icon-button"
                          title="View details"
                          aria-label={`View ${record.employeeId}`}
                          onClick={() =>
                            setSelectedRecord({
                              ...record,
                              viewOnly: true,
                            })
                          }
                        >
                          ◉
                        </button>

                        {/* EDIT */}
                        <button
                          className="pf-icon-button"
                          title="Edit record"
                          aria-label={`Edit ${record.employeeId}`}
                          onClick={() => openEditForm(record)}
                        >
                          ✎
                        </button>

                        {/* DELETE */}
                        <button
                          className="pf-icon-button pf-delete-button"
                          title="Delete record"
                          aria-label={`Delete ${record.employeeId}`}
                          onClick={() => handleDelete(record)}
                        >
                          ×
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="pf-table-footer">
          Showing <strong>{filteredRecords.length}</strong> of{" "}
          <strong>{records.length}</strong> records
        </div>
      </section>

      {/* ADD / EDIT MODAL */}
      {showForm && (
        <div
          className="pf-modal-backdrop"
          onMouseDown={closeForm}
        >
          <section
            className="pf-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pf-modal-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="pf-modal-header">
              <div>
                <h2 id="pf-modal-title">
                  {selectedRecord
                    ? "Edit PF Details"
                    : "Add PF Details"}
                </h2>

                <p>
                  Enter the employee's PF and UAN information.
                </p>
              </div>

              <button
                className="pf-modal-close"
                aria-label="Close form"
                onClick={closeForm}
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="pf-form-grid">
                <label className="pf-field">
                  <span>
                    Employee ID <b>*</b>
                  </span>

                  <input
                    name="employeeId"
                    value={form.employeeId}
                    onChange={handleChange}
                    placeholder="e.g. EMP001"
                    required
                  />
                </label>

                <label className="pf-field">
                  <span>Employee Name</span>

                  <input
                    name="employeeName"
                    value={form.employeeName}
                    onChange={handleChange}
                    placeholder="Enter employee name"
                  />
                </label>

                <label className="pf-field pf-field-full">
                  <span>
                    PF Account Number <b>*</b>
                  </span>

                  <input
                    name="pfAccountNumber"
                    value={form.pfAccountNumber}
                    onChange={handleChange}
                    placeholder="Enter PF account number"
                    required
                  />
                </label>

                <label className="pf-field pf-field-full">
                  <span>
                    UAN <b>*</b>
                  </span>

                  <input
                    name="uan"
                    value={form.uan}
                    onChange={handleChange}
                    placeholder="Enter 12-digit UAN"
                    inputMode="numeric"
                    pattern="[0-9]{12}"
                    title="Enter a 12-digit UAN"
                    maxLength={12}
                    required
                  />
                </label>

                <label className="pf-field">
                  <span>PF Status</span>

                  <select
                    name="pfStatus"
                    value={form.pfStatus}
                    onChange={handleChange}
                  >
                    <option value="ACTIVE">Active</option>
                    <option value="INACTIVE">Inactive</option>
                  </select>
                </label>

                <label className="pf-field">
                  <span>UAN Status</span>

                  <select
                    name="uanStatus"
                    value={form.uanStatus}
                    onChange={handleChange}
                  >
                    <option value="ACTIVE">Active</option>
<option value="INACTIVE">Inactive</option>
<option value="NOT_GENERATED">Not Generated</option>
                  </select>
                </label>
              </div>

              {formError && (
                <p className="pf-form-error" role="alert">
                  {formError}
                </p>
              )}

              <div className="pf-modal-footer">
                <button
                  type="button"
                  className="pf-secondary-button"
                  onClick={closeForm}
                  disabled={submitting}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="pf-primary-button"
                  disabled={submitting}
                >
                  {submitting
                    ? "Saving..."
                    : selectedRecord
                    ? "Update Record"
                    : "Add Record"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* VIEW DETAILS MODAL */}
      {selectedRecord?.viewOnly && (
        <div
          className="pf-modal-backdrop"
          onMouseDown={() => setSelectedRecord(null)}
        >
          <section
            className="pf-modal pf-view-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pf-view-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="pf-modal-header">
              <div>
                <h2 id="pf-view-title">
                  PF &amp; UAN Details
                </h2>

                <p>Employee record information</p>
              </div>

              <button
                className="pf-modal-close"
                onClick={() => setSelectedRecord(null)}
                aria-label="Close details"
              >
                ×
              </button>
            </div>

            <dl className="pf-detail-list">
              <div>
                <dt>Employee ID</dt>
                <dd>{selectedRecord.employeeId || "—"}</dd>
              </div>

              <div>
                <dt>Employee Name</dt>
                <dd>{selectedRecord.employeeName || "—"}</dd>
              </div>

              <div>
                <dt>PF Account Number</dt>
                <dd>{selectedRecord.pfAccountNumber || "—"}</dd>
              </div>

              <div>
                <dt>UAN</dt>
                <dd>{selectedRecord.uan || "—"}</dd>
              </div>

              <div>
                <dt>PF Status</dt>
                <dd>
                  <StatusBadge status={selectedRecord.pfStatus} />
                </dd>
              </div>

              <div>
                <dt>UAN Status</dt>
                <dd>
                  <StatusBadge status={selectedRecord.uanStatus} />
                </dd>
              </div>
            </dl>

            <div className="pf-modal-footer">
              <button
                className="pf-secondary-button"
                onClick={() => setSelectedRecord(null)}
              >
                Close
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}