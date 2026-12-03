import test from "node:test";
import assert from "node:assert/strict";

import {
    generateImpactExplanations,
    generateRiskExplanations,
    generateRecommendations,
    generateSummary,
    generateDeterministicExplanation,
    type EvidenceReport
} from "../../src/analysis/explanation.js";
import { factory } from "typescript";

test("generates explanations from dependency-path evidence", () => {
    const report = {
        baseCommit: "base123",
        targetCommit: "target456",
        changedFiles: [],
        affectedFiles: [
            {
                path: "services/OrderService.ts",
                dependencyPaths: [
                    {
                        changedFile: "services/PaymentService.ts",
                        path: [
                            "services/PaymentService.ts",
                            "services/OrderService.ts"
                        ]
                    }
                ]
            },
            {
                path: "controllers/CheckoutController.ts",
                dependencyPaths: [
                    {
                        changedFile: "services/PaymentService.ts",
                        path: [
                            "services/PaymentService.ts",
                            "services/OrderService.ts",
                            "controllers/CheckoutController.ts"
                        ]
                    }
                ]
            }
        ],
        affectedTests: {
            identified: [],
            existingInTarget: []
        },
        newlyUnresolvedImports: [],
        risk: {
            score: 50,
            category: "High",
            factors: []
        }
    } as unknown as EvidenceReport;
    const explanations = generateImpactExplanations(report);
    assert.equal(explanations.length, 2);
    assert.deepEqual(explanations[0], {
        message: 
            "The change to services/PaymentService.ts may affect " +
            "services/OrderService.ts through the dependency chain: " +
            "services/PaymentService.ts -> services/OrderService.ts.",

        evidence: [
            {
                type: "dependency-path",
                reference:
                    "services/PaymentService.ts -> services/OrderService.ts"
            },
        ]
    });

    assert.ok(
        explanations[1].message.includes(
            "controllers/CheckoutController.ts"
        )
    );
});

test("returns an empty list when no files are affected", () => {
    const report = { affectedFiles: [] } as unknown as EvidenceReport;

    const explanations = generateImpactExplanations(report);

    assert.deepEqual(explanations, []);
})

test("generates explanations for each risk factor", () => {
    const report = {
        risk: {
            score: 65,
            category: "High",
            factors: [
                {
                    name: "Changed files",
                    points: 10,
                    explanation: "2 file(s) changed in this release"
                },
                {
                    name: "Indirectly affected files",
                    points: 20,
                    explanation: "3 additional file(s) may be affected by the changes."
                }
            ]
        }
    } as unknown as EvidenceReport;

    const explanations = generateRiskExplanations(report);
    assert.equal(explanations.length, 2);
    assert.deepEqual(explanations[0], {
        message: "2 file(s) changed in this release",
        evidence: [
            {
                type: "risk-factor",
                reference: "Changed files"
            }
        ]
    });

    assert.deepEqual(explanations[1], {
        message: "3 additional file(s) may be affected by the changes.",
        evidence: [
            {
                type: "risk-factor",
                reference: "Indirectly affected files"
            }
        ]
    });
});


test("returns an empty list when no risk factors exist", () => {
    const report = {
        risk: {
            score: 0,
            category: "Low",
            factors: []
        }
    } as unknown as EvidenceReport;

    const explanations = generateRiskExplanations(report);

    assert.deepEqual(explanations, []);
});

test("recommends reviewing potentially affected files", () => {
    const report = {
        affectedFiles: [
            {
                path: "services/OrderService.ts",
                dependencyPaths: []
            },
            {
                path: "controllers/CheckoutController.ts",
                dependencyPaths: []
            }
        ],
        affectedTests: {
            identified: ["tests/order.test.ts"],
            existingInTarget: ["tests/order.test.ts"]
        },
        newlyUnresolvedImports: []
    } as unknown as EvidenceReport;

    const recommendations = generateRecommendations(report);
    assert.equal(recommendations.length, 2);
    assert.equal(
            recommendations[0].message,
            "Review the 2 potentially affected file(s) before releasing these changes."
    );
    assert.equal(recommendations[0].evidence.length, 2);
    assert.equal(
        recommendations[1].message,
        "Run the 1 identified affected test(s) before releasing these changes."
    );
    assert.equal(recommendations[1].evidence.length, 1);
});

test("recommends running affected tests that exist in the target commit", () => {
    const report = {
        affectedFiles: [],
        affectedTests: {
            identified: [
                "tests/order.test.ts",
                "tests/payment.test.ts"
            ],
            existingInTarget: [
                "tests/order.test.ts",
                "tests/payment.test.ts"
            ]
        },
        newlyUnresolvedImports: []
    }as unknown as EvidenceReport;

    const recommendations = generateRecommendations(report);
    assert.equal(recommendations.length, 1);
    assert.equal(recommendations[0].message,
        "Run the 2 identified affected test(s) before releasing these changes."
    );
    assert.equal(recommendations[0].evidence.length, 2);
});

test("recommends adding tests when no affected tests are identified", () => {
    const report = {
        affectedFiles: [],
        affectedTests: {
            identified: [],
            existingInTarget: []
        },
        newlyUnresolvedImports: []
    } as unknown as EvidenceReport;

    const recommendations = generateRecommendations(report);
    assert.equal(recommendations.length, 1);
    assert.ok(
        recommendations[0].message.includes(
            "No affected tests were identified"
        )
    );
});

test("recommends investigating newly unresolved imports", () => {
    const report = {
        affectedFiles: [],
        affectedTests: {
            identified: ["tests/order.test.ts"],
            existingInTarget: ["tests/order.test.ts"]
        },
        newlyUnresolvedImports: [
            {
                importer: "services/OrderService.ts",
                specifier: "./PaymentService"
            }
        ]
    } as unknown as EvidenceReport;

    const recommendations = generateRecommendations(report);
    assert.equal(recommendations.length, 2);
    assert.equal(recommendations[0].message, "Investigate and resolve the 1 newly unresolved import(s) before releasing these changes.");
    assert.deepEqual(recommendations[0].evidence, [
        {
            type: "unresolved-import",
            reference: "services/OrderService.ts -> ./PaymentService"
        }
    ]);
    assert.equal(
        recommendations[1].message,
        "Run the 1 identified affected test(s) before releasing these changes."
    );
    assert.deepEqual(recommendations[1].evidence, [
        {
            type: "affected-test",
            reference: "tests/order.test.ts"
        }
    ]);
});

test("generates a summary from analysis evidence", () => {
    const report = {
        baseCommit: "base123",
        targetCommit: "target456",
        changedFiles: [
            {status: "modified", path: "services/PaymentService.ts"},
            {status: "added", path: "services/OrderService.ts" }
        ],
        affectedFiles: [
            {
                path: "controllers/CheckoutController.ts",
                dependencyPaths: []
            }
        ],
        affectedTests: {
            identified: ["tests/order.test.ts"],
            existingInTarget: ["tests/payment.test.ts"]
        },
        newlyUnresolvedImports: [],
        risk: {
            score: 65,
            category: "High",
            factors: [
                {
                    name: "Changed files",
                    points: 10,
                    explanation: "2 file(s) changed in this release"
                }
            ] 
        }
    } as unknown as EvidenceReport;
    const summary = generateSummary(report);
    assert.equal(summary.message, 
        "Analysis between commits base123 and target456 identified "+
        "2 changed file(s) and 1 potentially affected file(s). "+
        "The release risk is High, with a score of 65/100."
    );
    assert.equal(summary.evidence.length, 4);
});


test("generates a complete deterministic explanation", () => {
    const report = {
        baseCommit: "base123",
        targetCommit: "target456",
        changedFiles: [
            { status: "modified", path: "services/PaymentService.ts" }
        ],
        affectedFiles: [
            {
                path: "controllers/CheckoutController.ts",
                dependencyPaths: [
                    {
                        changedFile: "services/PaymentService.ts",
                        path: [
                            "services/PaymentService.ts",
                            "controllers/CheckoutController.ts"
                        ]
                    }
                ]
            }
        ],
        affectedTests: {
            identified: ["tests/payment.test.ts"],
            existingInTarget: ["tests/payment.test.ts"]
        },
        newlyUnresolvedImports: [],
        risk: {
            score: 65,
            category: "High",
            factors: [
                {
                    name: "Changed files",
                    points: 10,
                    explanation: "1 file(s) changed in this release"
                }
            ]
        }
    } as unknown as EvidenceReport;

    const result = generateDeterministicExplanation(report);

    assert.ok(result.summary.message.includes("base123"));
    assert.equal(result.impact.length, 1);
    assert.equal(result.risk.length, 1);
    assert.equal(result.recommendation.length, 2);

    assert.ok(
        result.impact[0].message.includes("CheckoutController.ts")
    );

    assert.ok(
        result.risk[0].message.includes("1 file(s) changed")
    );
});
