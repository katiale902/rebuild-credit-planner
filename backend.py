"""Local-only FastAPI server for the onboarding and Plaid Sandbox previews."""

import asyncio
import base64
import json
import logging
import os
import re
import secrets
import time
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlsplit

import httpx
from fastapi import FastAPI, Request
from fastapi.responses import FileResponse, JSONResponse

from backend_reports import build_reports

ROOT = Path(__file__).resolve().parent
SESSION_TTL = 8 * 60 * 60
MAX_BODY = 8192
STATIC = {
    "/": "index.html",
    **{f"/{name}": name for name in (
        "index.html", "style.css", "script.js", "payment-planning.js", "report-analysis.js",
        "recovery-tools.js", "report-review.js", "dispute-tracker.js", "planner-storage.js",
        "credit-report.js", "document-extraction.js", "synthetic-credit-reports.js",
        "credit-report-ui.js", "case-file.js", "case-file-ui.js", "print-plan.js", "plaid-client.js", "navigation.js",
        "onboarding.bundle.js", "debt-quest.js", "debt-quest-ui.js",
    )},
}
CSP = ("default-src 'self'; script-src 'self' https://cdn.plaid.com; "
       "style-src 'self' 'unsafe-inline'; frame-src https://*.plaid.com; "
       "connect-src 'self' https://*.plaid.com https://*.supabase.co; "
       "img-src 'self' data: https://*.plaid.com; base-uri 'none'; "
       "form-action 'self'; frame-ancestors 'none'; object-src 'none'")
logger = logging.getLogger(__name__)


def public_supabase_config(url, key):
    try:
        parsed = urlsplit(url)
        if (parsed.scheme != "https" or not parsed.hostname
                or not re.fullmatch(r"[a-z0-9-]+\.supabase\.co", parsed.hostname)
                or parsed.username or parsed.password or parsed.port
                or parsed.path not in ("", "/") or parsed.query or parsed.fragment):
            return None
        if not re.fullmatch(r"sb_publishable_[A-Za-z0-9_-]+", key):
            parts = key.split(".")
            if len(parts) != 3:
                return None
            payload = json.loads(base64.urlsafe_b64decode(parts[1] + "=" * (-len(parts[1]) % 4)))
            if not isinstance(payload, dict) or payload.get("role") != "anon":
                return None
        return {"url": f"https://{parsed.hostname}", "key": key}
    except (ValueError, UnicodeDecodeError, TypeError):
        return None


class PlaidError(Exception):
    pass


def create_app(client_id="", secret="", supabase_url="", supabase_key="", plaid_transport=None):
    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
    sessions = {}
    configured = bool(client_id and secret)
    supabase_config = public_supabase_config(supabase_url, supabase_key)

    def reply(status, data):
        return JSONResponse(data, status_code=status)

    async def plaid(endpoint, payload):
        try:
            async with httpx.AsyncClient(transport=plaid_transport, timeout=20, trust_env=False) as client:
                response = await client.post(
                    f"https://sandbox.plaid.com{endpoint}",
                    headers={"Plaid-Version": "2020-09-14"},
                    json={"client_id": client_id, "secret": secret, **payload},
                )
        except httpx.RequestError as exc:
            raise PlaidError("Could not reach Plaid Sandbox. Check your connection and try again.") from exc
        try:
            body = response.json()
            if not isinstance(body, dict):
                raise ValueError("Expected object")
        except ValueError as exc:
            raise PlaidError("Plaid Sandbox returned an unreadable response.") from exc
        if not response.is_success:
            code = body.get("error_code")
            if code == "PRODUCT_NOT_READY":
                raise PlaidError("Plaid has not finished preparing transactions. Try refreshing the report later.")
            if code == "ITEM_LOGIN_REQUIRED":
                raise PlaidError("This sandbox connection needs attention. Disconnect it and connect again.")
            suffix = f" ({code})" if isinstance(code, str) and re.fullmatch(r"[A-Z_]+", code) else ""
            raise PlaidError(f"Plaid Sandbox request failed{suffix}.")
        return body

    @app.middleware("http")
    async def protect(request, call_next):
        server = request.scope.get("server")
        port = server[1] if server else None
        host = request.headers.get("host", "")
        valid_hosts = {f"127.0.0.1:{port}", f"localhost:{port}"}
        if port == 80:
            valid_hosts.update({"127.0.0.1", "localhost"})
        if host not in valid_hosts:
            response = reply(403, {"error": "Invalid host."})
        elif request.url.path.startswith("/api/") and (
            request.headers.get("x-rebuild-client") != "sandbox"
            or (request.headers.get("origin") and request.headers["origin"] != f"http://{host}")
            or (request.method == "POST" and (
                request.headers.get("origin") != f"http://{host}"
                or not re.match(r"^application/json(?:\s*;|$)", request.headers.get("content-type", ""), re.I)
            ))
        ):
            response = reply(403, {"error": "Request must originate from this app."})
        else:
            response = await call_next(request)
        response.headers.update({
            "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer",
            "X-Frame-Options": "DENY", "Cache-Control": "no-store",
            "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
            "Content-Security-Policy": CSP,
        })
        return response

    @app.api_route("/{path:path}", methods=["GET", "POST", "PUT", "DELETE", "PATCH"])
    async def handle(request: Request, path: str):
        route = "/" + path
        if not route.startswith("/api/"):
            name = STATIC.get(route)
            if request.method != "GET" or not name:
                return reply(404, {"error": "Not found."})
            file = ROOT / name
            if not file.is_file():
                return reply(500, {"error": "Could not load the app."})
            return FileResponse(file)

        if route == "/api/onboarding-config" and request.method == "GET":
            return reply(200, {"configured": bool(supabase_config), **(supabase_config or {})})

        now = time.monotonic()
        for session_id in [key for key, value in sessions.items() if value["expires"] <= now]:
            del sessions[session_id]
        session = sessions.get(request.cookies.get("rebuild_sandbox", ""))
        if route == "/api/status" and request.method == "GET":
            response = reply(200, {"configured": configured, "connected": bool(session and session["access_token"])})
            if session is None:
                session_id = secrets.token_hex(32)
                sessions[session_id] = {"expires": now + SESSION_TTL, "user_id": str(uuid.uuid4()),
                                        "access_token": None, "busy": False}
                response.set_cookie("rebuild_sandbox", session_id, httponly=True, samesite="strict",
                                    path="/", max_age=SESSION_TTL)
            return response
        if not session:
            return reply(401, {"error": "Session expired. Reload the page and reconnect."})
        if request.method != "POST":
            return reply(405, {"error": "Method not allowed."})
        if not configured:
            return reply(503, {"error": "Set your Plaid Sandbox client ID and secret on the local server."})
        if session["busy"]:
            return reply(409, {"error": "Another request is in progress. Try again."})
        session["busy"] = True
        try:
            parts = []
            size = 0
            async for chunk in request.stream():
                size += len(chunk)
                if size > MAX_BODY:
                    return reply(413, {"error": "Request is too large."})
                parts.append(chunk)
            try:
                body = json.loads(b"".join(parts) or b"{}")
                if not isinstance(body, dict):
                    raise ValueError("Expected object")
            except (ValueError, UnicodeDecodeError):
                return reply(400, {"error": "Invalid request body."})

            if route == "/api/link-token":
                if session["access_token"]:
                    return reply(409, {"error": "Disconnect the existing sandbox connection first."})
                result = await plaid("/link/token/create", {
                    "user": {"client_user_id": session["user_id"]}, "client_name": "REBUILD Sandbox",
                    "products": ["transactions"], "country_codes": ["US"], "language": "en",
                })
                if not isinstance(result.get("link_token"), str):
                    raise PlaidError("Plaid did not return a Link token.")
                return reply(200, {"linkToken": result["link_token"]})
            if route == "/api/exchange":
                if session["access_token"]:
                    return reply(409, {"error": "Disconnect the existing sandbox connection first."})
                token = body.get("publicToken")
                if not isinstance(token, str) or not re.fullmatch(r"public-sandbox-[A-Za-z0-9-]+", token):
                    return reply(400, {"error": "Invalid sandbox public token."})
                result = await plaid("/item/public_token/exchange", {"public_token": token})
                access_token = result.get("access_token")
                if not isinstance(access_token, str) or not access_token.startswith("access-sandbox-"):
                    raise PlaidError("Plaid did not return a sandbox access token.")
                session["access_token"] = access_token
                return reply(200, {"connected": True})
            if route == "/api/disconnect":
                if session["access_token"]:
                    await plaid("/item/remove", {"access_token": session["access_token"]})
                    session["access_token"] = None
                return reply(200, {"connected": False})
            if route == "/api/report":
                if not session["access_token"]:
                    return reply(400, {"error": "Connect a sandbox account first."})
                today = datetime.now(timezone.utc).date()
                params = {"access_token": session["access_token"], "start_date": (today - timedelta(days=6)).isoformat(),
                          "end_date": today.isoformat()}
                accounts, first = await asyncio.gather(
                    plaid("/accounts/get", {"access_token": session["access_token"]}),
                    plaid("/transactions/get", {**params, "options": {"count": 500, "offset": 0}}),
                )
                total = first.get("total_transactions")
                if (not isinstance(accounts.get("accounts"), list) or not isinstance(first.get("transactions"), list)
                        or type(total) is not int or not 0 <= total <= 5000
                        or len(first["transactions"]) > 5000):
                    raise PlaidError("Plaid returned an invalid or unusually large report.")
                transactions = list(first["transactions"])
                while len(transactions) < total:
                    page = await plaid("/transactions/get", {**params, "options": {"count": 500, "offset": len(transactions)}})
                    if not isinstance(page.get("transactions"), list) or not page["transactions"]:
                        raise PlaidError("Plaid returned an incomplete transaction report. Try again.")
                    transactions.extend(page["transactions"])
                    if len(transactions) > 5000:
                        raise PlaidError("Plaid returned an invalid or unusually large report.")
                try:
                    report = build_reports(accounts["accounts"], transactions, today.isoformat())
                except (KeyError, TypeError, ValueError, OverflowError) as exc:
                    raise PlaidError("Plaid returned an invalid report.") from exc
                return reply(200, report)
            return reply(404, {"error": "Not found."})
        except PlaidError as exc:
            return reply(502, {"error": str(exc)})
        except Exception:
            logger.exception("Unexpected sandbox request failure")
            return reply(500, {"error": "Unexpected server error."})
        finally:
            session["busy"] = False

    return app


app = create_app(
    client_id=os.environ.get("PLAID_CLIENT_ID", ""),
    secret=os.environ.get("PLAID_SECRET", ""),
    supabase_url=os.environ.get("SUPABASE_URL", ""),
    supabase_key=os.environ.get("SUPABASE_PUBLISHABLE_KEY", ""),
)
