const reportForm = document.getElementById("bureau-form");
const reviewedItems = [];

reportForm.addEventListener("input", () => {
  reportForm.querySelector(".tool-result").textContent = "";
});

reportForm.addEventListener("submit", event => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(reportForm).entries());
  const result = ReportAnalysis.analyze(data, reviewedItems);
  const output = reportForm.querySelector(".tool-result");
  output.textContent = result.text;
  if (result.item) reviewedItems.push(result.item);
});
