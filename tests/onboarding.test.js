const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

test("signing out clears preview forms and rendered account data", async () => {
  const source = fs.readFileSync(path.join(__dirname, "../onboarding.js"), "utf8")
    .replace(/^import .*;\n/gm, "");
  const elements = new Map();
  function element(id) {
    if (!elements.has(id)) {
      elements.set(id, {
        hidden: false,
        textContent: "",
        listeners: {},
        resetCount: 0,
        addEventListener(type, callback) { this.listeners[type] = callback; },
        reset() { this.resetCount++; },
        removeAttribute(name) { delete this[name]; },
        replaceChildren() { this.childrenCleared = true; }
      });
    }
    return elements.get(id);
  }
  const client = {
    auth: {
      getSession: async () => ({ data: { session: {} } }),
      getUser: async () => ({ data: { user: { id: "test-user", email_confirmed_at: "today" } } }),
      signOut: async () => ({}),
      mfa: {
        getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: "aal1" } }),
        listFactors: async () => ({ data: { totp: [] } })
      }
    }
  };
  vm.runInNewContext(source, {
    document: { getElementById: element },
    location: { protocol: "http:" },
    window: { sessionStorage: {} },
    fetch: async () => ({ ok: true, json: async () => ({ configured: true }) }),
    createClient: () => client
  });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(element("onboarding-signout").hidden, false);
  element("onboarding-mfa-secret").textContent = "setup secret";
  element("onboarding-mfa-qr").src = "data:image/svg+xml,test";
  element("onboarding-analysis").textContent = "account analysis";
  element("onboarding-progress").textContent = "saved progress";

  element("onboarding-signout").listeners.click();
  await new Promise(resolve => setImmediate(resolve));

  for (const id of ["onboarding-auth", "onboarding-disclosure", "onboarding-source", "onboarding-profile", "onboarding-mfa-form"]) {
    assert.equal(element(id).resetCount, 1, `${id} must be reset`);
  }
  assert.equal(element("onboarding-mfa-secret").textContent, "");
  assert.equal(element("onboarding-mfa-qr").src, undefined);
  assert.equal(element("onboarding-analysis").textContent, "");
  assert.equal(element("onboarding-progress").textContent, "");
  assert.equal(element("onboarding-actions").childrenCleared, true);
  assert.equal(element("onboarding-signout").hidden, true);
});
