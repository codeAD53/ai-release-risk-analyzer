import { Icon } from './Icon'

interface HomePageProps {
  onContinue: () => void
  embedded?: boolean
}

const highlights = [
  { icon: 'git-branch' as const, label: 'Compare commits', detail: 'See exactly what changed' },
  { icon: 'layers' as const, label: 'Trace impact', detail: 'Follow dependency paths' },
  { icon: 'shield' as const, label: 'Understand risk', detail: 'Evidence, not guesswork' },
]

export function HomePage({ onContinue, embedded = false }: HomePageProps) {
  return (
    <div className={embedded ? 'home-page home-page-embedded' : 'home-page'}>
      {!embedded && (
        <header className="marketing-header">
          <a className="brand-lockup" href="#top" aria-label="ReleaseLens home">
            <span className="brand-mark"><Icon name="activity" size={21} /></span>
            <span>Release<span className="brand-light">Lens</span></span>
          </a>
          <nav className="marketing-nav" aria-label="Main navigation">
            <a href="#how-it-works">How it works</a>
            <a href="#principles">Why ReleaseLens</a>
          </nav>
          <button className="button button-quiet" onClick={onContinue}>
            Sign in <Icon name="arrow-right" size={16} />
          </button>
        </header>
      )}

      <section className="home-hero" id="top">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-dot" /> RELEASE CONFIDENCE, BUILT ON EVIDENCE</div>
          <h1>Know what your code changes <span>before you ship.</span></h1>
          <p className="hero-description">Understand the ripple effects of every release. 
            Compare two Git commits to see exactly what changed. Trace affected code
            and tests, then review a release-risk score backed by clear evidence.
          </p>
          <div className="hero-actions">
            <button className="button button-primary button-large" onClick={onContinue}>
              Open the demo workspace <Icon name="arrow-right" size={17} />
            </button>
            <span className="hero-note">No account needed · Demo session</span>
          </div>
          <div className="hero-proof">
            <span><Icon name="check" size={15} /> Deterministic risk scoring</span>
            <span><Icon name="check" size={15} /> Evidence-linked insights</span>
          </div>
        </div>

        <div className="hero-visual" aria-label="Illustration of a release risk report">
          <div className="visual-orbit orbit-one" />
          <div className="visual-orbit orbit-two" />
          <div className="preview-card">
            <div className="preview-topline">
              <span className="preview-label"><Icon name="git-branch" size={15} /> SAMPLE ANALYSIS</span>
              <span className="preview-date">EXAMPLE</span>
            </div>
            <div className="preview-repo">
              <span className="repo-avatar"><Icon name="code" size={17} /></span>
              <div><strong>release / v2.4.0</strong><small>Commit comparison</small></div>
              <span className="preview-status"><span /> Ready</span>
            </div>
            <div className="preview-risk">
              <div className="risk-ring" aria-hidden="true">
                <div><strong>28</strong><small>/ 100</small></div>
              </div>
              <div className="risk-copy">
                <span className="preview-label">RELEASE RISK</span>
                <strong>Moderate</strong>
                <small>Review recommended before release</small>
              </div>
            </div>
            <div className="preview-stats">
              <div><span className="stat-icon stat-violet"><Icon name="files" size={15} /></span><strong>8</strong><small>Changed</small></div>
              <div><span className="stat-icon stat-amber"><Icon name="layers" size={15} /></span><strong>3</strong><small>Impacted</small></div>
              <div><span className="stat-icon stat-green"><Icon name="check" size={15} /></span><strong>5</strong><small>Tests found</small></div>
            </div>
            <div className="preview-file">
              <span className="file-indicator modified">M</span>
              <span>src/services/checkout.ts</span>
              <span className="file-lines">+24&nbsp; −8</span>
            </div>
            <div className="preview-file">
              <span className="file-indicator added">A</span>
              <span>src/utils/pricing.ts</span>
              <span className="file-lines">+12&nbsp; −0</span>
            </div>
            <div className="preview-insight">
              <span className="insight-spark"><Icon name="sparkles" size={15} /></span>
              <span><strong>Impact traced</strong><small>Checkout flow depends on pricing changes</small></span>
            </div>
          </div>
          <div className="floating-check"><Icon name="check" size={17} /></div>
        </div>
      </section>

      <section className="feature-strip" id="how-it-works">
        {highlights.map((item, index) => (
          <article className="feature-item" key={item.label}>
            <span className={`feature-icon feature-icon-${index}`}><Icon name={item.icon} size={19} /></span>
            <div><h2>{item.label}</h2><p>{item.detail}</p></div>
            {index < highlights.length - 1 && <span className="feature-separator" />}
          </article>
        ))}
      </section>

      <section className="principle-row" id="principles">
        <div><span className="principle-kicker">BUILT FOR BETTER RELEASES</span><h2>Clarity for the changes you can’t see.</h2></div>
        <p>ReleaseLens connects code changes to their downstream impact, highlights affected tests, and explains each risk factor. AI insights add context; your risk score stays grounded in deterministic evidence.</p>
      </section>

      {!embedded && (
        <footer className="marketing-footer">
          <a className="brand-lockup brand-footer" href="#top">
            <span className="brand-mark"><Icon name="activity" size={18} /></span>
            <span>Release<span className="brand-light">Lens</span></span>
          </a>
          <span>Evidence-led release decisions.</span>
          <span className="demo-footnote">Prototype · Demo access only</span>
        </footer>
      )}
      {embedded && (
        <div className="embedded-home-action">
          <button className="button button-primary" onClick={onContinue}>
            Go to dashboard <Icon name="arrow-right" size={16} />
          </button>
        </div>
      )}
    </div>
  )
}