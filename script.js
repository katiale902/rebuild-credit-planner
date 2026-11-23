
/*
 * REBUILD — Multi-Card Credit Planner
 * Version 0.2
 *
 * All calculations run locally in the browser.
 * No financial information is transmitted or stored.
 */

const cardList = document.getElementById("card-list");
const addCardButton = document.getElementById("add-card");
const calculateButton = document.getElementById("calculate");
const targetInput = document.getElementById("target");
const errorOutput = document.getElementById("error");

const overallOutput =
  document.getElementById("overall-utilization");
const progressOutput =
  document.getElementById("overall-progress");
const balanceOutput =
  document.getElementById("total-balance");
const limitOutput =
  document.getElementById("total-limit");
const paymentOutput =
  document.getElementById("payment-needed");
const explanationOutput =
  document.getElementById("explanation");
const breakdownOutput =
  document.getElementById("card-breakdown");
const cardCountOutput =
  document.getElementById("card-count");

let nextCardId = 1;

const formatMoney = (value) =>
  value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
  });

function createField(labelText, className, placeholder, min) {
  const field = document.createElement("div");
  field.className = "field";

  const label = document.createElement("label");
  const input = document.createElement("input");

  const inputId = `field-${nextCardId}-${className}`;

  label.htmlFor = inputId;
  label.textContent = labelText;

  input.id = inputId;
  input.className = className;
  input.type = "number";
  input.min = String(min);
  input.step = "0.01";
  input.placeholder = placeholder;

  field.append(label, input);
  return field;
}

function addCard() {
  const cardId = nextCardId++;

  const entry = document.createElement("div");
  entry.className = "card-entry";
  entry.dataset.cardId = String(cardId);

  const header = document.createElement("div");
  header.className = "card-entry-header";

  const title = document.createElement("h3");
  title.textContent = `Card ${cardId}`;

  const removeButton = document.createElement("button");
  removeButton.type = "button";
  removeButton.className = "remove-button";
  removeButton.textContent = "Remove";
  removeButton.setAttribute(
    "aria-label",
    `Remove card ${cardId}`
  );

  removeButton.addEventListener("click", () => {
    entry.remove();
    updateCardCount();
    clearResults();
  });

  header.append(title, removeButton);

  const nameField = document.createElement("div");
  nameField.className = "field";

  const nameLabel = document.createElement("label");
  nameLabel.htmlFor = `card-name-${cardId}`;
  nameLabel.textContent = "Card nickname";

  const nameInput = document.createElement("input");
  nameInput.id = `card-name-${cardId}`;
  nameInput.className = "card-name";
  nameInput.type = "text";
  nameInput.maxLength = 40;
  nameInput.placeholder = "e.g. Everyday card";

  nameField.append(nameLabel, nameInput);

  const numbers = document.createElement("div");
  numbers.className = "field-grid";

  numbers.append(
    createField("Current balance ($)", "card-balance", "4200", 0),
    createField("Credit limit ($)", "card-limit", "5000", 0.01)
  );

  entry.append(header, nameField, numbers);
  cardList.append(entry);

  updateCardCount();
  clearResults();
}

function updateCardCount() {
  const count = cardList.querySelectorAll(".card-entry").length;
  cardCountOutput.textContent =
    `${count} ${count === 1 ? "card" : "cards"}`;
}

function clearResults() {
  overallOutput.textContent = "—";
  progressOutput.style.width = "0%";
  balanceOutput.textContent = "—";
  limitOutput.textContent = "—";
  paymentOutput.textContent = "—";
  explanationOutput.textContent =
    "Enter your card details and calculate your plan.";
  breakdownOutput.replaceChildren();
  errorOutput.textContent = "";
}

function readCards() {
  const entries = [
    ...cardList.querySelectorAll(".card-entry")
  ];

  if (entries.length === 0) {
    throw new Error("Add at least one credit card.");
  }

  return entries.map((entry, index) => {
    const nameInput = entry.querySelector(".card-name");
    const balanceInput = entry.querySelector(".card-balance");
    const limitInput = entry.querySelector(".card-limit");

    const balanceText = balanceInput.value.trim();
    const limitText = limitInput.value.trim();

    const balance = Number(balanceText);
    const limit = Number(limitText);

    if (
      balanceText === "" ||
      limitText === "" ||
      !Number.isFinite(balance) ||
      !Number.isFinite(limit) ||
      balance < 0 ||
      limit <= 0
    ) {
      throw new Error(
        `Check the balance and credit limit for card ${index + 1}.`
      );
    }

    return {
      name: nameInput.value.trim() || `Card ${index + 1}`,
      balance,
      limit,
      utilization: (balance / limit) * 100
    };
  });
}

function createBreakdownCard(card) {
  const element = document.createElement("article");
  element.className = "breakdown-card";

  const title = document.createElement("h3");
  title.textContent = card.name;

  const value = document.createElement("p");
  value.className = "breakdown-value";
  value.textContent = `${card.utilization.toFixed(1)}%`;

  const bar = document.createElement("div");
  bar.className = "mini-progress";
  bar.setAttribute("aria-hidden", "true");

  const fill = document.createElement("div");
  fill.className = "mini-progress-fill";
  fill.style.width = `${Math.min(card.utilization, 100)}%`;
  bar.append(fill);

  const detail = document.createElement("p");
  detail.className = "breakdown-detail";
  detail.textContent =
    `${formatMoney(card.balance)} balance / ` +
    `${formatMoney(card.limit)} limit`;

  element.append(title, value, bar, detail);
  return element;
}

function calculatePlan() {
  try {
    const cards = readCards();
    const target = Number(targetInput.value);

    const totalBalance = cards.reduce(
      (sum, card) => sum + card.balance, 0
    );

    const totalLimit = cards.reduce(
      (sum, card) => sum + card.limit, 0
    );

    const utilization =
      (totalBalance / totalLimit) * 100;

    const targetBalance = totalLimit * (target / 100);

    const paymentNeeded = Math.max(
      0,
      Math.ceil(
        (totalBalance - targetBalance) * 100 - 0.000001
      ) / 100
    );

    overallOutput.textContent =
      `${utilization.toFixed(1)}%`;

    progressOutput.style.width =
      `${Math.min(utilization, 100)}%`;

    balanceOutput.textContent =
      formatMoney(totalBalance);

    limitOutput.textContent =
      formatMoney(totalLimit);

    paymentOutput.textContent =
      formatMoney(paymentNeeded);

    explanationOutput.textContent =
      paymentNeeded > 0
        ? `Reducing your combined balances by ` +
          `${formatMoney(paymentNeeded)} would bring ` +
          `overall utilization to ${target}% or lower, ` +
          `assuming no other changes.`
        : `Your combined utilization is already at ` +
          `or below ${target}%.`;

    breakdownOutput.replaceChildren(
      ...cards.map(createBreakdownCard)
    );

    errorOutput.textContent = "";
  } catch (error) {
    clearResults();
    errorOutput.textContent = error.message;
  }
}

addCardButton.addEventListener("click", addCard);
calculateButton.addEventListener("click", calculatePlan);

targetInput.addEventListener("change", () => {
  if (overallOutput.textContent !== "—") {
    calculatePlan();
  }
});

// Avoid displaying results calculated from old inputs.
cardList.addEventListener("input", clearResults);

// Start with one empty card.
addCard();
