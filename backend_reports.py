"""Educational summaries of Plaid Sandbox credit-card data."""

import math
from datetime import date, timedelta


def finite_number(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


def build_reports(accounts, transactions, today):
    credit_accounts = [account for account in accounts if account.get("type") == "credit"]
    ids = {account["account_id"] for account in credit_accounts}
    week_start = (date.fromisoformat(today) - timedelta(days=6)).isoformat()
    summaries = {}
    suggestions = []

    for transaction in transactions:
        amount = transaction.get("amount")
        transaction_date = transaction.get("date")
        if (transaction.get("account_id") not in ids or transaction.get("pending")
                or not isinstance(transaction_date, str)
                or not week_start <= transaction_date <= today or not finite_number(amount)):
            continue
        currency = transaction.get("iso_currency_code") or transaction.get("unofficial_currency_code") or "Unknown"
        summary = summaries.setdefault(currency, {"daily": 0, "weekly": 0, "dailyCount": 0, "weeklyCount": 0})
        summary["weekly"] += amount
        summary["weeklyCount"] += 1
        if transaction_date == today:
            summary["daily"] += amount
            summary["dailyCount"] += 1

    cards = []
    for account in credit_accounts:
        balances = account["balances"]
        current, limit = balances.get("current"), balances.get("limit")
        utilization = current / limit * 100 if finite_number(current) and finite_number(limit) and limit > 0 else None
        if utilization is not None and utilization > 30:
            suggestions.append(f"{account['name']}: reported utilization is over 30%. Review your balance and required payment; 30% is a planning reference, not a score guarantee.")
        cards.append({
            "name": account["name"],
            "mask": account.get("mask"),
            "current": current if finite_number(current) else None,
            "limit": limit if finite_number(limit) else None,
            "currency": balances.get("iso_currency_code") or balances.get("unofficial_currency_code") or "Unknown",
            "utilization": utilization,
        })
    if any(card["utilization"] is None for card in cards):
        suggestions.append("A balance or credit limit is unavailable for at least one card. Check the issuer's latest statement before making a payment decision.")
    if not cards:
        suggestions.append("No credit-card accounts were returned for this connection.")
    return {"today": today, "weekStart": week_start, "cards": cards, "summaries": summaries, "suggestions": suggestions}
