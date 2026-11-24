const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { parseStructuredReport, matchAccounts, detectDiscrepancies, normalizeCreditorName } =
  require("../credit-report.js");
const { loadReports } = require("../synthetic-credit-reports.js");

function reports() {
  return loadReports();
}

function accountPair() {
  const [equifax, experian] = reports();
  return [
    { ...equifax, accounts: [equifax.accounts[0]] },
    { ...experian, accounts: [experian.accounts[0]] }
  ];
}

test("bureau adapters create versioned reports with explicit missing values and source references", () => {
  const parsed = reports();
  assert.deepEqual(parsed.map(report => report.bureau), ["Equifax", "Experian", "TransUnion"]);
  for (const report of parsed) {
    assert.equal(report.schemaVersion, "1.0.0");
    assert.equal(report.reportDate.state, "present");
    assert.equal(report.inquiriesState, "present");
    assert.ok(report.accounts.length > 0);
    for (const account of report.accounts) {
      assert.equal(account.closedDate.state, "missing");
      assert.equal(account.closedDate.value, null);
      assert.equal(account.closedDate.confidence, null);
      assert.equal(account.currentBalance.state, "present");
      assert.match(account.currentBalance.sourceReference.fieldPath.toLowerCase(), /balance/);
      assert.equal(account.currentBalance.confidence, 0.99);
    }
  }
  assert.equal(parsed[0].accounts[0].maskedAccountIdentifier.value, "••••4432");
  assert.equal(parsed[0].accounts[0].paymentHistory.value[0].month, "2026-02");
  assert.equal(parsed[1].inquiries[0].company.value, "Fictional Auto Finance");
});

test("missing inquiry sections remain distinguishable from reports with no inquiries", () => {
  const report = parseStructuredReport("equifax", "demo-no-inquiries", JSON.stringify({
    generatedDate: "2026-03-01",
    tradelines: []
  }));
  assert.equal(report.inquiriesState, "missing");
  assert.deepEqual(report.inquiries, []);
});

test("malformed, oversized, unsupported, or structurally invalid input is rejected", () => {
  assert.throws(() => parseStructuredReport("equifax", "bad-json", "{"), /not valid JSON/);
  assert.throws(() => parseStructuredReport("other", "bad-bureau", "{}"), /Unsupported credit bureau/);
  assert.throws(() => parseStructuredReport("equifax", "../unsafe", "{}"), /reference is invalid/);
  assert.throws(() => parseStructuredReport("equifax", "too-large", "x".repeat(250001)), /size limit/);
  assert.throws(() => parseStructuredReport("equifax", "bad-accounts", JSON.stringify({
    generatedDate: "2026-03-01", tradelines: {}
  })), /invalid or excessive/);
  assert.throws(() => parseStructuredReport("equifax", "bad-account", JSON.stringify({
    generatedDate: "2026-03-01", tradelines: [null]
  })), /must be an object/);
});

test("invalid extracted values remain uncertain and redact raw account identifiers", () => {
  const report = parseStructuredReport("equifax", "invalid-values", JSON.stringify({
    generatedDate: "not-a-date",
    tradelines: [{
      creditor: "<img src=x onerror=alert(1)>",
      accountNo: "1234567890123456",
      classification: "unrecognized product",
      responsibility: "unknown owner",
      opened: "2026-02-31",
      closed: null,
      status: "unrecognized status",
      balance: "about $1,200",
      limit: null,
      pastDue: "0",
      paymentGrid: [{ month: "2026-99", status: "current" }],
      firstDelinquency: null,
      lastUpdated: null,
      remarks: []
    }],
    inquiryRecords: []
  }));
  const account = report.accounts[0];
  assert.equal(report.reportDate.state, "uncertain");
  assert.equal(account.maskedAccountIdentifier.state, "uncertain");
  assert.equal(account.maskedAccountIdentifier.value, null);
  assert.equal(account.maskedAccountIdentifier.sourceReference.excerpt, "[account identifier redacted]");
  assert.equal(JSON.stringify(report).includes("1234567890123456"), false);
  assert.equal(account.accountType.state, "uncertain");
  assert.equal(account.openedDate.state, "uncertain");
  assert.equal(account.currentBalance.state, "uncertain");
  assert.equal(account.paymentHistory.state, "uncertain");
  assert.equal(account.creditor.value, "<img src=x onerror=alert(1)>");
});

test("all bureau adapters redact account identifiers from source excerpts", () => {
  const cases = [
    ["equifax", "generatedDate", "tradelines", "accountNo", "inquiryRecords"],
    ["experian", "reportDate", "accounts", "maskedAccountNumber", "inquiries"],
    ["transunion", "asOfDate", "trades", "accountMask", "creditRequests"]
  ];
  for (const [bureau, reportDate, accountsKey, identifierKey, inquiriesKey] of cases) {
    const rawIdentifier = "9876543210987654";
    const report = parseStructuredReport(bureau, `redact-${bureau}`, JSON.stringify({
      [reportDate]: "2026-03-01",
      [accountsKey]: [{ [identifierKey]: rawIdentifier }],
      [inquiriesKey]: []
    }));
    const identifier = report.accounts[0].maskedAccountIdentifier;
    assert.equal(identifier.state, "uncertain");
    assert.equal(identifier.sourceReference.excerpt, "[account identifier redacted]");
    assert.equal(JSON.stringify(report).includes(rawIdentifier), false);
  }
});

test("creditor normalization removes formatting but does not fuzzy-merge names", () => {
  assert.equal(normalizeCreditorName("Harbor Community Bank, N.A."), "harbor community bank");
  assert.notEqual(
    normalizeCreditorName("Harbor Community Bank"),
    normalizeCreditorName("Harbor Community Bankish")
  );
});

test("four matching identity attributes produce exact cross-bureau groups", () => {
  const parsed = reports();
  const result = matchAccounts(parsed);
  const cardGroup = result.groups.find(group =>
    group.accounts.some(account => account.id === "demo-equifax-2026-account-1")
  );
  assert.equal(cardGroup.status, "exact");
  assert.equal(cardGroup.accounts.length, 3);
  assert.ok(result.pairs.some(pair => pair.status === "exact"));
  const duplicateCandidate = result.pairs.find(pair =>
    pair.leftAccountId === "demo-equifax-2026-account-3" ||
    pair.rightAccountId === "demo-equifax-2026-account-3"
  );
  assert.equal(duplicateCandidate.status, "ambiguous");
});

test("probable and ambiguous matches stay separate until explicitly confirmed", () => {
  const probableReports = accountPair();
  probableReports[1].accounts[0].openedDate = {
    value: null, state: "missing", confidence: null,
    sourceReference: probableReports[1].accounts[0].openedDate.sourceReference, note: null
  };
  const probable = matchAccounts(probableReports);
  assert.equal(probable.pairs[0].status, "probable");
  assert.equal(probable.pairs[0].confirmed, false);
  assert.ok(probable.groups.every(group => group.accounts.length === 1));

  const confirmed = matchAccounts(probableReports, [probable.pairs[0].id]);
  assert.ok(confirmed.groups.some(group => group.status === "confirmed" && group.accounts.length === 2));

  const ambiguousReports = accountPair();
  const missing = field => ({
    value: null, state: "missing", confidence: null,
    sourceReference: field.sourceReference, note: null
  });
  ambiguousReports[1].accounts[0].openedDate = missing(ambiguousReports[1].accounts[0].openedDate);
  ambiguousReports[1].accounts[0].maskedAccountIdentifier =
    missing(ambiguousReports[1].accounts[0].maskedAccountIdentifier);
  const ambiguous = matchAccounts(ambiguousReports);
  assert.equal(ambiguous.pairs[0].status, "ambiguous");
  assert.ok(ambiguous.groups.every(group => group.accounts.length === 1));
});

test("manual confirmation cannot group multiple entries from the same bureau", () => {
  const parsed = reports();
  const candidates = matchAccounts(parsed);
  const pair = candidates.pairs.find(candidate =>
    candidate.status === "ambiguous" &&
    [candidate.leftAccountId, candidate.rightAccountId].includes("demo-equifax-2026-account-3")
  );
  assert.ok(pair);
  const confirmed = matchAccounts(parsed, [pair.id]);
  const resultingPair = confirmed.pairs.find(candidate => candidate.id === pair.id);
  assert.equal(resultingPair.confirmed, false);
  assert.equal(resultingPair.status, "ambiguous");
  assert.ok(confirmed.groups.every(group =>
    group.accounts.filter(account => account.bureau === "Equifax").length <= 1
  ));
});

test("a similar creditor name alone cannot create a candidate match", () => {
  const pair = accountPair();
  const other = pair[1].accounts[0];
  other.maskedAccountIdentifier.value = "••••0000";
  other.accountType.value = "mortgage";
  other.openedDate.value = "2010-01-01";
  const result = matchAccounts(pair);
  assert.equal(result.pairs.length, 0);
  assert.ok(result.groups.every(group => group.status === "unmatched"));
});

test("findings explain evidence, uncertainty, time gaps, alternatives, and verification", () => {
  const parsed = reports();
  const findings = detectDiscrepancies(parsed, matchAccounts(parsed), "2026-03-01");
  const rules = new Set(findings.map(item => item.rule));
  for (const rule of [
    "inconsistent-balance", "different-credit-limits", "conflicting-statuses",
    "inconsistent-payment-histories", "potential-duplicate-collection",
    "inconsistent-reporting-dates", "potentially-obsolete-negative-information",
    "conflicting-ownership", "missing-or-contradictory-information"
  ]) {
    assert.ok(rules.has(rule), `${rule} should be detectable`);
  }
  for (const item of findings) {
    assert.equal(item.classification, "potential");
    assert.equal(item.confirmedViolation, false);
    assert.ok(item.explanation);
    assert.ok(item.uncertainty);
    assert.ok(item.alternatives.length > 0);
    assert.ok(item.recommendedVerification.length > 0);
    assert.ok(item.evidence.length > 0);
    assert.ok(item.evidence.every(evidence =>
      evidence.sourceReference && evidence.sourceReference.documentId
    ));
  }
  const balance = findings.find(item => item.rule === "inconsistent-balance");
  assert.ok(balance.explanation.includes("59 days apart"));
  assert.equal(balance.uncertainty, "high");
  assert.match(balance.alternatives[0], /changed between the report dates/);
});

test("potentially old negative information is grouped and never labeled obsolete as fact", () => {
  const parsed = reports();
  const findings = detectDiscrepancies(parsed, matchAccounts(parsed), "2026-03-01")
    .filter(item => item.rule === "potentially-obsolete-negative-information");
  assert.equal(findings.length, 1);
  assert.match(findings[0].explanation, /not a determination/);
  assert.equal(findings[0].confirmedViolation, false);
});

test("matching data across nearby reporting dates does not produce false-positive findings", () => {
  const pair = accountPair();
  const source = pair[0].accounts[0];
  const other = pair[1].accounts[0];
  other.currentBalance.value = source.currentBalance.value;
  other.creditLimit.value = source.creditLimit.value;
  other.accountStatus.value = source.accountStatus.value;
  other.ownership.value = source.ownership.value;
  other.paymentHistory.value = source.paymentHistory.value;
  other.lastReportedDate.value = source.lastReportedDate.value;
  pair[1].reportDate.value = "2026-02-25";
  const result = detectDiscrepancies(pair, matchAccounts(pair), "2026-03-01");
  assert.deepEqual(result, []);
});

test("schema file documents the version and explicit missing state", () => {
  const schema = JSON.parse(fs.readFileSync(require.resolve("../schemas/credit-report.schema.json"), "utf8"));
  assert.equal(schema.properties.schemaVersion.const, "1.0.0");
  assert.deepEqual(schema.$defs.extractedValue.properties.state.enum, ["present", "missing", "uncertain"]);
});

test("review findings use only synthetic data and do not make legal conclusions", () => {
  const parsed = reports();
  assert.ok(parsed.every(report => report.sourceDocument.documentId.startsWith("demo-")));
  const findings = detectDiscrepancies(parsed, matchAccounts(parsed), "2026-03-01");
  assert.ok(findings.every(item => !/violation|illegal|must be removed/i.test(item.explanation)));
});
