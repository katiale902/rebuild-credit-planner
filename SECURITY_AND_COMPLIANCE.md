# Security, privacy, and production readiness

REBUILD is a test-only educational preview. This document is a readiness
checklist, not a compliance attestation, legal opinion, or authorization to
process consumer information. Whether any law applies depends on the product,
business model, data, and jurisdiction; obtain qualified legal review before
launch.

## Current data flows

- **Manual tools:** Card and toolkit entries are processed in the browser.
  Most state is held in page memory. If the user opts in, card-plan values are
  stored unencrypted in that browser's local storage.
- **Debt freedom tracker:** Manual test ledger, goals, payment dates and bills are processed locally in page memory. Optional saving uses a separate unencrypted browser key; the user can clear it. Explicit JSON import is parsed and validated locally, bounded by size and record count, and does not upload. Exports are unencrypted. Legacy import reads only same-origin old debt/bill keys after confirmation; it never deletes them. Do not use real consumer information.
- **Onboarding preview:** Supabase Auth processes test-account credentials.
  The Supabase profile stores the selected goal, budget, priority, disclosure
  acknowledgment, and roadmap progress. The SQL policy restricts profile
  access to the matching account at MFA assurance level AAL2. A live Supabase
  project has not been verified.
- **Plaid Sandbox:** The local FastAPI server exchanges sandbox tokens with
  Plaid over HTTPS and holds sandbox access tokens in process memory for up to
  eight hours. Reports are fetched on demand. Restarting or expiring the local
  session does not remove a Plaid item; the user must disconnect it.
- **Credit reports and disputes:** Browser-side parsing is limited to
  provider-shaped structured JSON and fictional bureau fixtures. The page has
  no report file picker, upload route, document storage, PDF/OCR implementation,
  external AI processing, dispute submission, or server-side dispute case
  storage. Parsed reports, review statuses, correction notes, manual
  comparison values, evidence descriptions, and dispute tracker entries
  remain in page memory until navigation or refresh.
- **Case file:** Uses fictional reports and sample records only. Answers and
  timeline steps stay in page memory. The draft letter is rule-based, is never
  sent, and requires qualified legal review before any real consumer use.
- **External dependencies:** Supabase and Plaid receive data only through the
  optional previews described above. No production vendor agreements or
  consumer-data processing arrangements are established.

## Threat model and current safeguards

### Assets and trust boundaries

The preview may handle user-entered balances, account nicknames, planner
assumptions, test-account credentials, roadmap progress, and Sandbox tokens.
Trust boundaries are the browser, the loopback-only FastAPI process, Supabase
Auth/PostgreSQL, and Plaid Sandbox. The manual tools do not require the server.

### Threats considered

- Another local browser user or a compromised browser may read unencrypted
  local storage, page memory, printouts, or the active browser session.
- Cross-site requests, hostile Host headers, oversized or malformed API
  bodies, and session mix-ups may target the local server.
- An authenticated user may attempt to read or change another account's
  onboarding profile, or use an MFA-unverified session.
- Untrusted account names, structured report text, extracted values, and
  provider responses may be used for script injection or unsafe output.
- Lost server state may leave a Sandbox item active at Plaid until explicitly
  removed. Provider or dependency compromise is outside this preview's control.

### Implemented preview controls

- The local API restricts Host and browser Origin, requires a custom
  same-app request header, accepts bounded JSON bodies, and keeps sessions and
  Sandbox tokens in process memory.
- Response headers include a restrictive Content Security Policy,
  `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`,
  `Permissions-Policy`, and `Cache-Control: no-store`.
- UI-generated content uses text nodes/text content rather than inserting
  user-provided HTML. The synthetic report parser bounds structured input,
  preserves missing and uncertain values, and redacts raw account identifiers
  from source excerpts.
- The onboarding SQL enables RLS and requires account ownership and AAL2 for
  each profile operation. CI exercises owner, cross-account, and AAL1 access
  behavior against a disposable PostgreSQL instance.
- Current Python tests exercise the ASGI app directly with HTTPX and do not
  rely on Starlette's deprecated TestClient integration.

## Known limitations and outstanding risks

- The FastAPI server is a local, single-process development server using HTTP
  on loopback. Do not expose it to a network or treat it as a production
  service. Its in-memory sessions are not durable and do not provide
  production-grade session revocation, rate limiting, audit trails, or
  concurrent deployment support.
- Local storage is unencrypted; manual entry, printing, browser extensions,
  shared devices, and compromised endpoints remain exposure risks.
- Supabase RLS behavior is tested with database stubs in CI, but live project
  configuration, MFA policies, backups, encryption settings, and deployment
  roles are not independently verified.
- The local API's Origin and custom-header checks are preview safeguards, not
  a substitute for a production CSRF design. No production CORS, origin,
  cookie, or reverse-proxy policy has been reviewed.
- Real credit-report ingestion and secure document handling are not
  implemented. The injected PDF/OCR interfaces are not secure upload or
  parsing services. Do not add consumer document uploads until isolation,
  storage, transport, access control, malware/content validation, deletion,
  logging, resource-exhaustion defenses, and incident handling have been
  reviewed and tested. See
  [Credit report intelligence architecture](docs/CREDIT_REPORT_ARCHITECTURE.md)
  and the [data dictionary](docs/CREDIT_REPORT_DATA_DICTIONARY.md).
- Secret rotation, key management, provider due diligence, vendor contracts,
  data retention enforcement, verified account deletion, backup recovery,
  monitoring, incident response, and independent penetration testing remain
  outstanding.
- Automated dependency checks are point-in-time checks. CodeQL analysis is
  configured in GitHub Actions, but this repository currently has code
  scanning disabled, so SARIF results cannot be uploaded and no final
  repository CodeQL alert set can be verified.

## Legal and privacy applicability checklist

Before any consumer-facing release, qualified counsel and privacy
professionals should determine and document applicability and required
controls for:

- [ ] Fair Credit Reporting Act (FCRA), including any consumer-report
  permissions, permissible purpose, disputes, furnisher duties, and handling
  of report information.
- [ ] Credit Repair Organizations Act (CROA), including whether the business
  or service is covered, required disclosures, contracts, cancellation rights,
  fee restrictions, and prohibited claims.
- [ ] Fair Debt Collection Practices Act (FDCPA) and related state collection
  laws, including the product's role and any collection-related content or
  communications.
- [ ] Gramm-Leach-Bliley Act (GLBA) and applicable Safeguards and Privacy
  Rules, including whether the business is a covered financial institution
  and what security program, notices, and service-provider controls apply.
- [ ] State credit-repair, debt-adjustment, privacy, consumer-protection, and
  data-breach laws in every relevant jurisdiction.
- [ ] Applicable federal and state privacy requirements, consumer rights,
  sensitive-data treatment, notices, consent, and lawful processing purposes.
- [ ] Consumer consent and authorization flows, including separate consent
  where required for each data source, provider, or purpose.
- [ ] Data minimization, retention schedule, deletion workflows, legal holds,
  backup expiration, and evidence of completed deletion.
- [ ] Vendor due diligence and executed agreements, including security
  addenda, subprocessors, breach notices, data-use limits, and termination
  or deletion obligations.

Checking a box is not a legal conclusion. Requirements must be determined for
the actual service and jurisdiction, and the product must not be represented
as legally compliant without qualified legal review.

## Production release gates

- [ ] Obtain qualified legal and privacy review of product scope, marketing,
  workflows, notices, contracts, fees, and dispute content.
- [ ] Approve privacy/service terms and obtain explicit, auditable consumer
  consent before collecting or sharing real consumer data.
- [ ] Complete a production architecture and threat-model review, independent
  security assessment, remediation, and penetration test.
- [ ] Implement production-grade authentication, MFA recovery, authorization,
  session revocation, CSRF controls, rate limiting, audit logging, monitoring,
  alerting, and incident response.
- [ ] Verify database tenant isolation and least privilege against the
  configured production Supabase project; test backups and account/data
  deletion end to end.
- [ ] Review secure document intake and handling before enabling any upload:
  private storage, encryption, malware/content validation, least-privilege
  access, short-lived delivery, logging controls, retention, and deletion.
- [ ] Approve provider/vendor agreements and verify secret management,
  rotation, data flows, and permitted provider environments.
- [ ] Establish accessibility, recovery, availability, support, retention,
  breach-response, and disaster-recovery procedures.
- [ ] Complete current dependency, static-analysis, and infrastructure
  security checks with results available; enable GitHub code scanning and
  resolve or triage all CodeQL alerts.
- [ ] Obtain explicit release approval before activating real financial
  connections, accepting real reports, payments, publication, or production
  deployment.
