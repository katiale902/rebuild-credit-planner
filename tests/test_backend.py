import base64
import json
import unittest
from datetime import datetime, timezone

import httpx

from backend import create_app
from backend_reports import build_reports


class BackendTests(unittest.IsolatedAsyncioTestCase):
    def asgi_client(self, app):
        return httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app),
            base_url="http://127.0.0.1:3000",
        )

    async def asyncSetUp(self):
        self.calls = []
        self.fail_disconnect = False
        self.pending = False
        self.pages = False
        self.empty_page = False
        self.app = create_app(
            client_id="test-id", secret="test-secret",
            supabase_url="https://example.supabase.co", supabase_key="sb_publishable_test",
            plaid_transport=httpx.MockTransport(self.plaid),
        )
        self.client = self.asgi_client(self.app)
        self.headers = {"X-Rebuild-Client": "sandbox"}
        self.post_headers = {**self.headers, "Origin": "http://127.0.0.1:3000"}
        response = await self.client.get("/api/status", headers=self.headers)
        self.assertEqual(response.json(), {"configured": True, "connected": False})

    def plaid(self, request):
        self.calls.append((str(request.url), json.loads(request.content)))
        endpoint = request.url.path
        if self.fail_disconnect and endpoint == "/item/remove":
            return httpx.Response(400, json={"error_code": "INVALID_ACCESS_TOKEN"})
        if self.pending and endpoint == "/transactions/get":
            return httpx.Response(400, json={"error_code": "PRODUCT_NOT_READY"})
        if self.empty_page and endpoint == "/transactions/get":
            return httpx.Response(200, json={"total_transactions": 1, "transactions": []})
        today = datetime.now(timezone.utc).date().isoformat()
        transaction = {"account_id": "a", "amount": 10, "date": today,
                       "pending": False, "iso_currency_code": "USD"}
        replies = {
            "/link/token/create": {"link_token": "link-sandbox-test"},
            "/item/public_token/exchange": {"access_token": "access-sandbox-test"},
            "/item/remove": {"removed": True},
            "/accounts/get": {"accounts": [{"account_id": "a", "type": "credit", "name": "Test",
                                             "balances": {"current": 500, "limit": 1000, "iso_currency_code": "USD"}}]},
            "/transactions/get": {"total_transactions": 2 if self.pages else 1, "transactions": [transaction]},
        }
        return httpx.Response(200, json=replies[endpoint])

    async def asyncTearDown(self):
        await self.client.aclose()

    async def post(self, path, body=None, headers=None, client=None):
        return await (client or self.client).post(
            path, json=body or {}, headers=headers or self.post_headers
        )

    async def connect(self, client=None):
        return await self.post("/api/exchange", {"publicToken": "public-sandbox-example"}, client=client)

    async def test_sandbox_flow_and_pagination_do_not_expose_token(self):
        response = await self.post("/api/link-token")
        self.assertEqual(response.json()["linkToken"], "link-sandbox-test")
        self.assertEqual((await self.connect()).status_code, 200)
        self.pages = True
        response = await self.post("/api/report")
        self.assertEqual(response.status_code, 200)
        self.assertNotIn("access-sandbox-test", response.text)
        self.assertEqual(response.json()["cards"][0]["utilization"], 50)
        self.assertEqual(response.json()["summaries"]["USD"]["daily"], 20)
        self.assertTrue(all(url.startswith("https://sandbox.plaid.com/") for url, _ in self.calls))
        offsets = [body["options"]["offset"] for url, body in self.calls if url.endswith("/transactions/get")]
        self.assertEqual(offsets, [0, 1])
        self.assertEqual((await self.post("/api/disconnect")).json(), {"connected": False})
        self.assertEqual((await self.post("/api/report")).status_code, 400)

    async def test_cross_origin_invalid_host_token_and_body_rejected(self):
        response = await self.client.get("/api/status")
        self.assertEqual(response.status_code, 403)
        response = await self.client.post(
            "/api/exchange",
            json={"publicToken": "public-sandbox-example"},
            headers={"Origin": "http://127.0.0.1:3000"},
        )
        self.assertEqual(response.status_code, 403)
        response = await self.post(
            "/api/exchange",
            headers={**self.post_headers, "Origin": "https://example.com"},
        )
        self.assertEqual(response.status_code, 403)
        response = await self.client.get("/", headers={"Host": "evil.test:3000"})
        self.assertEqual(response.status_code, 403)
        response = await self.post("/api/exchange", {"publicToken": "public-production-example"})
        self.assertEqual(response.status_code, 400)
        headers = {**self.post_headers, "Content-Type": "application/json"}
        response = await self.client.post("/api/exchange", content="{", headers=headers)
        self.assertEqual(response.status_code, 400)
        response = await self.client.post("/api/exchange", content="x" * 8193, headers=headers)
        self.assertEqual(response.status_code, 413)
        self.assertEqual(self.calls, [])

    async def test_disconnect_failure_retains_connection(self):
        await self.connect()
        self.fail_disconnect = True
        self.assertEqual((await self.post("/api/disconnect")).status_code, 502)
        self.assertEqual((await self.post("/api/report")).status_code, 200)

    async def test_unready_transactions_are_reported(self):
        await self.connect()
        self.pending = True
        response = await self.post("/api/report")
        self.assertEqual(response.status_code, 502)
        self.assertIn("has not finished preparing", response.json()["error"])

    async def test_incomplete_pagination_returns_an_error(self):
        await self.connect()
        self.empty_page = True
        response = await self.post("/api/report")
        self.assertEqual(response.status_code, 502)
        self.assertIn("incomplete transaction report", response.json()["error"])

    async def test_static_allowlist_and_headers(self):
        response = await self.client.get("/")
        self.assertEqual(response.status_code, 200)
        self.assertIn("frame-ancestors 'none'", response.headers["content-security-policy"])
        self.assertIn("object-src 'none'", response.headers["content-security-policy"])
        self.assertEqual(response.headers["permissions-policy"], "camera=(), microphone=(), geolocation=()")
        self.assertEqual(response.headers["x-content-type-options"], "nosniff")
        response = await self.client.get("/.git/config")
        self.assertEqual(response.status_code, 404)
        response = await self.client.get("/backend.py")
        self.assertEqual(response.status_code, 404)
        response = await self.client.get("/onboarding.bundle.js")
        self.assertEqual(response.status_code, 200)
        for asset in ("credit-report.js", "document-extraction.js",
                      "synthetic-credit-reports.js", "credit-report-ui.js",
                      "debt-quest.js", "debt-quest-ui.js"):
            response = await self.client.get(f"/{asset}")
            self.assertEqual(response.status_code, 200, asset)
        response = await self.client.get("/api/onboarding-config", headers=self.headers)
        self.assertEqual(response.status_code, 200)
        self.assertIn("object-src 'none'", response.headers["content-security-policy"])

    async def test_supabase_public_config(self):
        response = await self.client.get("/api/onboarding-config", headers=self.headers)
        result = response.json()
        self.assertEqual(result, {"configured": True, "url": "https://example.supabase.co",
                                  "key": "sb_publishable_test"})
        for url, key in [("https://example.supabase.co", "sb_secret_test"),
                         ("https://example.com", "sb_publishable_test"),
                         ("https://example.supabase.co", "x.@@@.x")]:
            async with self.asgi_client(create_app(supabase_url=url, supabase_key=key)) as client:
                response = await client.get("/api/onboarding-config", headers=self.headers)
                self.assertEqual(response.json(), {"configured": False})
        payload = base64.urlsafe_b64encode(b'{"role":"anon"}').decode().rstrip("=")
        async with self.asgi_client(create_app(
            supabase_url="https://example.supabase.co", supabase_key=f"x.{payload}.y"
        )) as client:
            response = await client.get("/api/onboarding-config", headers=self.headers)
            self.assertTrue(response.json()["configured"])

    async def test_missing_credentials_and_independent_sessions(self):
        async with self.asgi_client(create_app()) as other:
            response = await other.get("/api/status", headers=self.headers)
            self.assertEqual(response.json(), {"configured": False, "connected": False})
            response = await other.post("/api/link-token", json={}, headers=self.post_headers)
            self.assertEqual(response.status_code, 503)
        await self.connect()
        self.client.cookies.clear()
        self.assertEqual((await self.post("/api/report")).status_code, 401)
        response = await self.client.get("/api/status", headers=self.headers)
        self.assertFalse(response.json()["connected"])

    async def test_sandbox_connections_are_isolated_between_sessions(self):
        async with self.asgi_client(self.app) as other:
            response = await other.get("/api/status", headers=self.headers)
            self.assertEqual(response.json(), {"configured": True, "connected": False})
            self.assertEqual((await self.connect()).status_code, 200)
            self.assertEqual((await self.post("/api/report", client=other)).status_code, 400)
            response = await other.get("/api/status", headers=self.headers)
            self.assertFalse(response.json()["connected"])
            self.assertEqual((await self.post("/api/report")).status_code, 200)
            self.assertEqual((await self.post("/api/disconnect", client=other)).json(),
                             {"connected": False})
            self.assertEqual((await self.post("/api/report")).status_code, 200)


class ReportTests(unittest.TestCase):
    def test_reporting_windows_currency_pending_and_credit_accounts(self):
        accounts = [
            {"account_id": "card", "type": "credit", "name": "Card", "mask": "1234",
             "balances": {"current": 400, "limit": 1000, "iso_currency_code": "USD"}},
            {"account_id": "bank", "type": "depository", "name": "Bank", "balances": {}},
        ]
        def tx(account, day, amount, pending=False, currency="USD"):
            return {"account_id": account, "date": day, "amount": amount,
                    "pending": pending, "iso_currency_code": currency}
        report = build_reports(accounts, [
            tx("card", "2026-11-23", 50), tx("card", "2026-11-23", -20),
            tx("card", "2026-11-17", 10), tx("card", "2026-11-16", 200),
            tx("card", "2026-11-24", 200), tx("card", "2026-11-23", 100, True),
            tx("bank", "2026-11-23", 100), tx("card", "2026-11-23", 3, currency="CAD"),
        ], "2026-11-23")
        self.assertEqual(report["weekStart"], "2026-11-17")
        self.assertEqual(report["summaries"]["USD"], {"daily": 30, "weekly": 40, "dailyCount": 2, "weeklyCount": 3})
        self.assertEqual(report["summaries"]["CAD"]["weekly"], 3)
        self.assertEqual(report["cards"][0]["utilization"], 40)
        self.assertIn("not a score guarantee", report["suggestions"][0])

    def test_unavailable_values_and_year_boundary(self):
        accounts = [{"account_id": "a", "type": "credit", "name": "A", "balances": {"current": 50, "limit": None}}]
        result = build_reports(accounts, [], "2026-01-02")
        self.assertEqual(result["weekStart"], "2025-12-27")
        self.assertIsNone(result["cards"][0]["utilization"])
        self.assertIn("unavailable", result["suggestions"][0])


if __name__ == "__main__":
    unittest.main()
