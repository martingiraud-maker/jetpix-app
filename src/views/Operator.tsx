import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { currentReg, lastSealed, setDb, uid, useDb } from '../lib/store/db'
import { ageText, freshness } from '../lib/freshness'
import { FreshBadge } from '../components/Fresh'
import { Clock, Link as LinkIc, Spark } from '../components/Icons'
import type { Mission } from '../lib/types'
import { appUrl } from '../lib/seal'

const PRICE = { charter: 49, vente: 99, enhanced: 0 } as const

export function Operator() {
  const db = useDb((s) => s)
  const orgs = useMemo(() => Array.from(new Set(db.aircraft.map((a) => a.operator))), [db.aircraft])
  const [org, setOrg] = useState<string>(db.profile.org && orgs.includes(db.profile.org) ? db.profile.org : orgs[0] ?? '')
  const [broker, setBroker] = useState(false)
  const fleet = db.aircraft.filter((a) => broker || a.operator === org).map((a) => {
    const last = lastSealed(db, a.serial)
    return { a, last, fr: freshness(last?.endedAt) }
  }).sort((x, y) => x.fr.score - y.fr.score)
  const alerts = fleet.filter((r) => r.fr.level !== 'fresh')
  const serials = new Set(fleet.map((r) => r.a.serial))
  const missions = db.missions.filter((m) => serials.has(m.serial) && m.status === 'planned').sort((a, b) => a.slot - b.slot)
  const monthly = fleet.reduce((n, r) => n + (r.a.plan ? PRICE[r.a.plan] : 0), 0)
  const avg = fleet.length ? Math.round(fleet.reduce((n, r) => n + r.fr.score, 0) / fleet.length) : 0

  const [form, setForm] = useState<{ serial: string; station: string; date: string; kind: Mission['kind'] }>({ serial: '', station: 'LPPT', date: '', kind: 'standard' })
  const [toast, setToast] = useState('')
  const flash = (t: string) => { setToast(t); setTimeout(() => setToast(''), 2600) }
  const order = (e: React.FormEvent) => {
    e.preventDefault()
    const ac = db.aircraft.find((a) => a.serial === form.serial)
    if (!ac || !form.date) return
    const m: Mission = { id: uid('MIS'), serial: ac.serial, reg: currentReg(ac), station: form.station, slot: new Date(form.date).getTime(), orderedBy: broker ? 'Broker (démo)' : org, kind: form.kind, status: 'planned' }
    setDb((s) => ({ ...s, missions: [...s.missions, m] }), ['missions'])
    flash(`Prise commandée : ${m.reg} à ${m.station}. La station la voit dans ses missions.`)
    setForm((f) => ({ ...f, serial: '', date: '' }))
  }
  const share = async (serial: string) => {
    const url = appUrl(`registre/${serial}`)
    try { await navigator.clipboard.writeText(url); flash('Lien du dossier copié, prêt à envoyer à l’acheteur.') } catch { flash(url) }
  }
  const prefill = (serial: string, base: string) => {
    const st = db.stations.find((s) => s.code === base && s.active) ? base : 'LPPT'
    setForm((f) => ({ ...f, serial, station: st }))
    document.getElementById('order')?.scrollIntoView({ behavior: 'smooth' })
  }

  return (
    <div className="wrap stack" style={{ gap: 24 }}>
      <div className="spread">
        <div className="stack" style={{ gap: 6 }}>
          <h1>{broker ? 'Espace broker' : org}</h1>
          <p className="muted">{broker ? 'Tous les dossiers du registre, pour préparer une vente ou une location.' : 'Votre flotte, sa fraîcheur, les prises à commander.'}</p>
        </div>
        <div className="row">
          <select className="input" style={{ width: 'auto' }} value={broker ? '__broker' : org} onChange={(e) => { if (e.target.value === '__broker') setBroker(true); else { setBroker(false); setOrg(e.target.value); setDb((s) => ({ ...s, profile: { ...s.profile, org: e.target.value } })) } }} aria-label="Espace">
            {orgs.map((o) => <option key={o} value={o}>Exploitant : {o}</option>)}
            <option value="__broker">Broker : tout le registre</option>
          </select>
        </div>
      </div>

      <div className="grid-4">
        <div className="card kpi"><span className="v">{fleet.length}</span><span className="l">appareils suivis</span></div>
        <div className="card kpi"><span className="v">{avg}</span><span className="l">indice de fraîcheur moyen</span></div>
        <div className="card kpi"><span className="v" style={{ color: alerts.length ? 'var(--amber-ink)' : undefined }}>{alerts.length}</span><span className="l">dossiers à renouveler</span></div>
        <div className="card kpi"><span className="v nowrap">{monthly} €</span><span className="l">abonnements par mois (Charter 49 €, Vente 99 €)</span></div>
      </div>

      <div className="card" style={{ padding: 8 }}>
        <table className="table stackable">
          <thead><tr><th>Appareil</th><th>Dernière prise</th><th>Fraîcheur</th><th>Offre</th><th className="r">Actions</th></tr></thead>
          <tbody>
            {fleet.map(({ a, last, fr }) => (
              <tr key={a.serial}>
                <td data-l="Appareil"><Link to={`/registre/${a.serial}`} className="num" style={{ fontSize: 20, textDecoration: 'none', color: 'var(--petrol)' }}>{currentReg(a)}</Link><div className="small muted">{a.model} · n° {a.serial}</div></td>
                <td data-l="Dernière prise">{last ? <>{new Date(last.endedAt).toLocaleDateString('fr-FR')}<div className="small muted">{ageText(fr.ageDays)} · {last.station}</div></> : '—'}</td>
                <td data-l="Fraîcheur"><div className="row" style={{ gap: 8 }}><FreshBadge f={fr} />{fr.level !== 'none' && <span className="small muted">{fr.score}/100</span>}</div></td>
                <td data-l="Offre">{a.plan ? <span className="tag">{a.plan === 'charter' ? 'Charter' : a.plan === 'vente' ? 'Vente' : 'Enhanced'}</span> : <span className="small muted">aucune</span>}</td>
                <td data-l="Actions" className="r"><div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
                  <button className="btn btn-ghost" onClick={() => share(a.serial)} aria-label={`Copier le lien du dossier ${currentReg(a)}`}><LinkIc size={18} /></button>
                  <button className={`btn ${fr.level === 'fresh' ? 'btn-ghost' : 'btn-primary'}`} onClick={() => prefill(a.serial, a.base)}>Commander</button>
                </div></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <form id="order" className="card stack" onSubmit={order}>
          <h3>Commander une prise</h3>
          <label className="field"><span>Appareil</span>
            <select className="input" required value={form.serial} onChange={(e) => setForm({ ...form, serial: e.target.value })}>
              <option value="">Choisir…</option>
              {fleet.map(({ a }) => <option key={a.serial} value={a.serial}>{currentReg(a)} · {a.model}</option>)}
            </select>
          </label>
          <div className="grid-2" style={{ gap: 12 }}>
            <label className="field"><span>Station</span>
              <select className="input" value={form.station} onChange={(e) => setForm({ ...form, station: e.target.value })}>
                {db.stations.filter((s) => s.active).map((s) => <option key={s.code} value={s.code}>{s.code} · {s.city}</option>)}
              </select>
            </label>
            <label className="field"><span>Créneau</span>
              <input className="input" type="datetime-local" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            </label>
          </div>
          <fieldset className="stack" style={{ border: 0, padding: 0, margin: 0, gap: 8 }}>
            <legend className="label" style={{ marginBottom: 8 }}>Type de prise</legend>
            <label className={`check ${form.kind === 'standard' ? 'on' : ''}`}><input type="radio" name="kind" checked={form.kind === 'standard'} onChange={() => setForm({ ...form, kind: 'standard' })} /><span><b>Standard</b><br /><span className="small muted">Incluse dans l'abonnement (2 prises par an).</span></span></label>
            <label className={`check ${form.kind === 'enhanced' ? 'on' : ''}`}><input type="radio" name="kind" checked={form.kind === 'enhanced'} onChange={() => setForm({ ...form, kind: 'enhanced' })} /><span><b>Enhanced</b><br /><span className="small muted">Photographe pro + 12 mois de Vente inclus, 2 200 €.</span></span></label>
            <label className="check" style={{ opacity: 0.6, cursor: 'not-allowed' }}><input type="radio" name="kind" disabled /><span><b>Preuve avant départ</b> <span className="tag soon">Prochainement</span><br /><span className="small muted">Prise au plus tard la veille du vol, commandée par l'affréteur : la cabine que l'on voit est celle où l'on monte.</span></span></label>
          </fieldset>
          <button className="btn btn-primary btn-lg" type="submit">Commander la prise</button>
        </form>
        <div className="stack">
          <div className="card stack">
            <h3>Prises prévues</h3>
            {missions.length === 0 && <p className="muted small">Aucune prise en attente.</p>}
            {missions.map((m) => (
              <div key={m.id} className="spread" style={{ borderTop: '1px solid var(--line)', paddingTop: 10 }}>
                <div><b className="num" style={{ fontSize: 19 }}>{m.reg}</b> <span className="small muted">à {m.station}</span><div className="small muted row" style={{ gap: 6 }}><Clock size={14} />{new Date(m.slot).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</div></div>
                <span className="tag">{m.kind === 'enhanced' ? 'Enhanced' : 'Standard'}</span>
              </div>
            ))}
          </div>
          <div className="card stack" style={{ background: 'var(--petrol)', color: '#fff', border: 0 }}>
            <h3 className="row" style={{ gap: 8 }}><Spark /> Le dossier suit l'avion</h3>
            <p style={{ color: '#cfe3e1' }}>À la vente, l'historique complet passe au nouveau propriétaire avec le n° de série. Un acheteur voit des cabines datées, pas des photos de brochure.</p>
          </div>
        </div>
      </div>
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  )
}
