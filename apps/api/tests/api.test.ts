
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import request from "supertest";

import { createApp } from "../src/app.js";
import type {
    AIInsightInput,
    AIInsightResult
} from "@release-risk/analysis";

const execFileAsync = promisify(execFile);

async function writeRepositoryFile(
    repositoryPath: string,
    filePath: string,
    contents: string
): Promise<void> {
    const fullPath = join(repositoryPath, ...filePath.split("/"));
    await mkdir(dirname(fullPath), { recursive: true });
    await writeFile(fullPath, contents);
}

async function commitRepository(
    repositoryPath: string,
    message: string
): Promise<string> {
    await execFileAsync("git", ["-C", repositoryPath, "add", "--all"]);
    await execFileAsync("git", [
        "-C", repositoryPath, "-c", "user.name=API Test",
        "-c", "user.email=api-test@example.com", "commit", "-m", message
    ]);
    const { stdout } = await execFileAsync(
        "git",
        ["-C", repositoryPath, "rev-parse", "HEAD"]
    );
    return stdout.trim();
}

describe("API AI insight selection", () => {
    const deterministicExplanation = {
        summary: {
            message: "Deterministic explanation",
            evidence: [{
                type: "changed-file",
                reference: "src/index.ts"
            }]
        },
        impact: [],
        risk: [],
        recommendation: []
    };

    const geminiInsights: AIInsightResult = {
        insights: [{
            message: "Gemini generated insight.",
            evidence: [{
                type: "changed-file",
                reference: "src/index.ts"
            }]
        }]
    };
    const mockResult = {
        evidenceReport: {} as any,
        explanation: deterministicExplanation as any
    };

    const mockInput = {
        base: "abc123",
        target: "def456"
    };

    it("keeps deterministic explanation and returns Gemini insights", async () => {
        const aiProvider = {
            name: "gemini",
            generateInsights: async () => geminiInsights
        };

        const app = createApp({
            repositoryPath: "mock-repository",
            analyze: async () => mockResult as any,
            aiProvider
        });

        const response = await request(app)
            .get("/api/v1/analyze")
            .query(mockInput);

        assert.equal(response.status, 200);
        assert.deepEqual(response.body.explanation, deterministicExplanation);
        assert.deepEqual(response.body.aiInsights.items, geminiInsights.insights);
        assert.equal(response.body.aiInsights.source, "gemini");
        assert.equal(response.body.aiInsights.status, "available");
        assert.equal(response.body.aiStatus, "available");
        assert.equal("aiExplanation" in response.body, false);
    });

    it("returns deterministic explanation when Gemini insight generation fails", async () => {
        const aiProvider = {
            name: "gemini",
            async generateInsights() {
                throw new Error("Gemini unavailable");
            }
        };

        const app = createApp({
            repositoryPath: "mock-repository",
            analyze: async () => mockResult as any,
            aiProvider
        });

        const response = await request(app)
            .get("/api/v1/analyze")
            .query(mockInput);

        assert.equal(response.status, 200);
        assert.deepEqual(
            response.body.explanation,
            deterministicExplanation
        );
        assert.deepEqual(response.body.aiInsights, {
            status: "unavailable",
            source: "none",
            items: []
        });
        assert.equal(response.body.aiStatus, "unavailable");
        assert.equal("aiExplanation" in response.body, false);
    });

    it("passes bounded changed and affected source context to the AI provider", async () => {
        const repositoryPath = await mkdtemp(
            join(tmpdir(), "api-context-test-")
        );

        try {
            await execFileAsync("git", ["init", repositoryPath]);
            await writeRepositoryFile(
                repositoryPath,
                "src/PaymentService.ts",
                "export class PaymentService { pay() { return true; } }\n"
            );
            await writeRepositoryFile(
                repositoryPath,
                "src/OrderService.ts",
                'import { PaymentService } from "./PaymentService";\n' +
                "export function checkout() { return new PaymentService().pay(); }\n"
            );
            const base = await commitRepository(repositoryPath, "Initial");

            await writeRepositoryFile(
                repositoryPath,
                "src/PaymentService.ts",
                "export class PaymentService { pay() { return false; } }\n"
            );
            const target = await commitRepository(
                repositoryPath,
                "Change payment behavior"
            );

            let receivedInput: AIInsightInput | undefined;
            const aiProvider = {
                name: "capture",
                async generateInsights(input: AIInsightInput) {
                    receivedInput = input;
                    return {
                        insights: [{
                            message: "The changed payment behavior is used by checkout.",
                            evidence: input.deterministicExplanation.impact[0].evidence
                        }]
                    };
                }
            };
            const app = createApp({ repositoryPath, aiProvider });
            const response = await request(app)
                .get("/api/v1/analyze")
                .query({ base, target });

            assert.equal(response.status, 200);
            assert.equal(response.body.aiStatus, "available");
            assert.deepEqual(response.body.explanation, receivedInput?.deterministicExplanation);
            assert.equal(response.body.aiInsights.items.length, 1);
            assert.ok(receivedInput);
            assert.match(
                receivedInput.sourceChanges?.[0].diff ?? "",
                /return false/
            );
            assert.match(
                receivedInput.affectedSources?.[0].source ?? "",
                /new PaymentService\(\)\.pay/
            );
            assert.deepEqual(
                response.body.aiInsights.items[0].evidence,
                receivedInput.deterministicExplanation.impact[0].evidence
            );
        } finally {
            await rm(repositoryPath, { recursive: true, force: true });
        }
    });
});
