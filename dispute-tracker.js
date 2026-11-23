const disputeForm = document.getElementById("dispute-form");
const disputeEntries = document.getElementById("dispute-entries");
const disputes = [];

const responseGuidance = {
  pending: "No response recorded yet. Keep copies of your correspondence and check the response date you entered.",
  corrected: "You marked this item corrected. Review your updated reports to confirm the correction appears where expected.",
  deleted: "You marked this item deleted. Review reports from each bureau to confirm the result.",
  updated: "You marked this item updated. Compare the updated details with your records.",
  verified: "You marked this item verified as reported. Compare the response with your submission and supporting records; this tracker cannot determine whether an investigation was adequate.",
  other: "Record the response details and compare them with your reports and supporting records."
};

function daysBetween(first, second) {
  const toUTC = value => {
    const [year, month, day] = value.split("-").map(Number);
    return Date.UTC(year, month - 1, day);
  };
  return Math.round((toUTC(second) - toUTC(first)) / 86400000);
}

function renderDisputes() {
  disputeEntries.replaceChildren();
  if (!disputes.length) return;
  const heading = document.createElement("h4");
  heading.textContent = "Entries in this session";
  disputeEntries.append(heading);
  disputes.forEach((dispute, index) => {
    const item = document.createElement("article");
    item.className = "dispute-entry";
    item.setAttribute("aria-label", `Dispute entry ${index + 1}: ${dispute.account}`);
    const title = document.createElement("h5");
    title.textContent = `${dispute.account} — ${dispute.recipient}`;
    const details = document.createElement("p");
    details.textContent = `Sent: ${dispute.sent}. Due date entered: ${dispute.due || "not entered"}. Status: ${dispute.status}. Outcome: ${dispute.outcome}.`;
    const guidance = document.createElement("p");
    guidance.textContent = dispute.guidance;
    const evidence = document.createElement("p");
    evidence.textContent = dispute.evidence ? `Evidence notes: ${dispute.evidence}` : "No evidence notes entered.";
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Remove entry";
    remove.setAttribute("aria-label", `Remove dispute entry for ${dispute.account}`);
    remove.addEventListener("click", () => {
      disputes.splice(index, 1);
      renderDisputes();
    });
    item.append(title, details, guidance, evidence, remove);
    disputeEntries.append(item);
  });
}

disputeForm.addEventListener("input", () => {
  disputeForm.querySelector(".tool-result").textContent = "";
});
disputeForm.addEventListener("change", () => {
  disputeForm.querySelector(".tool-result").textContent = "";
});

disputeForm.addEventListener("submit", event => {
  event.preventDefault();
  const data = new FormData(disputeForm);
  const sent = data.get("sent");
  const due = data.get("due");
  if (due && due < sent) {
    disputeForm.querySelector(".tool-result").textContent =
      "The entered response due date is before the date sent. Check the dates.";
    return;
  }

  const outcome = data.get("outcome");
  let dateGuidance = "No response deadline was entered. Check the applicable response deadline using an authoritative source.";
  if (due) {
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const days = daysBetween(today, due);
    dateGuidance = days < 0
      ? `The response date you entered passed ${Math.abs(days)} day${Math.abs(days) === 1 ? "" : "s"} ago. Check the status and the applicable rules.`
      : days === 0
        ? "The response date you entered is today. Check the status and the applicable rules."
        : `The response date you entered is in ${days} day${days === 1 ? "" : "s"}.`;
  }

  disputes.unshift({
    account: data.get("account").trim(),
    recipient: data.get("recipient").trim(),
    sent,
    due,
    status: data.get("status"),
    outcome: data.get("outcome"),
    guidance: `${dateGuidance} ${responseGuidance[outcome]}`,
    evidence: data.get("evidence").trim()
  });
  disputeForm.querySelector(".tool-result").textContent =
    "Entry added for this session only. It is not saved and no reminder will be sent.";
  renderDisputes();
});
