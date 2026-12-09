import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { currentReg, setDb, useDb } from '../lib/store/db'
import { getDeviceIdentity } from '../lib/crypto'
import { Camera, Clock, Lock, Pin } from '../components/Icons'

export function HandlerHome() {
  const db = useDb((s) => s)
  const station = db.stations.find((s) => s.code === db.profile.station) ?? db.stations[0]
  const [fp, setFp] = useState('…')
  useEffect(() => { getDeviceIdentity().then((d) => setFp(d.fingerprint)).catch(() => setFp('indisponible')) }, [])
  const missions = db.missions.filter((m) => m.station === station?.code && m.status === 'planned').sort((a, b) => a.slot - b.slot)
  const mine = db.captures.filter((c) => c.station === station?.code)
  const sealed = mine.filter((c) => c.status === 'sealed')
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0)
  const thisMonth = sealed.filter((c) => c.endedAt >= monthStart.getTime())
  const activeStations = db.stations.filter((s) => s.active)

  return (
    <div className="wrap stack" style={{ gap: 24 }}>
      <div className="spread">
        <div className="stack" style={{ gap: 6 }}>
          <h1>Station {station?.code}</h1>
          <p className="muted">{station?.name} · {station?.handler}</p>
        </div>
        <label className="field" style={{ minWidth: 240 }}>
          <span>Station (démo)</span>
          <select className="input" value={station?.code} onChange={(e) => setDb((s) => ({ ...s, profile: { ...s.profile, station: e.target.value } }))}>
            {activeStations.map((s) => <option key={s.code} value={s.code}>{s.code} · {s.city}</option>)}
          </select>
        </label>
      </div>

      <div className="grid-4">
        <div className="card kpi"><span className="v">{missions.length}</span><span className="l">missions prévues</span></div>
        <div className="card kpi"><span className="v">{thisMonth.length}</span><span className="l">prises scellées ce mois</span></div>
        <div className="card kpi"><span className="v nowrap">{(thisMonth.length * 70).toLocaleString('fr-FR')} €</span><span className="l">à percevoir ce mois (70 € la prise)</span></div>
        <div className="card kpi"><span className="v">{sealed.length}</span><span className="l">prises depuis l'ouverture</span></div>
      </div>

      <div className="grid-2" style={{ gridTemplateColumns: 'minmax(0, 1.5fr) minmax(0, 1fr)', alignItems: 'start' }}>
        <div className="card stack">
          <div className="spread"><h3>Missions</h3><Link className="btn btn-ghost" to="/handler/prise/libre">Prise hors mission</Link></div>
          {missions.length === 0 && <div className="empty">Aucune mission prévue à {station?.code}. Les opérateurs commandent les prises depuis leur espace.</div>}
          {missions.map((m) => {
            const ac = db.aircraft.find((a) => a.serial === m.serial)
            return (
              <div key={m.id} className="spread" style={{ padding: '14px 0', borderTop: '1px solid var(--line)' }}>
                <div className="stack" style={{ gap: 2 }}>
                  <span className="num" style={{ fontSize: 24 }}>{ac ? currentReg(ac) : m.reg}</span>
                  <span className="small muted">{ac?.manufacturer} {ac?.model} · n° {m.serial}</span>
                  <span className="small row" style={{ gap: 6 }}><Clock size={15} /> {new Date(m.slot).toLocaleString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · {m.orderedBy}{m.kind === 'pre-departure' && <span className="tag soon">Avant départ</span>}</span>
                </div>
                <Link className="btn btn-primary" to={`/handler/prise/${m.id}`}><Camera /> Démarrer</Link>
              </div>
            )
          })}
        </div>
        <div className="stack">
          <div className="card stack" style={{ gap: 10 }}>
            <h3>Équipement enrôlé</h3>
            <div className="row" style={{ gap: 8 }}><Lock size={18} /><span>Téléphone : clé <span className="mono">{fp}</span></span></div>
            <div className="row" style={{ gap: 8 }}><Camera size={18} /><span>Caméra 360° : {station?.cameras.length ? station.cameras.map((c) => <span key={c} className="mono">{c} </span>) : 'aucune'}</span></div>
            <div className="row" style={{ gap: 8 }}><Pin size={18} /><span>Géorepère : {station?.radiusKm} km autour de {station?.code}</span></div>
            <p className="small muted">La clé du téléphone signe chaque manifeste. Elle ne quitte jamais l'appareil.</p>
            {!station?.cameras.length && <Link className="btn btn-dark" to="/kit">Commander le kit station</Link>}
          </div>
          <div className="card stack" style={{ gap: 8 }}>
            <h3>Le protocole</h3>
            <ol className="small" style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 6 }}>
              <li><b>Déclencher</b> : immatriculation, plaque constructeur, position, cabine prête.</li>
              <li><b>Capturer</b> : 6 vues 360° et 4 détails.</li>
              <li><b>Sceller</b> : empreintes, signature, horodatage. Automatique.</li>
              <li><b>Diffuser</b> : le dossier passe au vert. 70 € crédités.</li>
            </ol>
            <p className="small muted">8 minutes entre le premier geste et le sceau. Au-delà, la prise est rejetée.</p>
          </div>
        </div>
      </div>
    </div>
  )
}
