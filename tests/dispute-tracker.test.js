const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function setup() {
  const listeners = {};
  const output = { textContent: "" };
  const tracker = { children: [], replaceChildren() { this.children = []; }, append(...items) { this.children.push(...items); } };
  const form = {
    data: {},
    addEventListener(type, cb) { listeners[type] = cb; },
    querySelector() { return output; }
  };
  const context = {
    document: {
      getElementById(id) { return id === "dispute-form" ? form : tracker; },
      createElement() {
        return {
          children: [], attributes: {},
          append(...items) { this.children.push(...items); },
          setAttribute(key, value) { this.attributes[key] = value; },
          addEventListener(type, cb) { this[type] = cb; }
        };
      }
    },
    FormData: class {
      constructor(element) { this.data = element.data; }
      get(key) { return this.data[key] || ""; }
    },
    Date
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../dispute-tracker.js"), "utf8"), context);
  return { listeners, output, tracker, form };
}

test("tracker rejects a due date before the sent date", () => {
  const app = setup();
  app.form.data = { sent: "2026-05-10", due: "2026-05-09" };
  app.listeners.submit({ preventDefault() {} });
  assert.match(app.output.textContent, /before the date sent/);
  assert.equal(app.tracker.children.length, 0);
});

test("tracker logs outcomes and user-entered deadlines in memory", () => {
  const app = setup();
  const today = new Date();
  const due = new Date(today);
  due.setDate(due.getDate() - 1);
  const sent = new Date(today);
  sent.setDate(sent.getDate() - 10);
  const iso = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  app.form.data = {
    account: "Collection A", recipient: "Bureau", sent: iso(sent), due: iso(due),
    status: "Response received", outcome: "verified", evidence: "May report"
  };
  app.listeners.submit({ preventDefault() {} });
  assert.match(app.output.textContent, /not saved/);
  const entry = app.tracker.children[1];
  assert.match(entry.children[0].textContent, /Collection A — Bureau/);
  assert.match(entry.children[2].textContent, /passed 1 day ago/);
  assert.match(entry.children[2].textContent, /cannot determine whether an investigation was adequate/);
  entry.children[4].click();
  assert.equal(app.tracker.children.length, 0);
});
