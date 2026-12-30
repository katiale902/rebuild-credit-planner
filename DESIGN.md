# REBUILD design system

Status: working design contract; complements existing approved assets and styles, not a redesign authorization.

## Identity and product direction

Privacy-first credit recovery planning; calm, transparent and nonjudgmental. Clearly label estimates, test-only status and synthetic records; no misleading claims or pressure.

## Visual system

- Palette, typography, iconography and spacing: use existing approved assets and tokens as the implementation source of truth. Where a value is not established, inspect the code and propose it before adoption; do not invent an approved value.
- Layout: establish a clear visual hierarchy, predictable navigation and responsive structure appropriate to the existing platform.
- Components: prefer existing reusable buttons, forms, cards, lists and native controls. Define consistent interaction states and meaningful labels.
- Motion: purposeful, restrained and optional; honor reduced-motion settings.
- Imagery: use original or rights-cleared assets; avoid decorative filler and imitation of competitor designs.

## Homepage

The page leads with the case file, because checking evidence before a dispute is
what separates REBUILD from payoff planners and dispute-letter tools. The hero
shows the sample case itself (same amount, two collectors, two dates) instead of
abstract decoration. The card planner follows as the second task.

## Planner

The planner recalculates as people type;
there is no separate calculate step. The snapshot shows overall utilization
once, as one large figure with a bar and a target marker. Red means above the
chosen target and green means at or below it, always beside text that says so.
Incomplete cards are named and left out of the totals. The optional account
preview sits after the toolkit, because the planner does not need an account.

## Case file

Report evidence comes first, the person's own records second, and the result
third; on wide screens the result stays beside the questions. The verdict is the
focal point. Amber means needs proof, green means ready and blue means looks
accurate, always with the words. In the
comparison table only differing values are highlighted, with no visible label;
screen readers hear "different". "Looks accurate" gets the same weight as "Ready
to dispute", because advising against a dispute is a useful outcome.

## Debt freedom

The new section preserves the existing REBUILD navigation and panel style.
Pastel mint, pink, amber and lavender distinguish remaining debt, reduction,
recurring bills and cleared balances, with text labels alongside color.
Goals are user-defined; progress is based on recorded reduction, not money
spent or time pressure. Check-ins have no daily streak penalty or required
payment cadence. Celebrations are text-only; no motion is necessary.

## Experience and validation

- Start with the user's primary task; make actions, consequences and feedback obvious.
- Provide appropriate loading, empty, error, permission, offline and success states; no false success or progress.
- Verify keyboard and screen reader behavior where applicable, contrast, focus, text scaling, touch targets and mobile/desktop layouts.
- Respect the existing security and privacy architecture; use synthetic data for visual reviews.
- Record changes and actual verification in the PR; mark unverified items pending.

## Design process

Use [portfolio UI/UX skill](.agents/skills/portfolio-ui-ux/SKILL.md). The [UI/UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) and [Awesome DESIGN.md](https://github.com/VoltAgent/awesome-design-md) resources inform the workflow; they do not override owner-approved branding. Keep this file current with accepted decisions, not speculative proposals.

## Taste-informed creative quality

Apply the [portfolio Taste workflow](.agents/skills/portfolio-taste/SKILL.md) to art direction, responsive composition and interface writing. Use test data only; distinguish assumptions and estimates and avoid guarantees or misleading pressure. Existing approved tokens and assets remain authoritative; document actual visual verification.
