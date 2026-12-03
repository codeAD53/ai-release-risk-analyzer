import express from "express";
import {resolve} from "node:path";

import {
    analyzeChangeImpact,
    collectSourceChangeContext
} from "@release-risk/analysis";

import type { ImpactAnalysisResult } from "@release-risk/analysis";

import type {
    AIInsightInput,
    AIInsightProvider
} from "@release-risk/analysis";

interface AppOptions {
    repositoryPath?: string;
    aiProvider?: AIInsightProvider;
    analyze?: (
        repositoryPath: string,
        base: string,
        target: string
    ) => Promise<ImpactAnalysisResult>;
}

export function createApp(options: AppOptions = {}){
    const app = express();
    const repositoryPath = options.repositoryPath ?? process.env.DEMO_REPO_PATH;
    const aiProvider = options.aiProvider;
    const analyze = options.analyze ?? analyzeChangeImpact;
    app.use(express.json());
    app.get("/health", (req,res) => {
        res.json({ status: "ok", service: "release-risk-api"});
    });
    app.get("/api/v1/analyze",async (req,res) => {
        const { base, target} = req.query;
        if(
            typeof base !== "string" ||
            typeof target !== "string" ||
            !base || !target
        ){
            res.status(400).json({
                error: "Provide both base and target commit SHAs."
            });
            return;
        }
        if (!repositoryPath) {
            res.status(500).json({
                error: "DEMO_REPO_PATH is not configured."
            });
            return;
        }
        let result: ImpactAnalysisResult;
        try{
            result = await analyze(
                resolve(repositoryPath),
                base,
                target
            );
        } catch(error){
            const message = error instanceof Error ? error.message : "Unknown analysis error";

            res.status(400).json({error: message});
            return;
        }

        try {
            if(!aiProvider){
                throw new Error("No AI insight provider is configured.");
            }

            const sourceContext = result.diff
                ? await collectSourceChangeContext(
                    resolve(repositoryPath),
                    base,
                    target,
                    result.diff.files,
                    result.evidenceReport.affectedFiles.map(file => file.path)
                )
                : undefined;
            const input: AIInsightInput = {
                evidenceReport: result.evidenceReport,
                deterministicExplanation: result.explanation,
                sourceChanges: sourceContext?.changes,
                affectedSources: sourceContext?.affectedSources,
                sourceContextTruncated: sourceContext?.truncated,
                sourceContextOmittedFiles: sourceContext?.omittedFiles
            };

            let insightResult;
            let insightSource: string;

            if(aiProvider.generateInsightsWithSource){
                const aiResult = await aiProvider.generateInsightsWithSource(input);
                insightResult = aiResult.insights;
                insightSource = aiResult.source;
            }else{
                insightResult = await aiProvider.generateInsights(input);
                insightSource = aiProvider.name;
            }
            
            res.json({
                ...result,
                aiInsights: {
                    status: "available",
                    source: insightSource,
                    items: insightResult.insights
                },
                aiStatus: "available"
            });
        } catch (error) {
            const errorMessage = error instanceof Error
                ? error.message
                : "Unknown error";
            const safeErrorMessage = process.env.GEMINI_API_KEY
                ? errorMessage.replaceAll(process.env.GEMINI_API_KEY, "[REDACTED]")
                : errorMessage;
            console.error("AI insight generation failed:", safeErrorMessage);
            res.json({
                ...result,
                explanation: result.explanation,
                aiInsights: {
                    status: "unavailable",
                    source: "none",
                    items: []
                },
                aiStatus: "unavailable"
            });
        }
    });
    return app;
}