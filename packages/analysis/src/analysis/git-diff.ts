import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export type ChangeType = "added" | "modified" | "deleted" | "renamed";

export interface ChangeFile {
    status: ChangeType;
    path: string;
    previousPath?: string;
}

export interface GitDiffResult {
    baseCommit: string;
    targetCommit: string;
    totalChangedFiles: number;
    files: ChangeFile[];
}

export interface SourceChangeContext {
    path: string;
    status: ChangeType;
    diff: string;
}

export interface SourceChangeContextResult {
    changes: SourceChangeContext[];
    affectedSources: AffectedSourceContext[];
    truncated: boolean;
    omittedFiles: number;
}

export interface AffectedSourceContext {
    path: string;
    source: string;
}

const MAX_SOURCE_CONTEXT_FILES = 12;
const MAX_SOURCE_CONTEXT_BYTES_PER_FILE = 12 * 1024;
const MAX_AFFECTED_SOURCE_CONTEXT_FILES = 8;
const MAX_AFFECTED_SOURCE_CONTEXT_BYTES_PER_FILE = 4 * 1024;
const MAX_SOURCE_CONTEXT_BYTES_TOTAL = 48 * 1024;
const SOURCE_FILE_EXTENSIONS = new Set([
    ".c", ".cc", ".cpp", ".cs", ".h", ".hpp", ".java", ".js", ".jsx",
    ".kt", ".kts", ".mjs", ".cjs", ".php", ".py", ".rb", ".rs", ".scala",
    ".sql", ".swift", ".ts", ".tsx", ".vue", ".svelte", ".go"
]);

function isValidCommitReference(value: string): boolean {
    return /^[a-fA-F0-9]{7,40}$/.test(value);
}

function isSafeSourcePath(path: string): boolean {
    const normalizedPath = path.replaceAll("\\", "/");
    const lowerPath = normalizedPath.toLowerCase();
    const segments = lowerPath.split("/");
    const basename = segments[segments.length - 1] ?? "";
    const extension = basename.includes(".")
        ? basename.slice(basename.lastIndexOf("."))
        : "";

    if (
        segments.some(segment => [
            ".git", "node_modules", "vendor", "dist", "build",
            "coverage", "generated", ".next", ".turbo"
        ].includes(segment)) ||
        /^\.env(?:\..*)?$/.test(basename) ||
        /^(?:credentials?|secrets?|id_rsa|id_ed25519|\.npmrc|\.pypirc|\.netrc)(?:\..*)?$/.test(basename) ||
        /\.(?:pem|key|p12|pfx|jks|keystore)$/.test(basename) ||
        /\.min\.[^.]+$/.test(basename) ||
        /\.generated\.[^.]+$/.test(basename)
    ) {
        return false;
    }

    return SOURCE_FILE_EXTENSIONS.has(extension);
}

function redactSensitiveValues(value: string): string {
    return value
        .replace(
            /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
            "[REDACTED PRIVATE KEY]"
        )
        .replace(
            /(\b[A-Za-z0-9_]*(?:api[_-]?key|client[_-]?secret|secret(?:[_-]?key)?|access[_-]?(?:token|key)|auth[_-]?token|password|passwd|private[_-]?key)[A-Za-z0-9_]*\b\s*["']?\s*[:=]\s*)(?:"[^"]*"|'[^']*'|[^\s,;]+)/gi,
            '$1"[REDACTED]"'
        )
        .replace(
            /\b(?:gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,}|AIza[A-Za-z0-9_-]{20,}|AKIA[A-Z0-9]{16})\b/g,
            "[REDACTED TOKEN]"
        )
        .replace(
            /(\b[a-z][a-z0-9+.-]*:\/\/[^:/\s]+:)[^@\s]+(@)/gi,
            "$1[REDACTED]$2"
        );
}

function getBoundedGitOutput(
    repositoryPath: string,
    args: string[],
    maxBytes: number
): Promise<{ output: string; truncated: boolean }> {
    return new Promise((resolve, reject) => {
        const child = spawn("git", ["-C", repositoryPath, ...args], {
            windowsHide: true,
            stdio: ["ignore", "pipe", "pipe"]
        });
        const outputChunks: Buffer[] = [];
        const errorChunks: Buffer[] = [];
        let outputBytes = 0;
        let errorBytes = 0;
        let truncated = false;

        child.stdout.on("data", (chunk: Buffer) => {
            const remaining = maxBytes - outputBytes;
            if (remaining > 0) {
                const captured = chunk.subarray(0, remaining);
                outputChunks.push(captured);
                outputBytes += captured.length;
            }
            if (chunk.length > remaining) {
                truncated = true;
            }
        });

        child.stderr.on("data", (chunk: Buffer) => {
            const remaining = 8 * 1024 - errorBytes;
            if (remaining > 0) {
                const captured = chunk.subarray(0, remaining);
                errorChunks.push(captured);
                errorBytes += captured.length;
            }
        });

        child.once("error", reject);
        child.once("close", (code) => {
            if (code !== 0) {
                const errorMessage = Buffer.concat(errorChunks).toString("utf8").trim();
                reject(new Error(errorMessage || `Git command exited with code ${code}.`));
                return;
            }

            const output = Buffer.concat(outputChunks);
            const decodedOutput = output.toString("utf8");
            const binaryOutput = output.includes(0) || decodedOutput.includes("\uFFFD");
            resolve({
                output: binaryOutput ? "" : decodedOutput,
                truncated: truncated || binaryOutput
            });
        });
    });
}

/**
 * Collects a size-limited diff for the changed files to give AI providers
 * source context without sending an unbounded patch.
 */
export async function collectSourceChangeContext(
    repositoryPath: string,
    baseCommit: string,
    targetCommit: string,
    files: ChangeFile[],
    affectedPaths: string[] = []
): Promise<SourceChangeContextResult> {
    if (!isValidCommitReference(baseCommit) ||
        !isValidCommitReference(targetCommit)) {
        throw new Error("Base and target must be valid hexadecimal commit SHAs.");
    }

    const changes: SourceChangeContext[] = [];
    const affectedSources: AffectedSourceContext[] = [];
    let remainingBytes = MAX_SOURCE_CONTEXT_BYTES_TOTAL;
    let truncated = false;
    let omittedFiles = 0;
    const eligibleChanges = files.filter(file =>
        isSafeSourcePath(file.path) &&
        (!file.previousPath || isSafeSourcePath(file.previousPath))
    );
    omittedFiles += files.length - eligibleChanges.length;

    if (eligibleChanges.length > MAX_SOURCE_CONTEXT_FILES) {
        omittedFiles += eligibleChanges.length - MAX_SOURCE_CONTEXT_FILES;
    }

    const selectedChanges = eligibleChanges.slice(0, MAX_SOURCE_CONTEXT_FILES);
    for (let index = 0; index < selectedChanges.length; index++) {
        const file = selectedChanges[index];
        if (remainingBytes <= 0) {
            omittedFiles += selectedChanges.length - index;
            break;
        }

        const paths = [file.previousPath, file.path]
            .filter((path): path is string => Boolean(path))
            .map(path => `:(literal)${path}`);
        const maxBytes = Math.min(
            MAX_SOURCE_CONTEXT_BYTES_PER_FILE,
            remainingBytes
        );
        const result = await getBoundedGitOutput(
            repositoryPath,
            [
                "diff",
                "--no-ext-diff",
                "--no-color",
                "--unified=3",
                baseCommit,
                targetCommit,
                "--",
                ...paths
            ],
            maxBytes
        );

        if (result.output.length > 0) {
            changes.push({
                path: file.path,
                status: file.status,
                diff: redactSensitiveValues(result.output)
            });
            remainingBytes -= Buffer.byteLength(result.output, "utf8");
        } else if (result.truncated) {
            omittedFiles++;
        }

        if (result.truncated) {
            truncated = true;
            omittedFiles += selectedChanges.length - index - 1;
            break;
        }
    }

    const changedPaths = new Set(
        files.flatMap(file => [file.path, file.previousPath].filter(
            (path): path is string => Boolean(path)
        ))
    );
    const deletedPaths = new Set(
        files.filter(file => file.status === "deleted").map(file => file.path)
    );
    const uniqueAffectedPaths = [...new Set(affectedPaths)]
        .filter(path => !changedPaths.has(path) && !deletedPaths.has(path));
    const eligibleAffectedPaths = uniqueAffectedPaths.filter(isSafeSourcePath);
    omittedFiles += uniqueAffectedPaths.length - eligibleAffectedPaths.length;

    if (eligibleAffectedPaths.length > MAX_AFFECTED_SOURCE_CONTEXT_FILES) {
        omittedFiles += eligibleAffectedPaths.length - MAX_AFFECTED_SOURCE_CONTEXT_FILES;
    }

    for (const path of eligibleAffectedPaths.slice(0, MAX_AFFECTED_SOURCE_CONTEXT_FILES)) {
        if (remainingBytes <= 0) {
            omittedFiles++;
            continue;
        }

        const result = await getBoundedGitOutput(
            repositoryPath,
            ["show", `${targetCommit}:${path}`],
            Math.min(MAX_AFFECTED_SOURCE_CONTEXT_BYTES_PER_FILE, remainingBytes)
        );
        if (result.output.length > 0) {
            affectedSources.push({
                path,
                source: redactSensitiveValues(result.output)
            });
            remainingBytes -= Buffer.byteLength(result.output, "utf8");
        } else {
            omittedFiles++;
        }
        truncated ||= result.truncated;
    }

    return { changes, affectedSources, truncated, omittedFiles };
}

export async function analyzeGitDiff(
    repositoryPath: string,
    baseCommit: string,
    targetCommit: string,
): Promise<GitDiffResult> {
    if (!isValidCommitReference(baseCommit) ||
        !isValidCommitReference(targetCommit)) {
        throw new Error("Base and target must be valid hexadecimal commit SHAs.");
    }

    const { stdout } = await execFileAsync(
        "git",
        [
            "-C", repositoryPath,
            "diff",
            "--name-status",
            "-M",
            "-z",
            baseCommit,
            targetCommit,
            "--"
        ],
        {
            encoding: "utf8",
            maxBuffer: 10 * 1024 * 1024,
            windowsHide: true
        }
    );

    const entries = stdout.split("\0").filter(Boolean);
    const files: ChangeFile[] = [];

    for (let i = 0; i < entries.length;) {
        const statusCode = entries[i++];

        if (statusCode.startsWith("R")) {
            const previousPath = entries[i++];
            const path = entries[i++];

            if (previousPath === undefined || path === undefined) {
                throw new Error("Git returned an incomplete rename record.");
            }
            files.push({ status: "renamed", previousPath, path });
            continue;
        }

        const path = entries[i++];
        if (path === undefined) {
            throw new Error("Git returned an incomplete file-change record.");
        }
        const statusMap: Record<string, ChangeType> = {
            A: "added",
            M: "modified",
            D: "deleted"
        };
        const status = statusMap[statusCode];
        if (!status) {
            throw new Error(`Unsupported Git change status: ${statusCode}`);
        }
        files.push({ status, path });
    }

    return {
        baseCommit,
        targetCommit,
        totalChangedFiles: files.length,
        files
    };
}
