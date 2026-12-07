# Architecture

## Purpose

AI Release Risk Analyzer reviews a proposed software change and reports which
parts of a codebase may be affected, which tests are relevant, and what release
risks deserve attention. Results should be useful in a code review: each
finding should be traceable to repository evidence, and analysis should not
claim certainty that the evidence does not support.

This document describes the current design and implementation boundaries.

## Design principles

- **Evidence before explanation:** derive findings from the diff and repository
  structure; use AI to explain evidence, not to invent it.
- **Deterministic core:** the same repository state and analysis settings should
  produce the same static findings.
- **Useful without AI:** static analysis should produce a valid report even when
  an AI provider is unavailable or disabled.
- **Explicit uncertainty:** distinguish observed facts from inferred impact,
  and include missing or incomplete evidence.
- **Small, replaceable parts:** keep analysis independent of the API, UI,
  persistence, and AI provider.

## System boundaries

```mermaid
flowchart LR
    client["Developer / CI"]

    subgraph application["Application"]
        direction LR
        dashboard["React dashboard"]
        api["API<br/>apps/api"]
        repository_access["Repository access<br/>validate origin + resolve refs"]

        subgraph analysis["Analysis package · packages/analysis"]
            direction TB
            diff["Compare revisions<br/>and identify changes"]
            evidence["Collect repository<br/>evidence"]
            findings["Derive findings<br/>and risk signals"]
            explain["Evidence-grounded<br/>explanation · optional"]
            diff --> evidence --> findings --> explain
        end

        api --> repository_access --> diff
    end

    local_repository[("Configured local Git repository<br/>includes unpushed commits")]
    remote_repository[("Public HTTPS Git repository<br/>remote-analysis flow")]
    ai["AI provider<br/>(optional)"]
    database[("PostgreSQL<br/>(optional, future)")]

    client --> api
    dashboard -. "uses" .-> api
    repository_access -. "reads local refs and history" .-> local_repository
    repository_access -. "lists branches + fetches selected tips" .-> remote_repository
    diff -. "reads revisions" .-> local_repository
    diff -. "reads temporary checkout" .-> remote_repository
    explain -. "minimum relevant evidence" .-> ai
    api -. "saved reports / history" .-> database
    findings --> api
    api --> client

    classDef entry fill:#e8f1ff,stroke:#3973b9,color:#17365d,stroke-width:1.5px
    classDef core fill:#eaf7ef,stroke:#3f8f5f,color:#173d25,stroke-width:1.5px
    classDef future fill:#fff5df,stroke:#c28a19,color:#553b08,stroke-dasharray:5 4
    class client,api,dashboard entry
    class diff,evidence,findings,explain,ai core
    class database future
```

The analysis package owns the domain logic and report types. The API validates
requests and coordinates analysis. Local analysis reads refs and commits from
the configured repository directly, including unpushed commits; the separate
public remote-analysis flow prepares a temporary checkout. The React +
TypeScript dashboard presents reports; it does not calculate risk. PostgreSQL
is an optional persistence layer for saved reports and history, not a
prerequisite for analyzing a change.

## Code organization

- `apps/api/src` contains the HTTP application and process entry point.
- `apps/api/src/repository.ts` validates the configured repository's origin,
  lists local branches and history, validates selected commits, and also
  supports temporary checkouts for public remote analysis.
- `packages/analysis/src/analysis` contains deterministic diff, dependency,
  impact, explanation, and risk logic.
- `packages/analysis/src/ai` contains the AI provider contract, prompt and
  response validation, and Gemini provider implementation.
- `packages/analysis/src/index.ts` is the package's public export surface.
- Analysis tests are grouped under `packages/analysis/tests/analysis` and
  `packages/analysis/tests/ai`; API tests remain under `apps/api/tests`.

## Analysis flow

1. **Accept a comparison.** For local analysis, verify the supplied URL against
   the configured repository's origin and resolve branch tips or commits from
   its local history. Same-branch comparisons default to the upstream tracking
   tip and local branch tip when available. For remote analysis, validate a
   supported public HTTPS URL and fetch selected refs to a temporary shallow
   checkout.
2. **Build the change set.** Compute the diff and collect changed paths and
   relevant change metadata. Treat file contents and repository metadata as
   untrusted input.
3. **Collect evidence.** Inspect repository structure and supported metadata to
   find relationships such as imports, references, configuration ownership,
   and test-to-code links. Record the source and kind of each relationship.
4. **Derive findings.** Apply documented static rules to identify potentially
   affected components, candidate tests, and risk signals. Keep the rule and
   evidence behind each finding available to the report.
5. **Add insights, optionally.** The deterministic explanation and risk result
   remain unchanged. If configured, Gemini receives the evidence report,
   deterministic explanation, bounded diffs, and affected-source excerpts. It
   may return separate, evidence-referenced behavioral insights; it cannot
   change findings, scores, or categories. If Gemini is unavailable or returns
   invalid output, the API keeps the deterministic report and marks AI
   insights unavailable. No secondary AI provider is used.
6. **Return a report.** Include the compared revisions, findings, evidence,
   analysis limitations, and any partial failures. Persist the report only
   when a persistence feature is configured.

## Analysis package and report

`packages/analysis` should expose a small, typed interface that accepts a
comparison and analysis options and returns a structured report. It should not
depend on HTTP, database, or UI frameworks.

At minimum, a report should carry:

- base and head revision identifiers;
- changed files;
- affected-component candidates and the evidence supporting each candidate;
- candidate tests and why they are relevant;
- risk signals, their severity, and their supporting evidence;
- analysis status, limitations, and errors that affected completeness.

Represent evidence with a kind (for example, changed file, dependency edge, or
test reference) and a repository location when one is available. Keep static
findings distinct from AI-generated explanation so consumers can display,
filter, or omit AI content without losing the underlying analysis.

## Risk model

The first version should use explicit, reviewable signals rather than an opaque
single AI-generated score. For each signal, record:

- what was observed;
- why it may matter to a release;
- which evidence supports it;
- severity and confidence, where the rule can justify them.

Any aggregate risk summary should be derived from those signals using a
documented rule. It is a prioritization aid, not a prediction of whether a
release will fail. Avoid presenting precision unsupported by the available
repository evidence.

## Initial scope and growth

### MVP

- Compare two revisions and identify changed files.
- Compare local branch tips or select commits from local history, including
  commits that have not been pushed.
- Analyze public remote branch tips using a temporary shallow checkout.
- Return a structured analysis result.
- Establish the API and analysis-package boundary.
- Report unavailable or incomplete analysis explicitly.

### Next

- Map dependencies and identify potentially affected components.
- Identify candidate tests using repository evidence.
- Add evidence-grounded AI explanations.
- Persist reports in PostgreSQL if users need report history.

### Deferred

- Historical retrieval-augmented generation (RAG) and pgvector.
- Python-based analysis.

Each extension should be added only when its evidence sources, failure behavior,
and report impact can be made explicit.

## Reliability and safety

- Never execute repository scripts, tests, or build steps as part of analysis by
  default. If execution is added later, it needs explicit isolation, resource
  limits, and opt-in behavior.
- Bind the local-repository API to loopback. Never accept a filesystem path
  from the browser; use only the repository path configured on the API server.
- For remote analysis, accept only HTTPS URLs on supported public Git hosting
  domains. Disable other Git protocols, bound remote discovery and fetch time,
  fetch selected branch tips shallowly, and remove temporary checkout data.
- Private repositories and authenticated Git access are not supported by the
  current remote-repository flow.
- Bound work by repository size, diff size, and analysis time; return a clear
  partial result or error when a limit is reached.
- Do not expose secrets or unrestricted repository contents to an AI provider.
  Exclude known sensitive and generated paths, redact common secret formats,
  and send only bounded relevant source context. These heuristics do not
  guarantee secret detection; make provider use configurable and disclose that
  selected code is sent to the configured provider.
- Keep credentials and provider configuration outside source control.
- Do not trigger deployments, merges, or release decisions. The report informs
  a human reviewer.
- Test the static analysis independently from the API and AI integration,
  including empty diffs, renamed/deleted files, unsupported repository
  metadata, and partial failures.
