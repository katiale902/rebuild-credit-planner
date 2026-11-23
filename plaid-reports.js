"use strict";

function buildReports(accounts, transactions, today) {
  const creditAccounts = accounts.filter(account => account.type === "credit");
  const ids = new Set(creditAccounts.map(account => account.account_id));
  const day = new Date(`${today}T00:00:00Z`);
  const start = new Date(day);
  start.setUTCDate(start.getUTCDate() - 6);
  const weekStart = start.toISOString().slice(0, 10);
  const summaries = Object.create(null);
  const suggestions = [];

  for (const transaction of transactions) {
    if (!ids.has(transaction.account_id) || transaction.pending ||
        transaction.date < weekStart || transaction.date > today ||
        !Number.isFinite(transaction.amount)) continue;
    const currency = transaction.iso_currency_code || transaction.unofficial_currency_code || "Unknown";
    if (!summaries[currency]) summaries[currency] = { daily: 0, weekly: 0, dailyCount: 0, weeklyCount: 0 };
    const summary = summaries[currency];
    summary.weekly += transaction.amount;
    summary.weeklyCount++;
    if (transaction.date === today) {
      summary.daily += transaction.amount;
      summary.dailyCount++;
    }
  }

  const cards = creditAccounts.map(account => {
    const current = account.balances.current;
    const limit = account.balances.limit;
    const utilization = Number.isFinite(current) && Number.isFinite(limit) && limit > 0
      ? current / limit * 100 : null;
    if (utilization !== null && utilization > 30) {
      suggestions.push(`${account.name}: reported utilization is over 30%. Review your balance and required payment; 30% is a planning reference, not a score guarantee.`);
    }
    return {
      name: account.name,
      mask: account.mask,
      current: Number.isFinite(current) ? current : null,
      limit: Number.isFinite(limit) ? limit : null,
      currency: account.balances.iso_currency_code || account.balances.unofficial_currency_code || "Unknown",
      utilization
    };
  });
  if (cards.some(card => card.utilization === null)) {
    suggestions.push("A balance or credit limit is unavailable for at least one card. Check the issuer's latest statement before making a payment decision.");
  }
  if (!cards.length) suggestions.push("No credit-card accounts were returned for this connection.");
  return { today, weekStart, cards, summaries, suggestions };
}

if (typeof module !== "undefined" && module.exports) module.exports = { buildReports };
