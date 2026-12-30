const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "../print-plan.js"), "utf8");

function setup(snapshot, results) {
  let click;
  let printed = false;
  const classes = new Set();
  const element = () => ({
    textContent: "", children: [],
    append(...children) { this.children.push(...children); },
    replaceChildren() { this.children = []; }
  });
  const printable = element();
  const status = element();
  const context = {
    document: {
      getElementById(id) {
        return { "print-plan": { addEventListener(type, cb) { click = cb; } },
          "printable-plan": printable, "print-status": status }[id];
      },
      querySelectorAll(selector) {
        return selector === "#dispute-entries .dispute-entry" ? [] : results.map(result => ({
          querySelector(query) {
            if (query !== "summary" && result.text === undefined) return null;
            return { textContent: query === "summary" ? result.title : result.text };
          }
        }));
      },
      createElement: element,
      body: { classList: { add(value) { classes.add(value); }, remove(value) { classes.delete(value); } } }
    },
    window: { addEventListener() {}, print() { printed = true; } },
    overall: { textContent: snapshot ? "50%" : "—" },
    totalBalanceOutput: { textContent: "$500" }, totalLimitOutput: { textContent: "$1,000" },
    paymentOutput: { textContent: "$200" }, explanation: { textContent: "Example result" }, target: 30
  };
  vm.runInNewContext(source, context);
  return { click: () => click(), printable, status, printed: () => printed, classes };
}

test("printing requires at least one current result", () => {
  const app = setup(false, []);
  app.click();
  assert.equal(app.printed(), false);
  assert.match(app.status.textContent, /before printing/);
});

test("printable plan includes snapshot and generated checklist, not empty results", () => {
  const app = setup(true, [
    { title: "Checklist", text: "Review due dates" },
    { title: "Empty tool", text: "" }
  ]);
  app.click();
  assert.equal(app.printed(), true);
  const sections = app.printable.children.slice(1);
  assert.deepEqual(sections.map(section => section.children[0].textContent), ["Card snapshot", "Checklist", "About this plan"]);
  assert.match(sections[0].children[1].textContent, /50%/);
  assert.match(sections[1].children[1].textContent, /Review due dates/);
  assert.equal(app.classes.has("printing-plan"), true);
});

test("a toolkit card without a result area does not stop printing", () => {
  const app = setup(true, [{ title: "Connected Card Reports" }, { title: "Timeline", text: "3 months" }]);
  app.click();
  assert.equal(app.printed(), true);
});
