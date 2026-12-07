import { Icon } from './Icon'

interface SidebarProps {
  activePage: 'home' | 'dashboard'
  onNavigate: (page: 'home' | 'dashboard') => void
  onSignOut: () => void
}

export function Sidebar({ activePage, onNavigate, onSignOut }: SidebarProps) {
  return (
    <aside className="sidebar">
      <a className="brand-lockup sidebar-brand" href="#dashboard" onClick={(event) => {
        event.preventDefault()
        onNavigate('dashboard')
      }}>
        <span className="brand-mark"><Icon name="activity" size={20} /></span>
        <span>Release<span className="brand-light">Lens</span></span>
      </a>
      <div className="sidebar-label">WORKSPACE</div>
      <nav className="sidebar-nav" aria-label="Workspace navigation">
        <button
          className={`nav-item ${activePage === 'dashboard' ? 'nav-item-active' : ''}`}
          onClick={() => onNavigate('dashboard')}
        >
          <Icon name="layers" size={18} /> Dashboard
        </button>
        <button
          className={`nav-item ${activePage === 'home' ? 'nav-item-active' : ''}`}
          onClick={() => onNavigate('home')}
        >
          <Icon name="home" size={18} /> Home
        </button>
      </nav>
      <div className="sidebar-connection">
        <span className="connection-icon"><Icon name="terminal" size={17} /></span>
        <div><strong>Analysis API</strong><span>Configured on server</span></div>
        <span className="connection-dot" title="Connection checked when analysis runs" />
      </div>
      <div className="sidebar-bottom">
        <div className="sidebar-user">
          <span className="avatar">D</span>
          <span className="sidebar-user-copy"><strong>Demo user</strong><small>Demo session</small></span>
          <button className="icon-button" onClick={onSignOut} aria-label="Sign out">
            <Icon name="log-out" size={17} />
          </button>
        </div>
        <p className="sidebar-caption">Demo workspace. Analyses are not saved.</p>
      </div>
    </aside>
  )
}