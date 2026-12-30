const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { estimatePaymentPlan } = require("../payment-planning.js");

function setup(cards) {
  const elements = new Map();
  const windowListeners = {};
  const goalLink = {
    hash: "#tool-profile",
    addEventListener(type, handler) { this[type] = handler; }
  };
  function element(id) {
    if (!elements.has(id)) {
      const listeners = {};
      const result = { textContent: "" };
      elements.set(id, {
        listeners,
        result,
        data: {},
        addEventListener(type, handler) { listeners[type] = handler; },
        querySelector() { return result; }
      });
    }
    return elements.get(id);
  }
  const cardList = element("card-list");
  const context = {
    document: {
      getElementById: id => id ? element(id) : null,
      querySelectorAll: selector => selector === ".goal-links a" ? [goalLink] : []
    },
    location: { hash: "" },
    history: { pushState() {} },
    window: { addEventListener(type, handler) { windowListeners[type] = handler; } },
    cardList,
    target: 30,
    readCards: () => cards.map(card => ({
      aprText: "0", minimumText: card.balance > 0 ? "0.01" : "0", ...card
    })),
    estimatePaymentPlan,
    money: value => value.toLocaleString("en-US", { style: "currency", currency: "USD" }),
    FormData: class {
      constructor(form) { this.data = form.data; }
      get(key) { return this.data[key] ?? null; }
      has(key) { return Object.hasOwn(this.data, key); }
    }
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../recovery-tools.js"), "utf8"), context);
  return {
    run(id, data) {
      const form = element(id);
      form.data = data;
      form.listeners.submit({ preventDefault() {} });
      return form.result.textContent;
    },
    element,
    cardList,
    goalLink,
    location: context.location,
    windowListeners
  };
}

test("timeline rounds a small remaining payment up to one month", () => {
  const app = setup([{ name: "Card", balance: 300.01, limit: 1000, utilization: 30.001 }]);
  assert.match(app.run("timeline-form", { monthly: "1000000000" }), /Estimated 1 month/);
});

test("timeline reports an already reached target", () => {
  const app = setup([{ name: "Card", balance: 300, limit: 1000, utilization: 30 }]);
  assert.match(app.run("timeline-form", { monthly: "100" }), /already at or below 30%/);
});

test("optimizer allocates to higher utilization first and caps at balances", () => {
  const app = setup([
    { name: "Lower", balance: 100, limit: 1000, utilization: 10 },
    { name: "Higher", balance: 300, limit: 500, utilization: 60 }
  ]);
  const result = app.run("optimizer-form", { budget: "500" });
  assert.match(result, /Higher: \$300\.00 payment/);
  assert.match(result, /Lower: \$100\.00 payment/);
  assert.match(result, /Unallocated: \$100\.00/);
});

test("planner changes clear dependent results", () => {
  const app = setup([{ name: "Card", balance: 500, limit: 1000, utilization: 50 }]);
  app.run("timeline-form", { monthly: "100" });
  app.run("optimizer-form", { budget: "100" });
  app.cardList.listeners.input();
  assert.equal(app.element("timeline-form").result.textContent, "");
  assert.equal(app.element("optimizer-form").result.textContent, "");
});

test("collection review rejects offers above the reported balance", () => {
  const app = setup([]);
  const result = app.run("collection-form", { balance: "100", offer: "101", verified: "no" });
  assert.match(result, /cannot exceed/);
});

test("goal links open and focus the suggested tool", () => {
  const app = setup([]);
  const tool = app.element("tool-profile");
  let focused = false;
  tool.querySelector = selector => {
    assert.equal(selector, "summary");
    return { focus() { focused = true; }, scrollIntoView() {} };
  };
  app.goalLink.click({ button: 0, preventDefault() {} });
  assert.equal(tool.open, true);
  assert.equal(focused, true);
});

test("direct tool links open their details", () => {
  const app = setup([]);
  const tool = app.element("tool-profile");
  tool.matches = selector => selector === "details.tool-card";
  app.location.hash = "#tool-profile";
  app.windowListeners.hashchange();
  assert.equal(tool.open, true);
});

test("extra income shows the time and interest difference", () => {
  const app = setup([{ name: "Card", balance: 1000, limit: 2000 }]);
  const result = app.run("income-form", { budget: "100", extra: "100" });
  assert.match(result, /Now: 10 months/);
  assert.match(result, /extra a month: 5 months/);
  assert.match(result, /5 months sooner/);
  assert.match(result, /not a promise of a job/);
});

test("extra income reports when minimums become affordable, or still are not", () => {
  const app = setup([{ name: "Card", balance: 1000, limit: 2000, minimumText: "100" }]);
  assert.match(app.run("income-form", { budget: "50", extra: "60" }), /would cover your minimums/);
  assert.match(app.run("income-form", { budget: "0", extra: "20" }), /Even with .* does not cover/);
  assert.match(app.run("income-form", { budget: "50", extra: "0" }), /greater than zero/);
});
