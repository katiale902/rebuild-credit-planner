/* Case file screen. Answers and steps stay in page memory. */
"use strict";

(() => {
  const $ = id => document.getElementById(`case-${id}`);
  const file = CaseFile.openCase(SyntheticCreditReports.loadReports());
  if (!file) return;
  const [first, second] = file.entries;

  // Two sets of fictional records that lead the same report to opposite answers.
  const sampleRecords = {
    a: {
      answers: { accounts: "one", collector: "one", delinquency: "first" },
      documents: {
        accounts: [`${file.creditor}, final statement`, `Accounts in your name: 1\nAccount ending ${first.ending}, phone service\nBalance: ${file.amount}`],
        collector: [`${file.creditor}, transfer letter`, `On ${CaseFile.formatDay(second.account.collection.assignedDate.value)} we moved your account ending ${first.ending} from ${first.collector} to ${second.collector}. ${first.collector} no longer collects on this account.`],
        delinquency: [`${file.creditor}, payment history`, `Account ending ${first.ending}\nFirst missed payment: ${CaseFile.formatDay(file.missed[0])}\nNo payments after that date.`]
      }
    },
    b: {
      answers: { accounts: "two", collector: "each", delinquency: "each" },
      documents: {
        accounts: [`${file.creditor}, final statement`, `Accounts in your name: 2\nAccount ending ${first.ending}, phone service: ${file.amount}\nAccount ending ${second.ending}, home internet: ${file.amount}`],
        collector: [`${file.creditor}, collection notice`, `Account ending ${first.ending} was placed with ${first.collector}.\nAccount ending ${second.ending} was placed with ${second.collector}.`],
        delinquency: [`${file.creditor}, payment history`, `Account ending ${first.ending}, first missed payment: ${CaseFile.formatDay(file.missed[0])}\nAccount ending ${second.ending}, first missed payment: ${CaseFile.formatDay(file.missed[1])}`]
      }
    }
  };
  let records = "a";
  let answers = {};
  let steps = [];

  function node(parent, tag, text, className) {
    const element = document.createElement(tag);
    if (text !== undefined) element.textContent = text;
    if (className) element.className = className;
    parent.append(element);
    return element;
  }

  function renderFacts() {
    const table = $("facts");
    const head = node(node(table, "thead"), "tr");
    node(head, "td");
    for (const entry of file.entries) {
      const cell = node(head, "th", entry.collector);
      cell.scope = "col";
      node(cell, "small", `On ${entry.bureaus.join(", ")}`);
    }
    const body = node(table, "tbody");
    for (const fact of file.facts) {
      const row = node(body, "tr", undefined, `case-${fact.result}`);
      const label = node(row, "th", fact.label);
      label.scope = "row";
      // Sighted readers get the highlight; screen readers get the word.
      if (fact.result === "different") node(label, "span", " (different)", "visually-hidden");
      fact.values.forEach(text => node(node(row, "td"), fact.result === "different" ? "mark" : "span", text));
    }
    const sources = $("sources");
    for (const fact of file.facts) {
      node(sources, "li", `${fact.label}: ${fact.sources.map(source => `${source.documentId} ${source.fieldPath}`).join(" and ")}`);
    }
  }

  function renderQuestions() {
    const parent = $("questions");
    parent.replaceChildren();
    for (const question of file.questions) {
      const set = node(parent, "fieldset", undefined, "case-question");
      node(set, "legend", question.title);
      node(set, "p", question.why);
      const [name, text] = sampleRecords[records].documents[question.id];
      const paper = node(set, "details", undefined, "case-record");
      node(paper, "summary", `Read the sample record: ${name}`);
      node(paper, "p", text);
      const options = node(set, "div", undefined, "case-options");
      for (const option of [...question.options, { value: "", label: "I don't know yet" }]) {
        const label = node(options, "label");
        const input = node(label, "input");
        input.type = "radio";
        input.name = `case-${question.id}`;
        input.value = option.value;
        input.checked = (answers[question.id] || "") === option.value;
        input.addEventListener("change", () => {
          answers[question.id] = option.value;
          renderResult();
        });
        node(label, "span", option.label);
      }
    }
  }

  function renderResult() {
    const result = CaseFile.assess(file, answers);
    const panel = $("result");
    panel.dataset.status = result.status;
    if ($("verdict").textContent !== result.title) $("verdict").textContent = result.title;
    if ($("reason").textContent !== result.reason) $("reason").textContent = result.reason;

    const next = $("next");
    next.replaceChildren();
    const items = result.status === "proof"
      ? result.gaps.map(gap => gap.find)
      : result.status === "ready"
        ? ["Read the draft letter and correct anything that isn't true.",
          `Send it to ${file.bureau} yourself, with copies of your records.`,
          ...(result.wrongDate ? [`The ${result.wrongDate.collector} date is included as a second problem to check.`] : [])]
        : ["Keep your records with this case.",
          "Check that each balance and date is right on its own.",
          ...(result.gaps.length ? ["Confirm the first missed payment for each account."] : [])];
    $("next-title").hidden = !items.length;
    $("next-title").textContent = result.status === "proof" ? "Find next" : "What to do now";
    items.forEach(text => node(next, "li", text));

    $("letter").hidden = result.status !== "ready";
    $("letter-text").textContent = CaseFile.letter(file, result);
    $("print").textContent = result.status === "ready" ? "Print case packet" : "Print case notes";
    return result;
  }

  function renderTimeline() {
    const list = $("timeline");
    list.replaceChildren();
    for (const event of CaseFile.timeline(file, steps)) {
      const item = node(list, "li", undefined, event.id ? "case-own-step" : undefined);
      const time = node(item, "time", CaseFile.formatDay(event.date));
      time.dateTime = event.date;
      node(item, "span", event.text);
      node(item, "small", event.source);
      if (event.id) {
        const remove = node(item, "button", "Remove");
        remove.type = "button";
        remove.setAttribute("aria-label", `Remove step: ${event.text}, ${CaseFile.formatDay(event.date)}`);
        remove.addEventListener("click", () => {
          steps = steps.filter(step => step.id !== event.id);
          renderTimeline();
          $("step-status").textContent = "Step removed.";
          $("step-form").elements.kind.focus();
        });
      }
    }
  }

  document.querySelectorAll("[data-case-records]").forEach(button => {
    button.addEventListener("click", () => {
      records = button.dataset.caseRecords;
      answers = {};
      document.querySelectorAll("[data-case-records]").forEach(item => {
        item.setAttribute("aria-pressed", String(item === button));
        item.classList.toggle("selected", item === button);
      });
      renderQuestions();
      renderResult();
    });
  });

  $("fill").addEventListener("click", () => {
    answers = { ...sampleRecords[records].answers };
    renderQuestions();
    renderResult();
  });

  let nextStep = 1;
  $("step-form").addEventListener("submit", event => {
    event.preventDefault();
    const data = new FormData(event.target);
    const date = String(data.get("date"));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    steps.push({ id: nextStep++, date, text: String(data.get("kind")), source: "Added by you" });
    event.target.reset();
    renderTimeline();
    $("step-status").textContent = "Step added to the timeline.";
  });

  $("print").addEventListener("click", () => {
    const printable = document.getElementById("printable-plan");
    printable.replaceChildren();
    node(printable, "h1", `Case file: ${file.creditor}, ${file.amount}`);
    for (const { title, text } of CaseFile.packet(file, renderResult(), steps)) {
      const section = node(printable, "section");
      node(section, "h2", title);
      node(section, "p", text);
    }
    document.body.classList.add("printing-plan");
    window.print();
  });

  $("intro").textContent = `In this fictional case, ${file.bureau} shows a ${file.amount} ${file.creditor} debt under two collectors: ${first.collector} and ${second.collector}. It could be one debt counted twice, or two separate debts. Your records can show which.`;
  renderFacts();
  renderQuestions();
  renderResult();
  renderTimeline();
})();
