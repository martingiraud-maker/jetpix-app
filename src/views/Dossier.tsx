import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { capturesOf, currentReg, useDb } from '../lib/store/db'
import { SLOTS, type Capture, type CaptureFile } from '../lib/types'
import { PanoViewer } from '../components/PanoViewer'
import { useShotUrl } from '../components/useShot'
import { FreshBadge, FreshGauge, freshSentence } from '../components/Fresh'
import { Qr } from '../components/Qr'
import { Arrow, Check, Cross, Link as LinkIc } from '../components/Icons'
import { fmtDuration } from '../lib/seal'

const fmtDate = (t: number) => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
const fmtTime = (t: number) => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })

export function Dossier() {
  const { serial = '' } = useParams()
  const db = useDb((s) => s)
  const ac = db.aircraft.find((a) => a.serial === serial)
  const caps = useMemo(() => capturesOf(db, serial), [db, serial])
  const sealed = caps.filter((c) => c.status === 'sealed')
  const [selId, setSelId] = useState<string | undefined>(sealed[0]?.id)
  const [slot, setSlot] = useState('club-fwd')
  const [toast, setToast] = useState('')
  useEffect(() => { setSelId(sealed[0]?.id) }, [serial]) // eslint-disable-line react-hooks/exhaustive-deps
  const sel = caps.find((c) => c.id === selId) ?? sealed[0]
  const missions = db.missions.filter((m) => m.serial === serial && m.status === 'planned')

  if (!ac) return <div className="wrap"><div className="empty stack"><h2>Appareil inconnu</h2><p>Aucun dossier pour le n° de série {serial}.</p><Link to="/registre">Retour au registre</Link></div></div>

  const reg = currentReg(ac)
  const plate = `${ac.manufacturer.toUpperCase()}\nMODEL ${ac.model.toUpperCase()}\nS/N ${ac.serial}\nYEAR ${ac.year}`
  const file = sel?.files.find((f) => f.slot === slot)

  // Timeline : prises, changements d'immatriculation, missions prévues
  type Ev = { t: number; kind: 'sealed' | 'rejected' | 'reg' | 'planned'; cap?: Capture; text: string; sub?: string }
  const events: Ev[] = [
    ...caps.map((c) => ({ t: c.endedAt, kind: c.status, cap: c, text: c.status === 'sealed' ? `Prise scellée à ${c.station}` : `Prise rejetée à ${c.station}`, sub: c.status === 'sealed' ? `${c.id} · ${c.reg}` : c.reason }) as Ev),
    ...ac.registrations.slice(1).map((r) => ({ t: r.from, kind: 'reg' as const, text: `Ré-immatriculé ${r.reg}`, sub: 'Le dossier suit le numéro de série.' })),
    ...missions.map((m) => ({ t: m.slot, kind: 'planned' as const, text: `Prise prévue à ${m.station}`, sub: `${fmtDate(m.slot)} · commandée par ${m.orderedBy}` })),
  ].sort((a, b) => b.t - a.t)

  const share = async () => {
    const url = `${location.origin}/registre/${ac.serial}`
    try { await navigator.clipboard.writeText(url); setToast('Lien du dossier copié') } catch { setToast(url) }
    setTimeout(() => setToast(''), 2500)
  }

  return (
    <div className="wrap stack" style={{ gap: 28 }}>
      <div className="spread" style={{ alignItems: 'flex-start' }}>
        <div className="stack" style={{ gap: 8 }}>
          <Link to="/registre" className="small">← Registre</Link>
          <h1 className="num" style={{ fontSize: 'clamp(44px, 7vw, 72px)' }}>{reg}</h1>
          <p style={{ fontSize: 18 }}>{ac.manufacturer} {ac.model} · {ac.year} · {ac.seats} places</p>
          <div className="row">
            <span className="tag">N° de série {ac.serial}</span>
            <span className="tag">Base {ac.base}</span>
            <span className="tag">{ac.operator}</span>
            {ac.plan && <span className="tag">Offre {ac.plan === 'charter' ? 'Charter' : ac.plan === 'vente' ? 'Vente' : 'Enhanced'}</span>}
          </div>
        </div>
        <div className="row" style={{ gap: 18 }}>
          <FreshGauge at={sealed[0]?.endedAt} />
          <div className="stack" style={{ gap: 8, maxWidth: 260 }}>
            <FreshBadge at={sealed[0]?.endedAt} />
            <p className="small muted">{freshSentence(sealed[0]?.endedAt)}</p>
            <button className="btn btn-ghost" onClick={share}><LinkIc /> Partager le dossier</button>
          </div>
        </div>
      </div>

      {sel ? (
        <div className="grid-2" style={{ gridTemplateColumns: 'minmax(0, 1.6fr) minmax(0, 1fr)', alignItems: 'start' }}>
          <div className="stack">
            <ShotView file={file} plate={plate} cap={sel} />
            <div className="thumbs" role="listbox" aria-label="Vues de la prise">
              {SLOTS.map((s) => {
                const f = sel.files.find((x) => x.slot === s.key)
                return <Thumb key={s.key} file={f} label={s.label} plate={plate} on={slot === s.key} onClick={() => setSlot(s.key)} />
              })}
            </div>
            {sel.status === 'sealed' && sel.seal && <SealCard cap={sel} />}
            {sel.status === 'rejected' && <div className="notice"><b>Prise rejetée, jamais publiée.</b> {sel.reason} Ses fichiers restent chiffrés 30 jours pour audit, puis sont effacés.</div>}
            <Compare caps={sealed} slot={slot} plate={plate} />
          </div>
          <div className="card stack" style={{ gap: 14 }}>
            <h3>Historique de la cabine</h3>
            <div className="timeline">
              {events.map((e, i) => (
                <div className="tl-item" key={i}>
                  <span className={`tl-dot ${e.kind}`} aria-hidden="true">{e.kind === 'sealed' ? <Check size={14} /> : e.kind === 'rejected' ? <Cross size={14} /> : null}</span>
                  {e.cap ? (
                    <button className={`tl-btn ${sel.id === e.cap.id ? 'on' : ''}`} onClick={() => setSelId(e.cap!.id)} aria-pressed={sel.id === e.cap.id}>
                      <b>{e.text}</b>
                      <div className="small muted">{fmtDate(e.t)} · {e.sub}</div>
                    </button>
                  ) : (
                    <div><b>{e.text}</b><div className="small muted">{e.kind === 'reg' ? fmtDate(e.t) + ' · ' : ''}{e.sub}</div></div>
                  )}
                </div>
              ))}
              <div className="tl-item"><span className="tl-dot reg" aria-hidden="true" /><div><b>Entrée au registre</b><div className="small muted">{ac.manufacturer} {ac.model}, {ac.year}, n° {ac.serial}</div></div></div>
            </div>
          </div>
        </div>
      ) : (
        <div className="card empty stack">
          <h3>Pas encore de prise certifiée</h3>
          <p>Commandez une prise dans une station du réseau pour ouvrir le dossier de cette cabine.</p>
          <div><Link className="btn btn-primary" to="/operateur">Commander une prise</Link></div>
        </div>
      )}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  )
}

function ShotView({ file, plate, cap }: { file?: CaptureFile; plate: string; cap: Capture }) {
  const url = useShotUrl(file, plate, file?.kind === 'pano' ? 1 : 0.6)
  const slot = SLOTS.find((s) => s.key === file?.slot)
  if (file?.kind === 'pano') {
    return (
      <PanoViewer src={url} label={slot?.label}>
        <span className="pano-chip">{slot?.label}</span>
        <span className="pano-chip">{cap.status === 'sealed' ? `Scellée le ${fmtDate(cap.endedAt)}` : 'Rejetée'}</span>
      </PanoViewer>
    )
  }
  return (
    <div className="pano" style={{ cursor: 'default' }}>
      {url && <img src={url} alt={slot?.label ?? ''} style={{ width: '100%', height: '100%', objectFit: 'contain', background: '#0a1f22' }} />}
      <div className="pano-hud"><span className="pano-chip">{slot?.label}</span></div>
    </div>
  )
}

function Thumb({ file, label, plate, on, onClick }: { file?: CaptureFile; label: string; plate: string; on: boolean; onClick: () => void }) {
  const url = useShotUrl(file, plate, 0.25)
  return (
    <button className={on ? 'on' : ''} onClick={onClick} role="option" aria-selected={on} disabled={!file}>
      {url ? <img src={url} alt="" /> : <div style={{ aspectRatio: '2 / 1', background: '#eceae4' }} />}
      <span>{label}</span>
    </button>
  )
}

function SealCard({ cap }: { cap: Capture }) {
  const s = cap.seal!
  return (
    <div className="cert">
      <div>
        <div className="row" style={{ gap: 10 }}>
          <span className="badge fresh plain" style={{ background: 'var(--seal)', color: '#062a16' }}>Sceau {s.id}</span>
          <span className="small" style={{ color: '#a9c6c4' }}>{s.tst?.qualified ? 'Horodatage qualifié eIDAS' : 'Horodatage de démonstration'}</span>
        </div>
        <dl>
          <dt>Horodaté le</dt><dd>{fmtDate(s.tst!.time)} à {fmtTime(s.tst!.time)}</dd>
          <dt>Station</dt><dd>{s.st} · agent {s.ag}</dd>
          <dt>Protocole</dt><dd>{fmtDuration(s.tst!.time - s.t0)} (limite 8 min)</dd>
          <dt>Fichiers</dt><dd>{s.f.length} empreintes SHA-256</dd>
          <dt>Position</dt><dd>{s.geo ? `${s.geo[0].toFixed(3)}, ${s.geo[1].toFixed(3)}` : 'non renseignée'}</dd>
        </dl>
        <div className="row" style={{ marginTop: 18 }}>
          <a className="btn btn-primary" href={cap.sealUrl}>Vérifier ce sceau <Arrow /></a>
        </div>
      </div>
      <div className="qr"><Qr value={cap.sealUrl!} size={196} /></div>
    </div>
  )
}

function Compare({ caps, slot, plate }: { caps: Capture[]; slot: string; plate: string }) {
  const [x, setX] = useState(50)
  const newest = caps[0], oldest = caps[caps.length - 1]
  const a = useShotUrl(oldest?.files.find((f) => f.slot === slot), plate, 0.6)
  const b = useShotUrl(newest?.files.find((f) => f.slot === slot), plate, 0.6)
  if (caps.length < 2 || newest === oldest) return null
  return (
    <div className="card stack">
      <div className="spread"><h3>L'usure, rendue visible</h3><span className="small muted">Même vue, à {Math.round((newest.endedAt - oldest.endedAt) / 86_400_000)} jours d'écart</span></div>
      <div className="compare" style={{ '--x': `${x}%` } as React.CSSProperties}>
        {a && <img src={a} alt={`Vue du ${fmtDate(oldest.endedAt)}`} />}
        {b && <img className="top" src={b} alt={`Vue du ${fmtDate(newest.endedAt)}`} />}
        <div className="bar" />
        <span className="lab" style={{ left: 10 }}>{fmtDate(newest.endedAt)}</span>
        <span className="lab" style={{ right: 10 }}>{fmtDate(oldest.endedAt)}</span>
        <input type="range" min={0} max={100} value={x} onChange={(e) => setX(+e.target.value)} aria-label="Comparer les deux prises" />
      </div>
    </div>
  )
}
