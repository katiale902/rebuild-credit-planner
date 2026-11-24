const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function setup() {
  const positions = [0, 1000, 2000, 3000, 5000];
  const ids = ["planner", "credit-reports", "insights", "recovery-tools", "education"];
  const sections = Object.fromEntries(ids.map((id, index) => [
    id, { getBoundingClientRect: () => ({ top: positions[index] }) }
  ]));
  const links = ids.map(id => ({
    hash: `#${id}`,
    attributes: {},
    setAttribute(name, value) { this.attributes[name] = value; },
    removeAttribute(name) { delete this.attributes[name]; }
  }));
  const listeners = {};
  const window = {
    innerHeight: 800, scrollY: 0,
    addEventListener(type, callback) { listeners[type] = callback; },
    requestAnimationFrame(callback) { callback(); }
  };
  const document = {
    documentElement: { scrollHeight: 6000 },
    querySelectorAll: () => links,
    getElementById: id => sections[id]
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../navigation.js"), "utf8"), { document, window });
  return { positions, links, window, listeners };
}

test("navigation marks the section visible during scrolling", () => {
  const app = setup();
  assert.equal(app.links[0].attributes["aria-current"], "location");
  app.positions.splice(0, 5, -2100, -1600, -1100, 0, 2900);
  app.window.scrollY = 2100;
  app.listeners.scroll();
  assert.equal(app.links[3].attributes["aria-current"], "location");
  assert.equal(app.links[0].attributes["aria-current"], undefined);
  assert.equal(app.links.filter(link => link.attributes["aria-current"]).length, 1);
});

test("final section is selected at the bottom even if it cannot reach the top", () => {
  const app = setup();
  app.positions.splice(0, 5, -5200, -4200, -3200, -2200, 600);
  app.window.scrollY = 5200;
  app.listeners.scroll();
  assert.equal(app.links[4].attributes["aria-current"], "location");
});
