# rebuild-credit-planner
A privacy first credit rebuilding tool helping users understand credit utilization, plan payments, and make informed financial decisions.

# REBUILD

A privacy-first credit rebuilding tool.

## MVP preview

The planner calculates utilization and a payment target for multiple cards:

![Credit utilization planner showing two example cards, 36% utilization, and a $300 payment target](assets/mvp-planner.png)

The recovery toolkit provides ten educational tools, including a timeline.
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
- Review negative items, compare bureau statuses, balances and reported dates,
  and consider collection
  resolution and identity theft recovery steps.
- Review application readiness and profile strengths, draft a truthful
  goodwill request, and create a maintenance checklist.

All tools run locally in the browser; nothing is uploaded. By default nothing
is saved. You can opt in to saving card names, balances, limits, APRs, minimums
and your target in this browser, and delete the saved plan at any time. Browser
storage is not encrypted and may be readable by others using the device.
Toolkit entries and results are never saved and disappear when you refresh or
leave. The tools do
not access credit reports, contact creditors or bureaus, submit disputes,
send reminders, or predict credit scores or lending decisions. The timeline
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
