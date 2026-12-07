import { useState } from 'react'
import { Dashboard } from './components/Dashboard'
import { HomePage } from './components/HomePage'
import { Icon } from './components/Icon'
import { Sidebar } from './components/Sidebar'
import './App.css'
import './polish.css'

function App() {
  const [signedIn, setSignedIn] = useState(false)
  const [activePage, setActivePage] = useState<'home' | 'dashboard'>('home')

  function enterDemo() {
    setSignedIn(true)
    setActivePage('dashboard')
  }

  function signOut() {
    setSignedIn(false)
    setActivePage('home')
  }

  if (!signedIn) {
    return <HomePage onContinue={enterDemo} />
  }

  return (
    <div className="app-shell">
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        onSignOut={signOut}
      />
      <main className="workspace">
        <header className="workspace-topbar">
          <div className="breadcrumb">
            <span>Workspace</span>
            <span className="breadcrumb-divider">/</span>
            <strong>{activePage === 'dashboard' ? 'Dashboard' : 'Home'}</strong>
          </div>
          <div className="topbar-right">
            <span className="demo-badge"><span /> Demo workspace</span>
            <button className="avatar-button" onClick={signOut} aria-label="Sign out">
              <span className="avatar">D</span>
              <span className="avatar-name">Demo user</span>
              <Icon name="chevron-down" size={15} />
            </button>
          </div>
        </header>
        {activePage === 'dashboard' ? (
          <Dashboard />
        ) : (
          <HomePage
            embedded
            onContinue={() => setActivePage('dashboard')}
          />
        )}
      </main>
    </div>
  )
}

export default App
