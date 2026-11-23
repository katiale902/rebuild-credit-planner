
// REBUILD — Credit Utilization Planner
// Version 0.1
//
// Calculator functionality will be implemented next.
//
// Privacy principle:
// All calculations will run locally in the user's browser.
// No account or financial data transmission required.


/*
 * REBUILD — Credit Utilization Planner
 * Version 0.1
 *
 * Privacy-first: calculations run entirely
 * in the user's browser.
 */

const balanceInput = document.getElementById("balance");
const limitInput = document.getElementById("limit");
const targetInput = document.getElementById("target");

const calculateButton = document.getElementById("calculate");
const errorMessage = document.getElementById("error");

const utilizationOutput = document.getElementById("utilization");
const paymentOutput = document.getElementById("payment");
const explanationOutput = document.getElementById("explanation");
const progressFill = document.getElementById("progress-fill");

const formatMoney = (amount) =>
  amount.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
  });

function calculateUtilization() {
  const balanceText = balanceInput.value.trim();
  const limitText = limitInput.value.trim();

  const balance = Number(balanceText);
  const creditLimit = Number(limitText);
  const target = Number(targetInput.value);

  // Validate the user's inputs.
  if (
    balanceText === "" ||
    limitText === "" ||
    !Number.isFinite(balance) ||
    !Number.isFinite(creditLimit) ||
    balance < 0 ||
    creditLimit <= 0 ||
    !Number.isFinite(target)
  ) {
    showError("Enter a valid balance and credit limit.");
    return;
  }

  clearError();

  // Credit utilization as a percentage.
  const utilization = (balance / creditLimit) * 100;

  // Maximum balance allowed at the selected target.
  const targetBalance = creditLimit * (target / 100);

  // Additional payment needed to reach the target.
  const paymentNeeded = Math.max(
    0,
    Math.ceil((balance - targetBalance) * 100 - 0.000001) / 100
  );

  // Update the results.
  utilizationOutput.textContent = `${utilization.toFixed(1)}%`;
  paymentOutput.textContent = formatMoney(paymentNeeded);

  // The visual bar stops at 100%, even if utilization exceeds it.
  progressFill.style.width = `${Math.min(utilization, 100)}%`;

  if (paymentNeeded === 0) {
    explanationOutput.textContent =
      `You're already at or below ${target}% utilization. ` +
      `No additional payment is needed to reach this target.`;
  } else {
    explanationOutput.textContent =
      `Pay ${formatMoney(paymentNeeded)} to reach ${target}% ` +
      `utilization, assuming no new purchases, interest, fees, ` +
      `or changes to your credit limit.`;
  }
}

function showError(message) {
  errorMessage.textContent = message;

  // Clear old results so invalid inputs cannot leave
  // misleading calculations on the screen.
  utilizationOutput.textContent = "—";
  paymentOutput.textContent = "—";
  explanationOutput.textContent =
    "Correct your numbers to see your results.";
  progressFill.style.width = "0%";
}

function clearError() {
  errorMessage.textContent = "";
}

// Run the calculator when the user clicks the button.
calculateButton.addEventListener(
  "click",
  calculateUtilization
);

// Also update when the target changes.
targetInput.addEventListener(
  "change",
  calculateUtilization
);
