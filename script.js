
/*
 * REBUILD v0.3
 * Premium dashboard / multi-card planner
 * Browser-only calculations; optional local card-plan storage.
 */

const cardList = document.getElementById("card-list");
const breakdown = document.getElementById("card-breakdown");
const error = document.getElementById("error");

const overall = document.getElementById("overall-utilization");
const caption = document.getElementById("utilization-caption");
const targetMarker = document.getElementById("target-marker");
const targetLabel = document.getElementById("target-label");
const announcement = document.getElementById("snapshot-announcement");
const cardStatus = document.getElementById("card-status");
const undoRemove = document.getElementById("undo-remove");
const progress = document.getElementById("overall-progress");
const totalBalanceOutput = document.getElementById("total-balance");
const totalLimitOutput = document.getElementById("total-limit");
const paymentOutput = document.getElementById("payment-needed");
const explanation = document.getElementById("explanation");

let nextId = 1;
let target = 30;
let removed = null;
let announceTimer;

const money = value => value.toLocaleString("en-US", {
  style: "currency",
  currency: "USD"
});

const paymentTo = (balance, limit) =>
  Math.ceil(Math.max(0, balance - limit * target / 100) * 100 - 0.000001) / 100;

function announce(text) {
  clearTimeout(announceTimer);
  announceTimer = setTimeout(() => { announcement.textContent = text; }, 900);
}

function resetResults() {
  overall.textContent = "—";
  overall.classList.add("empty");
  caption.textContent = "Overall utilization";
  progress.style.width = "0%";
  progress.classList.remove("over");
  totalBalanceOutput.textContent = "—";
  totalLimitOutput.textContent = "—";
  paymentOutput.textContent = "—";
  explanation.textContent =
    "Enter a balance and limit to see your payment target.";
  const empty = document.createElement("p");
  empty.className = "empty-state";
  empty.textContent = "Each card you add appears here with the payment that would bring it to your target.";
  breakdown.replaceChildren(empty);
  clearTimeout(announceTimer);
  announcement.textContent = "";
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
    removed = { card, next: card.nextElementSibling };
    card.remove();
    updateSnapshot();
    cardStatus.textContent = `${title.textContent} removed.`;
    undoRemove.hidden = false;
    undoRemove.focus();
  });

  card.append(summary, fields, remove);
  cardList.append(card);

  card.addEventListener("input", () => {
    title.textContent = card.querySelector(".name").value.trim() || `Card ${id}`;
    remove.setAttribute("aria-label", `Remove ${title.textContent}`);
    updateSnapshot();
  });
}

function readCard(element) {
  const name = element.querySelector(".account-name").textContent;
  const balanceText = element.querySelector(".balance").value.trim();
  const limitText = element.querySelector(".limit").value.trim();
  const balance = Number(balanceText);
  const limit = Number(limitText);
  const valid = balanceText !== "" && limitText !== "" &&
    Number.isFinite(balance) && Number.isFinite(limit) &&
    balance >= 0 && limit > 0;
  const started = ["name", "balance", "limit", "apr", "minimum"].some(field => {
    const input = element.querySelector(`.${field}`);
    return input.value !== "" || input.validity.badInput;
  });

  return {
    element,
    name,
    balance,
    limit,
    valid,
    started,
    aprText: element.querySelector(".apr").value.trim(),
    minimumText: element.querySelector(".minimum").value.trim(),
    utilization: valid ? balance / limit * 100 : 0
  };
}

// Strict: the payment tools need every card to be complete.
function readCards() {
  const elements = [...cardList.querySelectorAll(".account-card")];

  if (!elements.length) {
    throw new Error("Add at least one card.");
  }

  return elements.map(element => {
    const card = readCard(element);
    if (!card.valid) {
      throw new Error(`Enter valid amounts for ${card.name}.`);
    }
    return card;
  });
}

function updateCardSummary(card) {
  const badge = card.element.querySelector(".util-badge");
  badge.textContent = card.valid ? card.utilization.toFixed(1) + "%" : "—";
  badge.classList.toggle("high", card.valid && card.utilization > target);
  card.element.querySelector(".account-detail").textContent = card.valid
    ? `${money(card.balance)} of ${money(card.limit)}`
    : "Enter balance and limit";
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

  fill.classList.toggle("over", card.utilization > target);

  track.append(fill);

  const detail = document.createElement("p");
  detail.textContent =
    `${money(card.balance)} balance / ${money(card.limit)} limit`;

  const payment = paymentTo(card.balance, card.limit);
  const action = document.createElement("p");
  action.className = "insight-action";
  action.textContent = payment > 0
    ? `Pay ${money(payment)} to bring this card to ${target}%`
    : `At or below your ${target}% target`;

  article.append(title, value, track, detail, action);
  return article;
}

// Recalculates on every change. Cards missing a balance or limit are left out
// of the totals and named, so a half-typed card never hides the others.
function updateSnapshot() {
  const all = [...cardList.querySelectorAll(".account-card")].map(readCard);
  all.forEach(updateCardSummary);
  targetMarker.style.left = target + "%";
  targetLabel.textContent = `Your target: ${target}%`;

  const skipped = all.filter(card => !card.valid && card.started);
  error.textContent = skipped.length
    ? `Not counted yet: ${skipped.map(card => card.name).join(", ")}. Enter a balance of 0 or more and a limit above 0.`
    : "";

  const cards = all.filter(card => card.valid);
  if (!cards.length) {
    resetResults();
    return;
  }

  const balance = cards.reduce((sum, c) => sum + c.balance, 0);
  const limit = cards.reduce((sum, c) => sum + c.limit, 0);
  const utilization = balance / limit * 100;
  const payment = paymentTo(balance, limit);

  overall.textContent = utilization.toFixed(1) + "%";
  overall.classList.remove("empty");
  caption.textContent = "Overall utilization across " +
    (cards.length === 1 ? "1 card" : `${cards.length} cards`);
  progress.style.width = Math.min(utilization, 100) + "%";
  progress.classList.toggle("over", utilization > target);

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

  breakdown.replaceChildren(...cards.slice()
    .sort((a, b) => b.utilization - a.utilization)
    .map(makeInsight));
  announce(`Overall utilization ${utilization.toFixed(1)}%. Payment to reach ${target}%: ${money(payment)}.`);
}

const exampleCards = [
  { name: "Everyday card", balance: "2100", limit: "5000", apr: "24.99", minimum: "65" },
  { name: "Store card", balance: "720", limit: "900", apr: "29.99", minimum: "30" },
  { name: "Travel card", balance: "1480", limit: "6000", apr: "17.49", minimum: "45" }
];

function forgetRemoved() {
  removed = null;
  undoRemove.hidden = true;
}

function loadExample() {
  const entered = [...cardList.querySelectorAll(".account-card")]
    .some(element => readCard(element).started);
  if (entered && !window.confirm("Replace the cards you entered with fictional example cards?")) return;
  forgetRemoved();
  cardList.replaceChildren();
  exampleCards.forEach(example => {
    addCard();
    const element = cardList.lastElementChild;
    Object.entries(example).forEach(([field, value]) => {
      element.querySelector(`.${field}`).value = value;
    });
    element.querySelector(".name").dispatchEvent(new Event("input", { bubbles: true }));
  });
  cardStatus.textContent = "Fictional example loaded. Change any number to see the result update.";
  const planner = document.getElementById("card-planner");
  planner.focus({ preventScroll: true });
  planner.scrollIntoView({ block: "start" });
}

document.getElementById("load-example").addEventListener("click", loadExample);

undoRemove.addEventListener("click", () => {
  if (!removed) return;
  const { card, next } = removed;
  cardList.insertBefore(card, next && next.isConnected ? next : null);
  forgetRemoved();
  cardStatus.textContent = `${card.querySelector(".account-name").textContent} restored.`;
  // Bubbles to the card list so optional saving picks up the restored card.
  card.querySelector(".name").dispatchEvent(new Event("input", { bubbles: true }));
  card.querySelector(".name").focus();
});

document.getElementById("add-card")
  .addEventListener("click", () => {
    addCard();
    cardList.lastElementChild.querySelector(".name").focus();
  });

document.querySelectorAll(".target-button").forEach(button => {
  button.addEventListener("click", () => {
    target = Number(button.dataset.target);

    document.querySelectorAll(".target-button").forEach(item => {
      const selected = item === button;
      item.classList.toggle("selected", selected);
      item.setAttribute("aria-pressed", String(selected));
    });

    updateSnapshot();
  });
});

addCard();
updateSnapshot();
