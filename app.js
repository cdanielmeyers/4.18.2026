const APP_VERSION = "prototype-deployment-ready-2026-03-31";
const TABLE_NAME = "calling_release_entries";

const USER_OPTIONS = [
  "Bishop",
  "1st Counsellor",
  "2nd Counsellor",
  "Executive Secretary",
  "Ward Clerk"
];
const ORG_OPTIONS = [
  "Bishopric",
  "Elders Quorum",
  "Relief Society",
  "Primary",
  "Young Men",
  "Young Women",
  "Sunday School",
  "Ward Mission",
  "Temple and Family History",
  "Other"
];

const DEFAULT_RECORDS = [
  {
    id: 1,
    type: "calling",
    person: "John Doe",
    title: "Ward Executive Secretary",
    org: "Bishopric",
    identifiedDate: "2026-03-25",
    extendedDate: "",
    acceptedDate: "",
    sustainedDate: "",
    setApartDate: "",
    releasedDate: "",
    identifiedComment: "",
    extendedComment: "",
    acceptedComment: "",
    sustainedComment: "",
    setApartComment: "",
    releasedComment: ""
  },
  {
    id: 2,
    type: "calling",
    person: "Jane Smith",
    title: "Primary Teacher",
    org: "Primary",
    identifiedDate: "2026-03-20",
    extendedDate: "2026-03-21",
    acceptedDate: "2026-03-21",
    sustainedDate: "",
    setApartDate: "",
    releasedDate: "",
    identifiedComment: "",
    extendedComment: "",
    acceptedComment: "",
    sustainedComment: "",
    setApartComment: "",
    releasedComment: ""
  },
  {
    id: 3,
    type: "release",
    person: "Mark Brown",
    title: "Elders Quorum Secretary",
    org: "Elders Quorum",
    identifiedDate: "2026-03-20",
    extendedDate: "2026-03-22",
    acceptedDate: "",
    sustainedDate: "",
    setApartDate: "",
    releasedDate: "2026-03-28",
    identifiedComment: "",
    extendedComment: "",
    acceptedComment: "",
    sustainedComment: "",
    setApartComment: "",
    releasedComment: ""
  }
];

const STEP_DEFINITIONS = {
  calling: [
    { key: "identified", label: "Identified", dateField: "identifiedDate", commentField: "identifiedComment" },
    { key: "extended", label: "Extended", dateField: "extendedDate", commentField: "extendedComment" },
    { key: "sustained", label: "Sustained", dateField: "sustainedDate", commentField: "sustainedComment" },
    { key: "setApart", label: "Set Apart", dateField: "setApartDate", commentField: "setApartComment" }
  ],
  release: [
    { key: "identified", label: "Identified", dateField: "identifiedDate", commentField: "identifiedComment" },
    { key: "extended", label: "Extended", dateField: "extendedDate", commentField: "extendedComment" },
    { key: "released", label: "Released", dateField: "releasedDate", commentField: "releasedComment" }
  ]
};

const state = {
  records: [],
  currentView: "calling",
  statusView: "active",
  selectedId: null,
  selectedStepByRecord: {},
  currentEditor: localStorage.getItem("calling_tracker_current_editor") || USER_OPTIONS[0],
  auditLog: JSON.parse(localStorage.getItem("calling_tracker_audit_log") || "[]"),
  supabase: null
};

const $ = (id) => document.getElementById(id);

function escapeHtml(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value + "T12:00:00");
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric"
  });
}
function getStageOrder(record) {
  if (record.type === "release") {
    if (record.releasedDate) return 3;
    if (record.extendedDate) return 2;
    return 1;
  }

  if (record.setApartDate) return 5;
  if (record.sustainedDate) return 4;
  if (record.acceptedDate) return 3;
  if (record.extendedDate) return 2;
  return 1;
}

function addAuditEntry(action, record) {
  const entry = {
    timestamp: new Date().toISOString(),
    editor: state.currentEditor,
    action,
    recordId: record?.id || null,
    type: record?.type || null,
    person: record?.person || "",
    title: record?.title || ""
  };

  state.auditLog.unshift(entry);
  localStorage.setItem("calling_tracker_audit_log", JSON.stringify(state.auditLog));
}
function renderAuditLog() {
  const body = $("auditBody");

  if (!body) return;

  if (!state.auditLog.length) {
    body.innerHTML = `<tr><td colspan="6" class="empty">No audit entries yet.</td></tr>`;
    return;
  }

  body.innerHTML = state.auditLog.map(entry => `
    <tr>
      <td>${new Date(entry.timestamp).toLocaleString()}</td>
      <td>${entry.editor}</td>
      <td>${entry.action}</td>
      <td>${entry.type || ""}</td>
      <td>${entry.person || ""}</td>
      <td>${entry.title || ""}</td>
    </tr>
  `).join("");

}



function normalizeRecord(record) {
  return {
    id: Number(record.id),
    type: record.type === "release" ? "release" : "calling",
    person: record.person || "",
    title: record.title || "",
    org: ORG_OPTIONS.includes(record.org) ? record.org : "Other",
    lcrUpdated: !!record.lcrUpdated,
    identifiedDate: record.identifiedDate || "",
    extendedDate: record.extendedDate || "",
    acceptedDate: record.acceptedDate || "",
    sustainedDate: record.sustainedDate || "",
    setApartDate: record.setApartDate || "",
    releasedDate: record.releasedDate || "",
    identifiedComment: record.identifiedComment || "",
    extendedComment: record.extendedComment || "",
    acceptedComment: record.acceptedComment || "",
    sustainedComment: record.sustainedComment || "",
    setApartComment: record.setApartComment || "",
    releasedComment: record.releasedComment || ""
  };
}

function toDbRecord(record) {
  return {
    entry_type: record.type,
    person: record.person,
    title: record.title,
    org: record.org,
    identified_date: record.identifiedDate || null,
    extended_date: record.extendedDate || null,
    accepted_date: record.acceptedDate || null,
    sustained_date: record.sustainedDate || null,
    set_apart_date: record.setApartDate || null,
    released_date: record.releasedDate || null,
    identified_comment: record.identifiedComment,
    extended_comment: record.extendedComment,
    accepted_comment: record.acceptedComment,
    sustained_comment: record.sustainedComment,
    set_apart_comment: record.setApartComment,
    released_comment: record.releasedComment
    lcr_updated: record.lcrUpdated,
  };
}

function fromDbRecord(row) {
  return normalizeRecord({
    id: row.id,
    type: row.entry_type,
    person: row.person,
    title: row.title,
    org: row.org,
    lcrUpdated: row.lcr_updated,
    identifiedDate: row.identified_date,
    extendedDate: row.extended_date,
    acceptedDate: row.accepted_date,
    sustainedDate: row.sustained_date,
    setApartDate: row.set_apart_date,
    releasedDate: row.released_date,
    identifiedComment: row.identified_comment,
    extendedComment: row.extended_comment,
    acceptedComment: row.accepted_comment,
    sustainedComment: row.sustained_comment,
    setApartComment: row.set_apart_comment,
    releasedComment: row.released_comment
  });
}

function getSupabaseConfig() {
  const cfg = window.APP_CONFIG || {};
  const url = cfg.SUPABASE_URL || cfg.supabaseUrl || "";
  const anonKey = cfg.SUPABASE_ANON_KEY || cfg.supabaseAnonKey || "";
  return { url, anonKey };
}

function initSupabase() {
  if (!window.supabase || !window.supabase.createClient) {
    throw new Error("Supabase browser client is not loaded.");
  }
  const { url, anonKey } = getSupabaseConfig();
  if (!url || !anonKey) {
    throw new Error("Missing Supabase configuration in window.APP_CONFIG.");
  }
  state.supabase = window.supabase.createClient(url, anonKey);
}

async function loadRecords() {
  const { data, error } = await state.supabase
    .from(TABLE_NAME)
    .select("*")
    .order("id", { ascending: false });

  if (error) {
    throw error;
  }

  if (!Array.isArray(data) || !data.length) {
    const seedPayload = DEFAULT_RECORDS.map((record) => toDbRecord(normalizeRecord(record)));
    const { data: seeded, error: seedError } = await state.supabase
      .from(TABLE_NAME)
      .insert(seedPayload)
      .select("*")
      .order("id", { ascending: false });

    if (seedError) throw seedError;
    state.records = (seeded || []).map(fromDbRecord);
    return;
  }

  state.records = data.map(fromDbRecord);
}

function filteredRecords() {
  return state.records.filter((record) => {
    const matchesType = record.type === state.currentView;
    const matchesStatus =
      state.statusView === "active"
        ? !record.lcrUpdated
        : record.lcrUpdated;

    return matchesType && matchesStatus;
  });
}

function getSelectedRecord() {
  return state.records.find((record) => record.id === state.selectedId) || null;
}

function ensureSelection() {
  const visible = filteredRecords();
  if (!visible.length) {
    state.selectedId = null;
    return;
  }
  if (!visible.some((record) => record.id === state.selectedId)) {
    state.selectedId = visible[0].id;
  }
}

function getStepDefinitions(recordType) {
  return STEP_DEFINITIONS[recordType] || STEP_DEFINITIONS.calling;
}

function getSelectedStepKey(record) {
  const steps = getStepDefinitions(record.type);
  const saved = state.selectedStepByRecord[record.id];
  if (saved && steps.some((step) => step.key === saved)) return saved;
  return steps[0].key;
}

function getSelectedStepDefinition(record) {
  const key = getSelectedStepKey(record);
  return getStepDefinitions(record.type).find((step) => step.key === key);
}

function renderOrganizationOptions() {
  $("newOrg").innerHTML = ORG_OPTIONS
  .map((org) => `<option value="${escapeHtml(org)}">${escapeHtml(org)}</option>`)
    .join("");
  $("newOrg").value = "Bishopric";
  $("currentUser").innerHTML = USER_OPTIONS
  .map((user) => `<option value="${escapeHtml(user)}" ${user === state.currentEditor ? "selected" : ""}>${escapeHtml(user)}</option>`)
  .join("");
}

function renderToolbar() {
  $("showCallingsBtn").classList.toggle("activeView", state.currentView === "calling");
  $("showReleasesBtn").classList.toggle("activeView", state.currentView === "release");
  $("addBtn").textContent = state.currentView === "calling" ? "Add Calling" : "Add Release";
}

function renderTable() {
  const isRelease = state.currentView === "release";

  $("tableHead").innerHTML = isRelease
    ? `
      <tr>
        <th>Person</th>
        <th>Calling</th>
        <th>Org</th>
        <th>Identified</th>
        <th>Extended</th>
        <th>Released</th>
      </tr>`
    : `
      <tr>
        <th>Person</th>
        <th>Calling</th>
        <th>Org</th>
        <th>Identified</th>
        <th>Extended</th>
        <th>Sustained</th>
        <th>Set Apart</th>
      </tr>`;

      const rows = [...filteredRecords()].sort((a, b) => {
        const stageDiff = getStageOrder(a) - getStageOrder(b);
        if (stageDiff !== 0) return stageDiff;
      
        const dateA = a.identifiedDate ? new Date(a.identifiedDate).getTime() : 0;
        const dateB = b.identifiedDate ? new Date(b.identifiedDate).getTime() : 0;
        return dateA - dateB;
      });

  if (!rows.length) {
    $("tableBody").innerHTML = `<tr><td colspan="${isRelease ? 6 : 8}" class="empty">No ${isRelease ? "releases" : "callings"} yet.</td></tr>`;
  } else {
    $("tableBody").innerHTML = rows.map((record) => {
      if (isRelease) {
        return `
          <tr class="clickable ${record.id === state.selectedId ? "selected" : ""}" data-id="${record.id}">
            <td>${escapeHtml(record.person)}</td>
            <td>${escapeHtml(record.title)}</td>
            <td>${escapeHtml(record.org)}</td>
            <td>${formatDate(record.identifiedDate)}</td>
            <td>${formatDate(record.extendedDate)}</td>
            <td>${formatDate(record.releasedDate)}</td>
          </tr>
        `;
      }

      return `
        <tr class="clickable ${record.id === state.selectedId ? "selected" : ""}" data-id="${record.id}">
          <td>${escapeHtml(record.person)}</td>
          <td>${escapeHtml(record.title)}</td>
          <td>${escapeHtml(record.org)}</td>
          <td>${formatDate(record.identifiedDate)}</td>
          <td>${formatDate(record.extendedDate)}</td>
          <td>${formatDate(record.sustainedDate)}</td>
          <td>${formatDate(record.setApartDate)}</td>
        </tr>
      `;
    }).join("");
  }

  document.querySelectorAll("[data-id]").forEach((row) => {
    row.onclick = () => {
      state.selectedId = Number(row.dataset.id);
      render();
    };
  });

  $("tableTitle").textContent = isRelease ? "Active Releases" : "Active Callings";
  $("tableSubtitle").textContent = isRelease
    ? "Release workflow: Identified, Extended, Released."
    : "Calling workflow: Identified, Extended, Accepted, Sustained, Set Apart.";
}

function buildStepEditor(record) {
  const options = getStepDefinitions(record.type);
  const selectedKey = getSelectedStepKey(record);
  const step = getSelectedStepDefinition(record);
  const dateValue = record[step.dateField] || "";
  const commentValue = record[step.commentField] || "";

  return `
    <div class="step-panel">
      <label class="label">Workflow step</label>
      <select id="dStepSelect">
        ${options.map((option) => `<option value="${option.key}" ${option.key === selectedKey ? "selected" : ""}>${option.label}</option>`).join("")}
      </select>
      <div class="step-summary">
        Showing fields for <strong>${step.label}</strong>.
      </div>
      <div style="margin-top:12px">
        <label class="label">${step.label} date</label>
        <input id="dStepDate" type="date" value="${dateValue}" />
      </div>
      <div style="margin-top:12px">
        <label class="label">${step.label} comment</label>
        <textarea id="dStepComment" placeholder="Notes for ${step.label.toLowerCase()} step...">${escapeHtml(commentValue)}</textarea>
      </div>
    </div>
  `;
}

function renderDetail() {
  const record = getSelectedRecord();
  if (!record) {
    $("detail").innerHTML = `<div class="empty">No record selected.</div>`;
    return;
  }

  $("detail").innerHTML = `
    <div class="detail-stack">
      <div>
        <label class="label">Person</label>
        <input id="dPerson" value="${escapeHtml(record.person)}" />
      </div>
      <div>
        <label class="label">Calling / Release</label>
        <input id="dTitle" value="${escapeHtml(record.title)}" />
      </div>
      <div>
        <label class="label">Organization</label>
        <select id="dOrg">
          ${ORG_OPTIONS.map((org) => `
            <option value="${escapeHtml(org)}" ${org === record.org ? "selected" : ""}>${escapeHtml(org)}</option>
          `).join("")}
        </select>
      </div>

      ${buildStepEditor(record)}
            <div class="step-panel">
        <label style="display:flex;align-items:center;gap:10px;cursor:pointer;">
          <input id="dLcrUpdated" type="checkbox" />
          <span>LCR updated</span>
        </label>
      </div>

      <div class="actions">
        <button class="btn" id="saveBtn" type="button">Save</button>
        <button class="btn danger" id="deleteBtn" type="button">Delete</button>
      </div>
    </div>
  `;

  $("saveBtn").onclick = saveSelectedRecord;
  $("deleteBtn").onclick = deleteSelectedRecord;
  $("dStepSelect").onchange = () => {
    state.selectedStepByRecord[record.id] = $("dStepSelect").value;
    renderDetail();
  };
  const lcrCheckbox = $("dLcrUpdated");
if (lcrCheckbox) {
  lcrCheckbox.checked = record.lcrUpdated || false;

  lcrCheckbox.onchange = () => {
    record.lcrUpdated = lcrCheckbox.checked;
  };
}
}

function buildEmptyRecord(type, person, title, org) {
  const today = new Date().toISOString().slice(0, 10);
  return normalizeRecord({
    id: 0,
    type,
    person,
    title,
    org,
    lcrUpdated: false,
    identifiedDate: today,
    extendedDate: "",
    sustainedDate: "",
    setApartDate: "",
    releasedDate: "",
    identifiedComment: "",
    extendedComment: "",
    sustainedComment: "",
    setApartComment: "",
    releasedComment: ""
  });
}

async function addRecord() {
  const person = $("newPerson").value.trim();
  const title = $("newTitle").value.trim();
  const org = $("newOrg").value;

  if (!person || !title) {
    alert("Please enter both person name and title.");
    return;
  }

  try {
    const newRecord = buildEmptyRecord(state.currentView, person, title, org);
    const { data, error } = await state.supabase
      .from(TABLE_NAME)
      .insert(toDbRecord(newRecord))
      .select("*")
      .single();

    if (error) throw error;
    const inserted = fromDbRecord(data);
    state.records.unshift(inserted);
    addAuditEntry("ADD", inserted);

    $("newPerson").value = "";
    $("newTitle").value = "";
    $("newOrg").value = "Bishopric";

    state.selectedId = inserted.id;
    state.selectedStepByRecord[inserted.id] = "identified";
    render();
  } catch (error) {
    console.error("Failed to add record", error);
    alert("Could not add record. Please try again.");
  }
}

async function saveSelectedRecord() {
  const current = getSelectedRecord();
  if (!current) return;

  const step = getSelectedStepDefinition(current);
  const updated = {
    ...current,
    person: $("dPerson").value.trim(),
    title: $("dTitle").value.trim(),
    org: $("dOrg").value,
    [step.dateField]: $("dStepDate").value,
    [step.commentField]: $("dStepComment").value
  };

  if (!updated.person || !updated.title) {
    alert("Person and title cannot be blank.");
    return;
  }

  try {
    const { data, error } = await state.supabase
      .from(TABLE_NAME)
      .update(toDbRecord(updated))
      .eq("id", updated.id)
      .select("*")
      .single();

    if (error) throw error;

    const saved = fromDbRecord(data);
    state.records = state.records.map((record) =>
      record.id === saved.id ? saved : record
    );
    addAuditEntry("SAVE", saved);
    state.selectedId = saved.id;
    render();
  } catch (error) {
    console.error("Failed to save record", error);
    alert("Could not save record. Please try again.");
  }
}

async function deleteSelectedRecord() {
  const current = getSelectedRecord();
  if (!current) return;

  if (!confirm(`Delete this ${current.type}: ${current.person} — ${current.title}?`)) return;

  try {
    const { error } = await state.supabase
      .from(TABLE_NAME)
      .delete()
      .eq("id", current.id);

    if (error) throw error;

    state.records = state.records.filter((record) => record.id !== current.id);
    addAuditEntry("DELETE", current);
    delete state.selectedStepByRecord[current.id];
    state.selectedId = null;
    render();
  } catch (error) {
    console.error("Failed to delete record", error);
    alert("Could not delete record. Please try again.");
  }
}

function renderPrintTables() {
  const callingsRows = state.records.filter((record) => record.type === "calling");
  const releaseRows = state.records.filter((record) => record.type === "release");

  const callingsTable = `
    <h2>Callings</h2>
    <table>
      <thead>
        <tr>
          <th>Person</th><th>Calling</th><th>Org</th><th>Identified</th><th>Extended</th><th>Accepted</th><th>Sustained</th><th>Set Apart</th>
        </tr>
      </thead>
      <tbody>
        ${callingsRows.map((record) => `
          <tr>
            <td>${escapeHtml(record.person)}</td>
            <td>${escapeHtml(record.title)}</td>
            <td>${escapeHtml(record.org)}</td>
            <td>${formatDate(record.identifiedDate)}</td>
            <td>${formatDate(record.extendedDate)}</td>
            <td>${formatDate(record.acceptedDate)}</td>
            <td>${formatDate(record.sustainedDate)}</td>
            <td>${formatDate(record.setApartDate)}</td>
          </tr>
        `).join("") || '<tr><td colspan="8">No calling entries</td></tr>'}
      </tbody>
    </table>
  `;

  const releaseTable = `
    <h2>Releases</h2>
    <table>
      <thead>
        <tr>
          <th>Person</th><th>Calling</th><th>Org</th><th>Identified</th><th>Extended</th><th>Released</th>
        </tr>
      </thead>
      <tbody>
        ${releaseRows.map((record) => `
          <tr>
            <td>${escapeHtml(record.person)}</td>
            <td>${escapeHtml(record.title)}</td>
            <td>${escapeHtml(record.org)}</td>
            <td>${formatDate(record.identifiedDate)}</td>
            <td>${formatDate(record.extendedDate)}</td>
            <td>${formatDate(record.releasedDate)}</td>
          </tr>
        `).join("") || '<tr><td colspan="6">No release entries</td></tr>'}
      </tbody>
    </table>
  `;

  $("printContainer").innerHTML = `
    <div style="margin-bottom:12px">
      <div style="font-size:24px;font-weight:700">Calling & Release Tracker</div>
      <div style="font-size:13px;color:#444">Combined callings and releases report</div>
    </div>
    ${callingsTable}
    ${releaseTable}
  `;
}

function printAllTables() {
  renderPrintTables();
  window.print();
}

function render() {
  ensureSelection();
  renderToolbar();
  renderTable();
  renderDetail();
  renderAuditLog();
}

function wireEvents() {
  $("showCallingsBtn").onclick = () => {
    state.currentView = "calling";
    render();
  };

  $("showReleasesBtn").onclick = () => {
    state.currentView = "release";
    render();
  };
  $("showActiveBtn").onclick = () => {
    state.statusView = "active";
    render();
  };
  
  $("showCompletedBtn").onclick = () => {
    state.statusView = "completed";
    render();
  };
  $("addBtn").onclick = addRecord;
  $("printBtn").onclick = printAllTables;
  $("toggleAuditBtn").onclick = () => {
    const el = $("auditSection");
    if (!el) return;
  
    el.style.display = (el.style.display === "none" || !el.style.display)
      ? "block"
      : "none";
  
    if (el.style.display === "block") {
      el.scrollIntoView({ behavior: "smooth" });
    }
  };
  $("currentUser").onchange = () => {
    state.currentEditor = $("currentUser").value;
    localStorage.setItem("calling_tracker_current_editor", state.currentEditor);
  };
}

async function initializeApp() {
  console.log(`Calling & Release Tracker ${APP_VERSION}`);
  renderOrganizationOptions();
  wireEvents();
  try {
    initSupabase();
    await loadRecords();
    alert("Loaded records: " + state.records.length);
  } catch (error) {
    alert("Load error: " + error.message);
    console.error("Failed to initialize data layer", error);
    alert("Data connection failed. Check config.js and Supabase table setup.");
    state.records = [];
  }
  render();
}

initializeApp();
