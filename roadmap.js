"use strict";

function analyzeCards(cards) {
  const usable = cards.filter(card =>
    Number.isFinite(card.balance) && card.balance >= 0 &&
    Number.isFinite(card.limit) && card.limit > 0
  );
  if (!usable.length) return null;
  const balance = usable.reduce((sum, card) => sum + card.balance, 0);
  const limit = usable.reduce((sum, card) => sum + card.limit, 0);
  if (!Number.isFinite(balance) || !Number.isFinite(limit) || limit <= 0) return null;
  return { balance, limit, utilization: balance / limit * 100, included: usable.length, omitted: cards.length - usable.length };
}

function makeRoadmap(goal, priority, budget, analysis) {
  const priorities = {
    minimums: "Review required payments and due dates; contact creditors if you cannot cover them.",
    balances: "Review your card balances and minimum payments before deciding on extra payments.",
    reports: "Review your credit reports and compare unfamiliar information with your records."
  };
  const goalSteps = {
    utilization: "Use the utilization planner to explore affordable balance reductions after required payments.",
    "payment-history": "Set your own payment reminders and review due dates and amounts.",
    "report-accuracy": "Compare the reports you obtain and investigate information you believe may be inaccurate.",
    general: "Review your budget and establish a routine for checking payments and balances."
  };
  const finding = analysis
    ? `Your entered cards show ${analysis.utilization.toFixed(1)}% combined utilization. ${analysis.utilization > 30 ? "Consider reviewing balances; 30% is a planning reference, not a score guarantee." : "Your utilization is at or below the 30% planning reference, not a score guarantee."}${analysis.omitted ? ` ${analysis.omitted} card(s) lacked usable balances or limits and were excluded.` : ""}`
    : "No card data has been analyzed in this session. Run the analysis again to update this roadmap.";
  return {
    finding,
    steps: [
      { id: "immediate", period: "Immediate", text: priorities[priority] },
      { id: "seven", period: "Next seven days", text: goalSteps[goal] },
      { id: "thirty", period: "Next 30 days", text: `Review whether your planned ${Number(budget).toLocaleString("en-US", { style: "currency", currency: "USD" })} monthly card-payment budget covers minimums while protecting essential expenses.` },
      { id: "ninety", period: "Next 90 days", text: "Recheck balances and obtain updated reports when available; compare changes rather than assuming a score increase." },
      { id: "longer", period: "Longer term", text: "Maintain affordable payment habits and, if considering a credit-building product, compare fees, terms, and risks before applying." }
    ]
  };
}

module.exports = { analyzeCards, makeRoadmap };
