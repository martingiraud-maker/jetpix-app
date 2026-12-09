// Kit station en dropshipping : la commande passe par JetPix, le fournisseur expédie directement à la station.
import { useState } from 'react'
import { setDb, uid, useDb } from '../lib/store/db'
import type { KitOrder, KitStatus } from '../lib/types'
import { Box, Camera, Check, Shield, Truck } from '../components/Icons'

const KITS = {
  eco: { name: 'Kit station', price: 700, camera: 'Insta360 X5', items: ['Caméra 360° Insta360 X5', 'Perche-trépied invisible à l’image', 'Éclairage d’appoint cabine', 'Carte mémoire et étui'], use: 'Pour les prises Charter et Vente' },
  pro: { name: 'Kit Enhanced', price: 1300, camera: 'Ricoh Theta Z1', items: ['Caméra 360° Ricoh Theta Z1 (grand capteur)', 'Trépied professionnel', 'Éclairage cabine renforcé', 'Carte mémoire et étui'], use: 'Pour les stations qui réalisent les prises Enhanced' },
} as const

const STEPS: { s: KitStatus; t: string; d: string }[] = [
  { s: 'ordered', t: 'Commandé', d: 'Commande et paiement enregistrés par JetPix.' },
  { s: 'forwarded', t: 'Transmis au fournisseur', d: 'JetPix transmet la commande ; aucun stock chez JetPix.' },
  { s: 'shipped', t: 'Expédié par le fournisseur', d: 'Colis parti de l’entrepôt du fournisseur, directement vers la station.' },
  { s: 'delivered', t: 'Reçu à la station', d: 'Le handler confirme la réception.' },
  { s: 'enrolled', t: 'Caméra enrôlée', d: 'Le n° de série de la caméra est lié à la station : ses fichiers sont acceptés.' },
]

export function Kit() {
  const db = useDb((s) => s)
  const [kit, setKit] = useState<'eco' | 'pro'>('eco')
  const [station, setStation] = useState(db.stations.find((s) => !s.active)?.code ?? db.profile.station)
  const [contact, setContact] = useState('')
  const [address, setAddress] = useState('')
  const [serials, setSerials] = useState<Record<string, string>>({})
  const st = db.stations.find((s) => s.code === station)

  const order = (e: React.FormEvent) => {
    e.preventDefault()
    const now = Date.now()
    const o: KitOrder = { id: uid('KIT'), station, kit, contact, address, createdAt: now, status: 'ordered', history: [{ status: 'ordered', at: now }], total: KITS[kit].price }
    setDb((s) => ({ ...s, kitOrders: [o, ...s.kitOrders] }), ['kitOrders'])
    setContact(''); setAddress('')
  }

  const advance = (o: KitOrder, cameraSerial?: string) => {
    const i = STEPS.findIndex((x) => x.s === o.status)
    const next = STEPS[i + 1]?.s
    if (!next) return
    const at = Date.now()
    setDb((s) => ({
      ...s,
      kitOrders: s.kitOrders.map((k) => k.id === o.id ? {
        ...k, status: next, history: [...k.history, { status: next, at }],
        tracking: next === 'shipped' ? `TRK-${o.id.slice(-6)}` : k.tracking,
        cameraSerial: cameraSerial ?? k.cameraSerial,
      } : k),
      stations: next === 'enrolled' && cameraSerial
        ? s.stations.map((x) => x.code === o.station ? { ...x, cameras: [...x.cameras, cameraSerial], active: true, handler: x.handler.startsWith('En ') || x.handler.startsWith('Ouverture') ? `Handler partenaire ${x.code}` : x.handler } : x)
        : s.stations,
    }), next === 'enrolled' ? ['kitOrders', 'stations'] : ['kitOrders'])
  }

  return (
    <>
      <section className="band dark">
        <div className="band-in stack" style={{ gap: 22 }}>
          <h1>Le kit va du fournisseur à la station. JetPix n'achète rien.</h1>
          <p className="muted" style={{ maxWidth: '44em', fontSize: 17 }}>La station commande son kit dans l'app. JetPix transmet la commande au fournisseur agréé, qui expédie directement à l'aéroport. Pas de stock, pas d'avance de trésorerie : le réseau peut ouvrir dix terrains aussi vite qu'un.</p>
          <div className="flow">
            {STEPS.map((x, i) => <div key={x.s}><b>{i + 1}. {x.t}</b>{x.d}</div>)}
          </div>
        </div>
      </section>

      <div className="wrap stack" style={{ gap: 28 }}>
        <form className="stack" onSubmit={order} style={{ gap: 20 }}>
          <h2>Commander un kit</h2>
          <div className="grid-2">
            {(Object.keys(KITS) as ('eco' | 'pro')[]).map((k) => (
              <button type="button" key={k} className={`kit ${kit === k ? 'on' : ''}`} onClick={() => setKit(k)} aria-pressed={kit === k}>
                <div className="spread"><h3>{KITS[k].name}</h3><span className="num nowrap" style={{ fontSize: 28 }}>≈ {KITS[k].price.toLocaleString('fr-FR')} €</span></div>
                <span className="small muted">{KITS[k].use} · prix fournisseur indicatif TTC</span>
                <ul>{KITS[k].items.map((i) => <li key={i}>{i}</li>)}</ul>
              </button>
            ))}
          </div>
          <div className="card stack">
            <div className="grid-2" style={{ gap: 14 }}>
              <label className="field"><span>Station</span>
                <select className="input" value={station} onChange={(e) => setStation(e.target.value)}>
                  {db.stations.map((s) => <option key={s.code} value={s.code}>{s.code} · {s.city}{s.active ? '' : ' (en ouverture)'}</option>)}
                </select>
              </label>
              <label className="field"><span>Contact à la station</span>
                <input className="input" required value={contact} onChange={(e) => setContact(e.target.value)} placeholder="Nom, téléphone" />
              </label>
            </div>
            <label className="field"><span>Adresse de livraison (terminal aviation d'affaires)</span>
              <textarea className="input" required rows={2} value={address} onChange={(e) => setAddress(e.target.value)} placeholder={st ? `${st.name}, ${st.city}` : ''} />
            </label>
            <div className="notice info small">Livraison directe par le fournisseur à cette adresse. La facture du matériel est réglée à la commande ; JetPix ne garde aucun matériel en stock.</div>
            <div className="spread">
              <span>Total indicatif <b className="num" style={{ fontSize: 24 }}>{KITS[kit].price.toLocaleString('fr-FR')} €</b> <span className="small muted">soit le prix de {Math.ceil(KITS[kit].price / 70)} prises</span></span>
              <button className="btn btn-primary btn-lg" type="submit"><Box /> Commander le kit</button>
            </div>
          </div>
        </form>

        <div className="stack">
          <h2>Suivi des kits</h2>
          {db.kitOrders.length === 0 && <div className="card empty">Aucune commande pour l'instant.</div>}
          {db.kitOrders.map((o) => {
            const idx = STEPS.findIndex((x) => x.s === o.status)
            return (
              <div key={o.id} className="card stack">
                <div className="spread">
                  <div><b>{KITS[o.kit].name} · station {o.station}</b><div className="small muted">{o.id} · {new Date(o.createdAt).toLocaleDateString('fr-FR')}{o.tracking ? ` · suivi ${o.tracking}` : ''}</div></div>
                  <span className={`badge ${o.status === 'enrolled' ? 'fresh' : 'aging'}`}>{STEPS[idx].t}</span>
                </div>
                <div className="stepper" style={{ gridTemplateColumns: 'repeat(5, minmax(0, 1fr))' }}>{STEPS.map((x, i) => <div key={x.s} className={i <= idx ? 'done' : ''} />)}</div>
                <div className="row small muted" style={{ gap: 14 }}>
                  {o.history.map((h) => <span key={h.status} className="row" style={{ gap: 4 }}><Check size={14} />{STEPS.find((x) => x.s === h.status)?.t} {new Date(h.at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span>)}
                </div>
                {o.status === 'delivered' ? (
                  <form className="row" onSubmit={(e) => { e.preventDefault(); if (serials[o.id]) advance(o, serials[o.id].trim().toUpperCase()) }}>
                    <label className="sr-only" htmlFor={`sn-${o.id}`}>N° de série de la caméra</label>
                    <input id={`sn-${o.id}`} className="input mono" style={{ flex: 1, minWidth: 200 }} required placeholder={`N° de série au dos de la ${KITS[o.kit].camera}`} value={serials[o.id] ?? ''} onChange={(e) => setSerials({ ...serials, [o.id]: e.target.value })} />
                    <button className="btn btn-dark" type="submit"><Camera size={18} /> Enrôler la caméra</button>
                  </form>
                ) : o.status !== 'enrolled' ? (
                  <div className="row"><button className="btn btn-ghost" onClick={() => advance(o)}><Truck size={18} /> Étape suivante (simulation fournisseur)</button></div>
                ) : (
                  <p className="small row" style={{ gap: 6, color: 'var(--seal-ink)' }}><Shield size={16} /> Caméra {o.cameraSerial} enrôlée. La station {o.station} est active et reçoit des missions.</p>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </>
  )
}
