const test = require("node:test");
const assert = require("node:assert/strict");
const engine = require("../credit-report.js");
const { loadReports } = require("../synthetic-credit-reports.js");
const { openCase, assess, letter, packet, timeline } = require("../case-file.js");

const open = () => openCase(loadReports(), engine);

test("the case opens from the engine's finding and keeps source references", () => {
  const file = open();
  assert.equal(file.bureau, "Equifax");
  assert.deepEqual(file.entries.map(entry => entry.collector), ["Maple Recovery Services", "New Leaf Collections"]);
  assert.deepEqual(file.entries.map(entry => entry.bureaus.length), [3, 1]);
  const results = Object.fromEntries(file.facts.map(fact => [fact.label, fact.result]));
  assert.equal(results.Balance, "same");
  assert.equal(results["First missed payment"], "different");
  assert.ok(file.facts.every(fact => fact.sources.every(source => source.documentId && source.fieldPath)));
});

test("reports without a possible duplicate do not open a case", () => {
  const reports = loadReports();
  reports[0].accounts.pop();
  assert.equal(openCase(reports, engine), null);
});

test("matching entries alone are never ready to dispute", () => {
  const result = assess(open(), {});
  assert.equal(result.status, "proof");
  assert.equal(result.gaps.length, 3);
  assert.equal(assess(open(), { accounts: "one" }).status, "proof");
  assert.equal(assess(open(), { delinquency: "first" }).status, "proof");
  assert.equal(assess(open(), { accounts: "nonsense", collector: "one" }).status, "proof");
});

test("records of one debt make the case ready and flag the date that differs", () => {
  const file = open();
  const result = assess(file, { accounts: "one", collector: "one", delinquency: "first" });
  assert.equal(result.status, "ready");
  assert.equal(result.wrongDate.collector, "New Leaf Collections");
  assert.match(letter(file, result), /shows February 1, 2020\. My records show February 1, 2018/);
  assert.equal(assess(file, { accounts: "one", collector: "one", delinquency: "second" }).wrongDate.collector, "Maple Recovery Services");
});

test("an unknown date is not claimed in the letter", () => {
  const file = open();
  const result = assess(file, { accounts: "one", collector: "one" });
  assert.equal(result.status, "ready");
  assert.equal(result.wrongDate, null);
  assert.doesNotMatch(letter(file, result), /first missed payment/i);
});

test("records of two debts advise against disputing and produce no letter", () => {
  const file = open();
  const result = assess(file, { accounts: "two", collector: "each", delinquency: "each" });
  assert.equal(result.status, "accurate");
  assert.equal(letter(file, result), "");
  assert.ok(!packet(file, result).some(section => section.title === "Draft letter"));
});

test("every contradictory set of answers needs proof", () => {
  const file = open();
  for (const answers of [
    { accounts: "one", collector: "each" },
    { accounts: "two", collector: "one" },
    { accounts: "one", collector: "one", delinquency: "each" },
    { accounts: "two", collector: "each", delinquency: "first" }
  ]) {
    const result = assess(file, answers);
    assert.equal(result.status, "proof");
    assert.match(result.reason, /both ways/);
  }
});

test("the timeline sorts report dates and added steps together", () => {
  const events = timeline(open(), [{ id: 1, date: "2025-02-15", text: "Asked for records", source: "Added by you" }]);
  const dates = events.map(event => event.date);
  assert.deepEqual(dates, [...dates].sort());
  assert.equal(events.find(event => event.id).date, "2025-02-15");
});

test("the packet makes no legal claim or promise", () => {
  const file = open();
  for (const answers of [{}, { accounts: "one", collector: "one", delinquency: "first" }, { accounts: "two", collector: "each" }]) {
    const text = packet(file, assess(file, answers)).map(section => section.text).join("\n");
    assert.doesNotMatch(text, /violat|illegal|must be removed|guarantee|will be deleted/i);
    assert.match(text, /not legal advice/);
  }
});
