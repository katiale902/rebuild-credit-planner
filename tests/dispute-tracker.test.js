const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const creditEngine = require("../credit-report.js");
const { loadReports } = require("../synthetic-credit-reports.js");

function setup() {
  const listeners = {};
  const output = { textContent: "" };
  function node(tagName) {
    return {
      tagName, children: [], attributes: {}, dataset: {},
      append(...items) { this.children.push(...items); },
      replaceChildren() { this.children = []; },
      setAttribute(key, value) { this.attributes[key] = value; },
      focus() { this.focused = true; },
      addEventListener(type, cb) { this[type] = cb; }
    };
  }
  const tracker = node(), save = node(), cancel = node(), printable = node(), tool = node();
  let prints = 0;
  const keys = ["account", "recipient", "sent", "due", "status", "outcome", "responseDate", "followUp", "evidence", "responseNotes", "report", "records", "correspondence"];
  const form = {
    elements: Object.fromEntries(keys.map(key => [key, { value: "", checked: false, focus() {} }])),
    addEventListener(type, cb) { listeners[type] = cb; },
    querySelector() { return output; },
    reset() { for (const item of Object.values(this.elements)) { item.value = ""; item.checked = false; } }
  };
  const nodes = { "dispute-form": form, "dispute-entries": tracker, "dispute-save": save, "dispute-cancel": cancel, "printable-plan": printable, "tool-disputes": tool };
  for (const id of ["load-demo-reports", "credit-report-status", "credit-report-error", "report-dashboard", "report-summary", "report-accounts", "report-match-candidates", "report-findings", "report-inquiries", "report-finding-filter"]) nodes[id] = node();
  nodes["report-finding-filter"].value = "all";
  const context = {
    CreditReportIntelligence: creditEngine,
    SyntheticCreditReports: { loadReports },
    document: { getElementById(id) { return nodes[id] || tracker.children.find(item => item.id === id); }, createElement: node, body: { classList: { add() {} } } },
    FormData: class {
      constructor(element) { this.fields = element.elements; }
      get(key) { const field = this.fields[key]; return field.checked ? "on" : field.value; }
    },
    Date,
    window: { print() { prints++; } }
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../dispute-tracker.js"), "utf8"), context);
  function set(values) {
    for (const [key, value] of Object.entries(values)) {
      if (typeof value === "boolean") form.elements[key].checked = value;
      else form.elements[key].value = value;
    }
  }
  const submit = () => listeners.submit({ preventDefault() {} });
  const cards = () => tracker.children.slice(1);
  const actions = card => card.children.at(-1).children;
  const contents = node => [node.textContent || "", ...node.children.map(contents)].join("\n");
  return { output, tracker, form, set, submit, cards, actions, contents, save, cancel, printable, tool, context, nodes, open: context.RebuildDisputeTracker.openFromFinding, prints: () => prints };
}
const sample = {
  account: "Collection A", recipient: "Bureau", sent: "2026-05-10",
  due: "2026-06-10", status: "Sent", outcome: "pending", evidence: "Fictional report"
};

test("tracker rejects a due date before the sent date", () => {
  const app = setup();
  app.set({ ...sample, due: "2026-05-09" });
  app.submit();
  assert.match(app.output.textContent, /before the date sent/);
  assert.equal(app.cards().length, 0);
});

test("tracker logs outcomes and user-entered deadlines in memory", () => {
  const app = setup();
  const today = new Date();
  const due = new Date(today);
  due.setDate(due.getDate() - 1);
  const sent = new Date(today);
  sent.setDate(sent.getDate() - 10);
  const iso = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  app.set({ ...sample, sent: iso(sent), due: iso(due), status: "Response received", outcome: "verified" });
  app.submit();
  assert.match(app.output.textContent, /not saved/);
  const entry = app.cards()[0];
  assert.match(app.contents(entry), /Collection A — Bureau/);
  assert.match(app.contents(entry), /passed 1 day ago/);
  assert.match(app.contents(entry), /cannot determine whether an investigation was adequate/);
  app.actions(entry)[2].click();
  assert.equal(app.cards().length, 0);
});

test("editing retains a stable case and separate history, response and follow-up", () => {
  const app = setup();
  app.set(sample);
  app.submit();
  app.set({ ...sample, account: "Collection B" });
  app.submit();
  const original = app.cards()[1];
  const label = original.attributes["aria-label"];
  app.actions(original)[0].click();
  assert.equal(app.form.elements.account.value, "Collection A");
  assert.equal(app.save.textContent, "Save case changes");
  app.set({ status: "Response received", outcome: "verified", responseDate: "2026-06-03", followUp: "2026-06-15", responseNotes: "Fictional response review", report: true });
  app.submit();
  assert.equal(app.cards().length, 2);
  const updated = app.cards()[1];
  assert.equal(updated.attributes["aria-label"], label);
  const content = app.contents(updated);
  assert.match(content, /Case added — Sent; outcome: pending/);
  assert.match(content, /Case updated — Response received; outcome: verified/);
  assert.match(content, /Response received date: 2026-06-03/);
  assert.match(content, /Follow-up date: 2026-06-15/);
  assert.match(content, /1 of 3 marked/);
  assert.match(content, /Still to check — Supporting records found/);
  assert.match(content, /Fictional response review/);
  assert.doesNotMatch(app.contents(app.cards()[0]), /Case updated/);
});

test("invalid calendar dates and response chronology do not change a case", () => {
  const app = setup();
  for (const values of [{ sent: "2026-02-30" }, { responseDate: "2026-05-09" }, { responseDate: "2026-06-03", followUp: "2026-06-02" }]) {
    app.set({ ...sample, responseDate: "", followUp: "", ...values });
    app.submit();
    assert.equal(app.cards().length, 0);
    assert.match(app.output.textContent, /date/i);
  }
});

test("cancel preserves the original record and no-op edits do not invent history", () => {
  const app = setup();
  app.set(sample);
  app.submit();
  app.actions(app.cards()[0])[0].click();
  app.set({ account: "Discard this" });
  app.cancel.click();
  assert.doesNotMatch(app.contents(app.cards()[0]), /Discard this/);
  app.actions(app.cards()[0])[0].click();
  app.submit();
  assert.match(app.output.textContent, /No changes/);
  assert.doesNotMatch(app.contents(app.cards()[0]), /Case updated/);
});

test("print summary contains only selected case and explicit preview limits", () => {
  const app = setup();
  app.set(sample);
  app.submit();
  app.set({ ...sample, account: "Other case" });
  app.submit();
  app.actions(app.cards()[1])[1].click();
  const content = app.contents(app.printable);
  assert.match(content, /Collection A/);
  assert.doesNotMatch(content, /Other case/);
  assert.match(content, /Still to check/);
  assert.match(content, /Session history/);
  assert.match(content, /REBUILD has not sent anything/);
  assert.equal(app.prints(), 1);
});

test("removing a case while editing clears its draft", () => {
  const app = setup();
  app.set(sample);
  app.submit();
  app.actions(app.cards()[0])[0].click();
  app.actions(app.cards()[0])[2].click();
  assert.equal(app.cards().length, 0);
  assert.equal(app.form.elements.account.value, "");
  assert.equal(app.save.textContent, "Add tracker entry");
});


test("opening a different case does not silently discard an active edit", () => {
  const app = setup();
  app.set(sample);
  app.submit();
  app.set({ ...sample, account: "Collection B" });
  app.submit();
  app.actions(app.cards()[1])[0].click();
  app.set({ evidence: "Unsaved notes" });
  app.actions(app.cards()[0])[0].click();
  assert.match(app.output.textContent, /Save or cancel/);
  assert.equal(app.form.elements.account.value, "Collection A");
  assert.equal(app.form.elements.evidence.value, "Unsaved notes");
  app.cancel.click();
  assert.doesNotMatch(app.contents(app.cards()[1]), /Unsaved notes/);
});

test("a response date cannot imply an unrecorded outcome", () => {
  const app = setup();
  app.set({ ...sample, responseDate: "2026-06-03" });
  app.submit();
  assert.equal(app.cards().length, 0);
  assert.match(app.output.textContent, /Choose the recorded outcome/);
});

function demoFinding(rule = "potential-duplicate-collection") {
  const reports = loadReports();
  return creditEngine.detectDiscrepancies(reports, creditEngine.matchAccounts(reports))
    .find(finding => finding.rule === rule);
}

test("a real synthetic engine finding opens a pre-dispute investigation with provenance", () => {
  const app = setup();
  const finding = demoFinding();
  const original = app.open(finding, "needs-review", "Fictional collection");
  assert.equal(original.created, true);
  const card = app.cards()[0], content = app.contents(card);
  assert.equal(app.tool.open, true);
  assert.equal(card.focused, true);
  assert.match(content, /Status: Investigating/);
  assert.match(content, /Recipient: not entered. Sent: not entered/);
  assert.match(content, /No correspondence recorded as sent/);
  assert.match(content, /0 of 3 marked/);
  assert.match(content, /not a confirmed error or legal violation/);
  for (const entry of finding.evidence) {
    assert.ok(content.includes(entry.sourceReference.documentId));
    assert.ok(content.includes(entry.sourceReference.fieldPath));
    assert.ok(content.includes(entry.reportDate));
  }
  assert.ok(content.includes(finding.explanation));
  assert.ok(content.includes(finding.uncertainty));
  assert.ok(content.includes(finding.recommendedVerification[0]));
});

test("same finding reopens existing case without changing snapshot or draft", () => {
  const app = setup();
  const finding = demoFinding();
  const originalText = finding.explanation;
  const result = app.open(finding, "needs-review", "Collection A");
  app.actions(app.cards()[0])[0].click();
  app.set({ evidence: "Unsaved synthetic note" });
  finding.explanation = "Modified explanation";
  finding.evidence[0].sourceReference.documentId = "changed-document";
  const reopened = app.open(finding, "reviewed", "Other name");
  assert.equal(reopened.created, false);
  assert.equal(reopened.id, result.id);
  assert.equal(app.cards().length, 1);
  assert.equal(app.form.elements.evidence.value, "Unsaved synthetic note");
  let content = app.contents(app.cards()[0]);
  assert.ok(content.includes(originalText));
  assert.doesNotMatch(content, /Modified explanation|changed-document|Other name/);
  assert.match(content, /Finding review status when opened: needs-review/);
  // Save user notes without changing the source finding or inventing a sent date.
  app.submit();
  content = app.contents(app.cards()[0]);
  assert.match(content, /Unsaved synthetic note/);
  assert.match(content, /Status: Investigating/);
  assert.ok(content.includes(originalText));
});

test("different source findings stay distinct and selected summary preserves evidence", () => {
  const app = setup();
  const first = demoFinding(), second = demoFinding("inconsistent-balance");
  app.open(first, "needs-review", "Duplicate example");
  app.open(second, "reviewed", "Balance example");
  assert.equal(app.cards().length, 2);
  app.actions(app.cards()[1])[1].click();
  const printed = app.contents(app.printable);
  assert.match(printed, /Duplicate example/);
  assert.doesNotMatch(printed, /Balance example/);
  assert.ok(printed.includes(first.id));
  assert.ok(printed.includes(first.evidence[0].sourceReference.fieldPath));
  assert.match(printed, /not a confirmed error or legal violation/);
});

test("an investigating case cannot be marked sent without a contact and date", () => {
  const app = setup();
  app.open(demoFinding(), "needs-review", "Collection A");
  app.actions(app.cards()[0])[0].click();
  app.set({ status: "Sent" });
  app.submit();
  assert.match(app.output.textContent, /date sent and recipient/);
  assert.match(app.contents(app.cards()[0]), /Status: Investigating/);
  app.set({ recipient: "Sample Bureau", sent: "2026-05-10" });
  app.submit();
  assert.match(app.contents(app.cards()[0]), /Status: Sent/);
  assert.match(app.contents(app.cards()[0]), /Original source evidence/);
});

test("unsupported findings cannot create a case", () => {
  const app = setup();
  const finding = demoFinding();
  assert.throws(() => app.open({ ...finding, confirmedViolation: true }, "reviewed", "Unknown"), /Only a potential/);
  assert.equal(app.cards().length, 0);
});

test("report-review button routes the actual finding and review status to tracker", () => {
  const app = setup();
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../credit-report-ui.js"), "utf8"), app.context);
  app.nodes["load-demo-reports"].click();
  assert.equal(app.nodes["credit-report-error"].textContent, "");
  const container = app.nodes["report-findings"];
  const findingCard = container.children.find(card => app.contents(card).includes("potential duplicate collection"));
  assert.ok(findingCard);
  const select = findingCard.children.find(child => child.tagName === "label").children[0];
  select.value = "reviewed";
  container.change({ target: select });
  const button = findingCard.children.find(child => child.textContent === "Open investigation case");
  assert.equal(button.type, "button");
  button.click();
  assert.equal(app.cards().length, 1);
  assert.match(app.contents(app.cards()[0]), /Finding review status when opened: reviewed/);
  assert.match(app.nodes["credit-report-status"].textContent, /Investigation opened/);
  button.click();
  assert.equal(app.cards().length, 1);
  assert.match(app.nodes["credit-report-status"].textContent, /existing investigation/);
});

test("missing report values remain unknown in both the case and print summary", () => {
  const app = setup();
  const finding = demoFinding("missing-or-contradictory-information");
  const missing = finding.evidence.find(item => item.state === "missing");
  assert.ok(missing);
  app.open(finding, "needs-review", "Missing value");
  let content = app.contents(app.cards()[0]);
  assert.match(content, /state: missing; value: Not reported; extraction confidence: unavailable/);
  assert.ok(content.includes(missing.sourceReference.fieldPath));
  app.actions(app.cards()[0])[1].click();
  content = app.contents(app.printable);
  assert.match(content, /value: Not reported/);
});

test("removing a linked case removes its snapshot and allows a new investigation", () => {
  const app = setup();
  const finding = demoFinding();
  const original = app.open(finding, "needs-review", "Collection A");
  app.actions(app.cards()[0])[2].click();
  assert.equal(app.cards().length, 0);
  const reopened = app.open(finding, "reviewed", "Collection A");
  assert.equal(reopened.created, true);
  assert.notEqual(reopened.id, original.id);
  assert.match(app.contents(app.cards()[0]), /Finding review status when opened: reviewed/);
});
