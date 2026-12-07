# ReleaseLens web app

The React and TypeScript frontend provides a public home page and a responsive
release-analysis dashboard.

## Run locally

Install the monorepo dependencies from the repository root, then start the API
and web app in separate terminals:

```sh
npm install
npm run dev --workspace @release-risk/api
npm run dev --workspace @release-risk/web
```

The Vite development server proxies `/api` requests to the loopback-only API at
`http://127.0.0.1:4000`. Configure `LOCAL_REPOSITORY_PATH` in the API
environment to point to a local Git repository (`DEMO_REPO_PATH` is supported
as a fallback). The dashboard asks for that repository's `origin` URL to verify
the selection, then reads local branches and commit history from the API host.
This includes commits that have not been pushed. The browser never sends a
filesystem path to the API, and the API listener is bound to loopback.

When comparing a branch with itself, the base defaults to its upstream tracking
commit when available and the target defaults to the local branch tip. When
comparing different branches, the analysis compares their local branch tips.

## Current prototype boundaries

- **Demo sign-in:** The home page's demo entry creates an in-memory client-side
  session. It is not authentication; signing out returns to the home page.
- **Analysis history:** Results are shown for the current page session only.
  The backend does not persist users, projects, or analyses yet.
- **Repository configuration:** The repository is configured on the API server.
  Repository selection and multi-repository management are not implemented.
- **Test findings:** The analysis identifies potentially affected tests; it
  does not execute them.

The dashboard distinguishes AI-generated insights from deterministic guidance.
The deterministic risk score is calculated by the analysis engine and is not
modified by AI.
