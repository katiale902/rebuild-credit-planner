const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function setup() {
  const listeners = {};
  const output = { textContent: "" };
  function node() {
    return {
      children: [], attributes: {},
      append(...items) { this.children.push(...items); },
      replaceChildren() { this.children = []; },
      setAttribute(key, value) { this.attributes[key] = value; },
      addEventListener(type, cb) { this[type] = cb; }
    };
  }
  const tracker = node(), save = node(), cancel = node(), printable = node();
  let prints = 0;
  const keys = ["account", "recipient", "sent", "due", "status", "outcome", "responseDate", "followUp", "evidence", "responseNotes", "report", "records", "correspondence"];
  const form = {
    elements: Object.fromEntries(keys.map(key => [key, { value: "", checked: false, focus() {} }])),
    addEventListener(type, cb) { listeners[type] = cb; },
    querySelector() { return output; },
    reset() { for (const item of Object.values(this.elements)) { item.value = ""; item.checked = false; } }
  };
  const nodes = { "dispute-form": form, "dispute-entries": tracker, "dispute-save": save, "dispute-cancel": cancel, "printable-plan": printable };
  const context = {
    document: { getElementById(id) { return nodes[id]; }, createElement: node, body: { classList: { add() {} } } },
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
  return { output, tracker, form, set, submit, cards, actions, contents, save, cancel, printable, prints: () => prints };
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
  assert.match(content, /nothing has been sent/);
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
