import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useDb, lastSealed, currentReg } from '../lib/store/db'
import { freshness } from '../lib/freshness'
import { PanoViewer } from '../components/PanoViewer'
import { useShotUrl } from '../components/useShot'
import { FreshBadge } from '../components/Fresh'
import { NetworkMap } from '../components/NetworkMap'
import { Qr } from '../components/Qr'
import { Arrow, Box, Camera, Plane, Search, Shield } from '../components/Icons'

export function Home() {
  const db = useDb((s) => s)
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const sealed = db.captures.filter((c) => c.status === 'sealed').sort((a, b) => b.endedAt - a.endedAt)
  const latest = sealed[0]
  const latestAc = latest && db.aircraft.find((a) => a.serial === latest.serial)
  const heroFile = latest?.files.find((f) => f.slot === 'club-fwd')
  const heroUrl = useShotUrl(heroFile)
  const fresh = db.aircraft.map((a) => freshness(lastSealed(db, a.serial)?.endedAt))
  const freshCount = fresh.filter((f) => f.level === 'fresh').length
  const active = db.stations.filter((s) => s.active)

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    nav(`/registre?q=${encodeURIComponent(q)}`)
  }

  return (
    <>
      <section className="hero dark">
        <div className="hero-in">
          <div className="stack" style={{ gap: 22 }}>
            <h1>Chaque cabine a un âge. JetPix lui donne une preuve.</h1>
            <p className="lead">La photo de cabine certifiée à date. Prise au pied de l'avion par l'assistant en escale, scellée en 8 minutes, vérifiable par n'importe qui, sans nous.</p>
            <form onSubmit={submit} className="search" role="search">
              <Search />
              <label className="sr-only" htmlFor="home-q">Immatriculation ou numéro de série</label>
              <input id="home-q" className="input" placeholder="Immatriculation ou n° de série, ex. CS-PHX" value={q} onChange={(e) => setQ(e.target.value)} style={{ color: 'var(--ink)' }} />
            </form>
            <div className="row">
              <Link className="btn btn-primary" to="/handler"><Camera /> Ouvrir l'app handler</Link>
              <Link className="btn btn-ghost" to="/verifier"><Shield /> Vérifier un sceau</Link>
            </div>
          </div>
          <div>
            <PanoViewer src={heroUrl} label={latestAc ? `${latestAc.model} ${latest.reg}` : undefined}>
              {latest && latestAc && (
                <>
                  <Link to={`/registre/${latest.serial}`} className="pano-chip" style={{ textDecoration: 'none' }}>{latest.reg} · {latestAc.manufacturer} {latestAc.model}</Link>
                  <span className="pano-chip">Scellé {new Date(latest.endedAt).toLocaleDateString('fr-FR')} · {latest.id}</span>
                </>
              )}
            </PanoViewer>
          </div>
        </div>
      </section>

      <section className="band">
        <div className="band-in grid-4">
          <div className="kpi"><span className="v">{db.aircraft.length}</span><span className="l">appareils au registre</span></div>
          <div className="kpi"><span className="v">{sealed.length}</span><span className="l">prises scellées</span></div>
          <div className="kpi"><span className="v">{freshCount}<span className="muted" style={{ fontSize: '0.55em' }}> / {db.aircraft.length}</span></span><span className="l">dossiers frais (moins de 6 mois)</span></div>
          <div className="kpi"><span className="v">{active.length}</span><span className="l">stations actives, {db.stations.length - active.length} en ouverture</span></div>
        </div>
      </section>

      <section className="band" style={{ paddingTop: 0 }}>
        <div className="band-in grid-4">
          <Space to="/handler" icon={<Camera size={26} />} title="Handler" text="Missions du jour, protocole 4 étapes, chrono 8 min, scellement sur le téléphone." />
          <Space to="/registre" icon={<Plane size={26} />} title="Registre" text="Un numéro de série, toute l'histoire de la cabine. Le dossier survit aux ré-immatriculations." />
          <Space to="/operateur" icon={<Shield size={26} />} title="Opérateur & broker" text="Votre flotte, sa fraîcheur, les prises à commander, le dossier à transmettre à l'acheteur." />
          <Space to="/kit" icon={<Box size={26} />} title="Kit station" text="Caméra 360° expédiée directement par le fournisseur à la station. JetPix n'achète rien." />
        </div>
      </section>

      <section className="band dark">
        <div className="band-in grid-2" style={{ alignItems: 'center' }}>
          <div className="stack">
            <h2>Le tiers neutre est déjà au pied de l'avion.</h2>
            <p className="muted">L'assistant en escale voit chaque appareil passer. Équipé d'une caméra 360° et de l'app JetPix, il devient une station : payé 70 € la prise, sans intérêt dans la vente ni la location. Le réseau grandit terrain par terrain, et chaque dossier ajoute de l'antériorité impossible à rattraper.</p>
            <div className="row">
              {active.map((s) => <span key={s.code} className="tag" style={{ background: 'rgba(31,191,104,.16)', color: '#fff' }}>{s.code} · {s.capturesCount} prise{s.capturesCount > 1 ? 's' : ''}</span>)}
            </div>
          </div>
          <NetworkMap stations={db.stations} />
        </div>
      </section>

      {latest && (
        <section className="band">
          <div className="band-in grid-2" style={{ alignItems: 'center' }}>
            <div className="stack">
              <h2>Le sceau se vérifie sans nous.</h2>
              <p className="muted">Tout ce qu'il faut pour vérifier une prise tient dans ce QR code : les empreintes des 11 fichiers, la signature de l'appareil de la station, le jeton d'horodatage. Scannez-le avec n'importe quel téléphone : la vérification se fait dans le navigateur, même si JetPix disparaît.</p>
              <div className="row">
                <a className="btn btn-dark" href={latest.sealUrl}>Vérifier {latest.id} <Arrow /></a>
                <FreshBadge at={latest.endedAt} />
              </div>
            </div>
            <div className="row" style={{ justifyContent: 'center' }}>
              <div className="card" style={{ padding: 16, width: 260 }}>
                <Qr value={latest.sealUrl!} size={228} />
                <p className="small muted" style={{ marginTop: 10 }}>{latest.reg} · {latestAc && currentReg(latestAc) !== latest.reg ? `aujourd'hui ${currentReg(latestAc)} · ` : ''}n° {latest.serial}</p>
              </div>
            </div>
          </div>
        </section>
      )}
    </>
  )
}

function Space({ to, icon, title, text }: { to: string; icon: React.ReactNode; title: string; text: string }) {
  return (
    <Link to={to} className="card card-link stack" style={{ gap: 10 }}>
      <span style={{ color: 'var(--petrol-3)' }}>{icon}</span>
      <h3>{title}</h3>
      <p className="muted small">{text}</p>
    </Link>
  )
}
