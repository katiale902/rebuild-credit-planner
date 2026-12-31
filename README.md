# REBUILD

**Build the case before you send the dispute.** REBUILD helps people compare a
credit report with their own records and decide whether an error is worth
disputing. It also includes a card payment planner. Privacy-first and test-only.

**Status: test-only MVP. Not ready for real consumer data or production use.**
The privacy and service disclosures are drafts, not legal terms. Financial
and legal guidance, security controls, vendor configuration, and accessibility
require further review.

**Want to help?** [See the five scoped contribution opportunities](#contributing), from synthetic calculation checks to accessibility and privacy review. Fictional records and local testing only.

[More projects by Katia](https://github.com/katiale902)

## Development status

REBUILD is an evidence-first credit investigation and financial recovery
workspace. It is an educational prototype, not a credit repair service.
A potential report discrepancy is a reason to review records, not a
determination of an error or wrongdoing.

| Module | Status on `main` |
| --- | --- |
| Credit Report Detective | Fictional three-bureau comparison, source references, uncertainty and manual review |
| Investigation case file | One fictional duplicate-collection scenario, evidence questions, timeline and printable case packet |
| Dispute & Response Tracker | Editable session-only cases, evidence checklist, response/follow-up dates, history and printable summaries |
| Credit planner | Manual utilization, payment-target and payoff scenarios using illustrative assumptions |
| Debt Freedom | Manual debt and bills ledger, progress and optional device-only saving |
| Account preview | Optional test-only Supabase onboarding and Plaid Sandbox |
| Real report intake, automated submissions and score predictions | Not implemented; production release gates remain open |

### Latest work in review

The [case-management-session review branch](https://github.com/katiale902/rebuild-credit-planner/tree/case-management-session)
adds a direct **Open investigation case** action to the Credit Report
Detective. It creates a pre-dispute investigation, preserves a detached
snapshot of its source evidence and uncertainty, prevents duplicate cases
for the same finding, and does not infer correspondence or send anything.
This connection is not yet merged into `main`.

Local checks on the review branch: **89 JavaScript tests and 11 Python
backend tests passed** (December 31, 2026). Browser visual validation and
production readiness reviews remain pending; test results are not a
security or compliance certification.

**Next planned milestone:** a centralized, ADHD-friendly investigation
dashboard with case status, outstanding evidence, user-entered follow-up
dates and completed review history. This is planned, not implemented.

## Contributing

Help make REBUILD more reliable with small, reviewable contributions:

| Opportunity | Issue |
| --- | --- |
| Verify utilization and payment-planning edge cases | [#1](https://github.com/katiale902/rebuild-credit-planner/issues/1) |
| Add synthetic credit-report discrepancy tests | [#2](https://github.com/katiale902/rebuild-credit-planner/issues/2) |
| Improve accessibility and ADHD-friendly navigation | [#3](https://github.com/katiale902/rebuild-credit-planner/issues/3) |
| Review dispute evidence and educational wording | [#4](https://github.com/katiale902/rebuild-credit-planner/issues/4) |
| Review test-preview privacy and data handling | [#5](https://github.com/katiale902/rebuild-credit-planner/issues/5) |

Contributions are limited to fictional data and local testing. Do not
submit actual consumer reports, personal identifiers, credentials or
private documents. New dependencies, paid services, GitHub Actions and
production deployments are out of scope. Report sensitive security
findings privately to the maintainer.

## MVP preview

The dashboard uses a compact desktop sidebar and mobile bottom navigation:

![Homepage with the headline Build the case before you send the dispute, beside two overlapping collection slips with different dates](assets/mvp-navigation.png)

<img src="assets/mvp-mobile.png" alt="Mobile dashboard with bottom navigation" width="320">

![Credit utilization planner showing three example cards, 36.1% overall utilization against a 30% target, and a $730 payment to target](assets/mvp-planner.png)

![Recovery toolkit grouped by purpose, including connected-card sandbox reports](assets/mvp-toolkit.png)

Screenshots use fictional data. Open `index.html` in a browser and choose
**Try an example** to see the planner filled in, without creating an account.
The snapshot updates as you type.

## Product journeys

These are intended journeys, not a claim that every step is implemented.

### 1. New-consumer onboarding

The intended journey is account creation; email and password, MFA and identity
verification as appropriate; acceptance of privacy and service disclosures;
choice of an authorized connection or report upload; a financial profile;
initial analysis; and a prioritized roadmap with progress.

**Preview:** Optional Supabase email/password authentication and required TOTP
MFA, draft-notice acknowledgment, a manual-card or Plaid Sandbox data choice,
goals, monthly budget and priority, card-utilization analysis, and a
rule-based roadmap with saved progress. The test profile is protected by
row-level security requiring the account owner and an MFA-verified session.
Existing manual tools remain available without an account.

**Not yet available:** Approved privacy/service terms and legally valid
acceptance, identity verification beyond email confirmation, secure credit
report upload, real account connections, and complete credit-report analysis.
Email confirmation must be enabled in the Supabase test project.

### 2. Credit rebuilding

The intended journey imports current credit information, identifies positive
and negative factors, reviews balances and utilization, prioritizes payment
obligations, evaluates credit-building options, sets monthly goals, and
monitors subsequent reports and progress.

**Available in part:** Manual card entry, utilization and payment-target
calculations, illustrative payment allocation and timeline, a monthly budget
and educational roadmap, and on-demand Plaid Sandbox card reports.
Calculations may include simplified interest and minimum payments; they are
not payoff schedules or score predictions.

**Not yet available:** Real credit-report import or ongoing report monitoring,
verified positive/negative factor analysis, real account synchronization,
automated payment or utilization alerts, subscriptions and bank-balance
forecasting, overspending warnings, or persistent follow-up reminders.

### 3. Reporting-error resolution

The intended journey identifies a questionable entry, compares source
documents and bureau records, records the consumer's explanation, prepares
an evidence-supported dispute, obtains explicit consumer approval, submits
through the appropriate bureau or furnisher, tracks responses, compares
updated reporting, and closes the case.

**Available in part:** A Credit Reports section compares fictional,
provider-shaped structured records for Equifax, Experian, and TransUnion. The
versioned model preserves missing/uncertain values and source references;
account matching distinguishes exact, probable, ambiguous, and unmatched
records; and review findings cover potential differences in balances, limits,
statuses, payment histories, ownership, dates, missing data, duplicate
collections, and older negative information. Findings include evidence,
uncertainty, alternatives, and verification steps. Users can review findings
and add session-only, unverified correction notes. These are review prompts,
not proof of an error, a legal violation, or an inadequate investigation.
There is no document upload, real consumer data, or external AI processing.
The session-only dispute tracker supports editable fictional case records, a
self-reported evidence checklist, response and follow-up dates, response notes,
and a chronological history of case additions and edits. Each case has a
printable summary; the existing action plan includes the current case summaries.
Dates are user-entered, not calculated legal deadlines; outcomes and evidence
are not verified. No dates, documents or entries are stored, submitted or
sent to a provider. From a potential report finding, **Open investigation
case** creates or reopens an investigating record with the original field
values, source references, report dates, extraction confidence, uncertainty,
alternatives, verification steps and review status at the time it was opened.
The snapshot stays separate from editable case notes. It starts with no
contact or sent date; the same finding reopens its existing case, and no
correspondence status is inferred.

**Not yet available:** Document upload/scanning or storage, AI dispute
letters or personalized legal strategies, consumer approval and submission
flows, automated deadlines or reminders, bureau-response ingestion or
investigation analysis, persistent case management, and automated
verification of corrected, deleted, verified, or updated accounts.

### 4. Financial recovery plan

The intended AI coach prioritizes immediate, seven-day, 30-day, 90-day, and
longer-term actions.

**Preview:** A transparent rule-based checklist covers those time horizons
using the selected goal, priority, budget, and current card-utilization
analysis. It is not AI and does not predict scores or lending decisions.

**Not yet available:** An AI coach, personalized credit-score projections,
score-impact simulators, or an estimated date for reaching a target score.

## Case file: investigate before you dispute

**Available as one fictional case.** The Cases section opens from the comparison
engine's `potential-duplicate-collection` finding, where one bureau lists the
same debt under two collectors. It compares both entries, asks three questions
about the consumer's own records, and gives one of three results:

- **Needs proof:** records are missing, or they point both ways.
- **Ready to dispute:** records suggest one debt is listed twice. A rule-based
  draft letter appears for the person to review and send themselves.
- **Looks accurate:** records suggest two separate debts, so no letter is
  offered.

Two sets of sample records lead the same report to opposite results. A timeline
combines report dates with steps the person adds, and the case can be printed.
Answers and steps stay in page memory. The rules organize evidence; they do not
prove an error, give legal advice or predict an outcome. The wording and rules
need qualified legal review before any real use.

![Case file comparing two collection entries, with the result Ready to dispute](assets/mvp-case-file.png)

## Debt freedom tracker

The test-only dashboard now includes **Debt Freedom**, consolidating the
features of the original private Debt Freedom Tracker project:

- Customizable balance-reduction goal, total remaining debt and progress.
- Color-coded balance cards, payment logging and recent payment history.
- Recurring monthly bills in a separate total; completed-balance milestones
  and payment check-in days without penalties for missed days.
- Optional, unencrypted device-only saving, deletion, and explicit local JSON
  import/export. No account, server, or external provider receives these entries.

Use fictional account nicknames and amounts. Payments are manual records,
not money transfers, interest calculations, minimum-payment forecasts,
credit-score predictions or real account balances. The card utilization
planner and the debt ledger remain independent calculations: do not add
their totals together. Removed balances and their payment history no longer
contribute to tracker totals.

### Migration from Debt Freedom Tracker

On the same browser origin, use **Debt → Data and migration → Import old
tracker on this device** with an empty tracker. It reads the old browser
storage keys only after confirmation, preserves existing balances and monthly
bills and derives prior reduction from each starting balance minus its
remaining balance. It does not fabricate payment dates, old points, streaks
or removed-account history. Zero-cost bills are omitted; set a new goal
rather than importing the old hard-coded goal. Old keys are never deleted.

Browser storage is origin-specific. If the previous tracker is on another
host or opened as another local file, automatic transfer is not possible.
For a local test-only transfer the new JSON importer accepts an object with
`debts` (array of name, type, startingBalance and balance in USD) and
`bills` (array of name and monthly amount in USD). The old app has no
built-in export; use a manually prepared fictional JSON or recreate the
entries. New tracker exports include the full versioned ledger and payment
history. Keep exported files private; do not commit them.

Keep the old repository and any old deployment/data available until the
new dashboard and any needed local transfer have been verified. Archive the
old repository only after owner review; do not delete it.

## Toolkit and requested enhancements

The current manual, educational toolkit includes:

- A credit recovery timeline and utilization optimizer.
- A payoff order comparison (highest APR, smallest balance, or highest
  utilization first) showing months and modeled interest.
- An extra income plan showing how added take-home pay changes payoff time, with
  job types outside finance that usually involve a background check. It has no
  live listings, does not run background checks, and shares nothing with
  employers.
- Negative-account guidance and manual bureau comparisons.
- Collection resolution and identity-theft recovery guidance.
- Application readiness and credit-profile strength reviews.
- A truthful goodwill-letter draft and a maintenance checklist.

These are not automated credit-report analysis, legal determinations, or
personalized financial advice. Future enhancements requested for the product
include:

- **Report intelligence:** Import and compare all three bureau reports;
  identify possible inaccuracies, duplicate collections, incorrect payment
  histories, obsolete items, and incorrect balances or limits; alert on
  inconsistent reporting; and explain possible errors in plain English.
  Detection must remain reviewable and not treat a flag as proof.
- **Disputes:** Data-grounded AI drafts and account-specific strategies;
  evidence organization, deadlines and follow-ups; response analysis,
  potential investigation deficiencies, and tracking of corrected, deleted,
  verified or updated accounts. Submission must require explicit approval.
- **Scenarios:** Credit-score and what-if simulations, improvement and target
  date estimates, and estimates of the effects of utilization, payoff, late
  payments, collections, and credit age. No such score estimates exist today.
- **Collections:** Account tracking, validation requests, settlement comparisons,
  pay-for-delete policy notes, a collection-agency directory, state
  statute-of-limitations education, payoff prioritization, payment
  arrangements, and original-creditor versus collector identification.
- **Prevention and planning:** Upcoming-payment reminders, late-payment and
  overspending warnings, utilization and limit monitoring, emergency payment
  planning, subscriptions, bank-balance and bill forecasting, and personalized
  recovery plans.
- **Connected cards:** Authorized real-account connections with daily and
  weekly in-app reports and suggestions. Today's integration is Sandbox-only
  and generates reports on demand.

## Privacy and data handling

- Debt freedom entries remain in the browser, with separate opt-in saving and deletion; no data is sent to a provider by the new tool. Exported JSON is unencrypted.
- Manual planner and toolkit entries stay in the browser. Card-plan saving
  is optional, local, unencrypted, and can be deleted in the planner.
- Report comparisons, dispute entries, and evidence descriptions are
  session-only and disappear on refresh or leaving the page. Credit-report
  intelligence currently loads fictional fixtures only.
- In the optional onboarding preview, Supabase stores the test account and
  the selected goal, monthly budget, priority, draft-notice acknowledgment,
  and roadmap progress. Card balances and report details are not saved to the
  Supabase profile. The profile can be deleted in the app; account deletion
  is not yet implemented.
- Supabase session tokens are kept in browser session storage for this
  preview. Shared-device users must sign out and protect access to the browser.
- Plaid Sandbox is optional and receives test connection data. It does not
  connect real accounts. See the sandbox setup below.
- The printable action plan may contain sensitive information. Check its
  contents and protect printed pages.

## Security requirements and readiness

The intended production requirements include encryption in transit and at
rest; strong MFA and session management; role-based access and separate
consumer data boundaries; secure document upload and scanning; access and
activity audit trails; secret and API-key management; automated vulnerability
scanning; backups and disaster recovery; breach detection and incident
response; retention and deletion controls; vendor assessments; and independent
penetration testing.

The current preview is **not a completed security program**. It includes a
test-only MFA flow, an account-owner/AAL2 row-level policy for the onboarding
profile, and local-only Plaid Sandbox token handling. HTTPS applies to
Supabase and Plaid connections; the local development server uses HTTP on
loopback. Encryption-at-rest configuration, production roles and session
policies, auditing, scanning, recovery, monitoring, retention, full account
deletion, vendor assessments, and independent testing are not established or
verified here. Do not expose the local server to the internet or use real
consumer information.

The local server adds CSP, clickjacking, MIME-sniffing, referrer, browser
permissions, and cache-control headers. These preview controls do not make
the application production-ready. See
[Security, privacy, and production readiness](SECURITY_AND_COMPLIANCE.md) for
the data-flow summary, threat model, known limitations, legal applicability
checklist, and production release gates.

## Running the preview

Manual tools can be used by opening `index.html` directly. For the optional
onboarding or Plaid Sandbox previews, use Python 3.10 or later:

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
python -m uvicorn backend:app --host 127.0.0.1 --port 3000
```

Open `http://127.0.0.1:3000`. Manual tools do not require either provider.
The preview uses in-memory sessions and must run as a single local process;
do not expose it to the internet. To rebuild the bundled onboarding script
after editing its source, use Node.js 20.3 or later and run `npm ci` followed
by `npm run build:onboarding`.

### Supabase onboarding test setup

1. Create a dedicated **test** Supabase project. Enable email confirmation and
   TOTP MFA, and configure the local site URL and redirect allowlist for
   `http://127.0.0.1:3000`.
2. Apply [`supabase/onboarding.sql`](supabase/onboarding.sql) in that test
   project's SQL editor. Review its owner-and-AAL2 row-level security policy.
3. Set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in the local server's
   environment. Use the publishable key or legacy `anon` key only; never use
   a `service_role` or secret key in the browser or commit credentials.
4. Restart the server, create a test account, confirm its email, and enroll
   or verify its authenticator. Draft notices are **not** final legal terms.

The preview stores no card balances in the Supabase profile. When the browser
session is restored, rerun card analysis to refresh the roadmap's finding.
It has not been verified against a configured live Supabase project.

### Plaid Sandbox setup

Set `PLAID_CLIENT_ID` and `PLAID_SECRET` in the local server's environment
and follow the [Plaid Sandbox guide](https://plaid.com/docs/sandbox/) using
test institutions and credentials only. Never commit secrets.

The server stores sandbox access tokens only in memory. Use **Disconnect
sandbox account** before the eight-hour session expires or the server stops:
expiry and restart do not revoke the item at Plaid. Reports are generated on
demand, not delivered on a schedule. Daily and seven-day windows use UTC,
exclude pending transactions, and show net posted activity by currency.
Returned balances and limits may be stale.

## Target technology stack

This is the planned architecture, not the current MVP implementation:

| Component | Planned technology |
| --- | --- |
| Frontend | Next.js |
| Mobile | Responsive web first; React Native later |
| Backend | Python and FastAPI |
| Database | Supabase PostgreSQL |
| Authentication | Supabase Auth |
| AI | OpenAI API |
| Document storage | Private encrypted storage |
| PDF extraction | OCR and document parsing |
| Hosting | Vercel and a cloud backend |
| Payments | Stripe, after compliance review |

The current local preview uses FastAPI for its Sandbox and onboarding
configuration endpoints. The onboarding preview uses Supabase Auth and a test
PostgreSQL profile schema, but has not been verified against a configured
project. The Next.js frontend, production backend, AI integration, document
storage and extraction, cloud deployment, and payments are not implemented.
Secure document handling and the production security requirements above must
be addressed before using real consumer data.

The Stage 2 schema, extraction boundaries, matching rules, security
limitations, and data dictionary are documented in
[Credit report intelligence architecture](docs/CREDIT_REPORT_ARCHITECTURE.md)
and the [credit report data dictionary](docs/CREDIT_REPORT_DATA_DICTIONARY.md).
These documents do not certify legal compliance or production readiness.

## Development

The current MVP uses HTML, CSS, JavaScript, an optional local FastAPI server, the
Supabase JavaScript SDK for onboarding, and a Plaid Sandbox integration.

```sh
npm test
python -m unittest discover -s tests -p 'test_*.py'
```

## Disclaimer

REBUILD is educational software, not a credit repair service or financial or
legal advice. It cannot guarantee removal of accurate information, a credit
score change, lending approval, or a particular recovery timeline.

## Design standard

See [DESIGN.md](DESIGN.md) and the [portfolio UI/UX workflow](.agents/skills/portfolio-ui-ux/SKILL.md).
