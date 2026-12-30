document.getElementById("print-plan").addEventListener("click", () => {
  const printable = document.getElementById("printable-plan");
  const status = document.getElementById("print-status");
  const results = [...document.querySelectorAll(".tool-card")]
    .map(card => ({
      title: card.querySelector("summary").textContent.trim(),
      // Connected Card Reports has no .tool-result, and is not part of the printout.
      text: card.querySelector(".tool-result")?.textContent.trim() || ""
    }))
    .filter(result => result.text);
  const disputeEntries = [...document.querySelectorAll("#dispute-entries .dispute-entry")];
  if (disputeEntries.length) {
    results.push({
      title: "Dispute & Response Tracker",
      text: disputeEntries.map(entry =>
        [...entry.querySelectorAll("h5, p")].map(node => node.textContent).join("\n")
      ).join("\n\n")
    });
  }
  const hasSnapshot = overall.textContent !== "—";
  if (!hasSnapshot && !results.length) {
    status.textContent = "Add a card balance and limit or generate a toolkit result, before printing.";
    return;
  }
  printable.replaceChildren();
  const heading = document.createElement("h1");
  heading.textContent = "REBUILD action plan";
  printable.append(heading);
  function addSection(title, text) {
    const section = document.createElement("section");
    const titleElement = document.createElement("h2");
    titleElement.textContent = title;
    const content = document.createElement("p");
    content.textContent = text;
    section.append(titleElement, content);
    printable.append(section);
  }
  if (hasSnapshot) {
    addSection("Card snapshot", `Overall utilization: ${overall.textContent}\nTotal balances: ${totalBalanceOutput.textContent}\nTotal limits: ${totalLimitOutput.textContent}\nPayment to ${target}% target: ${paymentOutput.textContent}\n\n${explanation.textContent}`);
  }
  results.forEach(result => addSection(result.title, result.text));
  addSection("About this plan", "Educational estimates only; not financial or legal advice. Check results before acting and protect these pages as they may contain sensitive information.");
  status.textContent = "Print preview opened. Check the contents before printing.";
  document.body.classList.add("printing-plan");
  window.print();
});

window.addEventListener("afterprint", () => document.body.classList.remove("printing-plan"));
