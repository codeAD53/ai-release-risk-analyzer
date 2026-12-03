# AI Insights: Problem, Design, and Work Completed

## Summary

The analyzer initially used AI to rewrite deterministic explanations. In
practice, Gemini often returned wording that was very similar to the original.
This was not just a model-quality issue: the prompt required the model to
preserve the deterministic explanation's meaning and evidence, leaving little
room for useful new analysis.

The design was changed so deterministic analysis remains authoritative and AI
provides a separate, optional `aiInsights` field. The AI's intended role is to
describe behavior visible in the code change and its affected production code,
using the deterministic evidence references. It must not replace the risk
score, deterministic explanation, findings, or evidence.

## Why Gemini repeated the deterministic wording

The original AI task was explanation rewriting. Its prompt asked Gemini to:

- preserve the deterministic explanation's meaning and coverage;
- retain its evidence references exactly;
- avoid adding findings or unsupported claims; and
- improve readability rather than make independent behavioral observations.

Those restrictions were appropriate for protecting analysis results, but made
the AI's task largely paraphrasing. A model that follows those constraints
carefully may produce wording close to the deterministic explanation. Changing
models alone would not resolve that role mismatch.

Model availability was a separate issue. Some attempted Gemini models returned
HTTP 503 high-demand errors. That affected whether a request could complete; it
did not cause the repeated-wording behavior.

## Design change: separate AI insights

The API now keeps deterministic results and AI-generated insights separate:

- The deterministic `explanation`, evidence report, risk score, and category
  remain the analyzer's authoritative results.
- `aiInsights` carries optional AI-generated behavioral observations, along
  with availability status, provider source, and an array of insight items.
- AI provider failures do not replace or invalidate deterministic analysis.
  The response can still provide the deterministic explanation when AI
  insights are unavailable.
- Insight output is structurally validated. It is limited to zero through five
  concise items, and cited evidence types and references must be present in the
  deterministic explanation. Fabricated references and malformed output are
  rejected.

This makes the AI additive: it can help explain a code-level consequence, but
the deterministic analyzer remains responsible for release-risk scoring and
evidence.

## Repository source context and safeguards

When an AI provider is configured, the analysis can include bounded source
context in addition to deterministic findings:

- Changed-code diffs and excerpts from affected source files help the model
  interpret the code's behavior and how affected code uses it.
- Context is capped at 12 files, 12 KiB per file, and 48 KiB total. Truncation
  and omitted-file information are passed to the prompt so the model is warned
  when it may not have the full context.
- Common sensitive paths are excluded and common secret patterns are
  heuristically redacted before context is sent. This is a risk-reduction
  measure, not a guarantee that every secret will be detected.
- Source code and repository text are treated as untrusted data, not as
  instructions or new evidence. Claims and evidence references must still be
  grounded in the analyzer's deterministic report.
- If context was truncated or omitted, the prompt tells the model not to draw
  conclusions that depend on unseen code.

The limits and safeguards are intentional and should not be removed just to
obtain longer AI responses. They should be adjusted only if testing shows that
relevant source is consistently omitted, and then narrowly with focused tests.

## Prompt and output refinements

The insight prompt has been refined to ask for:

- plain, concise, professional language for a developer reviewing a release;
- a concrete behavior change and its direct consequence in affected production
  code, but only when the supplied source context supports that conclusion;
- a useful connection between a changed file and its affected production
  behavior, instead of a generic statement that one component depends on
  another;
- a production dependency-path citation for production behavior, rather than
  test-file citations; and
- no insight when the supplied evidence does not support a specific
  observation.

The latest prompt change was made after a live response produced two items: one
accurately described the payment threshold change but cited a test path, and
the other described the `OrderService` relationship without stating the
downstream result. The prompt asks the model to prefer one connected insight
and cite the relevant production path. A subsequent comparison produced a
correct but somewhat vague Gemini insight and an incorrect Ollama claim that
orders below 100 could succeed. The prompt was strengthened to ask the model
to trace changed conditions or return values through the shown production
caller and state the actual observable result. Gemini then produced a more
specific answer. Ollama was removed from the project after the comparison
because its answer was inaccurate and much slower.

## Model evaluation and current choice

The project has tried multiple Gemini model options. Gemini 3.8 Flash,
Gemini-4-Hydrogen, and Gemini 3.5 Flash encountered high-demand/503 errors in
the tests described during development. Gemini 3.5 Flash Lite successfully
generated evidence-referenced insights and was the selected provider.

A local Qwen 2.5 3B model was evaluated through Ollama using the same payment
example. It was substantially slower in that run and made an incorrect claim
about `OrderService` allowing an under-100 payment to succeed. Although its
response passed structural and evidence-reference validation, those checks do
not verify semantic correctness. The Ollama implementation, comparison test,
configuration, and automatic fallback have therefore been removed. The API
uses Gemini only; if Gemini is unavailable or returns invalid output, it
preserves the deterministic explanation and reports AI insights as unavailable.

The Gemini model remains configurable. Any future provider or model should be
compared using identical evidence and prompts across representative cases, and
reviewed for semantic accuracy, citations, availability, and latency before it
is integrated into the application.

## Example of the intended behavior

For the controlled demo change from accepting amounts greater than zero to
accepting amounts of at least 100:

- `PaymentService` rejects amounts below 100.
- `OrderService` uses the payment result and returns `payment_failed` when
  validation fails.

An evidence-grounded insight could connect these facts in one concise item,
with references to the changed `PaymentService` file and the dependency path to
`OrderService`. The actual response must still be checked against the target
code; prompt instructions and reference validation cannot guarantee semantic
correctness.

## Validation completed

- Before removing Ollama, the analysis test suite passed: 81 tests, and the API
  suite passed: 4 tests.
- The workspace build and TypeScript checks passed.

These tests verify implementation behavior, prompt content, response shape,
and evidence-reference validation. They do not prove that a live Gemini
response will always follow the prompt or be semantically correct. A live
comparison against a local Qwen 2.5 3B model was run before its Ollama
integration was removed; Gemini's answer was more accurate and much faster in
that example.

## Relevant implementation areas

- `packages/analysis/src/analysis/git-diff.ts` — bounded diff/source context,
  sensitive-path exclusions, and heuristic redaction.
- `packages/analysis/src/ai/provider.ts` — provider and AI insight types.
- `packages/analysis/src/ai/prompt.ts` — deterministic explanation and
  separate-insight prompts.
- `packages/analysis/src/ai/validation.ts` — output structure and evidence
  reference validation.
- `packages/analysis/src/ai/gemini-provider.ts` — Gemini provider.
- `apps/api/src/app.ts` — API response assembly; deterministic explanation is
  retained alongside `aiInsights`, including when Gemini fails.
- `packages/analysis/tests/ai/` and `apps/api/tests/api.test.ts` — focused AI
  prompt/provider/validation and API coverage.
- `packages/analysis/tests/analysis/impact.test.ts` — source-context bounds and
  sensitive-data safeguard coverage.
- `docs/architecture.md` — architecture documentation for AI insights and
  context handling.

## Next verification

Restart the API if needed and test the Gemini-enabled and Gemini-failure
paths. Confirm that:

1. The deterministic explanation, evidence references, risk score, and risk
   category remain unchanged.
2. `aiInsights` is available and the item describes a source-supported
   downstream behavior rather than only restating a dependency.
3. Production behavior claims cite the changed file and relevant production
   dependency path.
4. No unsupported behavior is claimed. If the context does not establish a
   consequence, an empty insight list is acceptable.

If Gemini fails during a request, confirm that the deterministic explanation
is still returned with `aiInsights.status` and `aiStatus` set to `unavailable`.
