"use strict";

(() => {
  const $ = id => document.getElementById(id);
  const loadButton = $("load-demo-reports");
  const status = $("credit-report-status");
  const error = $("credit-report-error");
  const dashboard = $("report-dashboard");
  const summary = $("report-summary");
  const accountsContainer = $("report-accounts");
  const candidateContainer = $("report-match-candidates");
  const findingsContainer = $("report-findings");
  const inquiriesContainer = $("report-inquiries");
  const filter = $("report-finding-filter");
  const fieldLabels = {
    creditor: "Creditor",
    originalCreditor: "Original creditor",
    collectionAgency: "Collection agency",
    maskedAccountIdentifier: "Masked account identifier",
    accountType: "Account type",
    ownership: "Ownership",
    openedDate: "Account opened",
    closedDate: "Account closed",
    accountStatus: "Account status",
    currentBalance: "Current balance",
    creditLimit: "Credit limit",
    pastDueBalance: "Past-due balance",
    paymentHistory: "Payment history",
    dateOfFirstDelinquency: "Date of first delinquency",
    lastReportedDate: "Last reported",
    consumerRemarks: "Consumer remarks"
  };
  const correctionFields = ["currentBalance", "creditLimit", "accountStatus", "ownership", "consumerRemarks"];
  let reports = [];
  let matching;
  let findings = [];
  let confirmedPairIds = [];
  let declinedPairIds = new Set();
  let reviewStatuses = new Map();
  let corrections = [];
  let nextCorrectionId = 1;

  function node(parent, tag, text, className) {
    const element = document.createElement(tag);
    if (text !== undefined) element.textContent = text;
    if (className) element.className = className;
    parent.append(element);
    return element;
  }

  function valueText(field) {
    if (!field || field.state === "missing") return "Not reported";
    if (field.state === "uncertain") return `Uncertain: ${field.note || "value could not be normalized"}`;
    if (typeof field.value === "number") {
      return field.value.toLocaleString("en-US", { style: "currency", currency: "USD" });
    }
    if (Array.isArray(field.value)) {
      return field.value.length ? field.value.map(item => JSON.stringify(item)).join("; ") : "No entries";
    }
    if (field.value && typeof field.value === "object") return JSON.stringify(field.value);
    return String(field.value);
  }

  function accountName(account) {
    return account.creditor.value || account.collectionAgency.value ||
      account.originalCreditor.value || "Unidentified account";
  }

  function renderSummary() {
    summary.replaceChildren();
    for (const report of reports) {
      const card = node(summary, "article", undefined, "report-summary-card");
      node(card, "h3", report.bureau);
      node(card, "p", `Report date: ${valueText(report.reportDate)}`);
      node(card, "p", `${report.accounts.length} fictional account records`);
      node(card, "p", report.inquiriesState === "missing"
        ? "Inquiry section not reported."
        : `${report.inquiries.length} inquiry records.`);
    }
    node(summary, "p", `${findings.length} potential finding${findings.length === 1 ? "" : "s"}; none are confirmed violations.`,
      "report-summary-count");
  }

  function renderSourceReference(parent, sourceReference) {
    if (!sourceReference) return;
    const detail = node(parent, "details", undefined, "report-source");
    node(detail, "summary", "Source evidence");
    node(detail, "p", `Document: ${sourceReference.documentId}`);
    node(detail, "p", `Field path: ${sourceReference.fieldPath}`);
    if (sourceReference.page) node(detail, "p", `Page: ${sourceReference.page}`);
    if (sourceReference.line) node(detail, "p", `Line: ${sourceReference.line}`);
    if (sourceReference.excerpt) node(detail, "p", `Excerpt: ${sourceReference.excerpt}`);
  }

  function renderAccountDetails(group, parent) {
    const detail = node(parent, "details", undefined, "report-account-details");
    node(detail, "summary", "Account details and source references");
    for (const account of group.accounts) {
      const section = node(detail, "section", undefined, "report-bureau-account");
      node(section, "h4", `${account.bureau}: ${accountName(account)}`);
      for (const [fieldName, label] of Object.entries(fieldLabels)) {
        const field = account[fieldName];
        const line = node(section, "div", `${label}: ${valueText(field)}`);
        line.className = field?.state || "";
        renderSourceReference(line, field?.sourceReference);
      }
      node(section, "h5", "Collection details");
      for (const [fieldName, field] of Object.entries(account.collection)) {
        const line = node(section, "div", `${fieldLabels[fieldName] || fieldName}: ${valueText(field)}`);
        line.className = field.state;
        renderSourceReference(line, field.sourceReference);
      }
      renderCorrectionForm(account, section);
      renderCorrections(account, section);
    }
  }

  function renderCorrectionForm(account, parent) {
    const form = node(parent, "form", undefined, "report-correction");
    form.dataset.accountId = account.id;
    node(form, "h5", "Manual correction note");
    node(form, "p", "This unverified note stays in this session and does not change source data or findings.");
    const fieldLabel = node(form, "label", "Field to annotate");
    const fieldSelect = node(fieldLabel, "select");
    fieldSelect.name = "field";
    fieldSelect.required = true;
    for (const field of correctionFields) {
      const option = node(fieldSelect, "option", fieldLabels[field]);
      option.value = field;
    }
    const valueLabel = node(form, "label", "Proposed value");
    const valueInput = node(valueLabel, "input");
    valueInput.name = "value";
    valueInput.type = "text";
    valueInput.maxLength = 200;
    valueInput.required = true;
    const noteLabel = node(form, "label", "Reason or supporting note");
    const noteInput = node(noteLabel, "textarea");
    noteInput.name = "note";
    noteInput.maxLength = 500;
    noteInput.required = true;
    node(form, "button", "Record unverified correction");
  }

  function renderCorrections(account, parent) {
    const accountCorrections = corrections.filter(item => item.accountId === account.id);
    if (!accountCorrections.length) return;
    node(parent, "h5", "Unverified manual notes");
    for (const correction of accountCorrections) {
      const entry = node(parent, "div", undefined, "report-correction-entry");
      node(entry, "p", `${fieldLabels[correction.field]}: ${correction.value}`);
      node(entry, "p", correction.note);
      node(entry, "p", "Not verified; original report evidence is unchanged.");
      const remove = node(entry, "button", "Remove note");
      remove.type = "button";
      remove.dataset.removeCorrection = String(correction.id);
    }
  }

  function renderAccounts() {
    accountsContainer.replaceChildren();
    if (!matching.groups.length) {
      node(accountsContainer, "p", "No account entries were extracted from the fictional reports.");
      return;
    }
    const table = node(accountsContainer, "table", undefined, "report-table");
    const head = node(table, "thead");
    const headerRow = node(head, "tr");
    for (const label of ["Bureau entries", "Creditor", "Account type", "Status", "Balance", "Limit", "Match"]) {
      node(headerRow, "th", label);
    }
    const body = node(table, "tbody");
    for (const group of matching.groups) {
      const row = node(body, "tr");
      node(row, "td", group.accounts.map(account => account.bureau).join(", "));
      node(row, "td", accountName(group.accounts[0]));
      node(row, "td", group.accounts.map(account => `${account.bureau}: ${valueText(account.accountType)}`).join("; "));
      node(row, "td", group.accounts.map(account => `${account.bureau}: ${valueText(account.accountStatus)}`).join("; "));
      node(row, "td", group.accounts.map(account => `${account.bureau}: ${valueText(account.currentBalance)}`).join("; "));
      node(row, "td", group.accounts.map(account => `${account.bureau}: ${valueText(account.creditLimit)}`).join("; "));
      const matchCell = node(row, "td");
      node(matchCell, "span", group.status.replaceAll("_", " "), `match-${group.status}`);
      renderAccountDetails(group, matchCell);
    }
  }

  function renderCandidates() {
    candidateContainer.replaceChildren();
    const candidates = matching.pairs.filter(pair =>
      ["probable", "ambiguous"].includes(pair.status) &&
      !pair.confirmed && !declinedPairIds.has(pair.id)
    );
    if (!candidates.length) return;
    node(candidateContainer, "h4", "Possible account matches");
    node(candidateContainer, "p", "Name similarity alone never merges accounts. Confirm a probable or ambiguous match manually before comparing it as one account.");
    for (const pair of candidates) {
      const left = matching.accounts.find(account => account.id === pair.leftAccountId);
      const right = matching.accounts.find(account => account.id === pair.rightAccountId);
      const article = node(candidateContainer, "article", undefined, "report-candidate");
      node(article, "h5", `${pair.status === "probable" ? "Probable" : "Ambiguous"} match requires confirmation`);
      node(article, "p", `${left.bureau}: ${accountName(left)} (${valueText(left.maskedAccountIdentifier)})`);
      node(article, "p", `${right.bureau}: ${accountName(right)} (${valueText(right.maskedAccountIdentifier)})`);
      const confirm = node(article, "button", "Confirm these entries are the same account");
      confirm.type = "button";
      confirm.dataset.confirmPair = pair.id;
      const separate = node(article, "button", "Keep entries separate");
      separate.type = "button";
      separate.dataset.declinePair = pair.id;
    }
  }

  function renderFindingEvidence(finding, parent) {
    const detail = node(parent, "details", undefined, "report-evidence");
    node(detail, "summary", `View source evidence (${finding.evidence.length})`);
    const list = node(detail, "ul");
    for (const item of finding.evidence) {
      const entry = node(list, "li");
      node(entry, "p", `${item.bureau} report (${item.reportDate || "report date unavailable"}): ${valueText({
        state: item.state, value: item.value, note: null
      })}`);
      node(entry, "p", `Extraction confidence: ${item.confidence === null ? "unavailable" : `${Math.round(item.confidence * 100)}%`}`);
      renderSourceReference(entry, item.sourceReference);
    }
  }

  function renderFindings() {
    findingsContainer.replaceChildren();
    const selected = findings.filter(finding => {
      const review = reviewStatuses.get(finding.id) || "needs-review";
      if (filter.value === "needs-review") return review === "needs-review";
      if (filter.value === "reviewed") return review !== "needs-review";
      if (filter.value !== "all") return finding.rule === filter.value;
      return true;
    });
    if (!selected.length) {
      node(findingsContainer, "p", findings.length
        ? "No findings match this filter."
        : "No potential differences were detected in the fictional report fields provided.");
      return;
    }
    for (const finding of selected) {
      const article = node(findingsContainer, "article", undefined, "report-finding");
      node(article, "h4", `${finding.rule.replaceAll("-", " ")} · ${finding.uncertainty} uncertainty`);
      node(article, "p", "Potential finding for review; not a confirmed error or legal violation.", "report-potential-label");
      node(article, "p", finding.explanation);
      node(article, "h5", "Possible alternative explanations");
      const alternatives = node(article, "ul");
      finding.alternatives.forEach(text => node(alternatives, "li", text));
      node(article, "h5", "Recommended verification");
      const steps = node(article, "ul");
      finding.recommendedVerification.forEach(text => node(steps, "li", text));
      renderFindingEvidence(finding, article);
      const label = node(article, "label", "Finding review status");
      const select = node(label, "select");
      select.dataset.findingId = finding.id;
      for (const [value, text] of [
        ["needs-review", "Needs review"],
        ["reviewed", "Reviewed"],
        ["not-an-issue", "Not an issue"]
      ]) {
        const option = node(select, "option", text);
        option.value = value;
      }
      select.value = reviewStatuses.get(finding.id) || "needs-review";
      const investigate = node(article, "button", "Open investigation case", "report-investigate");
      investigate.type = "button";
      investigate.setAttribute("aria-label", `Open investigation case: ${finding.rule.replaceAll("-", " ")} (${finding.field})`);
      investigate.addEventListener("click", () => {
        try {
          const names = finding.matchGroupId.split("::")
            .map(id => matching.accounts.find(account => account.id === id))
            .filter(Boolean).map(accountName);
          const nickname = [...new Set(names)].join(" / ") || finding.rule.replaceAll("-", " ");
          const opened = globalThis.RebuildDisputeTracker.openFromFinding(finding,
            reviewStatuses.get(finding.id) || "needs-review", nickname);
          error.textContent = "";
          status.textContent = opened.created
            ? "Investigation opened with the original fictional evidence. Nothing has been sent."
            : "Opened the existing investigation. Its original evidence snapshot was preserved.";
        } catch (reason) {
          error.textContent = reason instanceof Error ? reason.message : "The investigation could not be opened.";
        }
      });
    }
  }

  function renderInquiries() {
    inquiriesContainer.replaceChildren();
    for (const report of reports) {
      const section = node(inquiriesContainer, "section", undefined, "report-inquiry-bureau");
      node(section, "h4", report.bureau);
      if (report.inquiriesState === "missing") {
        node(section, "p", "Inquiry information was not present in the structured source.");
      } else if (!report.inquiries.length) {
        node(section, "p", "No inquiry records were included in this fictional report.");
      }
      for (const inquiry of report.inquiries) {
        node(section, "p", `${valueText(inquiry.company)} — ${valueText(inquiry.date)} — ${valueText(inquiry.purpose)}`);
        renderSourceReference(section, inquiry.company.sourceReference);
      }
    }
  }

  function render() {
    matching = CreditReportIntelligence.matchAccounts(reports, confirmedPairIds);
    const dates = reports.map(report => report.reportDate.value).filter(Boolean).sort();
    findings = CreditReportIntelligence.detectDiscrepancies(reports, matching, dates.at(-1));
    dashboard.hidden = false;
    summary.hidden = false;
    renderSummary();
    renderAccounts();
    renderCandidates();
    renderFindings();
    renderInquiries();
  }

  loadButton.addEventListener("click", () => {
    error.textContent = "";
    try {
      reports = SyntheticCreditReports.loadReports();
      confirmedPairIds = [];
      declinedPairIds = new Set();
      reviewStatuses = new Map();
      corrections = [];
      nextCorrectionId = 1;
      render();
      status.textContent = "Fictional Equifax, Experian, and TransUnion reports loaded. All entries remain in page memory.";
    } catch (reason) {
      error.textContent = reason instanceof Error ? reason.message : "The fictional reports could not be loaded.";
    }
  });

  filter.addEventListener("change", renderFindings);
  findingsContainer.addEventListener("change", event => {
    const findingId = event.target.dataset.findingId;
    if (findingId) {
      reviewStatuses.set(findingId, event.target.value);
      status.textContent = "Finding review status updated for this page session.";
    }
  });
  candidateContainer.addEventListener("click", event => {
    const confirmId = event.target.dataset.confirmPair;
    const declineId = event.target.dataset.declinePair;
    if (confirmId) {
      confirmedPairIds = [...new Set([...confirmedPairIds, confirmId])];
      render();
      const pair = matching.pairs.find(item => item.id === confirmId);
      status.textContent = pair?.confirmed
        ? "Manual match confirmation recorded for this page session."
        : "This match cannot be grouped because it would include multiple entries from one bureau. The entries remain separate for review.";
    } else if (declineId) {
      declinedPairIds.add(declineId);
      renderCandidates();
      status.textContent = "The candidate accounts remain separate for this page session.";
    }
  });
  accountsContainer.addEventListener("submit", event => {
    if (!event.target.matches(".report-correction")) return;
    event.preventDefault();
    const form = event.target;
    const data = new FormData(form);
    const field = data.get("field");
    const value = String(data.get("value") || "").trim();
    const note = String(data.get("note") || "").trim();
    if (!correctionFields.includes(field) || !value || value.length > 200 || !note || note.length > 500) {
      error.textContent = "Enter a valid field, proposed value, and note.";
      return;
    }
    error.textContent = "";
    corrections.push({
      id: nextCorrectionId++,
      accountId: form.dataset.accountId,
      field,
      value,
      note
    });
    form.reset();
    renderAccounts();
    status.textContent = "Unverified correction note recorded in page memory; source evidence was not changed.";
  });
  accountsContainer.addEventListener("click", event => {
    const correctionId = event.target.dataset.removeCorrection;
    if (!correctionId) return;
    corrections = corrections.filter(item => item.id !== Number(correctionId));
    renderAccounts();
    status.textContent = "Manual correction note removed from page memory.";
  });
})();
