import { analyzeGitDiff, type GitDiffResult } from "./git-diff.js";
import { calculateReleaseRisk, type ReleaseRiskResult } from "./risk.js";
import { buildDependencyGraph, findAffectedFiles, findAffectedPaths, type DependencyGraph, type UnresolvedImport, type DependencyPathEvidence } from "./dependency.js";
import  { generateDeterministicExplanation, type AffectedFileEvidence, type EvidenceReport, type DeterministicExplanationResult } from "./explanation.js";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { join } from "node:path";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { rm } from "node:fs/promises";

const execFileSync = promisify(execFile);
export interface ImpactAnalysisResult{
    diff: GitDiffResult,
    affectedFiles: string[];
    affectedFileEvidence: AffectedFileEvidence[];
    affectedTests: string[];
    newlyUnresolvedImports: UnresolvedImport[];
    risk: ReleaseRiskResult;

    evidenceReport: EvidenceReport,
    explanation: DeterministicExplanationResult;
}

function isTestPath(file: string): boolean {
    return /(^|\/)(__tests__\/|tests?\/)|\.(test|spec)\.[jt]sx?$/.test(file);
}

function getUnresolvedImportKey(unresolvedImport:{
    importer: string,
    specifier: string
}):string{
    return `${unresolvedImport.importer}::${unresolvedImport.specifier}`;
}

async function buildGraphAtCommit(repositoryPath:string,
    commit: string
): Promise<DependencyGraph> {
    const tempRoot = await mkdtemp(join(tmpdir(),"release-impact-"));
    const workTreePath = join(tempRoot, "workTree");
    let workTreeCreated = false;

    try {
        await execFileSync(
        "git",
        ["-C",repositoryPath,"worktree","add","--detach",workTreePath,commit],
        {windowsHide: true});

        workTreeCreated = true;
        return await buildDependencyGraph(workTreePath);
       } finally {
        if(workTreeCreated){
            try{
                await execFileSync(
                    "git",
                    ["-C",repositoryPath,"worktree","remove","--force",workTreePath],
                    {windowsHide:true}
               );
            }finally{
                await rm(tempRoot, {recursive: true, force: true});
            }
        }else{
            await rm(tempRoot, { recursive: true, force: true });
        }
    }
}

export async function analyzeChangeImpact(repositoryPath:string,
    baseCommit: string,
    targetCommit: string
): Promise<ImpactAnalysisResult> {
    const diff = await analyzeGitDiff(
        repositoryPath,
        baseCommit,
        targetCommit
    );
    const baseGraph = await buildGraphAtCommit(repositoryPath, baseCommit);
    const targetGraph = await buildGraphAtCommit(repositoryPath, targetCommit);
    const renamedPaths = new Map(
        diff.files.filter(file => file.status === "renamed" && file.previousPath)
        .map(file => [file.previousPath!, file.path]),
    );
    const baseUnresolvedImport = new Set(
        baseGraph.unresolvedImports.map(unresolvedImport => {
            const renamedImporter = renamedPaths.get(unresolvedImport.importer) ?? unresolvedImport.importer;
            return getUnresolvedImportKey({
                importer: renamedImporter,
                specifier: unresolvedImport.specifier
            })
        }));
    const newlyUnresolvedImports = targetGraph.unresolvedImports.filter((unresolvedImport)=>
        !baseUnresolvedImport.has(getUnresolvedImportKey(unresolvedImport)));

    const affectedEvidence = new Map<string, DependencyPathEvidence[]>();

    for(const file of diff.files){
        const changedPaths = file.previousPath ? [file.previousPath, file.path] : [file.path];
        for(const changePath of changedPaths){
            for(const graph of [baseGraph, targetGraph]){
                const paths = findAffectedPaths(graph, changePath);
                for(const evidence of paths){
                    const affectedFile = evidence.path.at(-1)!;
                    const existingPaths = affectedEvidence.get(affectedFile) ?? [];

                    // Avoid storing duplicate dependency paths.
                    const alreadyExists = existingPaths.some(
                        existing =>
                                existing.changedFile === evidence.changedFile &&
                                JSON.stringify(existing.path) === JSON.stringify(evidence.path)
                    );
                    if(!alreadyExists){
                        existingPaths.push(evidence);
                    }
                    affectedEvidence.set(affectedFile, existingPaths);
                }
            }
        }
    }
    const changedPaths = new Set(
        diff.files.flatMap(file => 
            file.previousPath ? [file.path, file.previousPath] : [file.path])
    );

    const affectedFileEvidence: AffectedFileEvidence[] = [
        ...affectedEvidence.entries()
    ]
        .filter(([file]) => !changedPaths.has(file))
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([file, dependencyPaths]) => ({
            path: file,
            dependencyPaths
        }));
    const affectedFiles = affectedFileEvidence.map(
        evidence => evidence.path
    );
    
    const directlyChangeTests = diff.files.flatMap(file => [file.path, ...(file.previousPath ? [file.previousPath] : [])]).filter(isTestPath);
    const affectedTests = [...new Set([
        ...directlyChangeTests,
        ...affectedFiles.filter(isTestPath)
    ])].sort();

    const targetTestPaths = new Set(
        Object.keys(targetGraph.dependencies).filter(isTestPath),
    );

    const existingAffectedTests = affectedTests.filter((file) => targetTestPaths.has(file));
    
    const risk = calculateReleaseRisk({
        changedFiles: diff.totalChangedFiles,
        affectedFiles: affectedFiles.length,
        affectedTests: existingAffectedTests.length,
        newUnresolvedImports: newlyUnresolvedImports.length,
    });

    const evidenceReport: EvidenceReport = {
        baseCommit: diff.baseCommit,
        targetCommit: diff.targetCommit,
        changedFiles: diff.files,
        affectedFiles: affectedFileEvidence,
        affectedTests: {
            identified: affectedTests,
            existingInTarget: existingAffectedTests
        },
        newlyUnresolvedImports,
        risk
    };
    const explanation = generateDeterministicExplanation(evidenceReport);
    return {
        diff,
        affectedFiles,
        affectedFileEvidence,
        affectedTests,
        newlyUnresolvedImports,
        risk,
        evidenceReport,
        explanation
    };
}