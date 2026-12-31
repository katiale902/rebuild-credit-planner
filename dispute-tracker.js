/* Fictional, session-only investigation log. No persistence or submissions. */
const disputeForm = document.getElementById("dispute-form");
const disputeEntries = document.getElementById("dispute-entries");
const disputeSave = document.getElementById("dispute-save");
const disputeCancel = document.getElementById("dispute-cancel");
const disputes = [];
let nextDisputeId = 1;
let editingDisputeId = null;

const responseGuidance = {
  pending: "No response recorded yet. Keep copies of your correspondence and check the response date you entered.",
  corrected: "You marked this item corrected. Review your updated reports to confirm the correction appears where expected.",
  deleted: "You marked this item deleted. Review reports from each bureau to confirm the result.",
  updated: "You marked this item updated. Compare the updated details with your records.",
  verified: "You marked this item verified as reported. Compare the response with your submission and supporting records; this tracker cannot determine whether an investigation was adequate.",
  other: "Record the response details and compare them with your reports and supporting records."
};
const disputeStatuses = ["Investigating", "Sent", "Acknowledged", "Awaiting response", "Response received", "Follow-up needed"];
const evidenceItems = {
  report: "Report entry reviewed",
  records: "Supporting records found",
  correspondence: "Correspondence recorded"
};
const textFields = ["account", "recipient", "sent", "due", "status", "outcome", "responseDate", "followUp", "evidence", "responseNotes"];

function localDay(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}
function validDisputeDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < "0001-01-01") return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
function daysBetween(first, second) {
  return Math.round((Date.parse(`${second}T00:00:00Z`) - Date.parse(`${first}T00:00:00Z`)) / 86400000);
}
function dateGuidance(due) {
  if (!due) return "No response deadline was entered. Check the applicable response deadline using an authoritative source.";
  const days = daysBetween(localDay(), due);
  if (days < 0) return `The response date you entered passed ${Math.abs(days)} day${Math.abs(days) === 1 ? "" : "s"} ago. Check the status and the applicable rules.`;
  if (days === 0) return "The response date you entered is today. Check the status and the applicable rules.";
  return `The response date you entered is in ${days} day${days === 1 ? "" : "s"}.`;
}

function readDispute(data) {
  const record = Object.fromEntries(textFields.map(key => [key, String(data.get(key) || "").trim()]));
  if ([record.sent, record.due, record.responseDate, record.followUp].some(date => date && !validDisputeDate(date))) {
    throw new Error("Enter valid dates.");
  }
  if (!disputeStatuses.includes(record.status) || !Object.hasOwn(responseGuidance, record.outcome)) throw new Error("Choose a valid status and outcome.");
  if (record.status === "Investigating") {
    if (record.sent || record.due || record.responseDate || record.outcome !== "pending") throw new Error("An investigation has no sent date or response yet. Choose a correspondence status if already sent.");
  } else if (!record.sent || !record.recipient) {
    throw new Error("Enter a date sent and recipient for correspondence already sent.");
  }
  if (record.due && record.due < record.sent) throw new Error("The entered response due date is before the date sent. Check the dates.");
  if (record.responseDate && record.responseDate < record.sent) throw new Error("The response date is before the date sent.");
  if (record.followUp && record.followUp < (record.responseDate || record.sent)) throw new Error("The follow-up date is before the last recorded correspondence.");
  if (!record.account || record.account.length > 80 || record.recipient.length > 80 ||
      record.evidence.length > 500 || record.responseNotes.length > 500) throw new Error("Enter a nickname and keep the entries within the field limits.");
  if (record.responseDate && record.outcome === "pending") throw new Error("A response date is entered. Choose the recorded outcome or Other if it is not yet clear.");
  record.checklist = Object.fromEntries(Object.keys(evidenceItems).map(key => [key, data.get(key) === "on"]));
  return record;
}
function historyEvent(record, action) {
  return {
    date: localDay(), action, status: record.status, outcome: record.outcome,
    sent: record.sent, due: record.due, responseDate: record.responseDate, followUp: record.followUp
  };
}
function historyText(event) {
  return `${event.date} (recorded): ${event.action} — ${event.status}; outcome: ${event.outcome}; sent: ${event.sent || "not entered"}; due: ${event.due || "not entered"}; response: ${event.responseDate || "not entered"}; follow-up: ${event.followUp || "not entered"}.`;
}
function sourceFindingSections(source) {
  if (!source) return [];
  const entries = source.evidence.map(item => {
    const ref = item.sourceReference;
    const value = item.state === "present" ?
      (typeof item.value === "number" ? item.value.toLocaleString("en-US", { style: "currency", currency: "USD" }) : JSON.stringify(item.value)) :
      item.state === "missing" ? "Not reported" : "Uncertain — no normalized value";
    const confidence = item.confidence === null ? "unavailable" : `${Math.round(item.confidence * 100)}%`;
    const reference = ref ? [
      `Document: ${ref.documentId}`, `Field path: ${ref.fieldPath}`,
      ...(ref.page != null ? [`Page: ${ref.page}`] : []),
      ...(ref.line != null ? [`Line: ${ref.line}`] : []),
      ...(ref.excerpt ? [`Excerpt: ${ref.excerpt}`] : [])
    ].join("; ") : "Source reference unavailable";
    return `${item.bureau} — report date: ${item.reportDate || "not available"}; state: ${item.state}; value: ${value}; extraction confidence: ${confidence}. ${reference}.`;
  });
  return [
    ["Original report finding", [
      source.rule.replaceAll("-", " "), `Field: ${source.field}`,
      `Finding reference: ${source.id}`,
      `Uncertainty: ${source.uncertainty}; report date span: ${source.temporalGapDays == null ? "unknown" : source.temporalGapDays + " days"}.`,
      `Finding review status when opened: ${source.reviewStatus}.`,
      "Potential finding only, not a confirmed error or legal violation. This snapshot is not updated by later report review.",
      source.explanation
    ].join("\n")],
    ["Original source evidence", entries.join("\n\n")],
    ["Alternative explanations", source.alternatives.join("\n")],
    ["Recommended verification", source.recommendedVerification.join("\n")]
  ];
}
function caseTitle(dispute) {
  return dispute.recipient ? `${dispute.account} — ${dispute.recipient}` : dispute.account;
}
function recordSections(dispute, includeSource = true) {
  const marked = Object.keys(evidenceItems).filter(key => dispute.checklist[key]);
  return [
    ["Case details", `Recipient: ${dispute.recipient || "not entered"}. Sent: ${dispute.sent || "not entered"}. Due date entered: ${dispute.due || "not entered"}. Status: ${dispute.status}. Outcome: ${dispute.outcome}.`],
    ["Response and follow-up", `Response received date: ${dispute.responseDate || "not entered"}. Follow-up date: ${dispute.followUp || "not entered"}. ${dispute.sent ? dateGuidance(dispute.due) + " " + responseGuidance[dispute.outcome] : "No correspondence recorded as sent. No response deadline is calculated."}`],
    ["Evidence checklist (self-reported)", `${marked.length} of ${Object.keys(evidenceItems).length} marked.\n${Object.entries(evidenceItems).map(([key, label]) => `${dispute.checklist[key] ? "Marked" : "Still to check"} — ${label}`).join("\n")}`],
    ["Evidence notes", dispute.evidence || "No evidence notes entered."],
    ["Response or follow-up notes", dispute.responseNotes || "No response notes entered."],
    ["Session history", dispute.history.map(historyText).join("\n")],
    ...(includeSource ? sourceFindingSections(dispute.sourceFinding) : [])
  ];
}
function element(parent, tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  parent.append(node);
  return node;
}
function action(parent, label, accessibleName, handler) {
  const button = element(parent, "button", label);
  button.type = "button";
  button.setAttribute("aria-label", accessibleName);
  button.addEventListener("click", handler);
  return button;
}
function feedback(message) {
  disputeForm.querySelector(".tool-result").textContent = message;
}
function finishEdit() {
  editingDisputeId = null;
  disputeForm.reset();
  disputeSave.textContent = "Add tracker entry";
  disputeCancel.hidden = true;
}
function startEdit(dispute) {
  if (editingDisputeId !== null) {
    feedback("Save or cancel the current edit before opening another case.");
    disputeForm.elements.account.focus();
    return;
  }
  editingDisputeId = dispute.id;
  for (const key of textFields) disputeForm.elements[key].value = dispute[key];
  for (const key of Object.keys(evidenceItems)) disputeForm.elements[key].checked = dispute.checklist[key];
  disputeSave.textContent = "Save case changes";
  disputeCancel.hidden = false;
  feedback(`Editing ${dispute.account}. Save or cancel to return to adding cases.`);
  disputeForm.elements.account.focus();
}
function printDispute(dispute) {
  const printable = document.getElementById("printable-plan");
  printable.replaceChildren();
  element(printable, "h1", `REBUILD investigation summary: ${caseTitle(dispute)}`);
  for (const [label, text] of recordSections(dispute)) {
    const section = element(printable, "section");
    element(section, "h2", label);
    element(section, "p", text);
  }
  element(printable, "p", "Fictional session notes only. Self-reported evidence and dates are not verified. No legal deadline has been calculated and REBUILD has not sent anything. Check and protect any printed pages.");
  feedback("Print preview opened. Review the contents before printing.");
  document.body.classList.add("printing-plan");
  window.print();
}
function renderDisputes() {
  disputeEntries.replaceChildren();
  if (!disputes.length) return;
  element(disputeEntries, "h4", "Cases in this session");
  for (const dispute of disputes) {
    const item = element(disputeEntries, "article");
    item.className = "dispute-entry";
    item.id = `dispute-case-${dispute.id}`;
    item.tabIndex = -1;
    item.setAttribute("aria-label", `Dispute case ${dispute.id}: ${dispute.account}`);
    element(item, "h5", caseTitle(dispute));
    for (const [label, text] of recordSections(dispute, false)) {
      element(item, "p", `${label}: ${text}`);
    }
    if (dispute.sourceFinding) {
      const sourceDetails = element(item, "details");
      const source = dispute.sourceFinding;
      element(sourceDetails, "summary", `${source.rule.replaceAll("-", " ")} — ${source.field}, ${source.uncertainty} uncertainty`);
      for (const [label, text] of sourceFindingSections(dispute.sourceFinding)) {
        element(sourceDetails, "p", `${label}: ${text}`);
      }
    }
    const actions = element(item, "div");
    actions.className = "dispute-actions";
    action(actions, "Edit case", `Edit case for ${dispute.account}`, () => startEdit(dispute));
    action(actions, "Print summary", `Print summary for ${dispute.account}`, () => printDispute(dispute));
    action(actions, "Remove entry", `Remove dispute entry for ${dispute.account}`, () => {
      const index = disputes.findIndex(record => record.id === dispute.id);
      if (index < 0) return;
      disputes.splice(index, 1);
      if (editingDisputeId === dispute.id) finishEdit();
      renderDisputes();
      feedback("Case and its session history removed.");
      disputeForm.elements.account.focus();
    });
  }
}

disputeCancel.addEventListener("click", () => {
  finishEdit();
  feedback("Edit canceled. The saved session record was not changed.");
  disputeForm.elements.account.focus();
});
for (const event of ["input", "change"]) disputeForm.addEventListener(event, () => feedback(""));

disputeForm.addEventListener("submit", event => {
  event.preventDefault();
  let record;
  try {
    record = readDispute(new FormData(disputeForm));
  } catch (error) {
    feedback(error.message);
    return;
  }
  const previous = disputes.find(dispute => dispute.id === editingDisputeId);
  if (previous) {
    const changed = textFields.some(key => previous[key] !== record[key]) ||
      Object.keys(evidenceItems).some(key => previous.checklist[key] !== record.checklist[key]);
    if (changed) Object.assign(previous, record, { history: [...previous.history, historyEvent(record, "Case updated")] });
    finishEdit();
    feedback(changed ? "Case updated for this session only. Nothing was sent or saved outside this page." : "No changes to save.");
  } else {
    disputes.unshift({ ...record, id: nextDisputeId++, history: [historyEvent(record, "Case added")] });
    finishEdit();
    feedback("Entry added for this session only. It is not saved and no reminder will be sent.");
  }
  renderDisputes();
  disputeForm.elements.account.focus();
});


function openInvestigationFromFinding(finding, reviewStatus, nickname) {
  if (!finding || finding.classification !== "potential" || finding.confirmedViolation !== false ||
      typeof finding.id !== "string" || !finding.id || !Array.isArray(finding.evidence)) {
    throw new Error("Only a potential fictional report finding can open an investigation.");
  }
  const existing = disputes.find(dispute => dispute.sourceFinding?.id === finding.id);
  let record = existing;
  if (!record) {
    // Copy the normalized evidence; later review changes cannot rewrite this snapshot.
    const sourceFinding = JSON.parse(JSON.stringify({
      id: finding.id, rule: finding.rule, field: finding.field, matchGroupId: finding.matchGroupId,
      classification: finding.classification, confirmedViolation: finding.confirmedViolation,
      uncertainty: finding.uncertainty, temporalGapDays: finding.temporalGapDays,
      explanation: finding.explanation, alternatives: finding.alternatives,
      recommendedVerification: finding.recommendedVerification, evidence: finding.evidence,
      reviewStatus
    }));
    record = {
      account: String(nickname || finding.rule.replaceAll("-", " ")).trim().slice(0, 80),
      recipient: "", sent: "", due: "", status: "Investigating", outcome: "pending",
      responseDate: "", followUp: "", evidence: "", responseNotes: "",
      checklist: Object.fromEntries(Object.keys(evidenceItems).map(key => [key, false])),
      id: nextDisputeId++, sourceFinding
    };
    record.history = [historyEvent(record, "Investigation opened from report finding")];
    disputes.unshift(record);
  }
  renderDisputes();
  document.getElementById("tool-disputes").open = true;
  document.getElementById(`dispute-case-${record.id}`)?.focus();
  return { id: record.id, created: !existing };
}

globalThis.RebuildDisputeTracker = { openFromFinding: openInvestigationFromFinding };
