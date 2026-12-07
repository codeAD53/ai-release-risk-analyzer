import { useEffect, useState, type FormEvent } from 'react'
import {
  analyzeLocalRepository,
  loadLocalRepositoryBranches,
  loadLocalRepositoryCommits,
  type AnalysisResult,
  type ChangeFile,
  type ChangeStatus,
  type RepositoryBranches,
  type RepositoryCommit,
} from '../services/analysis'
import { Icon } from './Icon'

const statusLabels: Record<ChangeStatus, string> = {
  added: 'Added',
  modified: 'Modified',
  deleted: 'Deleted',
  renamed: 'Renamed',
}

function shortCommit(commit: string) {
  return commit.length > 12 ? `${commit.slice(0, 7)}…${commit.slice(-4)}` : commit
}

function countStatus(files: ChangeFile[], status: ChangeStatus) {
  return files.filter((file) => file.status === status).length
}

export function Dashboard() {
  const [repositoryUrl, setRepositoryUrl] = useState('')
  const [branches, setBranches] = useState<RepositoryBranches | null>(null)
  const [baseRef, setBaseRef] = useState('')
  const [targetRef, setTargetRef] = useState('')
  const [commitHistory, setCommitHistory] = useState<RepositoryCommit[] | null>(null)
  const [baseCommit, setBaseCommit] = useState('')
  const [targetCommit, setTargetCommit] = useState('')
  const [result, setResult] = useState<AnalysisResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [loadingBranches, setLoadingBranches] = useState(false)
  const [loadingCommits, setLoadingCommits] = useState(false)
  const [error, setError] = useState('')
  const [fileFilter, setFileFilter] = useState<'all' | ChangeStatus>('all')
  const [formOpen, setFormOpen] = useState(true)

  async function loadBranchHistory(url: string, branchRef: string) {
    setError('')
    setLoadingCommits(true)
    setCommitHistory(null)
    setBaseCommit('')
    setTargetCommit('')
    try {
      const history = await loadLocalRepositoryCommits(url, branchRef)
      const latestCommit = history.commits[0]
      const parentCommit = history.commits.find(
        (commit) => commit.sha === latestCommit?.parentSha,
      )
      const defaultBaseCommit = history.defaultBaseCommit !== latestCommit?.sha
        ? history.defaultBaseCommit ?? parentCommit?.sha ?? latestCommit?.sha ?? ''
        : parentCommit?.sha ?? latestCommit?.sha ?? ''
      setCommitHistory(history.commits)
      setBaseCommit(defaultBaseCommit)
      setTargetCommit(latestCommit?.sha === defaultBaseCommit ? '' : latestCommit?.sha ?? '')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Commit history could not be loaded.')
    } finally {
      setLoadingCommits(false)
    }
  }

  async function loadBranches() {
    const cleanRepositoryUrl = repositoryUrl.trim()
    if (!cleanRepositoryUrl) {
      setError('Enter the remote URL for the local repository configured on the API server.')
      return
    }

    setError('')
    setLoadingBranches(true)
    try {
      const listing = await loadLocalRepositoryBranches(cleanRepositoryUrl)
      const defaultBranch = listing.defaultBranch ?? ''
      const initialBase = defaultBranch || listing.branches[0]?.name || ''
      const initialTarget = initialBase
      setBranches(listing)
      setRepositoryUrl(listing.repositoryUrl)
      setBaseRef(initialBase)
      setTargetRef(initialTarget)
      setCommitHistory(null)
      setBaseCommit('')
      setTargetCommit('')
      if (initialBase) {
        await loadBranchHistory(listing.repositoryUrl, initialBase)
      }
    } catch (requestError) {
      setBranches(null)
      setError(requestError instanceof Error ? requestError.message : 'Branches could not be loaded.')
    } finally {
      setLoadingBranches(false)
    }
  }

  async function submitAnalysis(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!branches) {
      setError('Load the repository branches before starting an analysis.')
      return
    }
    if (!baseRef || !targetRef) {
      setError('Choose a base branch and a target branch to compare.')
      return
    }
    const sameBranch = baseRef === targetRef
    if (sameBranch) {
      if (!commitHistory) {
        setError('Load this branch’s commit history before analyzing it.')
        return
      }
      if (!baseCommit || !targetCommit) {
        setError('Choose two different commits from the branch history.')
        return
      }
      if (baseCommit === targetCommit) {
        setError('Choose two different commits to compare.')
        return
      }
    }

    setError('')
    setLoading(true)
    try {
      const analysis = await analyzeLocalRepository(
        repositoryUrl,
        baseRef,
        targetRef,
        sameBranch ? { baseCommit, targetCommit } : undefined,
      )
      setResult(analysis)
      setFileFilter('all')
      setFormOpen(false)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'The analysis could not be completed.')
    } finally {
      setLoading(false)
    }
  }

  const changedFiles = result?.diff.files ?? []
  const visibleFiles = fileFilter === 'all'
    ? changedFiles
    : changedFiles.filter((file) => file.status === fileFilter)
  const sameBranchSelected = Boolean(baseRef && targetRef && baseRef === targetRef)

  return (
    <div className="dashboard-content">
      <div className={`page-heading ${result && !formOpen ? 'page-heading-compact' : ''}`}>
        <div>
          <div className="eyebrow eyebrow-muted">RELEASE OVERVIEW</div>
          <h1>Release Dashboard</h1>
          <p>Compare branches or commits from the repository configured on this machine.</p>
        </div>
        <div className="server-repo-chip"><span className="repo-chip-icon"><Icon name="github" size={16} /></span><span><small>Local repository</small><strong>{branches?.repositoryUrl ?? result?.comparison?.repositoryUrl ?? 'Configured on API server'}</strong></span></div>
      </div>

      {result && !formOpen && result.comparison && (
        <div className="compare-bar">
          <span className="compare-bar-label">COMPARING</span>
          <span className="compare-repository" title={result.comparison.repositoryUrl}>{result.comparison.repositoryUrl}</span>
          <span className="commit-chip" title={`${result.comparison.baseRef} at ${result.diff.baseCommit}`}><Icon name="git-branch" size={14} /> {result.comparison.baseRef}<small>{shortCommit(result.diff.baseCommit)}</small></span>
          <Icon name="arrow-right" size={15} />
          <span className="commit-chip" title={`${result.comparison.targetRef} at ${result.diff.targetCommit}`}><Icon name="git-branch" size={14} /> {result.comparison.targetRef}<small>{shortCommit(result.diff.targetCommit)}</small></span>
          <button type="button" className="button button-quiet" onClick={() => setFormOpen(true)}>New comparison</button>
        </div>
      )}

      {(!result || formOpen) && (
      <section className="analysis-panel" aria-labelledby="analysis-heading">
        <div className="analysis-panel-heading">
          <span className="analysis-heading-icon"><Icon name="git-branch" size={19} /></span>
          <div><h2 id="analysis-heading">Compare local branches and commits</h2><p>Load the configured repository to include commits that haven’t been pushed yet.</p></div>
        </div>
        <form className="analysis-form" onSubmit={submitAnalysis} noValidate>
          <div className="repository-url-row">
            <label className="commit-field repository-url-field">
              <span>Repository remote URL <span className="label-hint">· must match local origin</span></span>
              <span className="input-wrap">
                <Icon name="github" size={16} />
                <input
                  autoComplete="off"
                  spellCheck={false}
                  value={repositoryUrl}
                  disabled={loadingBranches || loading}
                  onChange={(event) => {
                    setRepositoryUrl(event.target.value)
                    setBranches(null)
                    setBaseRef('')
                    setTargetRef('')
                    setCommitHistory(null)
                    setBaseCommit('')
                    setTargetCommit('')
                  }}
                  placeholder="https://github.com/owner/repository"
                  aria-label="Local repository remote URL"
                />
              </span>
            </label>
            <button type="button" className="button button-quiet load-branches-button" onClick={loadBranches} disabled={loadingBranches || loading}>
              {loadingBranches ? <><span className="button-spinner" /> Loading…</> : <>Load local branches <Icon name="arrow-right" size={16} /></>}
            </button>
          </div>
          {branches && (
            <>
              <div className="branch-comparison">
                <label className="commit-field">
                  <span>Base branch <span className="label-hint">· compare from</span></span>
                  <span className="input-wrap branch-select-wrap">
                    <Icon name="git-branch" size={16} />
                    <select aria-label="Base branch" value={baseRef} disabled={loadingCommits || loading} onChange={(event) => {
                      setBaseRef(event.target.value)
                      setCommitHistory(null)
                      setBaseCommit('')
                      setTargetCommit('')
                    }}>
                      <option value="">Select base branch</option>
                      {branches.branches.map((branch) => (
                        <option key={branch.name} value={branch.name}>
                          {branch.name}{branch.name === branches.defaultBranch ? ' · default' : ''}
                        </option>
                      ))}
                    </select>
                  </span>
                </label>
                <span className="compare-arrow"><Icon name="arrow-right" size={17} /></span>
                <label className="commit-field">
                  <span>Target branch <span className="label-hint">· compare to</span></span>
                  <span className="input-wrap branch-select-wrap">
                    <Icon name="git-branch" size={16} />
                    <select aria-label="Target branch" value={targetRef} disabled={loadingCommits || loading} onChange={(event) => {
                      setTargetRef(event.target.value)
                      setCommitHistory(null)
                      setBaseCommit('')
                      setTargetCommit('')
                    }}>
                      <option value="">Select target branch</option>
                      {branches.branches.map((branch) => (
                        <option key={branch.name} value={branch.name}>
                          {branch.name}{branch.name === branches.defaultBranch ? ' · default' : ''}
                        </option>
                      ))}
                    </select>
                  </span>
                </label>
                {!sameBranchSelected ? (
                  <button type="submit" className="button button-primary analyze-button" disabled={loading || loadingBranches}>
                    {loading ? <><span className="button-spinner" /> Analyzing…</> : <>Analyze changes <Icon name="arrow-right" size={16} /></>}
                  </button>
                ) : !commitHistory && (
                  <button type="button" className="button button-primary analyze-button" onClick={() => loadBranchHistory(repositoryUrl, baseRef)} disabled={loading || loadingCommits}>
                    {loadingCommits ? <><span className="button-spinner" /> Loading history…</> : <>Load commit history <Icon name="arrow-right" size={16} /></>}
                  </button>
                )}
              </div>
              {sameBranchSelected && commitHistory && (
                <div className="local-commit-selection">
                  <div className="local-commit-selection-heading">
                    <span className="analysis-heading-icon"><Icon name="git-commit" size={18} /></span>
                    <div>
                      <h3>Compare commits on {baseRef}</h3>
                      <p>Choose a base and target commit from this branch’s local history.</p>
                    </div>
                    <span className="local-commit-tag">LOCAL HISTORY</span>
                  </div>
                  <div className="commit-range-fields">
                    <label className="commit-field">
                      <span>Base commit <span className="label-hint">· compare from</span></span>
                      <span className="input-wrap branch-select-wrap">
                        <Icon name="git-commit" size={16} />
                        <select aria-label="Base commit" value={baseCommit} disabled={loading} onChange={(event) => setBaseCommit(event.target.value)}>
                          <option value="">Select base commit</option>
                          {commitHistory.map((commit) => (
                            <option key={commit.sha} value={commit.sha}>{shortCommit(commit.sha)} · {commit.subject}</option>
                          ))}
                        </select>
                      </span>
                    </label>
                    <span className="compare-arrow"><Icon name="arrow-right" size={17} /></span>
                    <label className="commit-field">
                      <span>Target commit <span className="label-hint">· compare to</span></span>
                      <span className="input-wrap branch-select-wrap">
                        <Icon name="git-commit" size={16} />
                        <select aria-label="Target commit" value={targetCommit} disabled={loading} onChange={(event) => setTargetCommit(event.target.value)}>
                          <option value="">Select target commit</option>
                          {commitHistory.map((commit) => (
                            <option key={commit.sha} value={commit.sha}>{shortCommit(commit.sha)} · {commit.subject}</option>
                          ))}
                        </select>
                      </span>
                    </label>
                    <button type="submit" className="button button-primary analyze-button" disabled={loading || !baseCommit || !targetCommit || baseCommit === targetCommit}>
                      {loading ? <><span className="button-spinner" /> Analyzing…</> : <>Analyze commits <Icon name="arrow-right" size={16} /></>}
                    </button>
                  </div>
                  <p className="local-commit-hint"><Icon name="info" size={15} /> Commit history is read directly from the configured local Git repository, including unpushed commits.</p>
                </div>
              )}
             
            </>
          )}
        </form>
        <div className="analysis-form-footer">
          <span><Icon name="info" size={14} /> {branches ? `${branches.branches.length} local branches loaded${branches.defaultBranch ? ` · default: ${branches.defaultBranch}` : ''}${sameBranchSelected && commitHistory ? ` · ${commitHistory.length} local commits` : ''}.` : 'Enter the remote URL matching the origin of the API-configured local repository.'}</span>
          <span className="footer-actions">
            {result && <button type="button" className="link-button" onClick={() => setFormOpen(false)}>Cancel</button>}
          </span>
        </div>

        {error && <div className="error-banner" role="alert"><Icon name="warning" size={17} /><span>{error}</span><button className="error-dismiss" onClick={() => setError('')} aria-label="Dismiss error"><Icon name="x" size={16} /></button></div>}

      </section>

      
      )}

      {!result ? (
        <section className="empty-state" aria-live="polite">
          <div className="empty-illustration">
            <span className="empty-orbit empty-orbit-left" />
            <span className="empty-orbit empty-orbit-right" />
            <span className="empty-icon"><Icon name="git-branch" size={26} /></span>
            <span className="empty-mini empty-mini-one"><Icon name="file" size={14} /></span>
            <span className="empty-mini empty-mini-two"><Icon name="shield" size={14} /></span>
          </div>
          <h2>{loading ? 'Following the change trail…' : 'Your next release, made clearer.'}</h2>
          <p>{loading ? 'The analysis engine is comparing changes, dependencies and test impact.' : 'Load the configured local repository and compare branches or commits, including changes that have not been pushed yet.'}</p>
          <div className="empty-feature-row">
            <span><Icon name="files" size={15} /> Changed files</span>
            <span><Icon name="layers" size={15} /> Dependency impact</span>
            <span><Icon name="shield" size={15} /> Risk factors</span>
          </div>
        </section>
      ) : (
        <AnalysisResults
          result={result}
          fileFilter={fileFilter}
          visibleFiles={visibleFiles}
          onFileFilter={setFileFilter}
        />
      )}
      <p className="dashboard-disclaimer"><Icon name="info" size={14} /> Risk estimates are based on the analysis evidence; review the findings before release. Tests are identified, not executed.</p>
    </div>
  )
}

interface ResultsProps {
  result: AnalysisResult
  fileFilter: 'all' | ChangeStatus
  visibleFiles: ChangeFile[]
  onFileFilter: (filter: 'all' | ChangeStatus) => void
}

function AnalysisResults({ result, fileFilter, visibleFiles, onFileFilter }: ResultsProps) {
  const riskClass = result.risk.category.toLowerCase()
  const existingTests = result.evidenceReport.affectedTests.existingInTarget
  const filters: Array<'all' | ChangeStatus> = ['all', 'added', 'modified', 'deleted', 'renamed']
  const scoring = [...result.risk.factors].filter((f) => f.points !== 0).sort((a, b) => b.points - a.points)
  const quiet = result.risk.factors.filter((f) => f.points === 0)
  const [animatedScore, setAnimatedScore] = useState(0)
  const [scoreProgress, setScoreProgress] = useState(0)

  useEffect(() => {
    const targetScore = Math.max(0, Math.min(100, result.risk.score))
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const frameId = requestAnimationFrame(() => {
        setAnimatedScore(targetScore)
        setScoreProgress(targetScore)
      })
      return () => cancelAnimationFrame(frameId)
    }

    let startTime = 0
    let frameId = 0
    const duration = 950
    const animate = (timestamp: number) => {
      if (startTime === 0) startTime = timestamp
      const progress = Math.min((timestamp - startTime) / duration, 1)
      const easedProgress = 1 - (1 - progress) ** 3
      const currentScore = targetScore * easedProgress
      setAnimatedScore(Math.round(currentScore))
      setScoreProgress(currentScore)
      if (progress < 1) frameId = requestAnimationFrame(animate)
    }

    frameId = requestAnimationFrame(() => {
      setAnimatedScore(0)
      setScoreProgress(0)
      frameId = requestAnimationFrame(animate)
    })
    return () => cancelAnimationFrame(frameId)
  }, [result])

  return (
    <div className="results-stack" aria-live="polite">
      <section className={`risk-summary risk-summary-${riskClass}`}>
        <div className="risk-score-wrap">
          <div
            className={`risk-score-ring risk-score-ring-${riskClass}`}
            role="progressbar"
            aria-label="Release risk score"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={animatedScore}
            style={{ background: `conic-gradient(var(--risk-ring) ${scoreProgress * 3.6}deg, #e8ece8 0deg)` }}
          >
            <div className="risk-score-center"><strong>{animatedScore}</strong><span>of 100</span></div>
          </div>
          <div className="risk-score-copy">
            <span className="risk-kicker">RELEASE RISK</span>
            <h2>{result.risk.category} risk</h2>
             <p className="risk-summary-text"><HighlightedSummary message={result.explanation.summary.message} riskClass={riskClass} /></p>
          </div>
        </div>
        <div className="risk-metrics">
          <Metric icon="files" value={result.diff.totalChangedFiles} label="Changed files" tone="violet" />
          <Metric icon="layers" value={result.affectedFiles.length} label="Potentially affected" tone="amber" />
          <Metric icon="check" value={existingTests.length} label="Tests identified" tone="green" />
          <Metric icon="warning" value={result.newlyUnresolvedImports.length} label="Unresolved imports" tone={result.newlyUnresolvedImports.length ? 'red' : 'green'} />
        </div>
      </section>

      <div className="results-columns">
        <div className="results-col">
          <section className="result-card changed-card">
            <div className="card-heading">
              <div><h2>Changed files</h2><p>{result.diff.totalChangedFiles} file{result.diff.totalChangedFiles === 1 ? '' : 's'} in this comparison</p></div>
              <span className="small-count">{result.diff.totalChangedFiles}</span>
            </div>
            <div className="file-filters" aria-label="Filter changed files">
              {filters.map((filter) => {
                const count = filter === 'all' ? changedTotal(result) : countStatus(result.diff.files, filter)
                return (
                  <button
                    type="button"
                    key={filter}
                    className={`filter-chip ${fileFilter === filter ? 'filter-chip-active' : ''}`}
                    onClick={() => onFileFilter(filter)}
                    aria-pressed={fileFilter === filter}
                  >
                    {filter === 'all' ? 'All' : statusLabels[filter]} <span>{count}</span>
                  </button>
                )
              })}
            </div>
            <div className="file-list">
              {visibleFiles.length === 0 ? (
                <p className="list-empty">No {fileFilter === 'all' ? '' : `${statusLabels[fileFilter].toLowerCase()} `}files in this view.</p>
              ) : visibleFiles.map((file, index) => (
                <div className="changed-file-row" key={`${file.path}-${index}`}>
                  <span className={`file-status file-status-${file.status}`}>{file.status === 'added' ? '+' : file.status === 'deleted' ? '−' : file.status === 'renamed' ? '↗' : '•'}</span>
                  <span className="changed-file-path" title={file.path}>
                    <strong>{file.path}</strong>
                    {file.previousPath && <small>from {file.previousPath}</small>}
                  </span>
                  <span className={`status-tag status-tag-${file.status}`}>{statusLabels[file.status]}</span>
                </div>
              ))}
            </div>
          </section>
          <section className="result-card impact-card">
            <div className="card-heading">
              <div><h2>Impact &amp; tests</h2><p>Potential downstream effects from changed code</p></div>
              <span className="impact-heading-icon"><Icon name="layers" size={17} /></span>
            </div>
            <div className="impact-section">
              <h3><span className="section-marker marker-amber" /> Potentially affected files <span className="inline-count">{result.affectedFileEvidence.length}</span></h3>
              {result.affectedFileEvidence.length > 0 ? (
                <div className="impact-list">
                  {result.affectedFileEvidence.map((item) => (
                    <details className="impact-file" key={item.path}>
                      <summary><Icon name="file" size={15} /><span>{item.path}</span><Icon name="chevron-down" size={15} /></summary>
                      <div className="dependency-paths">
                        {item.dependencyPaths.map((dependency, index) => (
                          <p key={`${dependency.changedFile}-${index}`}><span>Changed</span> {dependency.changedFile}<br /><span>Path</span> {dependency.path.join('  →  ')}</p>
                        ))}
                      </div>
                    </details>
                  ))}
                </div>
              ) : <p className="no-findings">No indirectly affected files were identified.</p>}
            </div>
            <div className="impact-section">
              <h3><span className="section-marker marker-green" /> Affected tests <span className="inline-count">{result.affectedTests.length}</span></h3>
              {result.affectedTests.length > 0 ? (
                <div className="test-list">
                  {result.affectedTests.map((test) => (
                    <div className="test-row" key={test}><Icon name="check" size={14} /><span>{test}</span><small>{existingTests.includes(test) ? 'In target' : 'Not in target'}</small></div>
                  ))}
                </div>
              ) : <p className="no-findings">No potentially affected tests were identified.</p>}
            </div>
            {result.newlyUnresolvedImports.length > 0 && (
              <div className="unresolved-box">
                <h3><Icon name="warning" size={15} /> New unresolved imports <span>{result.newlyUnresolvedImports.length}</span></h3>
                {result.newlyUnresolvedImports.map((item) => <p key={`${item.importer}-${item.specifier}`}><code>{item.importer}</code><span>imports</span><code>{item.specifier}</code></p>)}
              </div>
            )}
          </section>
        </div>
        <div className="results-col">
          <section className="result-card risk-factors-card">
            <div className="card-heading">
              <div><h2>What shapes this score</h2><p>Deterministic factors from your analysis</p></div>
              <span className="factor-heading-icon"><Icon name="activity" size={17} /></span>
            </div>
            {result.risk.factors.length > 0 ? (
              <>
                {scoring.some((f) => f.points > 0) && (
                  <div className="score-bar" role="img" aria-label={`Points by factor: ${scoring.filter((f) => f.points > 0).map((f) => `${f.name} ${f.points}`).join(', ')}`}>
                    {scoring.filter((f) => f.points > 0).map((factor, index) => <span key={factor.name} className={`seg seg-${index % 4}`} style={{ flexGrow: factor.points }} title={`${factor.name}: ${factor.points} pts`} />)}
                  </div>
                )}
                <div className="factor-list">
                  {scoring.map((factor, index) => (
                    <div className={`factor-row factor-seg-${index % 4}`} key={factor.name}>
                      <span className="factor-point">{factor.points}<small> pts</small></span>
                      <div><strong>{factor.name}</strong><p>{factor.explanation}</p></div>
                    </div>
                  ))}
                </div>
                {quiet.length > 0 && <p className="factor-quiet"><Icon name="check" size={14} /> No impact: {quiet.map((f) => f.name).join(' · ')}</p>}
              </>
            ) : <p className="no-findings">No risk factors were recorded for this comparison.</p>}
            <div className="deterministic-note"><Icon name="shield" size={15} /><span>AI does not set or change the risk score.</span></div>
          </section>
          <section className="result-card insight-card">
            <div className="card-heading">
              <div><h2>Release guidance</h2><p>Explanations grounded in analysis evidence</p></div>
              <span className="insight-heading-icon"><Icon name="sparkles" size={17} /></span>
            </div>
            <div className={`provider-status ${result.aiInsights.status === 'available' ? 'provider-available' : 'provider-fallback'}`}>
              <span className="provider-dot" />
              {result.aiInsights.status === 'available'
                ? `AI insights · ${result.aiInsights.source}`
                : 'AI unavailable · deterministic analysis'}
            </div>
            {result.aiInsights.status === 'available' && result.aiInsights.items.length > 0 && (
              <div className="guidance-group ai-guidance">
                <h3><Icon name="sparkles" size={15} /> AI insights</h3>
                {result.aiInsights.items.map((item, index) => <GuidanceItem key={`ai-${index}`} item={item} />)}
              </div>
            )}
            {result.explanation.recommendation.length > 0 && (
              <div className="guidance-group">
                <h3><Icon name="arrow-right" size={15} /> Recommendations</h3>
                {result.explanation.recommendation.map((item, index) => <GuidanceItem key={`recommendation-${index}`} item={item} />)}
              </div>
            )}
            {result.explanation.risk.length > 0 && (
              <details className="guidance-group guidance-risk guidance-collapsible">
                <summary><Icon name="shield" size={15} /> Risk evidence <span className="inline-count">{result.explanation.risk.length}</span><Icon name="chevron-down" size={15} /></summary>
                {result.explanation.risk.map((item, index) => <GuidanceItem key={`risk-${index}`} item={item} />)}
              </details>
            )}
            {result.explanation.recommendation.length === 0 && result.explanation.risk.length === 0 && (
              <p className="no-findings">No additional guidance was generated for this result.</p>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}

const summaryPattern = /(\b(?=[a-fA-F0-9]*\d)[a-fA-F0-9]{7,40}\b|\d+\s+(?:potentially affected\s+|changed\s+)?file\(s\)|\b(?:Low|Moderate|High|Critical)\b|\d+\/100)/g

function HighlightedSummary({ message, riskClass }: { message: string; riskClass: string }) {
  return (
    <>
      {message.split(summaryPattern).map((part, index) => {
        if (index % 2 === 0) return part
        if (/^[a-fA-F0-9]{7,40}$/.test(part)) return <code className="sha-chip" key={index} title={part}>{part.slice(0, 7)}</code>
        if (/^(Low|Moderate|High|Critical)$/.test(part)) return <strong className={`risk-word risk-word-${riskClass}`} key={index}>{part}</strong>
        return <strong key={index}>{part}</strong>
      })}
    </>
  )
}

function changedTotal(result: AnalysisResult) {
  return result.diff.totalChangedFiles
}

interface MetricProps {
  icon: 'files' | 'layers' | 'check' | 'warning'
  value: number
  label: string
  tone: 'violet' | 'amber' | 'green' | 'red'
}

function Metric({ icon, value, label, tone }: MetricProps) {
  return <div className="risk-metric"><span className={`metric-icon metric-icon-${tone}`}><Icon name={icon} size={16} /></span><span><strong>{value}</strong><small>{label}</small></span></div>
}

function GuidanceItem({ item }: { item: AnalysisResult['explanation']['summary'] }) {
  return (
    <div className="guidance-item">
      <p>{item.message}</p>
      {item.evidence.length > 0 && <div className="evidence-tags">{item.evidence.slice(0, 3).map((evidence, index) => <span key={`${evidence.reference}-${index}`} title={evidence.type}>{evidence.reference}</span>)}{item.evidence.length > 3 && <span>+{item.evidence.length - 3} more</span>}</div>}
    </div>
  )
}