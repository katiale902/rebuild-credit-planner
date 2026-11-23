const savedPlanKey = "rebuild-card-plan-v1";
const savePlan = document.getElementById("save-plan");
const saveStatus = document.getElementById("save-status");
const cardFields = ["name", "balance", "limit", "apr", "minimum"];

function saveCardPlan() {
  if (!savePlan.checked) return;
  const cards = [...cardList.querySelectorAll(".account-card")].map(card =>
    Object.fromEntries(cardFields.map(field => [field, card.querySelector(`.${field}`).value]))
  );
  try {
    localStorage.setItem(savedPlanKey, JSON.stringify({ cards, target }));
    saveStatus.textContent = "Card plan saved on this device.";
  } catch (error) {
    savePlan.checked = false;
    saveStatus.textContent = "Could not save your card plan. Check browser storage settings; existing saved data may still be present.";
  }
}

function restoreCardPlan() {
  let stored;
  try {
    stored = localStorage.getItem(savedPlanKey);
  } catch (error) {
    saveStatus.textContent = "Browser storage is unavailable. Your card plan cannot be restored or saved.";
    return;
  }
  if (stored === null) return;
  let plan;
  try {
    plan = JSON.parse(stored);
  } catch (error) {
    saveStatus.textContent = "Saved card plan could not be read. Use Delete saved card plan to remove it.";
    return;
  }
  if (!plan || !Array.isArray(plan.cards) ||
      ![5, 10, 30].includes(plan.target) ||
      !plan.cards.every(card => card && cardFields.every(field =>
        typeof card[field] === "string" && card[field].length <= 100))) {
    saveStatus.textContent = "Saved card plan has an invalid format. Use Delete saved card plan to remove it.";
    return;
  }
  cardList.replaceChildren();
  plan.cards.forEach(card => {
    addCard();
    const element = cardList.lastElementChild;
    cardFields.forEach(field => { element.querySelector(`.${field}`).value = card[field]; });
    element.querySelector(".name").dispatchEvent(new Event("input", { bubbles: true }));
  });
  document.querySelector(`.target-button[data-target="${plan.target}"]`).click();
  savePlan.checked = true;
  saveStatus.textContent = "Saved card plan restored on this device.";
}

restoreCardPlan();

savePlan.addEventListener("change", () => {
  if (savePlan.checked) {
    saveCardPlan();
    return;
  }
  try {
    localStorage.removeItem(savedPlanKey);
    saveStatus.textContent = "Saved card plan deleted. Current entries remain until you leave or refresh.";
  } catch (error) {
    saveStatus.textContent = "Could not delete the saved card plan. Check browser storage settings.";
  }
});

document.getElementById("delete-plan").addEventListener("click", () => {
  try {
    localStorage.removeItem(savedPlanKey);
    savePlan.checked = false;
    saveStatus.textContent = "Saved card plan deleted. Current entries remain until you leave or refresh.";
  } catch (error) {
    saveStatus.textContent = "Could not delete the saved card plan. Check browser storage settings.";
  }
});

cardList.addEventListener("input", saveCardPlan);
cardList.addEventListener("click", event => {
  if (event.target.closest(".remove-card")) saveCardPlan();
});
document.getElementById("add-card").addEventListener("click", saveCardPlan);
document.querySelectorAll(".target-button").forEach(button => {
  button.addEventListener("click", saveCardPlan);
});
