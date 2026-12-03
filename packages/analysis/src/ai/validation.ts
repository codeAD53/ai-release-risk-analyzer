import type {
    AIExplanationInput,
    AIExplanationResult,
    AIInsightInput,
    AIInsightResult
} from "./provider.js";

/**
 * Shared JSON Schema for AI-generated explanations.
 * Used by Gemini for structured output.
 */

export const EXPLANATION_SCHEMA = {
    type: "object",
    properties: {
        summary: {
            $ref: "#/$defs/statement"
        },
        impact: {
            type: "array",
            items: {
                $ref: "#/$defs/statement"
            }
        },
        risk: {
            type: "array",
            items: {
                $ref: "#/$defs/statement"
            }
        },
        recommendation: {
            type: "array",
            items: {
                $ref: "#/$defs/statement"
            }
        }
    },
    required: [
        "summary",
        "impact",
        "risk",
        "recommendation"
    ],
    additionalProperties: false,
    $defs: {
        statement: {
            type: "object",
            properties: {
                message: {
                    type: "string"
                },
                evidence: {
                    type: "array",
                    minItems: 1,
                    items: {
                        type: "object",
                        properties: {
                            type: {
                                type: "string",
                                enum: [
                                    "changed-file",
                                    "dependency-path",
                                    "affected-test",
                                    "unresolved-import",
                                    "risk-factor"
                                ]
                            },
                            reference: {
                                type: "string",
                            }
                        },
                        required: [
                            "type",
                            "reference"
                        ],
                        additionalProperties: false
                    }
                }
            },
            required: [
                "message",
                "evidence"
            ],
            additionalProperties: false
        }
    }
};

export const AI_INSIGHTS_SCHEMA = {
    type: "object",
    properties: {
        insights: {
            type: "array",
            maxItems: 5,
            items: {
                $ref: "#/$defs/insight"
            }
        }
    },
    required: ["insights"],
    additionalProperties: false,
    $defs: {
        insight: {
            type: "object",
            properties: {
                message: {
                    type: "string",
                    minLength: 1,
                    maxLength: 320
                },
                evidence: {
                    type: "array",
                    minItems: 1,
                    maxItems: 8,
                    items: {
                        type: "object",
                        properties: {
                            type: {
                                type: "string",
                                enum: [
                                    "changed-file",
                                    "dependency-path",
                                    "affected-test",
                                    "unresolved-import",
                                    "risk-factor"
                                ]
                            },
                            reference: {
                                type: "string",
                                minLength: 1
                            }
                        },
                        required: ["type", "reference"],
                        additionalProperties: false
                    }
                }
            },
            required: ["message", "evidence"],
            additionalProperties: false
        }
    }
};

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasExactKeys(value: Record<string, unknown>, keys: string[]): boolean {
    const actualKeys = Object.keys(value).sort();
    const expectedKeys = [...keys].sort();
    return actualKeys.length === expectedKeys.length &&
        actualKeys.every((key, index) => key === expectedKeys[index]);
}

export function isValidAIInsights(
    value: unknown,
    input: AIInsightInput
): value is AIInsightResult {
    if (!isRecord(value) ||
        !hasExactKeys(value, ["insights"]) ||
        !Array.isArray(value.insights) ||
        value.insights.length > 5) {
        return false;
    }

    const allowedTypes = new Set([
        "changed-file",
        "dependency-path",
        "affected-test",
        "unresolved-import",
        "risk-factor"
    ]);
    const allowedReferences = new Set<string>();
    const deterministicStatements = [
        input.deterministicExplanation.summary,
        ...input.deterministicExplanation.impact,
        ...input.deterministicExplanation.risk,
        ...input.deterministicExplanation.recommendation
    ];

    for (const statement of deterministicStatements) {
        for (const evidence of statement.evidence) {
            allowedReferences.add(JSON.stringify([evidence.type, evidence.reference]));
        }
    }

    const seenMessages = new Set<string>();
    for (const candidate of value.insights) {
        if (!isRecord(candidate) ||
            !hasExactKeys(candidate, ["message", "evidence"]) ||
            typeof candidate.message !== "string" ||
            candidate.message.trim().length === 0 ||
            candidate.message.length > 320 ||
            !Array.isArray(candidate.evidence) ||
            candidate.evidence.length === 0 ||
            candidate.evidence.length > 8) {
            return false;
        }

        const normalizedMessage = candidate.message.trim().toLowerCase();
        if (seenMessages.has(normalizedMessage)) {
            return false;
        }
        seenMessages.add(normalizedMessage);

        const seenEvidence = new Set<string>();
        for (const item of candidate.evidence) {
            if (!isRecord(item) ||
                !hasExactKeys(item, ["type", "reference"]) ||
                typeof item.type !== "string" ||
                !allowedTypes.has(item.type) ||
                typeof item.reference !== "string" ||
                item.reference.length === 0) {
                return false;
            }
            const signature = JSON.stringify([item.type, item.reference]);
            if (!allowedReferences.has(signature) || seenEvidence.has(signature)) {
                return false;
            }
            seenEvidence.add(signature);
        }
    }

    return true;
}

/**
 * Validates the structure and evidence references
 * of an AI-generated explanation.
 */
export function isValidExplanation(
    value: unknown,
    input: AIExplanationInput
): value is AIExplanationResult{
    if(typeof value !== "object" ||
        value === null
    ){
        return false;
    }
    const result = value as Record<string,unknown>;
    const validEvidenceTypes = [
        "changed-file",
        "dependency-path",
        "affected-test",
        "unresolved-import",
        "risk-factor"
    ];

    const deterministic = input.deterministicExplanation;

    const allowedReferences = new Set<string>();

    const statements = [
        deterministic.summary,
        ...deterministic.impact,
        ...deterministic.risk,
        ...deterministic.recommendation
    ];

    for(const statement of statements){
        for(const evidence of statement.evidence){
            allowedReferences.add(
                `${evidence.type}:${evidence.reference}`
            );
        }
    }
    function isValidStatement(statement: unknown):boolean{
        if(typeof statement !== "object" || statement === null){
            return false;
        }
        const item = statement as Record<string, unknown>;
        if(typeof item.message !== "string" ||
            item.message.trim().length === 0 ||
            !Array.isArray(item.evidence) ||
            item.evidence.length === 0
        ){
            return false;
        }
        return item.evidence.every(
            (evidence: unknown) => {
                if(typeof evidence !== "object" ||
                    evidence === null
                ){
                    return false;
                }
                const reference = evidence as Record<string, unknown>;
                if(!validEvidenceTypes.includes(
                    reference.type as string
                ) || typeof reference.reference !== "string"){
                    return false;
                }
                return allowedReferences.has(
                    `${reference.type}:${reference.reference}`
                );
            });
    }

    function hasSameEvidenceCoverage(
    expected: Array<{
        evidence: Array<{
            type: string;
            reference: string;
        }>;
    }>,
    actual: Array<{
        evidence: Array<{
            type: string;
            reference: string;
        }>;
    }>
): boolean {
    if (expected.length !== actual.length) {
        return false;
    }

    const getSignature = (statement: {
        evidence: Array<{
            type: string;
            reference: string;
        }>;
    }): string => {
        return statement.evidence
            .map(item => `${item.type}:${item.reference}`)
            .sort()
            .join("|");
    };

    const expectedSignatures = expected
        .map(getSignature)
        .sort();

    const actualSignatures = actual
        .map(getSignature)
        .sort();

    return expectedSignatures.every(
        (signature, index) =>
            signature === actualSignatures[index]
    );
}
   const validImpact =
    Array.isArray(result.impact) &&
    result.impact.every(isValidStatement);

const validRisk =
    Array.isArray(result.risk) &&
    result.risk.every(isValidStatement);

const validRecommendation =
    Array.isArray(result.recommendation) &&
    result.recommendation.every(isValidStatement);

if (
    !isValidStatement(result.summary) ||
    !validImpact ||
    !validRisk ||
    !validRecommendation
) {
    return false;
}

return (
    hasSameEvidenceCoverage(
        [deterministic.summary],
        [result.summary as typeof deterministic.summary]
    ) &&
    hasSameEvidenceCoverage(
        deterministic.impact,
        result.impact as typeof deterministic.impact
    ) &&
    hasSameEvidenceCoverage(
        deterministic.risk,
        result.risk as typeof deterministic.risk
    ) &&
    hasSameEvidenceCoverage(
        deterministic.recommendation,
        result.recommendation as typeof deterministic.recommendation
    )
);
}