const ReportAnalysis = (() => {
  const bureaus = [
    { name: "Equifax", key: "equifax" },
    { name: "Experian", key: "experian" },
    { name: "TransUnion", key: "transunion" }
  ];
  const fields = [
    { label: "Status", suffix: "", normalize: value => value.toLowerCase() },
    { label: "Balance", suffix: "Balance", normalize: value => Number(value).toFixed(2) },
    { label: "Credit limit", suffix: "Limit", normalize: value => Number(value).toFixed(2) },
    { label: "Payment history", suffix: "History", normalize: value => value.toLowerCase() },
    { label: "Account-opened date", suffix: "Opened", normalize: value => value },
    { label: "First-delinquency date", suffix: "Delinquency", normalize: value => value },
    { label: "Last-reported date", suffix: "Date", normalize: value => value }
  ];

  function analyze(entry, previousItems = [], today = new Date()) {
    const messages = [];
    let comparisons = 0;
    for (const field of fields) {
      const values = bureaus
        .map(bureau => ({
          name: bureau.name,
          value: (entry[bureau.key + field.suffix] || "").trim()
        }))
        .filter(item => item.value);
      if (values.length < 2) continue;
      comparisons++;
      const different = new Set(values.map(item => field.normalize(item.value))).size > 1;
      messages.push(`${field.label}: ${different ? "differs" : "matches"} across entered reports (${values.map(item => `${item.name}: ${item.value}`).join("; ")}).`);
      if (different) {
        messages.push("  Review this difference against the full reports and the dates each company reported; a difference alone does not establish an error.");
      }
    }

    const originalCreditor = (entry.originalCreditor || "").trim();
    const collector = (entry.collector || "").trim();
    if (entry.itemType === "collection" && originalCreditor && collector &&
        originalCreditor.toLowerCase() !== collector.toLowerCase()) {
      messages.push(`Original creditor nickname: ${originalCreditor}. Collection agency nickname: ${collector}. These labels describe different roles; verify them against your reports and notices.`);
    }

    const item = {
      name: (entry.account || "").trim(),
      itemType: entry.itemType,
      originalCreditor,
      balances: bureaus.map(bureau => (entry[bureau.key + "Balance"] || "").trim())
        .filter(Boolean).map(value => Number(value).toFixed(2))
    };

    const hasAnyReportValue = bureaus.some(bureau =>
      fields.some(field => (entry[bureau.key + field.suffix] || "").trim())
    );
    if (!hasAnyReportValue) {
      return { item: null, text: "Enter at least one report field to review. Enter the same field for two or more bureaus to compare them." };
    }

    if (item.itemType === "collection" && item.originalCreditor && item.balances.length) {
      const duplicate = previousItems.find(previous =>
        previous.itemType === "collection" &&
        previous.originalCreditor.toLowerCase() === item.originalCreditor.toLowerCase() &&
        previous.balances.some(balance => item.balances.includes(balance))
      );
      if (duplicate) {
        messages.push(`Possible duplicate to review: this entry has the same original-creditor nickname and a matching entered balance as “${duplicate.name}.” Similar details are not proof that the accounts are duplicates; compare account details and dates.`);
      }
    }

    if (item.itemType === "collection") {
      const oldBureaus = bureaus.filter(bureau => {
        const value = (entry[bureau.key + "Delinquency"] || "").trim();
        if (!value) return false;
        const delinquency = new Date(`${value}T00:00:00Z`);
        const cutoff = new Date(today);
        cutoff.setUTCFullYear(cutoff.getUTCFullYear() - 7);
        return delinquency <= cutoff;
      });
      if (oldBureaus.length) {
        messages.push(`Review the first-delinquency date entered for ${oldBureaus.map(item => item.name).join(", ")}: it is at least seven years old. Reporting periods have exceptions and depend on the applicable facts; this is not a determination that an account is obsolete.`);
      }
    }

    if (!comparisons) {
      messages.push("Enter the same field for at least two bureaus to compare reports; this entry is not a bureau comparison.");
    } else if (!messages.some(message => message.includes("differs"))) {
      messages.push("No differences were detected in the fields you entered. This does not confirm that the information is accurate or complete.");
    }
    return {
      item,
      text: `${item.name}:\n${messages.join("\n")}\n\nThis manual comparison does not scan reports or determine legal rights. If information appears inaccurate, compare the complete reports and consider contacting each reporting bureau and the information provider.`
    };
  }

  return { analyze };
})();

if (typeof module !== "undefined" && module.exports) {
  module.exports = ReportAnalysis;
}
