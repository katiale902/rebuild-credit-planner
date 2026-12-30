/*
 * Recovery tool entries remain in memory. The planner supplies card data.
 */

function showResult(form, message) {
  form.querySelector(".tool-result").textContent = message;
}

function registerTool(id, calculateTool) {
  const form = document.getElementById(id);
  form.addEventListener("input", () => showResult(form, ""));
  form.addEventListener("change", () => showResult(form, ""));
  form.addEventListener("submit", event => {
    event.preventDefault();
    showResult(form, calculateTool(new FormData(form)));
  });
}

function plannerCards() {
  try {
    const cards = readCards();
    if (cards.some(card => card.balance > 1000000000 || card.limit > 1000000000)) {
      return { error: "For these estimates, enter card amounts of $1 billion or less per card." };
    }
    for (const card of cards) {
      const apr = Number(card.aprText);
      const minimum = Number(card.minimumText);
      if (card.aprText === "" || card.minimumText === "" ||
          card.limit < 0.01 ||
          [card.balance, card.limit, minimum].some(value =>
            Math.abs(value * 100 - Math.round(value * 100)) > 0.000001) ||
          !Number.isFinite(apr) || apr < 0 || apr > 1000 ||
          !Number.isFinite(minimum) || minimum < 0 || minimum > 1000000000 ||
          (card.balance > 0 && minimum === 0)) {
        return { error: `Enter valid amounts to the nearest cent, an APR from 0% to 1000%, and a monthly minimum for ${card.name}. A card with a balance needs a minimum greater than zero.` };
      }
      card.apr = apr;
      card.minimum = minimum;
    }
    return { cards };
  } catch (error) {
    return { error: error.message };
  }
}

function amount(data, name) {
  const value = Number(data.get(name));
  return Number.isFinite(value) && value >= 0 && value <= 1000000000
    ? value : null;
}

registerTool("timeline-form", data => {
  const monthly = amount(data, "monthly");
  if (monthly === null || monthly <= 0) return "Enter a monthly amount greater than zero and no more than $1 billion.";
  const result = plannerCards();
  if (result.error) return result.error;
  const balance = result.cards.reduce((sum, card) => sum + card.balance, 0);
  const limit = result.cards.reduce((sum, card) => sum + card.limit, 0);
  if (balance <= limit * target / 100) return `Your current combined utilization is already at or below ${target}%. Continue making required payments.`;
  const plan = estimatePaymentPlan(result.cards, monthly, target);
  if (plan.status === "minimums") return `The budget does not cover the entered minimums in month ${plan.month} (estimated ${money(plan.minimumTotal)}). Review your amounts and contact creditors about options if necessary.`;
  if (plan.status !== "reached") return "This scenario did not reach your target within 1,200 months, or the projected balance grew too large. Review your budget and consider contacting your creditors.";
  return `Estimated ${plan.months.toLocaleString("en-US")} month${plan.months === 1 ? "" : "s"} to reach ${target}% combined utilization, including approximately ${money(plan.totalInterest)} in modeled interest. This is not a score timeline. The estimate assumes fixed APRs, fixed entered minimums, monthly interest of APR divided by 12, payments at month end, and no new purchases, fees or limit changes. Actual interest, minimums and reporting dates vary. Prioritize essentials.`;
});

registerTool("negative-form", data => {
  if (!data.get("nickname").trim()) return "Enter an account or item nickname.";
  const descriptions = {
    late: "Late payments can affect payment history. Check the reported month, severity, and whether the account was actually late.",
    collection: "A collection can affect credit, although its effect varies by scoring model. Check the collector, balance, original creditor, and date of first delinquency.",
    chargeoff: "A charge-off can affect credit and does not necessarily mean the debt is forgiven. Check the balance, status, and date of first delinquency.",
    other: "The impact depends on the item, its age, and the scoring model. Check the status, dates, and balance against your records."
  };
  const accuracy = data.get("accuracy") === "no"
    ? "Consider disputing inaccurate information with each bureau reporting it and with the company that supplied it."
    : "Compare the information with your records; if it is inaccurate, consider disputing it with each reporting bureau and the furnisher.";
  return `${data.get("nickname").trim()}: ${descriptions[data.get("type")]}\n\n${accuracy} Many negative items generally remain for up to seven years, but exceptions apply. Paying a debt does not automatically remove accurate information. This is not a prediction or legal advice.`;
});

registerTool("collection-form", data => {
  const balance = amount(data, "balance");
  const offer = amount(data, "offer");
  if (balance === null || offer === null) return "Enter amounts between $0 and $1 billion.";
  if (offer > balance) return "The proposed offer cannot exceed the reported balance.";
  const verification = data.get("verified") === "yes"
    ? "Keep records of the verification and compare the amount with your own records."
    : "First verify the collector and debt; request validation information and review applicable deadlines before agreeing to pay.";
  return `${verification}\n\nFull reported balance: ${money(balance)}. Possible lump-sum offer: ${money(offer)}${balance > 0 ? ` (${(offer / balance * 100).toFixed(1)}% of the reported balance)` : ""}. An offer is not an agreement: ask for any accepted terms in writing before paying, including how the remaining balance will be treated. Consider an affordable payment plan or disputing an incorrect debt instead.\n\nOld debts can have legal and tax consequences, and rules vary by location. Before paying or acknowledging an old debt, consider qualified legal or financial advice. Payment does not guarantee removal from credit reports.`;
});

registerTool("readiness-form", data => {
  const steps = [
    ["reports", "Review your credit reports and address potential errors."],
    ["payments", "Check whether the required payment fits alongside essentials and existing obligations."],
    ["terms", "Compare rates, fees, eligibility requirements and alternatives."],
    ["inquiries", "Ask whether applying involves a hard inquiry; prequalification is not approval."]
  ];
  const remaining = steps.filter(([key]) => !data.has(key)).map(([, text]) => `• ${text}`);
  return remaining.length
    ? `Consider these preparation steps:\n${remaining.join("\n")}\n\nLenders use different criteria; this checklist cannot predict approval or terms.`
    : "You have checked these preparation steps. Lenders use different criteria; this checklist cannot predict approval or terms.";
});

registerTool("identity-form", data => {
  const steps = [
    ["contact", "Contact the affected company using a verified phone number and report the suspected fraud."],
    ["report", "Visit IdentityTheft.gov to report identity theft and get a recovery plan."],
    ["protect", "Consider a fraud alert or credit freeze with the bureaus; understand their differences before choosing."],
    ["dispute", "Contact each bureau reporting fraudulent information and ask about disputing or blocking it."]
  ];
  const remaining = steps.filter(([key]) => !data.has(key)).map(([, text]) => `• ${text}`);
  return remaining.length
    ? `Suggested next steps:\n${remaining.join("\n")}\n\nKeep copies of correspondence and monitor your accounts. This checklist does not submit reports or contact anyone.`
    : "You marked all listed steps complete. Keep copies of correspondence and continue monitoring your accounts. This checklist does not submit reports or contact anyone.";
});

registerTool("optimizer-form", data => {
  const budget = amount(data, "budget");
  if (budget === null || budget <= 0) return "Enter an amount greater than zero and no more than $1 billion.";
  const result = plannerCards();
  if (result.error) return result.error;
  const plan = estimatePaymentPlan(result.cards, budget, target, 1);
  if (plan.status === "minimums") return `The budget does not cover the entered minimums (estimated ${money(plan.minimumTotal)}). Review your amounts and contact creditors about options if necessary.`;
  if (!plan.firstMonth) return "The projected balance is too large to estimate. Review your amounts.";
  const { cards, interest, unused } = plan.firstMonth;
  const allocations = cards.map(card => `${card.name}: ${money(card.payment)} payment; estimated balance after interest and payment: ${money(card.balance)}`);
  return `Estimated first-month allocation:\n${allocations.join("\n")}${unused ? `\nUnallocated: ${money(unused)}.` : ""}\nEstimated interest added: ${money(interest)}.\n\nThis scenario pays entered minimums first, then allocates extra to the highest remaining utilization. It assumes monthly interest of APR divided by 12 and a month-end payment. Actual minimums and interest vary; fees, new purchases and different APRs are excluded. This does not predict a score change or minimize interest.`;
});

registerTool("compare-form", data => {
  const budget = amount(data, "budget");
  if (budget === null || budget <= 0) return "Enter an amount greater than zero and no more than $1 billion.";
  const result = plannerCards();
  if (result.error) return result.error;
  if (result.cards.every(card => card.balance === 0)) return "These cards have no balance to pay off.";
  const plans = comparePayoffOrders(result.cards, budget);
  const short = plans.find(plan => plan.status === "minimums");
  if (short) return `The budget does not cover the entered minimums in month ${short.month} (estimated ${money(short.minimumTotal)}). Review your amounts and contact creditors about options if necessary.`;
  if (plans.some(plan => plan.status !== "reached")) return "At this budget, at least one order does not pay the cards off within 1,200 months. Try a higher amount, or consider contacting your creditors.";
  const names = {
    apr: "Highest APR first",
    balance: "Smallest balance first",
    utilization: "Highest utilization first"
  };
  const months = count => `${count.toLocaleString("en-US")} month${count === 1 ? "" : "s"}`;
  const sorted = plans.slice().sort((a, b) => a.totalInterest - b.totalInterest);
  const gap = sorted.at(-1).totalInterest - sorted[0].totalInterest;
  const lowest = sorted.filter(plan => plan.totalInterest === sorted[0].totalInterest).map(plan => names[plan.order]);
  const summary = gap === 0
    ? "All three orders cost the same modeled interest here, so choose the one you find easiest to keep up."
    : `Lowest modeled interest: ${lowest.join(" and ")}. The most expensive order adds ${money(gap)}.`;
  return `Time to pay every card to zero:\n${sorted.map(plan => `• ${names[plan.order]}: ${months(plan.months)}, ${money(plan.totalInterest)} interest`).join("\n")}\n\n${summary}\n\nEvery order pays the entered minimums first, then puts the rest toward one card at a time. It assumes fixed APRs and minimums, month-end payments, and no new purchases or fees. Actual results vary, and this does not predict a score change.`;
});

registerTool("income-form", data => {
  const budget = amount(data, "budget");
  const extra = amount(data, "extra");
  if (budget === null || extra === null || extra <= 0) return "Enter what you pay now and an extra amount greater than zero, each no more than $1 billion.";
  const result = plannerCards();
  if (result.error) return result.error;
  if (result.cards.every(card => card.balance === 0)) return "These cards have no balance to pay off.";
  const payoff = total => estimatePaymentPlan(result.cards, total, 0, 1200, "apr");
  const now = payoff(budget);
  const more = payoff(budget + extra);
  const months = count => `${count.toLocaleString("en-US")} month${count === 1 ? "" : "s"}`;
  const notes = "This pays minimums first, then the highest APR. It assumes the extra pay arrives every month, fixed APRs and minimums, and no new purchases or fees. Use take-home pay, after taxes and work costs. This is not a promise of a job, earnings or a score change.";
  if (more.status === "minimums") return `Even with ${money(extra)} extra, the budget does not cover the entered minimums (estimated ${money(more.minimumTotal)}). Contact your creditors about hardship options before relying on extra work alone.`;
  if (more.status !== "reached") return "Even with the extra pay, this budget does not pay the cards off within 1,200 months. Contact your creditors about hardship options.";
  const after = `With ${money(extra)} extra a month: ${months(more.months)}, ${money(more.totalInterest)} interest`;
  if (now.status === "minimums") return `Now: your budget does not cover the entered minimums (estimated ${money(now.minimumTotal)})\n${after}\n\nThe extra pay would cover your minimums and pay the cards off.\n\n${notes}`;
  if (now.status !== "reached") return `Now: this budget does not pay the cards off within 1,200 months\n${after}\n\n${notes}`;
  return `Now: ${months(now.months)}, ${money(now.totalInterest)} interest\n${after}\n\nThat is ${months(now.months - more.months)} sooner and ${money(now.totalInterest - more.totalInterest)} less in modeled interest.\n\n${notes}`;
});

registerTool("goodwill-form", data => {
  const creditor = data.get("creditor").trim();
  const context = data.get("context").trim();
  const steps = data.get("steps").trim();
  if (!creditor || !context || !steps) return "Complete each field with truthful information before drafting.";
  const [year, month] = data.get("date").split("-");
  if (!year || !month) return "Enter the month and year of the late payment.";
  return `Dear ${creditor},\n\nI am writing to request a goodwill review of the late payment reported for ${month}/${year}. ${context}\n\nSince then, ${steps}\n\nIf your policies permit, would you consider a goodwill adjustment to your reporting of this late payment? I understand that you may decline this request. Thank you for your time and consideration.\n\nSincerely,\n[Your name]\n\nReview and edit for accuracy before sending. Use the creditor's verified contact details; do not include sensitive account information in this tool.`;
});

registerTool("profile-form", data => {
  const actions = [];
  if (data.get("pastDue") === "yes") actions.push("Review past-due accounts and contact creditors about affordable options.");
  if (data.get("pastDue") === "unsure") actions.push("Check whether any accounts are past due.");
  if (data.get("reviewed") !== "yes") actions.push("Review all three credit reports for inaccurate or unfamiliar information.");
  if (data.get("inquiries") !== "no") actions.push("Review recent inquiries and avoid unnecessary applications; not all inquiries affect scores.");
  actions.push("Use the card planner above to review overall and individual utilization.");
  return `Areas to review:\n• ${actions.join("\n• ")}\n\nCredit history length, account mix and other factors may also matter. This is not a credit score or a complete assessment.`;
});

registerTool("guardian-form", data => {
  const habits = [
    ["due", "Before each due date: check the amount due and arrange a payment you can afford; consider alerts or autopay if appropriate."],
    ["balances", "Each month: review balances and upcoming statements; keep essential expenses and minimum payments in view."],
    ["reports", "Periodically: review your credit reports for errors or unfamiliar accounts."],
    ["security", "Periodically: check account alerts, passwords and unfamiliar activity."]
  ];
  const selected = habits.filter(([key]) => data.has(key)).map(([, text]) => `• ${text}`);
  return selected.length
    ? `Your checklist:\n${selected.join("\n")}\n\nCopy this checklist to a place you trust or set your own reminders. Nothing is saved here.`
    : "Select at least one habit to create a checklist.";
});

function clearPlannerToolResults() {
  ["timeline-form", "optimizer-form", "compare-form", "income-form"].forEach(id => {
    showResult(document.getElementById(id), "");
  });
}

cardList.addEventListener("input", clearPlannerToolResults);
document.getElementById("add-card").addEventListener("click", clearPlannerToolResults);
cardList.addEventListener("click", event => {
  if (event.target.closest(".remove-card")) clearPlannerToolResults();
});
document.querySelectorAll(".target-button").forEach(button => {
  button.addEventListener("click", clearPlannerToolResults);
});

document.querySelectorAll(".goal-links a").forEach(link => {
  link.addEventListener("click", event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const tool = document.getElementById(link.hash.slice(1));
    tool.open = true;
    if (location.hash !== link.hash) history.pushState(null, "", link.hash);
    const summary = tool.querySelector("summary");
    summary.focus({ preventScroll: true });
    summary.scrollIntoView({ block: "start" });
  });
});

function openLinkedTool() {
  const tool = document.getElementById(location.hash.slice(1));
  if (tool && tool.matches("details.tool-card")) tool.open = true;
}

window.addEventListener("hashchange", openLinkedTool);
openLinkedTool();
