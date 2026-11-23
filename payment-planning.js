function estimatePaymentPlan(cards, monthlyBudget, target, maxMonths = 1200) {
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
    const order = amounts.map((card, index) => ({ card, index }))
      .sort((a, b) => b.card.balance / b.card.limit - a.card.balance / a.card.limit);
    for (const { card, index } of order) {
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

if (typeof module !== "undefined" && module.exports) {
  module.exports = { estimatePaymentPlan };
}
