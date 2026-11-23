const test = require("node:test");
const assert = require("node:assert/strict");
const { createServer } = require("../plaid-server");

async function setup(t, options = {}) {
  const calls = [];
  const plaidFetch = async (url, request) => {
    const body = JSON.parse(request.body);
    calls.push({ url, body });
    const endpoint = new URL(url).pathname;
    if (options.failDisconnect && endpoint === "/item/remove") {
      return { ok: false, json: async () => ({ error_code: "INVALID_ACCESS_TOKEN" }) };
    }
    if (options.pending && endpoint === "/transactions/get") {
      return { ok: false, json: async () => ({ error_code: "PRODUCT_NOT_READY" }) };
    }
    const today = new Date().toISOString().slice(0, 10);
    const replies = {
      "/link/token/create": { link_token: "link-sandbox-test" },
      "/item/public_token/exchange": { access_token: "access-sandbox-test" },
      "/item/remove": { removed: true },
      "/accounts/get": { accounts: [{ account_id: "a", type: "credit", name: "Test", balances: { current: 500, limit: 1000, iso_currency_code: "USD" } }] },
      "/transactions/get": { total_transactions: 1, transactions: [{ account_id: "a", amount: 10, date: today, pending: false, iso_currency_code: "USD" }] }
    };
    assert.ok(Object.hasOwn(replies, endpoint), `Unexpected Plaid endpoint ${endpoint}`);
    return { ok: true, json: async () => replies[endpoint] };
  };
  const server = createServer({
    clientId: options.noCredentials ? "" : "test-id",
    secret: options.noCredentials ? "" : "test-secret",
    supabaseUrl: options.supabaseUrl || "",
    supabaseKey: options.supabaseKey || "",
    plaidFetch
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const status = await fetch(`${base}/api/status`, { headers: { "X-Rebuild-Client": "sandbox" } });
  const cookie = status.headers.get("set-cookie").split(";")[0];
  const call = (route, body, extraHeaders = {}) => fetch(`${base}${route}`, {
    method: "POST",
    headers: { "X-Rebuild-Client": "sandbox", "Content-Type": "application/json", Origin: base, Cookie: cookie, ...extraHeaders },
    body: JSON.stringify(body)
  });
  return { base, status: await status.json(), call, calls };
}

test("sandbox connection exchanges tokens on server and reports without exposing access token", async t => {
  const app = await setup(t);
  assert.deepEqual(app.status, { configured: true, connected: false });
  const link = await app.call("/api/link-token", {});
  assert.equal((await link.json()).linkToken, "link-sandbox-test");
  assert.equal((await app.call("/api/exchange", { publicToken: "public-sandbox-example" })).status, 200);
  const response = await app.call("/api/report", {});
  const text = await response.text();
  assert.equal(response.status, 200);
  assert.ok(!text.includes("access-sandbox-test"));
  const report = JSON.parse(text);
  assert.equal(report.cards[0].utilization, 50);
  assert.equal(report.summaries.USD.daily, 10);
  assert.ok(app.calls.every(call => call.url.startsWith("https://sandbox.plaid.com/")));
  const removed = await app.call("/api/disconnect", {});
  assert.equal((await removed.json()).connected, false);
  assert.equal((await app.call("/api/report", {})).status, 400);
});

test("cross-origin requests and non-sandbox public tokens are rejected", async t => {
  const app = await setup(t);
  const blocked = await app.call("/api/exchange", { publicToken: "public-sandbox-example" }, { Origin: "https://example.com" });
  assert.equal(blocked.status, 403);
  const token = await app.call("/api/exchange", { publicToken: "public-production-example" });
  assert.equal(token.status, 400);
  assert.equal(app.calls.length, 0);
});

test("disconnect failure keeps the connection for retry", async t => {
  const app = await setup(t, { failDisconnect: true });
  await app.call("/api/exchange", { publicToken: "public-sandbox-example" });
  assert.equal((await app.call("/api/disconnect", {})).status, 502);
  assert.equal((await app.call("/api/report", {})).status, 200);
});

test("missing credentials leave manual app usable but block Plaid calls", async t => {
  const app = await setup(t, { noCredentials: true });
  assert.equal(app.status.configured, false);
  assert.equal((await fetch(`${app.base}/`)).status, 200);
  assert.equal((await app.call("/api/link-token", {})).status, 503);
  assert.equal(app.calls.length, 0);
});

test("server does not expose repository files", async t => {
  const app = await setup(t);
  assert.equal((await fetch(`${app.base}/.git/config`)).status, 404);
  assert.equal((await fetch(`${app.base}/plaid-server.js`)).status, 404);
});

test("transactions still being prepared are reported without a false empty report", async t => {
  const app = await setup(t, { pending: true });
  await app.call("/api/exchange", { publicToken: "public-sandbox-example" });
  const response = await app.call("/api/report", {});
  assert.equal(response.status, 502);
  assert.match((await response.json()).error, /has not finished preparing transactions/);
});

test("onboarding config exposes only a valid public project key", async t => {
  const app = await setup(t, {
    supabaseUrl: "https://example.supabase.co",
    supabaseKey: "sb_publishable_test"
  });
  const response = await fetch(`${app.base}/api/onboarding-config`, { headers: { "X-Rebuild-Client": "sandbox" } });
  assert.deepEqual(await response.json(), {
    configured: true, url: "https://example.supabase.co", key: "sb_publishable_test"
  });
});

test("secret keys and non-Supabase URLs are not exposed as onboarding config", async t => {
  const app = await setup(t, { supabaseUrl: "https://example.supabase.co", supabaseKey: "sb_secret_test" });
  const response = await fetch(`${app.base}/api/onboarding-config`, { headers: { "X-Rebuild-Client": "sandbox" } });
  assert.deepEqual(await response.json(), { configured: false });
  const other = await setup(t, { supabaseUrl: "https://example.com", supabaseKey: "sb_publishable_test" });
  const otherResponse = await fetch(`${other.base}/api/onboarding-config`, { headers: { "X-Rebuild-Client": "sandbox" } });
  assert.deepEqual(await otherResponse.json(), { configured: false });
});
