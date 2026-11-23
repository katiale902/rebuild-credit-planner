import base64
import json
import unittest
from datetime import datetime, timezone

import httpx
from fastapi.testclient import TestClient

from backend import create_app
from backend_reports import build_reports


class BackendTests(unittest.TestCase):
    def setUp(self):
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
        self.client = TestClient(self.app, base_url="http://127.0.0.1:3000")
        self.addCleanup(self.client.close)
        self.headers = {"X-Rebuild-Client": "sandbox"}
        self.post_headers = {**self.headers, "Origin": "http://127.0.0.1:3000"}
        self.assertEqual(self.client.get("/api/status", headers=self.headers).json(),
                         {"configured": True, "connected": False})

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

    def post(self, path, body=None, headers=None):
        return self.client.post(path, json=body or {}, headers=headers or self.post_headers)

    def connect(self):
        return self.post("/api/exchange", {"publicToken": "public-sandbox-example"})

    def test_sandbox_flow_and_pagination_do_not_expose_token(self):
        self.assertEqual(self.post("/api/link-token").json()["linkToken"], "link-sandbox-test")
        self.assertEqual(self.connect().status_code, 200)
        self.pages = True
        response = self.post("/api/report")
        self.assertEqual(response.status_code, 200)
        self.assertNotIn("access-sandbox-test", response.text)
        self.assertEqual(response.json()["cards"][0]["utilization"], 50)
        self.assertEqual(response.json()["summaries"]["USD"]["daily"], 20)
        self.assertTrue(all(url.startswith("https://sandbox.plaid.com/") for url, _ in self.calls))
        offsets = [body["options"]["offset"] for url, body in self.calls if url.endswith("/transactions/get")]
        self.assertEqual(offsets, [0, 1])
        self.assertEqual(self.post("/api/disconnect").json(), {"connected": False})
        self.assertEqual(self.post("/api/report").status_code, 400)

    def test_cross_origin_invalid_host_token_and_body_rejected(self):
        self.assertEqual(self.post("/api/exchange", headers={**self.post_headers, "Origin": "https://example.com"}).status_code, 403)
        self.assertEqual(self.client.get("/", headers={"Host": "evil.test:3000"}).status_code, 403)
        self.assertEqual(self.post("/api/exchange", {"publicToken": "public-production-example"}).status_code, 400)
        headers = {**self.post_headers, "Content-Type": "application/json"}
        self.assertEqual(self.client.post("/api/exchange", content="{" , headers=headers).status_code, 400)
        self.assertEqual(self.client.post("/api/exchange", content="x" * 8193, headers=headers).status_code, 413)
        self.assertEqual(self.calls, [])

    def test_disconnect_failure_retains_connection(self):
        self.connect()
        self.fail_disconnect = True
        self.assertEqual(self.post("/api/disconnect").status_code, 502)
        self.assertEqual(self.post("/api/report").status_code, 200)

    def test_unready_transactions_are_reported(self):
        self.connect()
        self.pending = True
        response = self.post("/api/report")
        self.assertEqual(response.status_code, 502)
        self.assertIn("has not finished preparing", response.json()["error"])

    def test_incomplete_pagination_returns_an_error(self):
        self.connect()
        self.empty_page = True
        response = self.post("/api/report")
        self.assertEqual(response.status_code, 502)
        self.assertIn("incomplete transaction report", response.json()["error"])

    def test_static_allowlist_and_headers(self):
        response = self.client.get("/")
        self.assertEqual(response.status_code, 200)
        self.assertIn("frame-ancestors 'none'", response.headers["content-security-policy"])
        self.assertEqual(self.client.get("/.git/config").status_code, 404)
        self.assertEqual(self.client.get("/backend.py").status_code, 404)
        self.assertEqual(self.client.get("/onboarding.bundle.js").status_code, 200)

    def test_supabase_public_config(self):
        result = self.client.get("/api/onboarding-config", headers=self.headers).json()
        self.assertEqual(result, {"configured": True, "url": "https://example.supabase.co",
                                  "key": "sb_publishable_test"})
        for url, key in [("https://example.supabase.co", "sb_secret_test"),
                         ("https://example.com", "sb_publishable_test"),
                         ("https://example.supabase.co", "x.@@@.x")]:
            with TestClient(create_app(supabase_url=url, supabase_key=key),
                            base_url="http://127.0.0.1:3000") as client:
                self.assertEqual(client.get("/api/onboarding-config", headers=self.headers).json(),
                                 {"configured": False})
        payload = base64.urlsafe_b64encode(b'{"role":"anon"}').decode().rstrip("=")
        with TestClient(create_app(supabase_url="https://example.supabase.co", supabase_key=f"x.{payload}.y"),
                        base_url="http://127.0.0.1:3000") as client:
            self.assertTrue(client.get("/api/onboarding-config", headers=self.headers).json()["configured"])

    def test_missing_credentials_and_independent_sessions(self):
        with TestClient(create_app(), base_url="http://127.0.0.1:3000") as other:
            self.assertEqual(other.get("/api/status", headers=self.headers).json(),
                             {"configured": False, "connected": False})
            self.assertEqual(other.post("/api/link-token", json={}, headers=self.post_headers).status_code, 503)
        self.connect()
        self.client.cookies.clear()
        self.assertEqual(self.post("/api/report").status_code, 401)
        self.assertFalse(self.client.get("/api/status", headers=self.headers).json()["connected"])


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
