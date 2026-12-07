# Repository URL Analysis Implementation Report

## Summary

The dashboard now accepts a public repository URL instead of asking users to
find and enter commit SHAs. Users load available branches, choose a base and
target branch, and run the existing deterministic impact analysis. The result
shows the repository, selected refs, and the exact commit SHAs resolved for
that run.

## What was built

- **Repository URL and branch selection UI**
  - Added a repository URL field and a branch-loading action.
  - Added base and target branch selectors after refs are discovered.
  - Prefills the base with the remote default branch when available.
  - If only one alternative branch exists, preselects it as the target;
    otherwise asks the user to choose one.
  - If the repository has one branch, loads its 50 most recent commits,
    defaults to the latest commit versus its first parent, and allows choosing
    another pair from that history. The target selector excludes the selected
    base commit; for an initial commit with no parent, it becomes the base and
    the target remains unset until another commit exists.
  - Displays branch names and resolved short commit SHAs alongside the result.
- **Remote repository API**
  - `POST /api/v1/repository/branches` lists branch names, commit IDs, and the
    default branch.
  - `POST /api/v1/repository/commits` returns up to 50 recent commits for one
    selected branch.
  - `POST /api/v1/analyze/repository` resolves the selected refs, invokes the
    existing analysis engine, and returns comparison metadata with the report.
    It accepts either two branch refs or two selected commit SHAs from one
    branch.
  - The existing `GET /api/v1/analyze?base=...&target=...` endpoint remains
    available for callers using a repository configured on the API server.
- **Temporary repository handling**
  - Uses `git ls-remote` to discover branches and the default branch.
  - Fetches only the two selected branch tips at shallow depth into a temporary
    repository.
  - Fetches a maximum of 50 commits for same-branch history and verifies that
    requested commit SHAs belong to the selected branch.
  - Passes the resolved SHAs to the existing diff, dependency, affected-test,
    risk, and explanation modules.
  - Removes the temporary checkout after the analysis request.
- **Documentation and tests**
  - Updated the README and architecture documentation.
  - Added tests for URL validation, branch listing, ref-to-SHA handoff, cleanup,
    and invalid comparisons.

## Supported scope and behavior

- Public HTTPS repositories hosted on `github.com`, `gitlab.com`, and
  `bitbucket.org` are supported.
- Private repositories, credentials, tags, other Git hosts, and non-HTTPS Git
  protocols are not supported in this version.
- The analyzer compares the selected branch-tip snapshots. It does not
  automatically calculate a merge base or a three-dot pull-request range.
- Same-branch commit selection is limited to the most recent 50 commits.
- Repository analysis still identifies tests; it does not execute them.
- If an AI provider is configured, existing bounded source-context behavior
  remains unchanged. The deterministic report and risk score do not depend on
  AI availability.

## Safety and operational controls

- Repository hostnames and URL paths are validated against the supported
  provider set; embedded credentials, query strings, and fragments are
  rejected.
- Git is invoked with argument arrays rather than a shell, non-HTTPS protocols
  are disabled for remote operations, and HTTP redirects are disabled.
- Remote ref discovery has a 30-second timeout; selected-branch fetching has a
  120-second timeout.
- Selected branches are fetched shallowly and without tags or submodules.
- Same-branch history fetches are shallow and capped at 50 commits; submitted
  SHAs must be present in that branch history.
- Temporary repository data is removed after analysis, including failure
  paths.

This is suitable for the current application flow, but a production deployment
should also add request authentication, concurrency/resource quotas, and
additional repository-size limits before exposing remote analysis publicly.

## Validation results

- `npm run build` — passed for API, web, and analysis workspaces.
- `npm test` — passed: 11 API tests and 64 analysis tests.
- Public remote smoke test against `expressjs/express` — passed. The service
  discovered 24 branches, fetched `master` and `4.x`, and the existing impact
  engine returned 118 changed files with a High risk category. The temporary
  checkout was cleaned up.
- Browser flow check — passed against public `octocat/Hello-World`: the app
  loaded branches, allowed selecting `master` as both endpoints, retrieved
  its three recent commits, and selected HEAD versus its parent by default.
  The target choices exclude the selected base commit.
- Same-branch analysis smoke test against `octocat/Hello-World` — passed; the
  selected parent and HEAD were analyzed and the temporary checkout was removed.
- The supplied `codeAD53/release-risk-demo` URL returned GitHub 404 in the
  integrated browser. A normal local Git ref lookup saw only `main`, but the
  public-only analysis service could not retrieve its history without
  credentials. The repository may require authentication, which is not
  supported in this version.
- `npm --workspace @release-risk/web run lint` — could not start because the
  installed ESLint/TypeScript utility stack throws a `TypeError` while loading
  `ts-api-utils` (`Cannot read properties of undefined (reading 'Intrinsic')`).
  The web TypeScript check and production build both passed.
