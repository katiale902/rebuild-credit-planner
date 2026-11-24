# Credit report data dictionary

The normalized record is versioned as `1.0.0` and defined by
[`../schemas/credit-report.schema.json`](../schemas/credit-report.schema.json).
It represents extracted information, not verified fact. Each extracted value
uses the `extractedValue` shape unless noted:

| Property | Meaning |
| --- | --- |
| `value` | Normalized value when available; `null` for missing or uncertain data. |
| `state` | `present`, `missing`, or `uncertain`. Missing values are not inferred. |
| `confidence` | Extraction confidence from 0 to 1; `null` when the field is missing. This is not a probability that the source is correct. |
| `sourceReference` | Source document identifier, field path, optional page/line, and a bounded excerpt. Account-identifier excerpts are redacted. |
| `note` | Explanation of an uncertain extraction, otherwise `null`. |

## Report

| Property | Meaning |
| --- | --- |
| `schemaVersion` | Normalized schema version (`1.0.0`). |
| `reportId` | Stable identifier derived from bureau and a safe document reference. |
| `bureau` | `Equifax`, `Experian`, or `TransUnion`. |
| `reportDate` | Date shown for the report, as an extracted value. |
| `sourceDocument` | Safe document reference and source type; the current adapters accept structured text only. |
| `inquiriesState` | `present` if an inquiry section exists, including an empty one; otherwise `missing`. |
| `accounts` | Up to 100 normalized account records. |
| `inquiries` | Up to 100 normalized inquiry records. |

## Account

All properties below are extracted values unless the property is an object or list.

| Property | Meaning |
| --- | --- |
| `id` | Internal source-record identifier; not a financial account number. |
| `bureau` | Bureau associated with this entry. |
| `creditor` | Furnisher/creditor name as reported. |
| `originalCreditor` | Original creditor when present. |
| `collectionAgency` | Collection agency associated with the account, when present. |
| `maskedAccountIdentifier` | Masked identifier only; unmasked values are not retained as normalized values. |
| `accountType` | `credit_card`, `mortgage`, `auto_loan`, `student_loan`, `personal_loan`, `collection`, or `other`. |
| `ownership` | `individual`, `joint`, `authorized_user`, or `business`. |
| `openedDate`, `closedDate` | Account opening and closing dates in `YYYY-MM-DD` form. |
| `accountStatus` | `current`, `open`, `closed`, `late`, `delinquent`, `collection`, `charged_off`, `paid`, or `transferred`. |
| `currentBalance`, `creditLimit`, `pastDueBalance` | Monetary values normalized to decimal numbers; no currency conversion is performed. |
| `paymentHistory` | Up to 120 monthly `{month, status}` entries, or an explicit missing/uncertain value. |
| `dateOfFirstDelinquency` | First delinquency date when the source provides it. |
| `lastReportedDate` | Last reported/updated date when provided. |
| `collection` | Extracted original creditor, agency, assignment date, amount, and status for collection details. |
| `consumerRemarks` | List of remarks reported for the account. |

## Inquiry

| Property | Meaning |
| --- | --- |
| `id` | Internal source-record identifier. |
| `company` | Inquiring company name. |
| `date` | Inquiry date. |
| `purpose` | Purpose/type as reported; interpretation is not inferred. |

## Matching and review findings

Matching candidates identify a pair of accounts and report `exact`,
`probable`, `ambiguous`, or `unmatched` status. Only unambiguous exact matches
are grouped automatically; uncertain matches require explicit manual
confirmation. A finding contains a rule identifier, `potential`
classification, a non-legal uncertainty label, explanation, report-date
context, source evidence, alternative explanations, and verification steps.
Finding review status and manual correction notes are session-only interface
state and are not part of the normalized report schema.
