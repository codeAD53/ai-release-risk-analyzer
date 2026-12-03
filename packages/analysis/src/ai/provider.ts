
import type {
    DeterministicExplanationResult,
    EvidenceReport,
    ExplanationEvidenceReference
} from "../analysis/explanation.js";
import type {
    AffectedSourceContext,
    SourceChangeContext
} from "../analysis/git-diff.js";

export interface AIExplanationInput {
    evidenceReport: EvidenceReport;
    deterministicExplanation: DeterministicExplanationResult;
    sourceChanges?: SourceChangeContext[];
    affectedSources?: AffectedSourceContext[];
    sourceContextTruncated?: boolean;
    sourceContextOmittedFiles?: number;
}

export type AIExplanationResult = DeterministicExplanationResult;

export type AIInsightInput = AIExplanationInput;

export interface AIInsight {
    message: string;
    evidence: ExplanationEvidenceReference[];
}

export interface AIInsightResult {
    insights: AIInsight[];
}

export interface AIInsightProvider {
    readonly name: string;

    generateInsights(
        input: AIInsightInput
    ): Promise<AIInsightResult>;

    generateInsightsWithSource?(
        input: AIInsightInput
    ): Promise<{
        insights: AIInsightResult;
        source: string;
    }>;
}

export interface AIExplanationProvider {
    readonly name: string;

    generateExplanation(
        input: AIExplanationInput
    ): Promise<AIExplanationResult>;

    generateExplanationWithSource?(
        input: AIExplanationInput
    ): Promise<{
        explanation: AIExplanationResult;
        source: string;
    }>;
}
