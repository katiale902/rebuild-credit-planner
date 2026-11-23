# rebuild-credit-planner
A privacy first credit rebuilding tool helping users understand credit utilization, plan payments, and make informed financial decisions.

# REBUILD

A privacy-first credit rebuilding tool.

## MVP preview

The planner calculates utilization and a payment target for multiple cards:

![Credit utilization planner showing two example cards, 36% utilization, and a $300 payment target](assets/mvp-planner.png)

The recovery toolkit provides educational tools, including a timeline,
manual report review, and a session-only dispute tracker:
Choose a goal to open a suggested tool, or browse tools grouped by purpose:

![Recovery toolkit with goal links and ten tools grouped by purpose](assets/mvp-toolkit.png)

The screenshots use fictional example data. To try the MVP, open `index.html`
in a browser.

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

All tools run locally in the browser; nothing is uploaded. By default nothing
is saved. You can opt in to saving card names, balances, limits, APRs, minimums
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

## Principles

- Privacy by default.
- No bank connections required.
- No misleading credit repair promises.
- Clear and accessible financial education.
- Free access to essential features.

## Project Status

In development — private testing.

## Technology

HTML, CSS, JavaScript.

Run focused tests with `node --test tests/*.test.js`.

## Disclaimer

REBUILD is an educational tool, not a credit repair
service or a provider of financial or legal advice.
