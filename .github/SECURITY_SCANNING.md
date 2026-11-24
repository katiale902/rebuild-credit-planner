# Repository security scanning setup

The `Security checks` GitHub Actions workflow runs the Node.js and Python test
suites, dependency audits, PostgreSQL validation of `supabase/onboarding.sql`,
and CodeQL analysis for JavaScript and Python. Dependency and SQL failures
fail their jobs. The CodeQL job is configured to upload results, but GitHub
code scanning must be enabled for the repository before those results can be
uploaded. Code scanning is currently disabled for this repository, so the
CodeQL jobs fail at result upload and there is no final alert set to review.

## Enable GitHub secret scanning

Secret scanning is a repository security setting, not a workflow step. In the
GitHub repository website, open **Settings → Security → Code security and
analysis** and enable **Secret scanning** and **Push protection** if the
repository's plan supports them. Configure validity checks if available.
Review alerts and revoke exposed credentials immediately; never print secret
values in Actions logs. GitHub's built-in scanning is not a substitute for
rotating a leaked credential.

An administrator should also enable **Code scanning** in that settings area
and rerun the `Security checks` workflow. Confirm successful analysis and
review the resulting CodeQL alerts; a configured workflow alone does not
verify that analysis results were accepted.

Dependabot alerts and security updates can also be enabled from that settings
page. Dependency audits run in Actions, but a passing audit is only a point-in-
time result.

The SQL job uses an ephemeral PostgreSQL service and minimal mock `auth` schema
to check migration syntax and assert RLS policy presence. It does not test a
live Supabase project's authentication, authorization behavior, or settings.
The workflow does not use Supabase credentials or consumer data.
