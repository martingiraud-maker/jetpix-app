import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { currentReg, findAircraft, lastSealed, useDb, capturesOf } from '../lib/store/db'
import { freshness, ageText, type FreshnessLevel } from '../lib/freshness'
import { FreshBadge } from '../components/Fresh'
import { Search } from '../components/Icons'

const FILTERS: { k: FreshnessLevel | 'all'; l: string }[] = [
  { k: 'all', l: 'Tous' }, { k: 'fresh', l: 'Fraîches' }, { k: 'aging', l: 'À renouveler' }, { k: 'expired', l: 'Expirées' }, { k: 'none', l: 'Sans prise' },
]

export function Registry() {
  const db = useDb((s) => s)
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const f = (params.get('f') ?? 'all') as FreshnessLevel | 'all'
  const rows = useMemo(() => findAircraft(db, q).map((a) => {
    const last = lastSealed(db, a.serial)
    return { a, last, fr: freshness(last?.endedAt), n: capturesOf(db, a.serial).filter((c) => c.status === 'sealed').length }
  }).filter((r) => f === 'all' || r.fr.level === f).sort((x, y) => (y.last?.endedAt ?? 0) - (x.last?.endedAt ?? 0)), [db, q, f])

  const set = (k: string, v: string) => { const p = new URLSearchParams(params); if (v) p.set(k, v); else p.delete(k); setParams(p, { replace: true }) }

  return (
    <div className="wrap stack" style={{ gap: 24 }}>
      <div className="stack" style={{ gap: 8 }}>
        <h1>Registre des cabines</h1>
        <p className="muted">Cherchez par immatriculation : le dossier est rattaché au numéro de série constructeur et suit l'avion d'un propriétaire à l'autre.</p>
      </div>
      <div className="search">
        <Search />
        <label className="sr-only" htmlFor="reg-q">Rechercher</label>
        <input id="reg-q" className="input" autoFocus placeholder="CS-PHX, 50500612, Falcon…" value={q} onChange={(e) => set('q', e.target.value)} />
      </div>
      <div className="row" role="group" aria-label="Filtrer par fraîcheur">
        {FILTERS.map((x) => (
          <button key={x.k} className={`btn ${f === x.k ? 'btn-dark' : 'btn-ghost'}`} onClick={() => set('f', x.k === 'all' ? '' : x.k)} aria-pressed={f === x.k}>{x.l}</button>
        ))}
      </div>
      <div className="card" style={{ padding: 8 }}>
        {rows.length === 0 ? (
          <div className="empty">Aucun appareil ne correspond. Un appareil entre au registre à sa première prise commandée.</div>
        ) : (
          <table className="table stackable">
            <thead><tr><th>Immatriculation</th><th>Appareil</th><th>N° de série</th><th>Base</th><th>Dernière prise</th><th>Prises</th><th>Fraîcheur</th></tr></thead>
            <tbody>
              {rows.map(({ a, last, fr, n }) => (
                <tr key={a.serial}>
                  <td data-l="Immatriculation"><Link to={`/registre/${a.serial}`} className="num" style={{ fontSize: 20, color: 'var(--petrol)', textDecoration: 'none' }}>{currentReg(a)}</Link>{a.registrations.length > 1 && <div className="small muted">ex-{a.registrations.slice(0, -1).map((r) => r.reg).join(', ')}</div>}</td>
                  <td data-l="Appareil">{a.manufacturer} {a.model}<div className="small muted">{a.year}</div></td>
                  <td data-l="N° de série" className="mono">{a.serial}</td>
                  <td data-l="Base">{a.base}</td>
                  <td data-l="Dernière prise" className="nowrap">{last ? <>{new Date(last.endedAt).toLocaleDateString('fr-FR')}<div className="small muted">{ageText(fr.ageDays)}</div></> : '—'}</td>
                  <td data-l="Prises" className="r">{n}</td>
                  <td data-l="Fraîcheur"><FreshBadge f={fr} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
