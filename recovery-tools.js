/*
 * Recovery tools use only in-memory, user-supplied information.
 * The existing planner supplies readCards(), target, and money().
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
  const needed = Math.ceil(Math.max(0, balance - limit * target / 100) * 100 - 0.000001) / 100;
  if (needed === 0) return `Your current combined utilization is already at or below ${target}%. Continue making required payments.`;
  const months = Math.ceil(Math.round(needed * 100) / Math.round(monthly * 100));
  return `About ${months.toLocaleString("en-US")} month${months === 1 ? "" : "s"} to reduce balances by ${money(needed)} and reach ${target}% combined utilization, if ${money(monthly)} reduces principal each month. This is not a score timeline. Interest, fees, purchases, changing limits and reporting delays can change the result. Include required payments in your budget and prioritize essentials.`;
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

registerTool("bureau-form", data => {
  if (!data.get("account").trim()) return "Enter an account nickname.";
  const names = ["Equifax", "Experian", "TransUnion"];
  const fields = [
    { title: "Status", suffix: "", format: value => value },
    { title: "Balance", suffix: "Balance", format: value => money(Number(value)) },
    { title: "Last reported date", suffix: "Date", format: value => value }
  ];
  let compared = 0;
  const lines = fields.map(field => {
    const values = names.map(name => data.get(name.toLowerCase() + field.suffix).trim());
    const known = values.map((value, index) => ({ name: names[index], value })).filter(item => item.value);
    if (known.length >= 2) compared++;
    const same = known.every(item => item.value.toLowerCase() === known[0].value.toLowerCase());
    const result = known.length < 2 ? "not enough information to compare" : same ? "match" : "differ";
    const missing = names.filter((name, index) => !values[index]);
    return `${field.title}: ${result}${known.length ? ` (${known.map(item => `${item.name}: ${field.format(item.value)}`).join("; ")})` : ""}.${missing.length ? ` Unknown: ${missing.join(", ")}.` : ""}`;
  });
  if (!compared) return "Enter the same field for at least two bureaus to compare them. Leave unknown fields blank.";
  return `${data.get("account").trim()}:\n${lines.join("\n")}\n\nDifferences can reflect reporting dates, formatting, or a lender not reporting to every bureau. Check account identifiers on the actual reports; dispute information you believe is inaccurate with each bureau reporting it.`;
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
  let remaining = budget;
  const cards = [...result.cards].sort((a, b) => b.utilization - a.utilization);
  const allocations = cards.map(card => {
    const payment = Math.min(remaining, card.balance);
    remaining = Math.max(0, remaining - payment);
    return `${card.name}: ${money(payment)} (balance after: ${money(card.balance - payment)})`;
  });
  return `Illustrative highest-utilization-first allocation:\n${allocations.join("\n")}${remaining > 0.000001 ? `\nUnallocated: ${money(remaining)}.` : ""}\n\nThis simple scenario does not account for minimum payments, interest rates, fees, new purchases or statement dates. Cover required minimums first. It does not guarantee a score change and may not minimize interest.`;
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
  ["timeline-form", "optimizer-form"].forEach(id => {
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
