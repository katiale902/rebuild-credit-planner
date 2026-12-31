# Credit report intelligence architecture

## Scope and trust boundary

Stage 2 is a browser-only prototype using fictional Equifax, Experian, and
TransUnion fixtures. The page has no file picker, upload route, document
storage, PDF implementation, OCR service, or external AI call. Parsing,
matching, findings, and manual review notes run in the browser; report data
and notes are held in page memory and are discarded on refresh or navigation.
The local FastAPI server only serves the explicitly allowlisted static assets.

The fixture adapters accept provider-shaped structured JSON text, not bureau
documents. Inputs are bounded to 250,000 characters, 100 accounts, and 100
inquiries per report. Document identifiers use a restricted character set.
Malformed structures are rejected; invalid individual field values are
retained as uncertain with a source path rather than silently coerced.
Unmasked account identifiers are not normalized and their source excerpts are
redacted. DOM output uses text nodes, never document-provided HTML.

The versioned contract is
[`../schemas/credit-report.schema.json`](../schemas/credit-report.schema.json);
field meanings and normalized values are in the
[data dictionary](CREDIT_REPORT_DATA_DICTIONARY.md). Bureau mappings and
review logic live in `credit-report.js`; the demo records are in
`synthetic-credit-reports.js`. Every extracted field carries a state,
confidence, and source reference. The reference identifies the source document
and field path; where available, a future document adapter can add page or
line references. Source references are traceability aids, not proof that the
source is authentic or accurate.

## Extraction evaluation

No PDF library is installed or invoked by this prototype. The extraction
module exposes injected, bounded PDF-text and OCR adapter interfaces only.
Before selecting or integrating an extractor, evaluate it against synthetic
fixtures for text order, tables, page references, malformed files, encrypted
files, resource consumption, licensing, and maintenance:

| Candidate | Relevant characteristics | Stage 2 decision |
| --- | --- | --- |
| `pypdf` | Pure-Python PDF text extraction; BSD-3-Clause. | Not installed. Consider for a future isolated text-extraction service after security and accuracy evaluation. |
| `pdfplumber` | Layout-aware text and table inspection; MIT; built on `pdfminer.six`. | Not installed. Consider only if table/layout fidelity justifies additional complexity and dependency review. |
| PyMuPDF | Strong text/layout features; AGPL-3.0 or commercial licensing. | Not installed. Licensing requires qualified review before any use. |

These are candidates, not a completed benchmark or endorsement. OCR has no
provider or executable implementation; the interface requires an injected
recognizer and carries page references through its bounded output. No report
contents are sent to an AI service.

## Matching and findings

Creditor names are normalized for case, diacritics, punctuation, and common
corporate suffixes. Candidate scoring considers normalized original creditor
(or creditor), masked account suffix, account type, and opening date. Exact
four-attribute cross-bureau candidates can be grouped automatically only
where each account has an unambiguous one-to-one link. Probable and ambiguous
candidates remain separate until a user confirms them for the current page
session. Similar creditor names alone cannot match accounts.

Review rules cover balances, limits, statuses, payment histories, ownership,
missing fields, last-reported dates, possible duplicate collections, and
potentially old negative information. Cross-bureau differences carry the
report-date span and note when a long gap could explain a changed value. Rules
do not prove accuracy, legal status, or a violation. Each finding includes
source evidence, uncertainty, alternative explanations, and recommended
verification. A user can mark a finding's review status or record/remove an
unverified correction note; neither changes parsed evidence or produces a
dispute submission.

## Case file

`case-file.js` opens a case from the `potential-duplicate-collection` finding and
holds the assessment, letter, packet and timeline rules without touching the
page. `case-file-ui.js` renders it. A case needs both an account answer and a
collector answer that agree before it is ready; any contradiction returns it to
"needs proof". A date difference is mentioned in the letter only when the person
recorded which date their records show. Nothing is stored or submitted.

The separate `dispute-tracker.js` log supports multiple fictional case records
with stable session identifiers. Users can edit or remove a record and mark
evidence checklist items as self-reported. The history records the date an
addition or edit was made, not a verified external event; sent, response, due,
and follow-up dates remain user-entered fields. A case can be printed separately
with its current checklist, notes and history. From the report review screen,
an explicit Open investigation case action creates a pre-dispute record.
It preserves a detached snapshot of the potential finding, including source
references, normalized values, missing/uncertain states, extraction confidence,
report dates, review status, alternatives and verification steps. Reopening
the same finding ID reuses the case without overwriting its original snapshot
or an active edit; opening a different ID creates a separate case. No sent date,
recipient, outcome or evidence-checklist completion is inferred. Removing the
case removes its snapshot; a page refresh clears all session records. The
standalone sample-case exercise is unchanged. No legal deadline engine,
storage, notification or submission is enabled.

## Security limits and production gates

Document text is untrusted. Parsing uses JSON parsing and bounded field
normalizers; rendered values are inserted as text. No document upload or
real-consumer document processing is enabled. The extraction interfaces are
not a secure ingestion system and do not provide malware scanning, PDF
sanitization, archive-bomb defense, private storage, access control, transport
encryption, retention, deletion, audit logging, or incident handling.

Before any real report intake, require a separate threat-model and privacy
review, qualified legal review, secure upload design, isolated parsers with
resource limits, malware/content validation, encrypted private storage,
least-privilege access, explicit consent, controlled evidence display,
retention/deletion, audit and incident procedures, vendor review, and
independent security testing. Keep all report content out of logs, telemetry,
external AI, and analytics unless separately reviewed and explicitly approved.
See [`../SECURITY_AND_COMPLIANCE.md`](../SECURITY_AND_COMPLIANCE.md) for the
broader legal and production-readiness checklist.

## Tests

`tests/credit-report.test.js` covers bureau normalization, missing and
uncertain values, malformed and oversized structures, source-reference
redaction, matching ambiguity, potential findings, reporting-date context,
and false-positive cases. `tests/document-extraction.test.js` covers adapter
limits, references, malformed page records, and surfaced extractor failures.
These tests use synthetic values only; they do not establish extraction
accuracy on real reports or production security.
