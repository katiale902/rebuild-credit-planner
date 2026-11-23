# rebuild-credit-planner
A privacy first credit rebuilding tool helping users understand credit utilization, plan payments, and make informed financial decisions.

# REBUILD

A privacy-first credit rebuilding tool.

## MVP preview

The dashboard uses a compact sidebar on desktop and a bottom navigation bar
on mobile:

![Desktop dashboard with sidebar navigation and an example credit snapshot](assets/mvp-navigation.png)

<img src="assets/mvp-mobile.png" alt="Mobile dashboard with bottom navigation" width="320">

The planner calculates utilization and a payment target for multiple cards:

![Credit utilization planner showing two example cards, 36% utilization, and a $300 payment target](assets/mvp-planner.png)

The recovery toolkit provides educational tools, including a timeline,
manual report review, and a session-only dispute tracker:
Choose a goal to open a suggested tool, or browse tools grouped by purpose:

![Recovery toolkit with goal links and tools grouped by purpose, including connected-card sandbox reports](assets/mvp-toolkit.png)

The screenshots use fictional example data. To try the MVP, open `index.html`
in a browser. Use the sidebar on desktop or the bottom navigation on smaller
screens to move between the planner, insights, toolkit, and learning resources.

## Mission

Make credit recovery easier to understand, especially for
people managing debt, damaged credit, and limited budgets.

## Credit planner and recovery toolkit

The first feature will help users:

- Calculate their credit utilization.
- Explore different utilization targets.
- Estimate payments needed to reach those targets.
- Understand the limitations of credit-score predictions.
- Estimate a utilization timeline and explore a payment allocation using
  their manually entered cards.
- Compare manually entered account status, balances, credit limits, payment
  histories, and dates across bureaus; review possible duplicate collections
  and older first-delinquency dates without treating a difference as proof of
  an error.
- Keep a session-only dispute and response log with user-entered dates and
  evidence descriptions. It sends no reminders and does not determine legal
  deadlines or whether an investigation was adequate.
- Consider collection resolution and identity theft recovery steps.
- Review application readiness and profile strengths, draft a truthful
  goodwill request, and create a maintenance checklist.

Manual tools run locally in the browser and do not upload their entries. By
default nothing is saved. You can opt in to saving card names, balances, limits, APRs, minimums
and your target in this browser, and delete the saved plan at any time. Browser
storage is not encrypted and may be readable by others using the device.
Toolkit entries, report comparisons, and dispute logs are never saved and
disappear when you refresh or leave. Report comparisons are manual; they do
not scan reports, generate AI dispute strategies or letters, or establish that
an account is inaccurate, duplicated, or obsolete. The tracker only counts
down dates you enter while the page is open; it does not calculate legal
deadlines or send reminders. The tools do not access credit reports, contact
creditors or bureaus, submit disputes, or predict credit scores or lending decisions. The timeline
and optimizer estimate monthly interest using entered APRs and fixed minimums;
fees, new purchases and changes in rates or limits are excluded. The snapshot
payment target is a simple calculation that excludes interest. You can print
the current snapshot and generated toolkit results; printed pages may contain
sensitive information.

## Optional connected-card sandbox

The connected-card prototype is **Plaid Sandbox only**; it cannot connect real
financial accounts and is not production-ready. It requires Node.js 20.3+
and Plaid Sandbox credentials. Set `PLAID_CLIENT_ID` and `PLAID_SECRET` in
your local shell (never commit them), run `node plaid-server.js`, and open
`http://127.0.0.1:3000`. Follow the official
[Plaid Sandbox guide](https://plaid.com/docs/sandbox/) to connect a test
institution using test credentials. Manual tools remain available by opening
`index.html` directly without a server or Plaid.

Connecting is optional and sends test connection data to Plaid. The local
server holds sandbox access tokens only in memory; they are not stored in the
browser, and expire from the server session after eight hours or on restart.
Use **Disconnect sandbox account** before closing the server to remove the
item from Plaid before the eight-hour session expires or the server stops;
expiry and restarting the server do not revoke the item. On a
shared device, protect access to the browser and server. This local-only
prototype has no user accounts or durable token storage and must not be
exposed to the internet.

Reports are generated on demand, not sent daily or weekly. The daily report
uses the current UTC calendar day; the weekly report covers the current UTC
day and six preceding days. They summarize net posted activity (purchases
positive; credits and payments negative), exclude pending transactions, and
group amounts by currency. Account balances and limits are the latest values
returned by Plaid and may be stale. Plaid may need time to prepare transaction
history; a report can be incomplete if the provider has not returned data.
Suggestions are educational rules, not personalized advice or score
predictions.

## Principles

- Privacy by default.
- No bank connections required for manual tools.
- No misleading credit repair promises.
- Clear and accessible financial education.
- Free access to essential features.

## Project Status

In development — private testing.

## Technology

HTML, CSS, JavaScript, and an optional local Node.js sandbox server.

Run focused tests with `node --test tests/*.test.js`.

## Disclaimer

REBUILD is an educational tool, not a credit repair
service or a provider of financial or legal advice.
