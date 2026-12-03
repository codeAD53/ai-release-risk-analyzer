
import { GoogleGenAI } from "@google/genai";

import type {
    AIExplanationInput,
    AIExplanationProvider,
    AIExplanationResult,
    AIInsightInput,
    AIInsightProvider,
    AIInsightResult
} from "./provider.js";

import {
    buildAIExplanationPrompt,
    buildAIInsightsPrompt
} from "./prompt.js";

import {
    AI_INSIGHTS_SCHEMA,
    EXPLANATION_SCHEMA,
    isValidAIInsights,
    isValidExplanation
} from "./validation.js";

/**
 * Gemini implementation of AIExplanationProvider.
 */
export class GeminiExplanationProvider implements
    AIExplanationProvider,
    AIInsightProvider {
    readonly name = "gemini";

    private readonly client?: GoogleGenAI;
    private readonly model: string;
    private readonly apiKey?: string;

    constructor(client?: GoogleGenAI) {
        this.apiKey = process.env.GEMINI_API_KEY;

        if (client) {
            this.client = client;
        } else if (this.apiKey) {
            this.client = new GoogleGenAI({
                apiKey: this.apiKey
            });
        }

        this.model =
            process.env.GEMINI_MODEL || "gemini-4-hydrogen";
    }

    async generateExplanation(
        input: AIExplanationInput
    ): Promise<AIExplanationResult> {
        if (!this.client) {
            throw new Error("GEMINI_API_KEY is not configured.");
        }

        const prompt = await buildAIExplanationPrompt(input);

        const interaction = await this.client.interactions.create(
    {
        model: this.model,
        input: prompt.userPrompt,
        system_instruction: prompt.systemPrompt,
        response_format: {
            type: "text",
            mime_type: "application/json",
            schema: EXPLANATION_SCHEMA
        },
        store: false
    },
    {
        timeout_ms: Number(process.env.GEMINI_TIMEOUT_MS ?? 15000)
    }
);

        const output = interaction.output_text;

        if (!output) {
            throw new Error("Gemini returned an empty explanation.");
        }

        let parsed: unknown;

        try {
            parsed = JSON.parse(output);
        } catch {
            throw new Error("Gemini returned invalid JSON.");
        }

        if (!isValidExplanation(parsed, input)) {
            throw new Error(
                "Gemini returned an invalid explanation structure."
            );
        }

        return parsed;
    }

    async generateInsights(
        input: AIInsightInput
    ): Promise<AIInsightResult> {
        if (!this.client) {
            throw new Error("GEMINI_API_KEY is not configured.");
        }

        const prompt = buildAIInsightsPrompt(input);
        const interaction = await this.client.interactions.create(
            {
                model: this.model,
                input: prompt.userPrompt,
                system_instruction: prompt.systemPrompt,
                response_format: {
                    type: "text",
                    mime_type: "application/json",
                    schema: AI_INSIGHTS_SCHEMA
                },
                store: false
            },
            {
                timeout_ms: Number(process.env.GEMINI_TIMEOUT_MS ?? 15000)
            }
        );

        const output = interaction.output_text;
        if (!output) {
            throw new Error("Gemini returned empty AI insights.");
        }

        let parsed: unknown;
        try {
            parsed = JSON.parse(output);
        } catch {
            throw new Error("Gemini returned invalid AI insights JSON.");
        }

        if (!isValidAIInsights(parsed, input)) {
            throw new Error("Gemini returned invalid AI insights.");
        }

        return parsed;
    }
}

