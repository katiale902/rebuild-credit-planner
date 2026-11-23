
/*
 * REBUILD v0.3
 * Premium dashboard / multi-card planner
 * Browser-only calculations; optional local card-plan storage.
 */

const cardList = document.getElementById("card-list");
const breakdown = document.getElementById("card-breakdown");
const error = document.getElementById("error");

const overall = document.getElementById("overall-utilization");
const ringNumber = document.getElementById("ring-number");
const ring = document.getElementById("utilization-ring");
const progress = document.getElementById("overall-progress");
const totalBalanceOutput = document.getElementById("total-balance");
const totalLimitOutput = document.getElementById("total-limit");
const paymentOutput = document.getElementById("payment-needed");
const explanation = document.getElementById("explanation");

let nextId = 1;
let target = 30;

const money = value => value.toLocaleString("en-US", {
  style: "currency",
  currency: "USD"
});

function resetResults() {
  overall.textContent = "—";
  ringNumber.textContent = "—";
  ring.style.background = "#e3eae5";
  ring.setAttribute("aria-label", "Utilization chart awaiting calculation");
  progress.style.width = "0%";
  totalBalanceOutput.textContent = "—";
  totalLimitOutput.textContent = "—";
  paymentOutput.textContent = "—";
  explanation.textContent =
    "Add your cards and calculate to see your payment target.";
  breakdown.replaceChildren();
}

function makeInput(labelText, type, className, placeholder, id) {
  const wrapper = document.createElement("div");
  wrapper.className = "field";

  const label = document.createElement("label");
  label.textContent = labelText;
  label.htmlFor = id;

  const input = document.createElement("input");
  input.type = type;
  input.className = className;
  input.id = id;
  input.placeholder = placeholder;

  if (type === "number") {
    input.min = className === "limit" ? "0.01" : "0";
    input.step = "0.01";
    input.inputMode = "decimal";
  } else {
    input.maxLength = 40;
  }

  wrapper.append(label, input);
  return wrapper;
}

function addCard() {
  const id = nextId++;

  const card = document.createElement("div");
  card.className = "account-card";
  card.setAttribute("role", "group");
  card.setAttribute("aria-labelledby", `account-title-${id}`);

  const summary = document.createElement("div");
  summary.className = "account-summary";

  const icon = document.createElement("span");
  icon.className = "account-icon";
  icon.textContent = "▭";
  icon.setAttribute("aria-hidden", "true");

  const info = document.createElement("div");
  info.className = "account-info";

  const title = document.createElement("strong");
  title.className = "account-name";
  title.id = `account-title-${id}`;
  title.textContent = `Card ${id}`;

  const detail = document.createElement("span");
  detail.className = "account-detail";
  detail.textContent = "Enter balance and limit";

  info.append(title, detail);

  const badge = document.createElement("span");
  badge.className = "util-badge";
  badge.textContent = "—";

  summary.append(icon, info, badge);

  const fields = document.createElement("div");
  fields.className = "account-fields";

  const nameField = makeInput(
    "Nickname", "text", "name", "Everyday card", `name-${id}`
  );
  const balanceField = makeInput(
    "Balance ($)", "number", "balance", "4200", `balance-${id}`
  );
  const limitField = makeInput(
    "Limit ($)", "number", "limit", "5000", `limit-${id}`
  );
  const aprField = makeInput(
    "Purchase APR (%)", "number", "apr", "19.99", `apr-${id}`
  );
  const minimumField = makeInput(
    "Monthly minimum ($)", "number", "minimum", "35", `minimum-${id}`
  );

  fields.append(nameField, balanceField, limitField, aprField, minimumField);

  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "remove-card";
  remove.textContent = "Remove card";
  remove.setAttribute("aria-label", `Remove card ${id}`);

  remove.addEventListener("click", () => {
    card.remove();
    resetResults();
    error.textContent = "";
    document.getElementById("add-card").focus();
  });

  card.append(summary, fields, remove);
  cardList.append(card);

  card.addEventListener("input", () => {
    const name = card.querySelector(".name").value.trim();
    const balanceText = card.querySelector(".balance").value;
    const limitText = card.querySelector(".limit").value;

    title.textContent = name || `Card ${id}`;

    const b = Number(balanceText);
    const l = Number(limitText);

    if (
      balanceText !== "" &&
      limitText !== "" &&
      Number.isFinite(b) &&
      Number.isFinite(l) &&
      b >= 0 && l > 0
    ) {
      const percent = b / l * 100;
      badge.textContent = percent.toFixed(1) + "%";
      badge.classList.toggle("high", percent > 30);
      detail.textContent = `${money(b)} of ${money(l)}`;
    } else {
      badge.textContent = "—";
      badge.classList.remove("high");
      detail.textContent = "Enter balance and limit";
    }

    resetResults();
    error.textContent = "";
  });
}

function readCards() {
  const elements = [...cardList.querySelectorAll(".account-card")];

  if (!elements.length) {
    throw new Error("Add at least one card.");
  }

  return elements.map((element, index) => {
    const name = element.querySelector(".name").value.trim()
      || `Card ${index + 1}`;
    const balanceText = element.querySelector(".balance").value.trim();
    const limitText = element.querySelector(".limit").value.trim();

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
      throw new Error(`Enter valid amounts for ${name}.`);
    }

    return {
      name,
      balance,
      limit,
      aprText: element.querySelector(".apr").value.trim(),
      minimumText: element.querySelector(".minimum").value.trim(),
      utilization: balance / limit * 100
    };
  });
}

function makeInsight(card) {
  const article = document.createElement("article");
  article.className = "insight-card";

  const title = document.createElement("h3");
  title.textContent = card.name;

  const value = document.createElement("div");
  value.className = "insight-value";
  value.textContent = card.utilization.toFixed(1) + "%";

  const track = document.createElement("div");
  track.className = "insight-track";
  track.setAttribute("aria-hidden", "true");

  const fill = document.createElement("div");
  fill.className = "insight-fill";
  fill.style.width = Math.min(card.utilization, 100) + "%";

  if (card.utilization > 30) {
    fill.style.background = "#bc6b62";
  }

  track.append(fill);

  const detail = document.createElement("p");
  detail.textContent =
    `${money(card.balance)} balance / ${money(card.limit)} limit`;

  article.append(title, value, track, detail);
  return article;
}

function calculate() {
  try {
    const cards = readCards();

    const balance = cards.reduce((sum, c) => sum + c.balance, 0);
    const limit = cards.reduce((sum, c) => sum + c.limit, 0);
    const utilization = balance / limit * 100;

    const rawPayment = Math.max(0, balance - limit * target / 100);
    const payment = Math.ceil(rawPayment * 100 - 0.000001) / 100;

    overall.textContent = utilization.toFixed(1) + "%";
    ringNumber.textContent = Math.round(utilization) + "%";

    const displayPercent = Math.min(utilization, 100);
    ring.style.background =
      `conic-gradient(#398b53 0% ${displayPercent}%, ` +
      `#e3eae5 ${displayPercent}% 100%)`;

    ring.setAttribute(
      "aria-label",
      `Overall credit utilization ${utilization.toFixed(1)} percent`
    );

    progress.style.width = displayPercent + "%";

    totalBalanceOutput.textContent = money(balance);
    totalLimitOutput.textContent = money(limit);
    paymentOutput.textContent = money(payment);

    explanation.textContent = payment > 0
      ? `Reducing your combined balances by ${money(payment)} ` +
        `would bring overall utilization to ${target}% or lower, ` +
        `assuming no other changes.`
      : `Your combined utilization is already at or below ` +
        `${target}%. No additional payment is needed to meet ` +
        `this mathematical target.`;

    breakdown.replaceChildren(...cards.map(makeInsight));
    error.textContent = "";
  } catch (err) {
    resetResults();
    error.textContent = err.message;
  }
}

document.getElementById("add-card")
  .addEventListener("click", () => {
    addCard();
    cardList.lastElementChild.querySelector(".name").focus();
  });

document.getElementById("calculate")
  .addEventListener("click", calculate);

document.querySelectorAll(".target-button").forEach(button => {
  button.addEventListener("click", () => {
    target = Number(button.dataset.target);

    document.querySelectorAll(".target-button").forEach(item => {
      const selected = item === button;
      item.classList.toggle("selected", selected);
      item.setAttribute("aria-pressed", String(selected));
    });

    if (overall.textContent !== "—") {
      calculate();
    }
  });
});

addCard();
