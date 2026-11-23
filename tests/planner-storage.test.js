const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "../planner-storage.js"), "utf8");

function setup(initial, broken = false) {
  let saved = initial ?? null;
  const listeners = {};
  const checkbox = { checked: false, addEventListener(type, cb) { listeners.toggle = cb; } };
  const status = { textContent: "" };
  const deleteButton = { addEventListener(type, cb) { listeners.delete = cb; } };
  const addButton = { addEventListener() {} };
  const fields = ["name", "balance", "limit", "apr", "minimum"];
  const makeCard = data => {
    const controls = Object.fromEntries(fields.map(field => [field, {
      value: data[field] || "",
      dispatchEvent() {}
    }]));
    return { querySelector(selector) { return controls[selector.slice(1)]; } };
  };
  const cards = [makeCard({ name: "Example", balance: "500", limit: "1000", apr: "12", minimum: "10" })];
  const cardList = {
    querySelectorAll: () => cards,
    addEventListener(type, cb) { listeners[type] = cb; },
    replaceChildren() { cards.length = 0; },
    get lastElementChild() { return cards.at(-1); }
  };
  const localStorage = {
    getItem() { if (broken) throw Error("blocked"); return saved; },
    setItem(key, value) { if (broken) throw Error("blocked"); saved = value; },
    removeItem() { if (broken) throw Error("blocked"); saved = null; }
  };
  const context = {
    document: {
      getElementById(id) { return { "save-plan": checkbox, "save-status": status, "delete-plan": deleteButton, "add-card": addButton }[id]; },
      querySelector() { return { click() {} }; },
      querySelectorAll() { return []; }
    },
    localStorage, cardList, target: 30,
    addCard() { cards.push(makeCard({})); },
    Event: class {}
  };
  vm.runInNewContext(source, context);
  return { checkbox, status, listeners, cards, getSaved: () => saved };
}

test("saving requires opt-in and deletion leaves current entries intact", () => {
  const app = setup();
  app.listeners.input();
  assert.equal(app.getSaved(), null);
  app.checkbox.checked = true;
  app.listeners.toggle();
  const saved = JSON.parse(app.getSaved());
  assert.equal(saved.cards[0].balance, "500");
  assert.deepEqual(Object.keys(saved).sort(), ["cards", "target"]);
  app.listeners.delete();
  assert.equal(app.getSaved(), null);
  assert.equal(app.checkbox.checked, false);
  assert.equal(app.cards[0].querySelector(".balance").value, "500");
});

test("saved card plan is restored without restoring toolkit entries", () => {
  const stored = JSON.stringify({ cards: [{ name: "Saved", balance: "200", limit: "500", apr: "0", minimum: "20" }], target: 10 });
  const app = setup(stored);
  assert.equal(app.checkbox.checked, true);
  assert.equal(app.cards[0].querySelector(".name").value, "Saved");
  assert.equal(app.cards[0].querySelector(".apr").value, "0");
  assert.match(app.status.textContent, /restored/);
});

test("storage errors are surfaced and do not claim the plan is saved", () => {
  const app = setup(null, true);
  assert.match(app.status.textContent, /unavailable/);
  app.checkbox.checked = true;
  app.listeners.toggle();
  assert.equal(app.checkbox.checked, false);
  assert.match(app.status.textContent, /Could not save/);
});

test("invalid stored data is not silently restored", () => {
  const app = setup("{invalid");
  assert.equal(app.checkbox.checked, false);
  assert.match(app.status.textContent, /could not be read/);
});
