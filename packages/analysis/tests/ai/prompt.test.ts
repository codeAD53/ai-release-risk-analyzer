import test from "node:test";
import assert from "node:assert/strict";

import {
    buildAIExplanationPrompt,
    buildAIInsightsPrompt
} from "../../src/ai/prompt.js";
import type { AIExplanationInput } from "../../src/ai/provider.js";

test("includes bounded source changes and truncation status in the prompt", () => {
    const input = {
        evidenceReport: {},
        deterministicExplanation: {},
        sourceChanges: [
            {
                path: "src/PaymentService.ts",
                status: "modified",
                diff: "- return true;\n+ return false;"
            }
        ],
        affectedSources: [
            {
                path: "src/OrderService.ts",
                source: "return new PaymentService().pay();"
            }
        ],
        sourceContextTruncated: true,
        sourceContextOmittedFiles: 2
    } as unknown as AIExplanationInput;

    const prompt = buildAIExplanationPrompt(input);

    assert.match(prompt.userPrompt, /return false/);
    assert.match(prompt.userPrompt, /PaymentService\(\)\.pay/);
    assert.match(prompt.userPrompt, /connect an observed behavior change/);
    assert.match(prompt.userPrompt, /"truncated": true/);
    assert.match(prompt.userPrompt, /"omittedFiles": 2/);
});

test("asks for separate insights grounded only in supplied evidence", () => {
    const input = {
        evidenceReport: { changedFiles: ["src/index.ts"] },
        deterministicExplanation: {
            summary: {
                message: "One file changed.",
                evidence: [{ type: "changed-file", reference: "src/index.ts" }]
            },
            impact: [],
            risk: [],
            recommendation: []
        },
        sourceChanges: [],
        affectedSources: []
    } as unknown as AIExplanationInput;

    const prompt = buildAIInsightsPrompt(input);

    assert.match(prompt.systemPrompt, /Do not use outside knowledge/);
    assert.match(prompt.systemPrompt, /plain, professional English/);
    assert.match(prompt.systemPrompt, /dependency path to the relevant\s+production code/);
    assert.match(prompt.systemPrompt, /Do not cite test paths for production behavior claims/);
    assert.match(prompt.systemPrompt, /Do not return an\s+insight that only says one component depends on or calls another/);
    assert.match(prompt.systemPrompt, /trace\s+its effect through the relevant shown production caller/);
    assert.match(prompt.systemPrompt, /observable\s+result, such as a returned status, error, or state change/);
    assert.match(prompt.userPrompt, /one insight connecting the change to its direct production-code/);
    assert.match(prompt.userPrompt, /Trace the changed condition or return value through the shown production/);
    assert.match(prompt.userPrompt, /Avoid vague phrases like "changes the validation outcome"/);
    assert.match(prompt.userPrompt, /Return an empty "insights" array rather than guessing/);
    assert.match(prompt.userPrompt, /Do not cite a test-file path for a production behavior claim/);
    assert.match(prompt.userPrompt, /ALLOWED EVIDENCE REFERENCES/);
});
