
import test from "node:test";
import assert from "node:assert/strict";

import { GeminiExplanationProvider } from "../../src/ai/gemini-provider.js";
import type { AIExplanationInput } from "../../src/ai/provider.js";
import type { GoogleGenAI } from "@google/genai";


const validInput = {
    evidenceReport: {
        changedFiles: [
            {
                path: "src/index.ts",
                changeType: "modified"
            }
        ]
    },
    deterministicExplanation: {
        summary: {
            message: "One file was changed.",
            evidence: [
                {
                    type: "changed-file",
                    reference: "src/index.ts"
                }
            ]
        },
        impact: [],
        risk: [],
        recommendation: []
    }
} as unknown as AIExplanationInput;

const validResponse = {
    summary: {
        message: "The release modifies src/index.ts.",
        evidence: [
            {
                type: "changed-file",
                reference: "src/index.ts"
            }
        ]
    },
    impact: [],
    risk: [],
    recommendation: []
};

const validInsightsResponse = {
    insights: [{
        message: "The changed entry point may expose the updated module.",
        evidence: [{
            type: "changed-file",
            reference: "src/index.ts"
        }]
    }]
};

function createMockClient(responseText: string | undefined) {
    return {
        interactions: {
            create: async () => ({
                output_text: responseText
            })
        }
    } as unknown as GoogleGenAI;
}

test("returns a valid Gemini explanation", async () => {
    const client = createMockClient(
        JSON.stringify(validResponse)
    );

    const provider = new GeminiExplanationProvider(client);

    const result = await provider.generateExplanation(validInput);

    assert.equal(provider.name, "gemini");
    assert.deepEqual(result, validResponse);
});

test("returns evidence-grounded Gemini insights", async () => {
    const client = createMockClient(JSON.stringify(validInsightsResponse));
    const provider = new GeminiExplanationProvider(client);

    const result = await provider.generateInsights(validInput);

    assert.deepEqual(result, validInsightsResponse);
});

test("rejects Gemini insights with fabricated evidence references", async () => {
    const invalidInsights = {
        insights: [{
            message: "A fabricated module is affected.",
            evidence: [{
                type: "changed-file",
                reference: "src/fake.ts"
            }]
        }]
    };
    const client = createMockClient(JSON.stringify(invalidInsights));
    const provider = new GeminiExplanationProvider(client);

    await assert.rejects(
        provider.generateInsights(validInput),
        { message: "Gemini returned invalid AI insights." }
    );
});

test("accepts an empty Gemini insight list when no insight is supported", async () => {
    const client = createMockClient(JSON.stringify({ insights: [] }));
    const provider = new GeminiExplanationProvider(client);

    assert.deepEqual(
        await provider.generateInsights(validInput),
        { insights: [] }
    );
});

test("rejects invalid JSON from Gemini", async () => {
    const client = createMockClient("{ invalid json");

    const provider = new GeminiExplanationProvider(client);

    await assert.rejects(
        provider.generateExplanation(validInput),
        {
            message: "Gemini returned invalid JSON."
        }
    );
});

test("rejects an empty Gemini response", async () => {
    const client = createMockClient(undefined);

    const provider = new GeminiExplanationProvider(client);

    await assert.rejects(
        provider.generateExplanation(validInput),
        {
            message: "Gemini returned an empty explanation."
        }
    );
});

test("rejects an invalid explanation structure", async () => {
    const invalidResponse = {
        summary: {
            message: "Missing evidence.",
            evidence: []
        },
        impact: [],
        risk: [],
        recommendation: []
    };

    const client = createMockClient(
        JSON.stringify(invalidResponse)
    );

    const provider = new GeminiExplanationProvider(client);

    await assert.rejects(
        provider.generateExplanation(validInput),
        {
            message:
                "Gemini returned an invalid explanation structure."
        }
    );
});

test("rejects fabricated evidence references", async () => {
    const fabricatedResponse = {
        ...validResponse,
        summary: {
            message: "A fabricated file was changed.",
            evidence: [
                {
                    type: "changed-file",
                    reference: "src/fake.ts"
                }
            ]
        }
    };

    const client = createMockClient(
        JSON.stringify(fabricatedResponse)
    );

    const provider = new GeminiExplanationProvider(client);

    await assert.rejects(
        provider.generateExplanation(validInput),
        {
            message:
                "Gemini returned an invalid explanation structure."
        }
    );
});

test("rejects unsupported evidence types", async () => {
    const invalidResponse = {
        ...validResponse,
        summary: {
            message: "The release modifies a file.",
            evidence: [
                {
                    type: "unsupported-type",
                    reference: "src/index.ts"
                }
            ]
        }
    };

    const client = createMockClient(
        JSON.stringify(invalidResponse)
    );

    const provider = new GeminiExplanationProvider(client);

    await assert.rejects(
        provider.generateExplanation(validInput),
        {
            message:
                "Gemini returned an invalid explanation structure."
        }
    );
});

test("rejects an empty explanation message", async () => {
    const invalidResponse = {
        ...validResponse,
        summary: {
            message: "   ",
            evidence: [
                {
                    type: "changed-file",
                    reference: "src/index.ts"
                }
            ]
        }
    };

    const client = createMockClient(
        JSON.stringify(invalidResponse)
    );

    const provider = new GeminiExplanationProvider(client);

    await assert.rejects(
        provider.generateExplanation(validInput),
        {
            message:
                "Gemini returned an invalid explanation structure."
        }
    );
});

test("rejects an evidence reference not present in deterministic explanations", async () => {
    const invalidResponse = {
        ...validResponse,
        summary: {
            message: "The release modifies a file.",
            evidence: [
                {
                    type: "dependency-path",
                    reference: "src/index.ts -> src/other.ts"
                }
            ]
        }
    };

    const client = createMockClient(
        JSON.stringify(invalidResponse)
    );

    const provider = new GeminiExplanationProvider(client);

    await assert.rejects(
        provider.generateExplanation(validInput),
        {
            message:
                "Gemini returned an invalid explanation structure."
        }
    );
});


test("rejects a response that omits a deterministic recommendation", async () => {
    const inputWithRecommendation = {
        ...validInput,
        deterministicExplanation: {
            ...validInput.deterministicExplanation,
            recommendation: [
                {
                    message: "Consider adding relevant tests.",
                    evidence: [
                        {
                            type: "affected-test",
                            reference: "No affected tests identified"
                        }
                    ]
                }
            ]
        }
    } as AIExplanationInput;

    const responseWithoutRecommendation = {
        ...validResponse,
        recommendation: []
    };

    const client = createMockClient(
        JSON.stringify(responseWithoutRecommendation)
    );

    const provider = new GeminiExplanationProvider(client);

    await assert.rejects(
        provider.generateExplanation(inputWithRecommendation),
        {
            message:
                "Gemini returned an invalid explanation structure."
        }
    );
});



test("rejects duplicate statements that replace missing deterministic evidence", async () => {
    const inputWithTwoRisks = {
        ...validInput,
        deterministicExplanation: {
            ...validInput.deterministicExplanation,
            risk: [
                {
                    message: "The change affects multiple files.",
                    evidence: [
                        {
                            type: "risk-factor",
                            reference: "Changes files"
                        }
                    ]
                },
                {
                    message: "No affected tests were identified.",
                    evidence: [
                        {
                            type: "affected-test",
                            reference: "No affected tests identified"
                        }
                    ]
                }
            ]
        }
    } as AIExplanationInput;

    const duplicatedResponse = {
        ...validResponse,
        risk: [
            {
                message: "The change affects multiple files.",
                evidence: [
                    {
                        type: "risk-factor",
                        reference: "Changes files"
                    }
                ]
            },
            {
                message: "The change affects multiple files.",
                evidence: [
                    {
                        type: "risk-factor",
                        reference: "Changes files"
                    }
                ]
            }
        ]
    };

    const client = createMockClient(
        JSON.stringify(duplicatedResponse)
    );

    const provider = new GeminiExplanationProvider(client);

    await assert.rejects(
        provider.generateExplanation(inputWithTwoRisks),
        {
            message:
                "Gemini returned an invalid explanation structure."
        }
    );
});
