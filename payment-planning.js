const paymentOrders = {
  utilization: (a, b) => b.balance / b.limit - a.balance / a.limit,
  apr: (a, b) => b.apr - a.apr,
  balance: (a, b) => a.balance - b.balance
};

function estimatePaymentPlan(cards, monthlyBudget, target, maxMonths = 1200, order = "utilization") {
  const amounts = cards.map(card => ({
    name: card.name,
    balance: Math.round(card.balance * 100),
    limit: Math.round(card.limit * 100),
    apr: card.apr,
    minimum: Math.round(card.minimum * 100)
  }));
  const budget = Math.round(monthlyBudget * 100);
  const totalLimit = amounts.reduce((sum, card) => sum + card.limit, 0);
  const totalBalance = () => amounts.reduce((sum, card) => sum + card.balance, 0);
  const reached = () => totalBalance() * 100 <= totalLimit * target;
  const startsAtTarget = reached();
  let totalInterest = 0;
  let firstMonth;

  for (let month = 1; month <= maxMonths; month++) {
    let remaining = budget;
    let monthInterest = 0;
    for (const card of amounts) {
      const interest = Math.round(card.balance * card.apr / 1200);
      card.balance += interest;
      monthInterest += interest;
      if (!Number.isSafeInteger(card.balance)) return { status: "unbounded" };
    }
    const minimums = amounts.map(card => Math.min(card.minimum, card.balance));
    const minimumTotal = minimums.reduce((sum, value) => sum + value, 0);
    if (minimumTotal > budget) {
      return { status: "minimums", month, minimumTotal: minimumTotal / 100 };
    }
    const payments = minimums.slice();
    minimums.forEach((value, index) => {
      amounts[index].balance -= value;
      remaining -= value;
    });
    const ranked = amounts.map((card, index) => ({ card, index }))
      .sort((a, b) => paymentOrders[order](a.card, b.card));
    for (const { card, index } of ranked) {
      const extra = Math.min(remaining, card.balance);
      card.balance -= extra;
      payments[index] += extra;
      remaining -= extra;
    }
    totalInterest += monthInterest;
    if (!firstMonth) {
      firstMonth = {
        interest: monthInterest / 100,
        unused: remaining / 100,
        cards: amounts.map((card, index) => ({
          name: card.name,
          payment: payments[index] / 100,
          balance: card.balance / 100
        }))
      };
    }
    if (startsAtTarget || reached()) {
      return { status: "reached", months: startsAtTarget ? 0 : month, totalInterest: totalInterest / 100, firstMonth };
    }
  }
  return { status: "horizon", months: maxMonths, firstMonth };
}

// Months and modeled interest to pay every card to zero, for each order.
function comparePayoffOrders(cards, monthlyBudget) {
  return Object.keys(paymentOrders).map(order => ({
    order, ...estimatePaymentPlan(cards, monthlyBudget, 0, 1200, order)
  }));
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { estimatePaymentPlan, comparePayoffOrders };
}
