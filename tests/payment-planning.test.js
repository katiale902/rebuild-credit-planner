const test = require("node:test");
const assert = require("node:assert/strict");
const { estimatePaymentPlan, comparePayoffOrders } = require("../payment-planning.js");

test("interest is charged before payments and minimums are paid first", () => {
  const result = estimatePaymentPlan([
    { name: "High", balance: 800, limit: 1000, apr: 12, minimum: 25 },
    { name: "Low", balance: 200, limit: 1000, apr: 0, minimum: 40 }
  ], 100, 30, 1);
  assert.equal(result.firstMonth.interest, 8);
  assert.deepEqual(result.firstMonth.cards, [
    { name: "High", payment: 60, balance: 748 },
    { name: "Low", payment: 40, balance: 160 }
  ]);
});

test("insufficient budget is reported rather than skipping a minimum", () => {
  const result = estimatePaymentPlan([
    { name: "A", balance: 500, limit: 1000, apr: 0, minimum: 75 },
    { name: "B", balance: 100, limit: 1000, apr: 0, minimum: 30 }
  ], 100, 30);
  assert.equal(result.status, "minimums");
  assert.equal(result.minimumTotal, 105);
});

test("timeline includes interest and reaches the target at month end", () => {
  const result = estimatePaymentPlan([
    { name: "A", balance: 500, limit: 1000, apr: 12, minimum: 10 }
  ], 100, 30);
  assert.equal(result.status, "reached");
  assert.equal(result.months, 3);
  assert.equal(result.totalInterest, 12.14);
});

test("non-amortizing budgets do not promise a target date", () => {
  const result = estimatePaymentPlan([
    { name: "A", balance: 500, limit: 1000, apr: 24, minimum: 10 }
  ], 10, 30, 24);
  assert.equal(result.status, "horizon");
});

test("zero balances do not require a payment and unused money is shown", () => {
  const result = estimatePaymentPlan([
    { name: "A", balance: 0, limit: 1000, apr: 0, minimum: 0 }
  ], 100, 30);
  assert.equal(result.months, 0);
  assert.equal(result.firstMonth.unused, 100);
});

test("payoff orders send extra money to different cards and total differently", () => {
  // Hand-checked: $100 a month, minimums $10 each, so $80 extra goes to one card.
  const cards = [
    { name: "Costly", balance: 200, limit: 1000, apr: 24, minimum: 10 },
    { name: "Small", balance: 100, limit: 200, apr: 0, minimum: 10 }
  ];
  const byOrder = Object.fromEntries(comparePayoffOrders(cards, 100).map(plan => [plan.order, plan]));
  assert.deepEqual(byOrder.apr.firstMonth.cards.map(card => card.payment), [90, 10]);
  assert.deepEqual(byOrder.balance.firstMonth.cards.map(card => card.payment), [10, 90]);
  assert.deepEqual(byOrder.utilization.firstMonth.cards.map(card => card.payment), [10, 90]);
  // APR first: 4.00 + 2.28 + 0.53; balance first: 4.00 + 3.88 + 2.16 + 0.20.
  assert.equal(byOrder.apr.totalInterest, 6.81);
  assert.equal(byOrder.balance.totalInterest, 10.24);
  assert.ok(Object.values(byOrder).every(plan => plan.status === "reached"));
});

test("the default order is unchanged by the comparison tool", () => {
  const cards = [{ name: "A", balance: 500, limit: 1000, apr: 12, minimum: 10 }];
  assert.deepEqual(estimatePaymentPlan(cards, 100, 30), estimatePaymentPlan(cards, 100, 30, 1200, "utilization"));
});
