const test = require("node:test");
const assert = require("node:assert/strict");
const { analyze } = require("../report-analysis.js");

test("manual report comparison explains inconsistent histories, balances, and limits", () => {
  const result = analyze({
    account: "Card A", itemType: "late",
    equifax: "Open", experian: "Open", transunion: "",
    equifaxBalance: "100.00", experianBalance: "200", transunionBalance: "",
    equifaxLimit: "1000", experianLimit: "1500", transunionLimit: "",
    equifaxHistory: "30 days late", experianHistory: "Current", transunionHistory: "",
    equifaxOpened: "", experianOpened: "", transunionOpened: "",
    equifaxDelinquency: "", experianDelinquency: "", transunionDelinquency: "",
    equifaxDate: "", experianDate: "", transunionDate: ""
  });
  assert.match(result.text, /Status: matches/);
  assert.match(result.text, /Balance: differs/);
  assert.match(result.text, /Credit limit: differs/);
  assert.match(result.text, /Payment history: differs/);
  assert.match(result.text, /does not establish an error/);
});

test("potential duplicate collections are flagged for review, not asserted as fact", () => {
  const previous = [{
    name: "Collector one", itemType: "collection",
    originalCreditor: "Original Bank", balances: ["400.00"]
  }];
  const result = analyze({
    account: "Collector two", itemType: "collection",
    originalCreditor: " original bank ", collector: "Collector Two",
    equifaxBalance: "400", experianBalance: "", transunionBalance: ""
  }, previous, new Date("2026-01-01T00:00:00Z"));
  assert.match(result.text, /Possible duplicate to review/);
  assert.match(result.text, /not proof/);
  assert.match(result.text, /different roles/);
});

test("old first-delinquency dates prompt a reporting-period review without a legal conclusion", () => {
  const result = analyze({
    account: "Collection", itemType: "collection",
    equifaxBalance: "500", experianBalance: "500",
    equifaxDelinquency: "2018-01-01", experianDelinquency: "2018-01-01"
  }, [], new Date("2026-01-01T00:00:00Z"));
  assert.match(result.text, /at least seven years old/);
  assert.match(result.text, /not a determination/);
});

test("a single bureau entry is tracked without claiming a comparison", () => {
  const result = analyze({ account: "Card", equifaxBalance: "100" });
  assert.equal(result.item.name, "Card");
  assert.match(result.text, /not a bureau comparison/);
  assert.doesNotMatch(result.text, /Balance: matches/);
});
