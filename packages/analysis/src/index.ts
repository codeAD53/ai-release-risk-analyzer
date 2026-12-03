export { analyzeGitDiff } from "./analysis/git-diff.js";
export { collectSourceChangeContext } from "./analysis/git-diff.js";
export type {
    ChangeFile,
    ChangeType,
    GitDiffResult,
    AffectedSourceContext,
    SourceChangeContext,
    SourceChangeContextResult
} from "./analysis/git-diff.js";

export { analyzeChangeImpact } from "./analysis/impact.js";
export type { ImpactAnalysisResult } from "./analysis/impact.js";

export type {
    AIExplanationProvider,
    AIExplanationInput,
    AIExplanationResult,
    AIInsight,
    AIInsightInput,
    AIInsightProvider,
    AIInsightResult
} from "./ai/provider.js";

export {
    buildAIExplanationPrompt,
    buildAIInsightsPrompt
} from "./ai/prompt.js";
export type { AIExplanationPrompt } from "./ai/prompt.js";

export { GeminiExplanationProvider } from "./ai/gemini-provider.js";
