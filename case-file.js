/*
 * Case file: works out whether two collection entries look like one debt,
 * and whether the evidence is strong enough to dispute. Fictional data only.
 * It never decides that a report is wrong or that a law was broken.
 */
"use strict";

(() => {
  const RULE = "potential-duplicate-collection";

  // Each answer points one way. "same" = one debt, "separate" = two debts.
  const QUESTIONS = [
    {
      id: "accounts",
      title: "How many accounts did you have with the original creditor?",
      why: "Two real accounts can mean two real debts, even when the balances match.",
      find: "An old bill, or an account statement from the original creditor.",
      options: [
        { value: "one", label: "One account", points: "same", record: "One account with the original creditor." },
        { value: "two", label: "Two accounts", points: "separate", record: "Two accounts with the original creditor." }
      ]
    },
    {
      id: "collector",
      title: "Who is collecting the debt now?",
      why: "A debt can move from one collector to another. If it did, check whether the first entry is still listed as active.",
      find: "A transfer letter, or a written validation notice from each collector.",
      options: [
        { value: "one", label: "Only one of the two companies", points: "same", record: "The debt moved, so only one company collects it now." },
        { value: "each", label: "Each has its own account", points: "separate", record: "Each company collects a different account." }
      ]
    },
    {
      id: "delinquency",
      title: "When was the first missed payment?",
      why: "The two entries give different dates. A later date can keep a collection on a report longer.",
      find: "The original creditor's payment history.",
      options: [
        { value: "first", label: "", points: "same", record: "" },
        { value: "second", label: "", points: "same", record: "" },
        { value: "each", label: "One date for each account", points: "separate", record: "A different first missed payment for each account." }
      ]
    }
  ];

  const value = field => field && field.state === "present" ? field.value : null;
  const money = amount => amount.toLocaleString("en-US", { style: "currency", currency: "USD" });
  const day = date => new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US",
    { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });

  const COMPARED = [
    ["Original creditor", account => account.originalCreditor],
    ["Balance", account => account.currentBalance, money],
    ["Account opened", account => account.openedDate, day],
    ["Account ending", account => account.maskedAccountIdentifier, text => text.replace(/\D/g, "")],
    ["First missed payment", account => account.dateOfFirstDelinquency, day],
    ["Given to collector", account => account.collection.assignedDate, day]
  ];

  // Opens a case from the comparison engine's finding, or returns null.
  function openCase(reports, engine = globalThis.CreditReportIntelligence) {
    const matching = engine.matchAccounts(reports);
    const found = engine.detectDiscrepancies(reports, matching).find(item => item.rule === RULE);
    if (!found) return null;
    const accounts = found.matchGroupId.split("::").map(id => matching.accounts.find(account => account.id === id));
    const entries = accounts.map(account => ({
      account,
      collector: value(account.collectionAgency) || value(account.creditor) || "Unnamed collector",
      ending: (value(account.maskedAccountIdentifier) || "").replace(/\D/g, "") || "not shown",
      bureaus: matching.groups.find(group => group.accounts.includes(account)).accounts.map(item => item.bureau)
    }));
    const facts = COMPARED.map(([label, read, format = String]) => {
      const fields = accounts.map(read);
      const values = fields.map(value);
      return {
        label,
        values: values.map(item => item === null ? "Not reported" : format(item)),
        result: values.includes(null) ? "missing" : values[0] === values[1] ? "same" : "different",
        sources: fields.map(field => field.sourceReference)
      };
    });
    const missed = accounts.map(account => value(account.dateOfFirstDelinquency));
    const questions = QUESTIONS.map(question => question.id !== "delinquency" ? question : {
      ...question,
      options: question.options.map(option => {
        const index = ["first", "second"].indexOf(option.value);
        if (index < 0) return option;
        const date = missed[index] ? day(missed[index]) : `The date ${entries[index].collector} reports`;
        return { ...option, label: `${date} only`, record: `One first missed payment: ${date}.` };
      })
    });
    return {
      bureau: accounts[0].bureau,
      creditor: value(accounts[0].originalCreditor),
      amount: money(value(accounts[0].currentBalance)),
      entries, facts, questions, missed,
      explanation: found.explanation,
      reportEvents: entries.flatMap(entry => [
        [value(entry.account.dateOfFirstDelinquency), `First missed payment, according to ${entry.collector}`],
        [value(entry.account.collection.assignedDate), `Debt given to ${entry.collector}`]
      ]).concat([[reports.find(report => report.bureau === accounts[0].bureau).reportDate.value, "Report date"]])
        .filter(([date]) => date)
        .map(([date, text]) => ({ date, text, source: `${accounts[0].bureau} report` }))
    };
  }

  // answers: { accounts, collector, delinquency }; anything unanswered is a gap.
  function assess(file, answers) {
    const chosen = file.questions.map(question => ({
      question,
      option: question.options.find(option => option.value === answers[question.id]) || null
    }));
    const gaps = chosen.filter(item => !item.option).map(item => item.question);
    const records = chosen.filter(item => item.option).map(item => item.option.record);
    const points = new Set(chosen.filter(item => item.option).map(item => item.option.points));
    const base = { records, gaps };

    if (points.size > 1) {
      return { ...base, status: "proof", title: "Needs proof",
        reason: "Your records point both ways: some suggest one debt and some suggest two. Work out which record is right before you dispute." };
    }
    if (!answers.accounts || !answers.collector || !file.questions[0].options.some(o => o.value === answers.accounts) ||
        !file.questions[1].options.some(o => o.value === answers.collector)) {
      return { ...base, status: "proof", title: "Needs proof",
        reason: "Matching names and balances are a reason to look closer, not proof. You still need the records below." };
    }
    if (points.has("separate")) {
      return { ...base, status: "accurate", title: "Looks accurate",
        reason: "Your records suggest two separate debts that happen to match. Disputing them as a duplicate is unlikely to help, and it isn't what your records show." };
    }
    const index = { first: 0, second: 1 }[answers.delinquency];
    const wrongDate = index === undefined || !file.missed[0] || !file.missed[1] || file.missed[0] === file.missed[1]
      ? null
      : { collector: file.entries[1 - index].collector, ending: file.entries[1 - index].ending,
        reported: day(file.missed[1 - index]), records: day(file.missed[index]) };
    return { ...base, status: "ready", title: "Ready to dispute", wrongDate,
      reason: "Your records suggest one debt is listed twice. You have enough to ask the bureau to investigate." };
  }

  function letter(file, result) {
    if (result.status !== "ready") return "";
    const [first, second] = file.entries;
    const requests = [
      "Investigate whether these two entries are the same debt.",
      "If they are, list the debt once, with the correct collector."
    ];
    if (result.wrongDate) {
      requests.push(`Check the first missed payment date on the ${result.wrongDate.collector} entry. It shows ${result.wrongDate.reported}. My records show ${result.wrongDate.records}.`);
    }
    return [
      "[Your name]\n[Your address]\n[Date]",
      `To: ${file.bureau}`,
      `I am disputing two collection entries on my ${file.bureau} credit report. I believe they are the same ${file.creditor} debt of ${file.amount}, listed twice:`,
      `1. ${first.collector}, account ending ${first.ending}\n2. ${second.collector}, account ending ${second.ending}`,
      `What my records show:\n${result.records.map(text => `- ${text}`).join("\n")}`,
      `Please:\n${requests.map((text, index) => `${index + 1}. ${text}`).join("\n")}`,
      "I have enclosed copies of my records and marked both entries on a copy of my report. Please send me the results in writing.",
      "Sincerely,\n[Your name]"
    ].join("\n\n");
  }

  // The printed case. Only a case that is ready to dispute includes a letter.
  function packet(file, result, steps = []) {
    const sections = [
      ["Where this case stands", `${result.title}. ${result.reason}`],
      ["What the report shows", file.facts.map(fact =>
        fact.result === "same"
          ? `${fact.label}: ${fact.values[0]} on both`
          : `${fact.label}: ${file.entries.map((entry, index) => `${fact.values[index]} (${entry.collector})`).join(", ")}`).join("\n")],
      ["What my records show", result.records.length ? result.records.join("\n") : "Nothing recorded yet."]
    ];
    if (result.gaps.length) {
      sections.push(["Still to find", result.gaps.map(gap => `${gap.title} Look for: ${gap.find}`).join("\n")]);
    }
    sections.push(["Timeline", timeline(file, steps).map(event => `${day(event.date)}: ${event.text} (${event.source})`).join("\n")]);
    if (result.status === "ready") {
      sections.push(["Send with the letter", `Copies, never originals, of the records above\nA copy of the ${file.bureau} report with both entries marked\nKeep a copy of everything you send`]);
      sections.push(["Draft letter", letter(file, result)]);
    }
    sections.push(["About this packet", "Fictional sample. This organizes evidence; it is not legal advice, does not prove an error, and does not predict an outcome. REBUILD does not send anything for you."]);
    return sections.map(([title, text]) => ({ title, text }));
  }

  function timeline(file, steps = []) {
    return [...file.reportEvents, ...steps].map((event, order) => ({ ...event, order }))
      .sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order);
  }

  const api = { openCase, assess, letter, packet, timeline, formatDay: day };
  globalThis.CaseFile = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
