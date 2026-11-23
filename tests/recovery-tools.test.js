const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function setup(cards) {
  const elements = new Map();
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
      getElementById: element,
      querySelectorAll: () => []
    },
    cardList,
    target: 30,
    readCards: () => cards,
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
    cardList
  };
}

test("timeline rounds a small remaining payment up to one month", () => {
  const app = setup([{ name: "Card", balance: 300.01, limit: 1000, utilization: 30.001 }]);
  assert.match(app.run("timeline-form", { monthly: "1000000000" }), /About 1 month/);
});

test("timeline reports an already reached target", () => {
  const app = setup([{ name: "Card", balance: 300, limit: 1000, utilization: 30 }]);
  assert.match(app.run("timeline-form", { monthly: "100" }), /already at or below 30%/);
});

test("bureau comparison distinguishes differences from unknown values", () => {
  const app = setup([]);
  const result = app.run("bureau-form", {
    account: "Card", equifax: "open", experian: "open", transunion: "",
    equifaxBalance: "100", experianBalance: "200", transunionBalance: "",
    equifaxDate: "", experianDate: "", transunionDate: ""
  });
  assert.match(result, /Status: match/);
  assert.match(result, /Balance: differ/);
  assert.match(result, /Unknown: TransUnion/);
  assert.match(result, /Last reported date: not enough information/);
});

test("optimizer allocates to higher utilization first and caps at balances", () => {
  const app = setup([
    { name: "Lower", balance: 100, limit: 1000, utilization: 10 },
    { name: "Higher", balance: 300, limit: 500, utilization: 60 }
  ]);
  const result = app.run("optimizer-form", { budget: "500" });
  assert.match(result, /Higher: \$300\.00/);
  assert.match(result, /Lower: \$100\.00/);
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
