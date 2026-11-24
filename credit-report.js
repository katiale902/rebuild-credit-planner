"use strict";

(() => {
  const SCHEMA_VERSION = "1.0.0";
  const MAX_DOCUMENT_CHARS = 250000;
  const MAX_ACCOUNTS = 100;
  const MAX_INQUIRIES = 100;
  const BUREAUS = {
    equifax: "Equifax",
    experian: "Experian",
    transunion: "TransUnion"
  };
  const accountFields = [
    "creditor", "originalCreditor", "collectionAgency", "maskedAccountIdentifier",
    "accountType", "ownership", "openedDate", "closedDate", "accountStatus",
    "currentBalance", "creditLimit", "pastDueBalance", "paymentHistory",
    "dateOfFirstDelinquency", "lastReportedDate", "consumerRemarks"
  ];
  const collectionFields = ["originalCreditor", "agency", "assignedDate", "amount", "status"];
  const statusAliases = {
    current: ["current", "pays as agreed", "pays-as-agreed", "never late"],
    open: ["open"],
    closed: ["closed"],
    late: ["late", "past due", "past-due", "30 days late", "60 days late", "90 days late"],
    delinquent: ["delinquent"],
    collection: ["collection", "in collection"],
    charged_off: ["charged off", "charge off", "chargeoff"],
    paid: ["paid", "paid in full"],
    transferred: ["transferred"]
  };
  const typeAliases = {
    credit_card: ["credit card", "creditcard", "revolving", "bankcard"],
    mortgage: ["mortgage", "home loan"],
    auto_loan: ["auto loan", "automobile loan", "vehicle loan"],
    student_loan: ["student loan", "education loan"],
    personal_loan: ["personal loan", "installment loan"],
    collection: ["collection", "debt collection"],
    other: ["other"]
  };
  const ownershipAliases = {
    individual: ["individual", "sole", "single"],
    joint: ["joint", "co-borrower", "co borrower"],
    authorized_user: ["authorized user", "authorized-user", "user"],
    business: ["business", "commercial"]
  };

  const adapters = {
    equifax: {
      date: "generatedDate", accounts: "tradelines", inquiries: "inquiryRecords",
      account: {
        creditor: ["creditor"], originalCreditor: ["originalCreditor"],
        collectionAgency: ["collectionAgency"], maskedAccountIdentifier: ["accountNo"],
        accountType: ["classification"], ownership: ["responsibility"],
        openedDate: ["opened"], closedDate: ["closed"], accountStatus: ["status"],
        currentBalance: ["balance"], creditLimit: ["limit"], pastDueBalance: ["pastDue"],
        paymentHistory: ["paymentGrid"], dateOfFirstDelinquency: ["firstDelinquency"],
        lastReportedDate: ["lastUpdated"], consumerRemarks: ["remarks"],
        collection: {
          originalCreditor: ["originalCreditor"], agency: ["collectionAgency"],
          assignedDate: ["collectionAssigned"], amount: ["collectionAmount"],
          status: ["collectionStatus"]
        },
        historyItem: { month: ["month"], status: ["status"] }
      },
      inquiry: { company: ["requester"], date: ["date"], purpose: ["type"] }
    },
    experian: {
      date: "reportDate", accounts: "accounts", inquiries: "inquiries",
      account: {
        creditor: ["subscriberName"], originalCreditor: ["originalCreditorName"],
        collectionAgency: ["collector"], maskedAccountIdentifier: ["maskedAccountNumber"],
        accountType: ["accountType"], ownership: ["ownership"],
        openedDate: ["openDate"], closedDate: ["closeDate"], accountStatus: ["accountStatus"],
        currentBalance: ["currentBalance"], creditLimit: ["creditLimit"],
        pastDueBalance: ["pastDueAmount"], paymentHistory: ["paymentHistory"],
        dateOfFirstDelinquency: ["dateOfFirstDelinquency"], lastReportedDate: ["lastReported"],
        consumerRemarks: ["consumerRemarks"],
        collection: {
          originalCreditor: ["originalCreditorName"], agency: ["collector"],
          assignedDate: ["collectionDate"], amount: ["collectionBalance"],
          status: ["collectionStatus"]
        },
        historyItem: { month: ["month"], status: ["rating"] }
      },
      inquiry: { company: ["subscriber"], date: ["inquiryDate"], purpose: ["businessType"] }
    },
    transunion: {
      date: "asOfDate", accounts: "trades", inquiries: "creditRequests",
      account: {
        creditor: ["name"], originalCreditor: ["originalName"],
        collectionAgency: ["agency"], maskedAccountIdentifier: ["accountMask"],
        accountType: ["portfolioType"], ownership: ["responsibilityType"],
        openedDate: ["openedOn"], closedDate: ["closedOn"], accountStatus: ["statusText"],
        currentBalance: ["balanceOwed"], creditLimit: ["creditLine"],
        pastDueBalance: ["pastDue"], paymentHistory: ["paymentHistoryMonthly"],
        dateOfFirstDelinquency: ["delinquencyDate"], lastReportedDate: ["updatedDate"],
        consumerRemarks: ["consumerStatement"],
        collection: {
          originalCreditor: ["originalName"], agency: ["agency"],
          assignedDate: ["assignedDate"], amount: ["placedAmount"],
          status: ["collectionStatus"]
        },
        historyItem: { month: ["period"], status: ["rating"] }
      },
      inquiry: { company: ["company"], date: ["date"], purpose: ["purpose"] }
    }
  };

  function isObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  function cleanText(value) {
    if (typeof value !== "string") throw new Error("Expected text");
    const text = value.trim();
    if (!text || text.length > 500) throw new Error("Text is empty or too long");
    return text;
  }

  function sourceReference(documentId, fieldPath, raw, present) {
    let excerpt = null;
    if (present) {
      if (/\.(?:accountNo|maskedAccountNumber|accountMask)$/.test(fieldPath)) {
        excerpt = "[account identifier redacted]";
      } else {
        try {
          excerpt = JSON.stringify(raw).slice(0, 180);
        } catch {
          excerpt = "[unavailable]";
        }
      }
    }
    return { documentId, fieldPath, page: null, line: null, excerpt };
  }

  function normalizedField(raw, documentId, fieldPath, normalizer, present) {
    const reference = sourceReference(documentId, fieldPath, raw, present);
    if (!present || raw === null || raw === undefined || raw === "") {
      return { value: null, state: "missing", confidence: null, sourceReference: reference, note: null };
    }
    try {
      const value = normalizer(raw);
      if (value === null || value === undefined) throw new Error("Value could not be normalized");
      return { value, state: "present", confidence: 0.99, sourceReference: reference, note: null };
    } catch (error) {
      return {
        value: null, state: "uncertain", confidence: 0.25, sourceReference: reference,
        note: error instanceof Error ? error.message : "Value could not be normalized"
      };
    }
  }

  function pickField(object, keys, documentId, basePath, normalizer) {
    const key = keys.find(candidate => Object.prototype.hasOwnProperty.call(object, candidate));
    const present = Boolean(key);
    return normalizedField(
      present ? object[key] : null,
      documentId,
      `${basePath}.${key || keys[0]}`,
      normalizer,
      present
    );
  }

  function normalizeDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      throw new Error("Date must use YYYY-MM-DD format");
    }
    const date = new Date(`${value}T00:00:00Z`);
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
      throw new Error("Date is not valid");
    }
    return value;
  }

  function normalizeMoney(value) {
    if (typeof value === "number") {
      if (!Number.isFinite(value) || Math.abs(value) > 1000000000000) throw new Error("Amount is invalid");
      return Math.round(value * 100) / 100;
    }
    if (typeof value !== "string" || value.length > 40) throw new Error("Amount is invalid");
    const text = value.replace(/[$,\s]/g, "");
    if (!/^-?\d+(?:\.\d{1,2})?$/.test(text)) throw new Error("Amount is not a valid decimal");
    const amount = Number(text);
    if (!Number.isFinite(amount) || Math.abs(amount) > 1000000000000) throw new Error("Amount is invalid");
    return Math.round(amount * 100) / 100;
  }

  function normalizeAlias(value, aliases, fieldName) {
    const text = cleanText(value);
    const folded = text.toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ");
    for (const [canonical, values] of Object.entries(aliases)) {
      if (values.includes(folded)) return canonical;
    }
    throw new Error(`Unrecognized ${fieldName}; original text is retained in the source reference`);
  }

  function normalizeStatus(value) {
    return normalizeAlias(value, statusAliases, "account status");
  }

  function normalizeAccountType(value) {
    return normalizeAlias(value, typeAliases, "account type");
  }

  function normalizeOwnership(value) {
    return normalizeAlias(value, ownershipAliases, "ownership type");
  }

  function normalizeMaskedIdentifier(value) {
    const text = cleanText(value);
    const suffix = text.match(/(\d{2,4})\s*$/);
    if (!suffix || !/[*xX•]/.test(text)) {
      throw new Error("Account identifier must be masked and end in two to four digits");
    }
    return `••••${suffix[1]}`;
  }

  function normalizeRemarks(value) {
    if (!Array.isArray(value) || value.length > 50) throw new Error("Remarks must be a short list");
    return value.map(item => cleanText(item));
  }

  function normalizePaymentHistory(value, historyItemFields) {
    if (!Array.isArray(value) || value.length > 120) {
      throw new Error("Payment history must be a list of at most 120 monthly entries");
    }
    return value.map(item => {
      if (!isObject(item)) throw new Error("Payment history entry must be an object");
      const month = historyItemFields.month.map(key => item[key]).find(entry => entry !== undefined);
      const status = historyItemFields.status.map(key => item[key]).find(entry => entry !== undefined);
      if (typeof month !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
        throw new Error("Payment history month is invalid");
      }
      return { month, status: cleanText(status).toLowerCase() };
    });
  }

  function readField(object, fieldName, mapping, context, normalizer) {
    return pickField(object, mapping[fieldName], context.documentId, context.path, normalizer);
  }

  function readCollection(object, mapping, context) {
    const result = {};
    for (const fieldName of collectionFields) {
      const normalizer = fieldName === "assignedDate" ? normalizeDate
        : fieldName === "amount" ? normalizeMoney
          : cleanText;
      result[fieldName] = readField(object, fieldName, mapping, context, normalizer);
    }
    return result;
  }

  function normalizeAccount(rawAccount, bureau, adapter, documentId, index) {
    if (!isObject(rawAccount)) throw new Error(`Account ${index + 1} must be an object`);
    const context = { documentId, path: `$.${adapter.accounts}[${index}]` };
    const mapping = adapter.account;
    const paymentHistory = pickField(
      rawAccount,
      mapping.paymentHistory,
      documentId,
      context.path,
      value => normalizePaymentHistory(value, mapping.historyItem)
    );
    const collection = rawAccount.collectionDetails && isObject(rawAccount.collectionDetails)
      ? rawAccount.collectionDetails
      : rawAccount;
    const collectionPath = collection === rawAccount ? context.path : `${context.path}.collectionDetails`;
    return {
      id: `${documentId}-account-${index + 1}`,
      bureau,
      creditor: readField(rawAccount, "creditor", mapping, context, cleanText),
      originalCreditor: readField(rawAccount, "originalCreditor", mapping, context, cleanText),
      collectionAgency: readField(rawAccount, "collectionAgency", mapping, context, cleanText),
      maskedAccountIdentifier: readField(rawAccount, "maskedAccountIdentifier", mapping, context, normalizeMaskedIdentifier),
      accountType: readField(rawAccount, "accountType", mapping, context, normalizeAccountType),
      ownership: readField(rawAccount, "ownership", mapping, context, normalizeOwnership),
      openedDate: readField(rawAccount, "openedDate", mapping, context, normalizeDate),
      closedDate: readField(rawAccount, "closedDate", mapping, context, normalizeDate),
      accountStatus: readField(rawAccount, "accountStatus", mapping, context, normalizeStatus),
      currentBalance: readField(rawAccount, "currentBalance", mapping, context, normalizeMoney),
      creditLimit: readField(rawAccount, "creditLimit", mapping, context, normalizeMoney),
      pastDueBalance: readField(rawAccount, "pastDueBalance", mapping, context, normalizeMoney),
      paymentHistory,
      dateOfFirstDelinquency: readField(rawAccount, "dateOfFirstDelinquency", mapping, context, normalizeDate),
      lastReportedDate: readField(rawAccount, "lastReportedDate", mapping, context, normalizeDate),
      collection: readCollection(collection, mapping.collection, {
        documentId, path: collectionPath
      }),
      consumerRemarks: readField(rawAccount, "consumerRemarks", mapping, context, normalizeRemarks)
    };
  }

  function normalizeInquiry(rawInquiry, adapter, documentId, index) {
    if (!isObject(rawInquiry)) throw new Error(`Inquiry ${index + 1} must be an object`);
    const context = { documentId, path: `$.${adapter.inquiries}[${index}]` };
    return {
      id: `${documentId}-inquiry-${index + 1}`,
      company: pickField(rawInquiry, adapter.inquiry.company, documentId, context.path, cleanText),
      date: pickField(rawInquiry, adapter.inquiry.date, documentId, context.path, normalizeDate),
      purpose: pickField(rawInquiry, adapter.inquiry.purpose, documentId, context.path, cleanText)
    };
  }

  function validateField(field, path) {
    if (!isObject(field) || !["present", "missing", "uncertain"].includes(field.state)) {
      throw new Error(`${path} is not a valid extracted field`);
    }
    if (field.state === "present" && (field.value === null || !Number.isFinite(field.confidence))) {
      throw new Error(`${path} must have a value and confidence`);
    }
    if (field.state === "missing" && field.value !== null) {
      throw new Error(`${path} cannot invent a value for missing information`);
    }
    if (field.state === "uncertain" && (field.value !== null || !Number.isFinite(field.confidence))) {
      throw new Error(`${path} must leave uncertain values unresolved`);
    }
    if (field.confidence !== null && (field.confidence < 0 || field.confidence > 1)) {
      throw new Error(`${path} confidence must be between zero and one`);
    }
    if (!isObject(field.sourceReference) || typeof field.sourceReference.documentId !== "string" ||
        typeof field.sourceReference.fieldPath !== "string") {
      throw new Error(`${path} must preserve its source reference`);
    }
  }

  function validateNormalizedReport(report) {
    if (!isObject(report) || report.schemaVersion !== SCHEMA_VERSION ||
        !Object.values(BUREAUS).includes(report.bureau) ||
        !Array.isArray(report.accounts) || !Array.isArray(report.inquiries) ||
        !["present", "missing"].includes(report.inquiriesState)) {
      throw new Error("Normalized report has an unsupported or invalid structure");
    }
    validateField(report.reportDate, "reportDate");
    report.accounts.forEach((account, index) => {
      if (!isObject(account) || typeof account.id !== "string" || account.bureau !== report.bureau) {
        throw new Error(`accounts[${index}] has invalid identity fields`);
      }
      for (const name of accountFields) validateField(account[name], `accounts[${index}].${name}`);
      for (const name of collectionFields) validateField(account.collection[name], `accounts[${index}].collection.${name}`);
    });
    report.inquiries.forEach((inquiry, index) => {
      for (const name of ["company", "date", "purpose"]) validateField(inquiry[name], `inquiries[${index}].${name}`);
    });
    return true;
  }

  function parseStructuredReport(bureauKey, documentId, structuredText) {
    const key = typeof bureauKey === "string" ? bureauKey.toLowerCase() : "";
    const adapter = adapters[key];
    if (!adapter) throw new Error("Unsupported credit bureau");
    if (typeof documentId !== "string" || !/^[a-zA-Z0-9._-]{1,80}$/.test(documentId)) {
      throw new Error("Document reference is invalid");
    }
    if (typeof structuredText !== "string" || structuredText.length === 0 ||
        structuredText.length > MAX_DOCUMENT_CHARS) {
      throw new Error("Structured report text is empty or exceeds the size limit");
    }

    let source;
    try {
      source = JSON.parse(structuredText);
    } catch {
      throw new Error("Structured report text is not valid JSON");
    }
    if (!isObject(source)) throw new Error("Structured report must contain a JSON object");
    const rawAccounts = source[adapter.accounts];
    const inquiriesPresent = Object.prototype.hasOwnProperty.call(source, adapter.inquiries);
    const rawInquiries = inquiriesPresent ? source[adapter.inquiries] : [];
    if (!Array.isArray(rawAccounts) || rawAccounts.length > MAX_ACCOUNTS ||
        !Array.isArray(rawInquiries) || rawInquiries.length > MAX_INQUIRIES) {
      throw new Error("Structured report contains invalid or excessive account or inquiry records");
    }
    const bureau = BUREAUS[key];
    const report = {
      schemaVersion: SCHEMA_VERSION,
      reportId: `${bureau.toLowerCase()}-${documentId}`,
      bureau,
      reportDate: pickField(source, [adapter.date], documentId, "$", normalizeDate),
      sourceDocument: { documentId, type: "structured-text" },
      inquiriesState: inquiriesPresent ? "present" : "missing",
      accounts: rawAccounts.map((account, index) =>
        normalizeAccount(account, bureau, adapter, documentId, index)),
      inquiries: rawInquiries.map((inquiry, index) =>
        normalizeInquiry(inquiry, adapter, documentId, index))
    };
    validateNormalizedReport(report);
    return report;
  }

  function fieldValue(account, name) {
    const field = account[name];
    return field && field.state !== "missing" && field.state !== "uncertain" ? field.value : null;
  }

  function normalizeCreditorName(name) {
    if (typeof name !== "string") return "";
    return name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
      .toLowerCase().replace(/\b(?:n\.?\s*a\.?|inc\.?|llc|ltd\.?|corp\.?|corporation)\b/g, " ")
      .replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
  }

  function matchingAttributes(account) {
    const creditor = fieldValue(account, "originalCreditor") || fieldValue(account, "creditor");
    const masked = fieldValue(account, "maskedAccountIdentifier");
    return {
      creditor: normalizeCreditorName(creditor),
      mask: masked ? masked.replace(/\D/g, "").slice(-4) : "",
      type: fieldValue(account, "accountType") || "",
      opened: fieldValue(account, "openedDate") || ""
    };
  }

  function compareAccounts(left, right) {
    const a = matchingAttributes(left);
    const b = matchingAttributes(right);
    let matches = 0;
    let conflicts = 0;
    for (const key of ["creditor", "mask", "type", "opened"]) {
      if (!a[key] || !b[key]) continue;
      if (a[key] === b[key]) matches++;
      else conflicts++;
    }
    let status = "unmatched";
    if (conflicts === 0 && matches === 4) status = "exact";
    else if (conflicts === 0 && matches >= 3 && a.mask && a.mask === b.mask && a.type === b.type) {
      status = "probable";
    } else if (matches >= 2 && (conflicts > 0 || matches === 2)) {
      status = "ambiguous";
    }
    return { status, matches, conflicts };
  }

  function pairId(left, right) {
    return [left.id, right.id].sort().join("::");
  }

  function matchAccounts(reports, confirmedPairIds = []) {
    const accounts = reports.flatMap(report => report.accounts);
    const pairs = [];
    for (let i = 0; i < accounts.length; i++) {
      for (let j = i + 1; j < accounts.length; j++) {
        if (accounts[i].bureau === accounts[j].bureau) continue;
        const comparison = compareAccounts(accounts[i], accounts[j]);
        if (comparison.status === "unmatched") continue;
        pairs.push({
          id: pairId(accounts[i], accounts[j]),
          leftAccountId: accounts[i].id,
          rightAccountId: accounts[j].id,
          bureaus: [accounts[i].bureau, accounts[j].bureau],
          ...comparison,
          confirmed: confirmedPairIds.includes(pairId(accounts[i], accounts[j]))
        });
      }
    }

    const exactCounts = new Map();
    for (const pair of pairs) {
      if (pair.status !== "exact") continue;
      const links = [
        [pair.leftAccountId, pair.bureaus[1]],
        [pair.rightAccountId, pair.bureaus[0]]
      ];
      for (const [accountId, otherBureau] of links) {
        if (!exactCounts.has(accountId)) exactCounts.set(accountId, new Map());
        const byBureau = exactCounts.get(accountId);
        byBureau.set(otherBureau, (byBureau.get(otherBureau) || 0) + 1);
      }
    }
    for (const pair of pairs) {
      const leftMatches = exactCounts.get(pair.leftAccountId)?.get(pair.bureaus[1]) || 0;
      const rightMatches = exactCounts.get(pair.rightAccountId)?.get(pair.bureaus[0]) || 0;
      if (pair.status === "exact" && (leftMatches > 1 || rightMatches > 1)) {
        pair.status = "ambiguous";
      }
    }

    const parents = new Map(accounts.map(account => [account.id, account.id]));
    function find(id) {
      const parent = parents.get(id);
      if (parent !== id) parents.set(id, find(parent));
      return parents.get(id);
    }
    function union(leftId, rightId) {
      const leftRoot = find(leftId);
      const rightRoot = find(rightId);
      if (leftRoot === rightRoot) return true;
      const leftBureaus = accounts.filter(account => find(account.id) === leftRoot).map(account => account.bureau);
      const rightBureaus = accounts.filter(account => find(account.id) === rightRoot).map(account => account.bureau);
      if (rightBureaus.some(bureau => leftBureaus.includes(bureau))) return false;
      parents.set(rightRoot, leftRoot);
      return true;
    }
    for (const pair of pairs) {
      if (pair.status === "exact" || pair.confirmed) {
        if (!union(pair.leftAccountId, pair.rightAccountId)) {
          pair.status = "ambiguous";
          pair.confirmed = false;
        }
      }
    }

    const groupsByRoot = new Map();
    for (const account of accounts) {
      const root = find(account.id);
      if (!groupsByRoot.has(root)) groupsByRoot.set(root, []);
      groupsByRoot.get(root).push(account);
    }
    const groups = [...groupsByRoot.values()].map(group => {
      const related = pairs.filter(pair =>
        group.some(account => account.id === pair.leftAccountId || account.id === pair.rightAccountId));
      const confirmed = related.some(pair => pair.confirmed);
      return {
        id: group.map(account => account.id).sort().join("::"),
        accounts: group,
        status: group.length > 1 ? (confirmed ? "confirmed" : "exact")
          : related.some(pair => pair.status === "probable" || pair.status === "ambiguous")
            ? "needs_confirmation" : "unmatched"
      };
    });
    return { groups, pairs, accounts };
  }

  function dateDistance(first, second) {
    if (!first || !second) return null;
    return Math.abs(Date.parse(`${first}T00:00:00Z`) - Date.parse(`${second}T00:00:00Z`)) / 86400000;
  }

  function evidenceFor(group, fieldName, reports) {
    const reportsByBureau = new Map(reports.map(report => [report.bureau, report]));
    return group.accounts.map(account => {
      const report = reportsByBureau.get(account.bureau);
      const field = account[fieldName];
      return {
        bureau: account.bureau,
        reportDate: report?.reportDate.value || null,
        value: field?.value ?? null,
        state: field?.state || "missing",
        confidence: field?.confidence ?? null,
        sourceReference: field?.sourceReference || null
      };
    });
  }

  function finding(rule, group, fieldName, reports, detail, temporalGapDays = null) {
    const evidence = evidenceFor(group, fieldName, reports);
    const uncertainExtraction = evidence.some(item => item.state === "uncertain");
    const uncertainty = temporalGapDays > 30 || uncertainExtraction ? "high"
      : evidence.length < 3 ? "moderate" : "low";
    return {
      id: `${rule}:${group.id}:${fieldName}`,
      rule,
      matchGroupId: group.id,
      field: fieldName,
      classification: "potential",
      confirmedViolation: false,
      uncertainty,
      temporalGapDays,
      explanation: detail,
      alternatives: [
        "Different report dates or update cycles may explain the difference.",
        "The source record may be incomplete, stale, or mapped differently by a bureau."
      ],
      recommendedVerification: [
        "Compare the full bureau reports and the dates each bureau obtained the information.",
        "Check the original account records or statements before deciding whether a correction is needed."
      ],
      evidence
    };
  }

  function detectDiscrepancies(reports, matching, asOfDate) {
    const findings = [];
    const reportDates = reports.map(report => report.reportDate.value).filter(Boolean);
    const temporalGapDays = reportDates.length < 2 ? null
      : dateDistance(reportDates.reduce((a, b) => a < b ? a : b),
        reportDates.reduce((a, b) => a > b ? a : b));
    const comparableGroups = matching.groups.filter(group =>
      group.accounts.length > 1 && ["exact", "confirmed"].includes(group.status));
    const comparisonRules = [
      ["currentBalance", "inconsistent-balance", "Balances differ across matched bureau entries."],
      ["creditLimit", "different-credit-limits", "Credit limits differ across matched bureau entries."],
      ["accountStatus", "conflicting-statuses", "Account statuses differ across matched bureau entries."],
      ["paymentHistory", "inconsistent-payment-histories", "Payment-history entries differ across matched bureau entries."],
      ["ownership", "conflicting-ownership", "Reported account ownership differs across matched bureau entries."]
    ];

    for (const group of comparableGroups) {
      for (const [fieldName, rule, detail] of comparisonRules) {
        const evidence = evidenceFor(group, fieldName, reports);
        const values = evidence.filter(item => item.value !== null);
        const comparable = values.map(item => JSON.stringify(item.value));
        if (new Set(comparable).size > 1) {
          const timeNote = temporalGapDays > 30
            ? ` Reports are ${Math.round(temporalGapDays)} days apart, so a change between reporting cycles is a possible explanation.`
            : "";
          const item = finding(rule, group, fieldName, reports, `${detail}${timeNote}`, temporalGapDays);
          if (temporalGapDays > 30) {
            item.alternatives.unshift("The account may have changed between the report dates.");
            item.recommendedVerification.unshift("Compare statement and reporting dates before treating the difference as contradictory.");
          }
          findings.push(item);
        }
      }
      const missingFields = [
        "currentBalance", "creditLimit", "pastDueBalance", "accountStatus", "paymentHistory",
        "ownership", "openedDate", "closedDate", "dateOfFirstDelinquency", "lastReportedDate",
        "originalCreditor", "collectionAgency", "maskedAccountIdentifier", "creditor"
      ];
      for (const fieldName of missingFields) {
        const presentCount = group.accounts.filter(account => account[fieldName]?.state === "present").length;
        if (presentCount > 0 && presentCount < group.accounts.length) {
          findings.push(finding(
            "missing-or-contradictory-information", group, fieldName, reports,
            `Some matched entries do not include ${fieldName}; missing values are not inferred.`, temporalGapDays
          ));
        }
      }

      const lastDates = group.accounts.map(account => fieldValue(account, "lastReportedDate")).filter(Boolean);
      if (lastDates.length > 1) {
        const gap = dateDistance(lastDates.reduce((a, b) => a < b ? a : b),
          lastDates.reduce((a, b) => a > b ? a : b));
        if (gap > 30) {
          findings.push(finding(
            "inconsistent-reporting-dates", group, "lastReportedDate", reports,
            `The last-reported dates differ by ${Math.round(gap)} days. Reporting cycles can vary; compare the source report dates before drawing a conclusion.`,
            temporalGapDays
          ));
        }
      }
    }

    const dateForAge = asOfDate || reportDates.sort().at(-1);
    if (dateForAge) {
      const cutoff = new Date(`${dateForAge}T00:00:00Z`);
      cutoff.setUTCFullYear(cutoff.getUTCFullYear() - 7);
      const cutoffDate = cutoff.toISOString().slice(0, 10);
      for (const group of matching.groups) {
        const potentiallyOld = group.accounts.some(account => {
          const status = fieldValue(account, "accountStatus");
          const delinquency = fieldValue(account, "dateOfFirstDelinquency");
          return ["late", "delinquent", "collection", "charged_off"].includes(status) &&
            delinquency && delinquency <= cutoffDate;
        });
        if (potentiallyOld) {
          findings.push(finding(
            "potentially-obsolete-negative-information", group, "dateOfFirstDelinquency", reports,
            "The entered first-delinquency date is at least seven years old. Reporting periods and exceptions depend on the account and facts; this is not a determination that information is obsolete."
          ));
        }
      }
    }

    const collections = matching.accounts.filter(account =>
      fieldValue(account, "accountType") === "collection");
    for (let i = 0; i < collections.length; i++) {
      for (let j = i + 1; j < collections.length; j++) {
        const first = collections[i];
        const second = collections[j];
        const firstOriginal = normalizeCreditorName(fieldValue(first, "originalCreditor"));
        const secondOriginal = normalizeCreditorName(fieldValue(second, "originalCreditor"));
        const firstBalance = fieldValue(first, "currentBalance");
        const secondBalance = fieldValue(second, "currentBalance");
        if (first.bureau === second.bureau && first.id !== second.id &&
            firstOriginal && firstOriginal === secondOriginal &&
            firstBalance !== null && firstBalance === secondBalance) {
          const group = { id: `${first.id}::${second.id}`, accounts: [first, second] };
          findings.push(finding(
            "potential-duplicate-collection", group, "currentBalance", reports,
            "Two collection entries share a normalized original-creditor name and balance in one report. This is only a review prompt; similarity does not establish that the entries represent the same debt."
          ));
        }
      }
    }
    return findings;
  }

  const api = {
    SCHEMA_VERSION,
    BUREAUS,
    parseStructuredReport,
    validateNormalizedReport,
    normalizeCreditorName,
    matchAccounts,
    detectDiscrepancies
  };
  globalThis.CreditReportIntelligence = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
