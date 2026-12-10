import { useEffect, useState } from 'react'
import { Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { Logo } from './components/Logo'
import { ensureSeed } from './lib/store/seed'
import { backend, startSync } from './lib/store/sync'
import { activeAuthority } from './lib/tsa'
import { Home } from './views/Home'
import { Registry } from './views/Registry'
import { Dossier } from './views/Dossier'
import { HandlerHome } from './views/HandlerHome'
import { Capture } from './views/Capture'
import { Operator } from './views/Operator'
import { Verify } from './views/Verify'
import { Kit } from './views/Kit'
import { NotFound } from './views/NotFound'

export default function App() {
  const [ready, setReady] = useState(false)
  const loc = useLocation()
  useEffect(() => {
    startSync().catch(() => {}).then(() => ensureSeed()).finally(() => setReady(true))
  }, [])
  useEffect(() => { window.scrollTo(0, 0) }, [loc.pathname])
  const capture = loc.pathname.startsWith('/handler/prise')

  return (
    <>
      <header className="topbar">
        <div className="topbar-in">
          <NavLink to="/app" className="brand" aria-label="JetPix, accueil de l'application"><Logo color="#fff" height={30} /></NavLink>
          {!capture && (
            <nav className="nav" aria-label="Navigation principale">
              <NavLink to="/registre">Registre</NavLink>
              <NavLink to="/handler">Handler</NavLink>
              <NavLink to="/operateur">Opérateur</NavLink>
              <NavLink to="/verifier">Vérifier un sceau</NavLink>
              <NavLink to="/kit">Kit station</NavLink>
            </nav>
          )}
          <span className="env-pill" title={activeAuthority.label}>{backend === 'supabase' ? 'Supabase' : 'Démo locale'} · {activeAuthority.qualified ? 'eIDAS' : 'horodatage démo'}</span>
        </div>
      </header>
      <main>
        {!ready ? (
          <div className="wrap"><div className="empty pulse">Préparation du registre et scellement de l'historique de démonstration…</div></div>
        ) : (
          <Routes>
            <Route path="/" element={<Navigate to="/app" replace />} />
            <Route path="/app" element={<Home />} />
            <Route path="/registre" element={<Registry />} />
            <Route path="/registre/:serial" element={<Dossier />} />
            <Route path="/handler" element={<HandlerHome />} />
            <Route path="/handler/prise/:missionId" element={<Capture />} />
            <Route path="/operateur" element={<Operator />} />
            <Route path="/verifier" element={<Verify />} />
            <Route path="/v" element={<Verify />} />
            <Route path="/kit" element={<Kit />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        )}
      </main>
      {!capture && (
        <footer className="footer">
          <div className="footer-in">
            <span><a href={import.meta.env.BASE_URL}>JetPix</a> · le registre des cabines d'avions d'affaires · Lisbonne</span>
            <span>Données de démonstration. Horodatage : {activeAuthority.label}.</span>
          </div>
        </footer>
      )}
    </>
  )
}
