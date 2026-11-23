"use strict";

const http = require("node:http");
const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");
const { buildReports } = require("./plaid-reports");

const PLAID_SANDBOX = "https://sandbox.plaid.com";
const SESSION_TTL = 8 * 60 * 60 * 1000;
const MAX_BODY = 8192;
const STATIC = new Map([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ["/index.html", ["index.html", "text/html; charset=utf-8"]],
  ...["style.css", "script.js", "payment-planning.js", "report-analysis.js",
    "recovery-tools.js", "report-review.js", "dispute-tracker.js",
    "planner-storage.js", "print-plan.js", "plaid-client.js", "navigation.js",
    "onboarding.bundle.js"]
    .map(name => [`/${name}`, [name, name.endsWith(".css") ? "text/css; charset=utf-8" : "text/javascript; charset=utf-8"]])
]);

function publicSupabaseConfig(url, key) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" || !/^[a-z0-9-]+\.supabase\.co$/.test(parsed.hostname) ||
        parsed.port || parsed.pathname !== "/" || parsed.search || parsed.hash) return null;
    if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) {
      const parts = key.split(".");
      if (parts.length !== 3 || JSON.parse(Buffer.from(parts[1], "base64url").toString()).role !== "anon") return null;
    }
    return { url: parsed.origin, key };
  } catch {
    return null;
  }
}

function createServer({ clientId = "", secret = "", supabaseUrl = "", supabaseKey = "", plaidFetch = fetch } = {}) {
  const sessions = new Map();
  const configured = Boolean(clientId && secret);
  const supabaseConfig = publicSupabaseConfig(supabaseUrl, supabaseKey);

  async function plaid(endpoint, payload) {
    let response;
    try {
      response = await plaidFetch(`${PLAID_SANDBOX}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Plaid-Version": "2020-09-14" },
        body: JSON.stringify({ client_id: clientId, secret, ...payload }),
        signal: AbortSignal.timeout(20000)
      });
    } catch {
      throw new Error("Could not reach Plaid Sandbox. Check your connection and try again.");
    }
    let body;
    try {
      body = await response.json();
    } catch {
      throw new Error("Plaid Sandbox returned an unreadable response.");
    }
    if (!response.ok) {
      if (body.error_code === "PRODUCT_NOT_READY") {
        throw new Error("Plaid has not finished preparing transactions. Try refreshing the report later.");
      }
      if (body.error_code === "ITEM_LOGIN_REQUIRED") {
        throw new Error("This sandbox connection needs attention. Disconnect it and connect again.");
      }
      throw new Error(`Plaid Sandbox request failed${/^[A-Z_]+$/.test(body.error_code || "") ? ` (${body.error_code})` : ""}.`);
    }
    return body;
  }

  function json(res, status, value) {
    res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
    res.end(JSON.stringify(value));
  }

  async function readBody(req) {
    let size = 0;
    const parts = [];
    for await (const part of req) {
      size += part.length;
      if (size > MAX_BODY) throw new Error("Request is too large.");
      parts.push(part);
    }
    try {
      return JSON.parse(Buffer.concat(parts).toString("utf8") || "{}");
    } catch {
      throw new Error("Invalid request body.");
    }
  }

  async function handler(req, res) {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Frame-Options", "DENY");
    const port = server.address().port;
    if (![`127.0.0.1:${port}`, `localhost:${port}`].includes(req.headers.host)) {
      return json(res, 403, { error: "Invalid host." });
    }
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (!url.pathname.startsWith("/api/")) {
      const file = STATIC.get(url.pathname);
      if (req.method !== "GET" || !file) return json(res, 404, { error: "Not found." });
      try {
        const content = await fs.readFile(path.join(__dirname, file[0]));
        res.writeHead(200, {
          "Content-Type": file[1],
          "Cache-Control": "no-store",
          "Content-Security-Policy": "default-src 'self'; script-src 'self' https://cdn.plaid.com; style-src 'self' 'unsafe-inline'; frame-src https://*.plaid.com; connect-src 'self' https://*.plaid.com https://*.supabase.co; img-src 'self' data: https://*.plaid.com; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
        });
        return res.end(content);
      } catch {
        return json(res, 500, { error: "Could not load the app." });
      }
    }

    if (req.headers["x-rebuild-client"] !== "sandbox" ||
        (req.headers.origin && req.headers.origin !== `http://${req.headers.host}`) ||
        (req.method === "POST" && (req.headers.origin !== `http://${req.headers.host}` ||
          !/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"] || "")))) {
      return json(res, 403, { error: "Request must originate from this app." });
    }

    if (url.pathname === "/api/onboarding-config" && req.method === "GET") {
      return json(res, 200, { configured: Boolean(supabaseConfig), ...supabaseConfig });
    }

    const now = Date.now();
    for (const [id, session] of sessions) if (session.expires <= now) sessions.delete(id);
    const cookie = (req.headers.cookie || "").split(";").map(value => value.trim())
      .find(value => value.startsWith("rebuild_sandbox="));
    const id = cookie ? cookie.slice("rebuild_sandbox=".length) : "";
    let session = sessions.get(id);
    if (url.pathname === "/api/status" && req.method === "GET") {
      if (!session) {
        const newId = crypto.randomBytes(32).toString("hex");
        session = { expires: now + SESSION_TTL, userId: crypto.randomUUID(), accessToken: null, busy: false };
        sessions.set(newId, session);
        res.setHeader("Set-Cookie", `rebuild_sandbox=${newId}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800`);
      }
      return json(res, 200, { configured, connected: Boolean(session.accessToken) });
    }
    if (!session) return json(res, 401, { error: "Session expired. Reload the page and reconnect." });
    if (req.method !== "POST") return json(res, 405, { error: "Method not allowed." });
    if (!configured) return json(res, 503, { error: "Set your Plaid Sandbox client ID and secret on the local server." });
    if (session.busy) return json(res, 409, { error: "Another request is in progress. Try again." });

    session.busy = true;
    try {
      const body = await readBody(req);
      if (url.pathname === "/api/link-token") {
        if (session.accessToken) return json(res, 409, { error: "Disconnect the existing sandbox connection first." });
        const result = await plaid("/link/token/create", {
          user: { client_user_id: session.userId },
          client_name: "REBUILD Sandbox",
          products: ["transactions"],
          country_codes: ["US"],
          language: "en"
        });
        if (typeof result.link_token !== "string") throw new Error("Plaid did not return a Link token.");
        return json(res, 200, { linkToken: result.link_token });
      }
      if (url.pathname === "/api/exchange") {
        if (session.accessToken) return json(res, 409, { error: "Disconnect the existing sandbox connection first." });
        if (typeof body.publicToken !== "string" || !/^public-sandbox-[A-Za-z0-9-]+$/.test(body.publicToken)) {
          return json(res, 400, { error: "Invalid sandbox public token." });
        }
        const result = await plaid("/item/public_token/exchange", { public_token: body.publicToken });
        if (typeof result.access_token !== "string" || !result.access_token.startsWith("access-sandbox-")) {
          throw new Error("Plaid did not return a sandbox access token.");
        }
        session.accessToken = result.access_token;
        return json(res, 200, { connected: true });
      }
      if (url.pathname === "/api/disconnect") {
        if (!session.accessToken) return json(res, 200, { connected: false });
        await plaid("/item/remove", { access_token: session.accessToken });
        session.accessToken = null;
        return json(res, 200, { connected: false });
      }
      if (url.pathname === "/api/report") {
        if (!session.accessToken) return json(res, 400, { error: "Connect a sandbox account first." });
        const today = new Date().toISOString().slice(0, 10);
        const start = new Date(`${today}T00:00:00Z`);
        start.setUTCDate(start.getUTCDate() - 6);
        const request = { access_token: session.accessToken, start_date: start.toISOString().slice(0, 10), end_date: today };
        const [accountResponse, firstPage] = await Promise.all([
          plaid("/accounts/get", { access_token: session.accessToken }),
          plaid("/transactions/get", { ...request, options: { count: 500, offset: 0 } })
        ]);
        if (!Array.isArray(accountResponse.accounts) || !Array.isArray(firstPage.transactions) ||
            !Number.isInteger(firstPage.total_transactions) || firstPage.total_transactions < 0 ||
            firstPage.total_transactions > 5000) throw new Error("Plaid returned an invalid or unusually large report.");
        const transactions = [...firstPage.transactions];
        while (transactions.length < firstPage.total_transactions) {
          const page = await plaid("/transactions/get", { ...request, options: { count: 500, offset: transactions.length } });
          if (!Array.isArray(page.transactions) || !page.transactions.length) throw new Error("Plaid returned an incomplete transaction report. Try again.");
          transactions.push(...page.transactions);
        }
        return json(res, 200, buildReports(accountResponse.accounts, transactions, today));
      }
      return json(res, 404, { error: "Not found." });
    } catch (error) {
      return json(res, 502, { error: error.message });
    } finally {
      session.busy = false;
    }
  }

  const server = http.createServer((req, res) => {
    handler(req, res).catch(() => {
      if (!res.headersSent) json(res, 500, { error: "Unexpected server error." });
      else res.destroy();
    });
  });
  return server;
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("PORT must be between 1 and 65535.");
  const server = createServer({
    clientId: process.env.PLAID_CLIENT_ID,
    secret: process.env.PLAID_SECRET,
    supabaseUrl: process.env.SUPABASE_URL,
    supabaseKey: process.env.SUPABASE_PUBLISHABLE_KEY
  });
  server.listen(port, "127.0.0.1", () => console.log(`REBUILD Sandbox running at http://127.0.0.1:${port}`));
}

module.exports = { createServer };
