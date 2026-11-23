const test = require("node:test");
const assert = require("node:assert/strict");
const { buildReports } = require("../plaid-reports");

test("daily and weekly reports include only posted credit transactions inside the UTC period", () => {
  const accounts = [
    { account_id: "card", type: "credit", name: "Card", mask: "1234", balances: { current: 400, limit: 1000, iso_currency_code: "USD" } },
    { account_id: "bank", type: "depository", name: "Bank", balances: { current: 200, limit: null } }
  ];
  const transaction = (account_id, date, amount, pending = false, iso_currency_code = "USD") =>
    ({ account_id, date, amount, pending, iso_currency_code });
  const result = buildReports(accounts, [
    transaction("card", "2026-11-23", 50),
    transaction("card", "2026-11-23", -20),
    transaction("card", "2026-11-17", 10),
    transaction("card", "2026-11-16", 200),
    transaction("card", "2026-11-24", 200),
    transaction("card", "2026-11-23", 100, true),
    transaction("bank", "2026-11-23", 100),
    transaction("card", "2026-11-23", 3, false, "CAD")
  ], "2026-11-23");
  assert.equal(result.weekStart, "2026-11-17");
  assert.deepEqual(result.summaries.USD, { daily: 30, weekly: 40, dailyCount: 2, weeklyCount: 3 });
  assert.deepEqual(result.summaries.CAD, { daily: 3, weekly: 3, dailyCount: 1, weeklyCount: 1 });
  assert.equal(result.cards.length, 1);
  assert.equal(result.cards[0].utilization, 40);
  assert.match(result.suggestions[0], /not a score guarantee/);
});

test("unknown limits and balances do not produce a utilization estimate", () => {
  const result = buildReports([
    { account_id: "a", type: "credit", name: "A", balances: { current: 50, limit: null } },
    { account_id: "b", type: "credit", name: "B", balances: { current: null, limit: 1000 } }
  ], [], "2026-01-01");
  assert.equal(result.cards[0].utilization, null);
  assert.equal(result.cards[1].utilization, null);
  assert.match(result.suggestions[0], /unavailable/);
});

test("weekly window crosses year boundaries correctly", () => {
  const result = buildReports([], [], "2026-01-02");
  assert.equal(result.weekStart, "2025-12-27");
});
