export type ChangeStatus = 'added' | 'modified' | 'deleted' | 'renamed'
export type RiskCategory = 'Low' | 'Moderate' | 'High' | 'Critical'

export interface ChangeFile {
  status: ChangeStatus
  path: string
  previousPath?: string
}

export interface RepositoryBranches {
  repositoryUrl: string
  defaultBranch: string | null
  branches: Array<{ name: string; commit: string }>
}

export interface RepositoryCommit {
  sha: string
  subject: string
  parentSha?: string
}

export interface RepositoryCommitHistory {
  repositoryUrl: string
  branchRef: string
  commits: RepositoryCommit[]
  defaultBaseCommit?: string
}

export interface RiskFactor {
  name: string
  points: number
  explanation: string
}

export interface AnalysisStatement {
  message: string
  evidence: Array<{ type: string; reference: string }>
}

export interface AnalysisResult {
  comparison?: {
    repositoryUrl: string
    baseRef: string
    targetRef: string
  }
  diff: {
    baseCommit: string
    targetCommit: string
    totalChangedFiles: number
    files: ChangeFile[]
  }
  affectedFiles: string[]
  affectedFileEvidence: Array<{
    path: string
    dependencyPaths: Array<{ changedFile: string; path: string[] }>
  }>
  affectedTests: string[]
  newlyUnresolvedImports: Array<{ importer: string; specifier: string }>
  risk: {
    score: number
    category: RiskCategory
    factors: RiskFactor[]
  }
  evidenceReport: {
    affectedTests: { identified: string[]; existingInTarget: string[] }
  }
  explanation: {
    summary: AnalysisStatement
    impact: AnalysisStatement[]
    risk: AnalysisStatement[]
    recommendation: AnalysisStatement[]
  }
  aiInsights: {
    status: 'available' | 'unavailable'
    source: string
    items: AnalysisStatement[]
  }
  aiStatus: 'available' | 'unavailable'
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
}

function isStatement(value: unknown): value is AnalysisStatement {
  return (
    isRecord(value) &&
    typeof value.message === 'string' &&
    Array.isArray(value.evidence) &&
    value.evidence.every(
      (item) =>
        isRecord(item) &&
        typeof item.type === 'string' &&
        typeof item.reference === 'string',
    )
  )
}

function isAnalysisResult(value: unknown): value is AnalysisResult {
  if (!isRecord(value) || !isRecord(value.diff) || !isRecord(value.risk)) {
    return false
  }
  if (
    (value.comparison !== undefined &&
      (!isRecord(value.comparison) ||
        typeof value.comparison.repositoryUrl !== 'string' ||
        typeof value.comparison.baseRef !== 'string' ||
        typeof value.comparison.targetRef !== 'string')) ||
    typeof value.diff.baseCommit !== 'string' ||
    typeof value.diff.targetCommit !== 'string' ||
    typeof value.diff.totalChangedFiles !== 'number' ||
    !Array.isArray(value.diff.files) ||
    !value.diff.files.every(
      (file) =>
        isRecord(file) &&
        ['added', 'modified', 'deleted', 'renamed'].includes(String(file.status)) &&
        typeof file.path === 'string' &&
        (file.previousPath === undefined || typeof file.previousPath === 'string'),
    ) ||
    typeof value.risk.score !== 'number' ||
    !['Low', 'Moderate', 'High', 'Critical'].includes(String(value.risk.category)) ||
    !Array.isArray(value.risk.factors) ||
    !value.risk.factors.every(
      (factor) =>
        isRecord(factor) &&
        typeof factor.name === 'string' &&
        typeof factor.points === 'number' &&
        typeof factor.explanation === 'string',
    ) ||
    !isStringArray(value.affectedFiles) ||
    !Array.isArray(value.affectedFileEvidence) ||
    !value.affectedFileEvidence.every(
      (item) =>
        isRecord(item) &&
        typeof item.path === 'string' &&
        Array.isArray(item.dependencyPaths) &&
        item.dependencyPaths.every(
          (dependency) =>
            isRecord(dependency) &&
            typeof dependency.changedFile === 'string' &&
            isStringArray(dependency.path),
        ),
    ) ||
    !isStringArray(value.affectedTests) ||
    !Array.isArray(value.newlyUnresolvedImports) ||
    !value.newlyUnresolvedImports.every(
      (item) =>
        isRecord(item) &&
        typeof item.importer === 'string' &&
        typeof item.specifier === 'string',
    ) ||
    !isRecord(value.evidenceReport) ||
    !isRecord(value.evidenceReport.affectedTests) ||
    !isStringArray(value.evidenceReport.affectedTests.identified) ||
    !isStringArray(value.evidenceReport.affectedTests.existingInTarget) ||
    !isRecord(value.explanation) ||
    !isStatement(value.explanation.summary) ||
    !Array.isArray(value.explanation.impact) ||
    !value.explanation.impact.every(isStatement) ||
    !Array.isArray(value.explanation.risk) ||
    !value.explanation.risk.every(isStatement) ||
    !Array.isArray(value.explanation.recommendation) ||
    !value.explanation.recommendation.every(isStatement) ||
    !isRecord(value.aiInsights) ||
    !['available', 'unavailable'].includes(String(value.aiInsights.status)) ||
    typeof value.aiInsights.source !== 'string' ||
    !Array.isArray(value.aiInsights.items) ||
    !value.aiInsights.items.every(isStatement) ||
    !['available', 'unavailable'].includes(String(value.aiStatus))
  ) {
    return false
  }
  return true
}

function getErrorMessage(body: unknown, status: number): string {
  return (
    typeof body === 'object' &&
    body !== null &&
    'error' in body &&
    typeof body.error === 'string'
  )
    ? body.error
    : `Analysis failed with status ${status}.`
}

async function postJson(url: string, value: unknown, signal?: AbortSignal): Promise<unknown> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(value),
    signal,
  })
  const body: unknown = await response.json().catch(() => null)

  if (!response.ok) {
    throw new Error(getErrorMessage(body, response.status))
  }
  return body
}

function isRepositoryBranches(value: unknown): value is RepositoryBranches {
  return (
    isRecord(value) &&
    typeof value.repositoryUrl === 'string' &&
    (value.defaultBranch === null || typeof value.defaultBranch === 'string') &&
    Array.isArray(value.branches) &&
    value.branches.every(
      (branch) =>
        isRecord(branch) &&
        typeof branch.name === 'string' &&
        typeof branch.commit === 'string',
    )
  )
}

function isRepositoryCommitHistory(value: unknown): value is RepositoryCommitHistory {
  return (
    isRecord(value) &&
    typeof value.repositoryUrl === 'string' &&
    typeof value.branchRef === 'string' &&
    Array.isArray(value.commits) &&
    (value.defaultBaseCommit === undefined || typeof value.defaultBaseCommit === 'string') &&
    value.commits.every(
      (commit) =>
        isRecord(commit) &&
        typeof commit.sha === 'string' &&
        typeof commit.subject === 'string' &&
        (commit.parentSha === undefined || typeof commit.parentSha === 'string'),
    )
  )
}

export async function analyzeCommits(
  base: string,
  target: string,
  signal?: AbortSignal,
): Promise<AnalysisResult> {
  const params = new URLSearchParams({ base, target })
  const response = await fetch(`/api/v1/analyze?${params.toString()}`, { signal })
  const body: unknown = await response.json().catch(() => null)

  if (!response.ok) {
    const message =
      typeof body === 'object' &&
      body !== null &&
      'error' in body &&
      typeof body.error === 'string'
        ? body.error
        : `Analysis failed with status ${response.status}.`
    throw new Error(message)
  }

  if (!isAnalysisResult(body)) {
    throw new Error('The analysis service returned an unexpected response.')
  }

  return body
}

export async function loadLocalRepositoryBranches(
  repositoryUrl: string,
  signal?: AbortSignal,
): Promise<RepositoryBranches> {
  const body = await postJson('/api/v1/local-repository/branches', { repositoryUrl }, signal)
  if (!isRepositoryBranches(body)) {
    throw new Error('The repository service returned an unexpected branch list.')
  }
  return body
}

export async function loadLocalRepositoryCommits(
  repositoryUrl: string,
  branchRef: string,
  signal?: AbortSignal,
): Promise<RepositoryCommitHistory> {
  const body = await postJson(
    '/api/v1/local-repository/commits',
    { repositoryUrl, branchRef },
    signal,
  )
  if (!isRepositoryCommitHistory(body)) {
    throw new Error('The repository service returned an unexpected commit history.')
  }
  return body
}

export async function analyzeLocalRepository(
  repositoryUrl: string,
  baseRef: string,
  targetRef: string,
  commitRange?: { baseCommit: string; targetCommit: string },
  signal?: AbortSignal,
): Promise<AnalysisResult> {
  const body = await postJson(
    '/api/v1/analyze/local-repository',
    { repositoryUrl, baseRef, targetRef, ...commitRange },
    signal,
  )
  if (!isAnalysisResult(body)) {
    throw new Error('The analysis service returned an unexpected response.')
  }
  return body
}
