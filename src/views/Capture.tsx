// Le parcours handler : 4 étapes, 8 minutes, de la cabine au sceau.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { currentReg, putImage, setDb, uid, useDb } from '../lib/store/db'
import { SLOTS, type Aircraft, type Capture as CaptureT, type CaptureFile, type ShotSlot } from '../lib/types'
import { inspectImage, makePreview, type ImageCheck } from '../lib/imageTools'
import { canvasToBlob, renderDemoShot } from '../lib/cabinGen'
import { hashFile } from '../lib/crypto'
import { createSeal, fmtDuration, sealUrl, type SealPayload, type SealStep } from '../lib/seal'
import { b64uEncode } from '../lib/encoding'
import { activeAuthority } from '../lib/tsa'
import { Qr } from '../components/Qr'
import { Arrow, Camera, Check, Cross, Pin, Spark, Upload } from '../components/Icons'

const LIMIT = 8 * 60_000
const norm = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '')

interface Shot { file: File; check: ImageCheck; preview: string }

function distanceKm(a: [number, number], b: [number, number]) {
  const R = 6371, toR = Math.PI / 180
  const dLat = (b[0] - a[0]) * toR, dLon = (b[1] - a[1]) * toR
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * toR) * Math.cos(b[0] * toR) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

export function Capture() {
  const { missionId = 'libre' } = useParams()
  const nav = useNavigate()
  const db = useDb((s) => s)
  const mission = db.missions.find((m) => m.id === missionId)
  const station = db.stations.find((s) => s.code === (mission?.station ?? db.profile.station))!
  const [freeSerial, setFreeSerial] = useState('')
  const ac: Aircraft | undefined = db.aircraft.find((a) => a.serial === (mission?.serial ?? freeSerial))

  const [step, setStep] = useState(0) // 0 prêt, 1 déclencher, 2 capturer, 3 sceller, 4 diffuser / rejet
  const [t0, setT0] = useState<number | null>(null)
  const [now, setNow] = useState(Date.now())
  const [shots, setShots] = useState<Record<string, Shot>>({})
  const [regRead, setRegRead] = useState('')
  const [snRead, setSnRead] = useState('')
  const [geo, setGeo] = useState<{ pos: [number, number]; km: number; simulated: boolean } | null>(null)
  const [geoErr, setGeoErr] = useState('')
  const [ready, setReady] = useState<Record<string, boolean>>({})
  const [sealing, setSealing] = useState<{ step: SealStep | 'hash'; p: number } | null>(null)
  const [result, setResult] = useState<{ cap: CaptureT; seal?: SealPayload } | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (t0 === null || step >= 4) return
    const i = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(i)
  }, [t0, step])

  const elapsed = t0 ? now - t0 : 0
  const remaining = Math.max(0, LIMIT - elapsed)
  const plateText = ac ? `${ac.manufacturer.toUpperCase()}\nMODEL ${ac.model.toUpperCase()}\nS/N ${ac.serial}\nYEAR ${ac.year}` : ''

  // Dépassement : rejet automatique avant le sceau
  const rejectedRef = useRef(false)
  useEffect(() => {
    if (t0 && step >= 1 && step <= 3 && remaining === 0 && !rejectedRef.current && !result) {
      rejectedRef.current = true
      reject(`Protocole dépassé : pas de sceau ${fmtDuration(elapsed)} après le déclenchement.`)
    }
  }, [remaining]) // eslint-disable-line react-hooks/exhaustive-deps

  const checklist = ['Éclairage cabine allumé', 'Stores ouverts, sièges en position', 'Aucun objet personnel visible', 'Aucune personne à bord']
  const reg = ac ? (mission?.reg ?? currentReg(ac)) : ''
  const regOk = !!ac && norm(regRead) === norm(reg)
  const snOk = !!ac && norm(snRead) === norm(ac.serial)
  const geoOk = !!geo && geo.km <= station.radiusKm
  const plateOk = !!shots.plate && shots.plate.check.problems.length === 0
  const readyOk = checklist.every((c) => ready[c])
  const step1Ok = regOk && snOk && geoOk && plateOk && readyOk && navigator.onLine
  const captureSlots = SLOTS.filter((s) => s.kind !== 'plate')
  const step2Ok = captureSlots.every((s) => shots[s.key] && shots[s.key].check.problems.length === 0)

  const start = () => { setT0(Date.now()); setNow(Date.now()); setStep(1) }

  const locate = () => {
    setGeoErr('')
    const target: [number, number] = [station.lat, station.lon]
    if (!('geolocation' in navigator)) { setGeoErr('Géolocalisation indisponible sur cet appareil.'); return }
    navigator.geolocation.getCurrentPosition(
      (p) => { const pos: [number, number] = [p.coords.latitude, p.coords.longitude]; setGeo({ pos, km: distanceKm(pos, target), simulated: false }) },
      (e) => setGeoErr(e.code === 1 ? 'Position refusée par le navigateur.' : 'Position introuvable.'),
      { enableHighAccuracy: true, timeout: 10_000 },
    )
  }
  const simulate = () => setGeo({ pos: [station.lat + 0.002, station.lon + 0.001], km: 0.2, simulated: true })

  const addShot = async (slot: ShotSlot, file: File) => {
    const check = await inspectImage(file, slot.kind)
    if (t0 && check.takenAt < t0 - 60_000) check.problems.push(`Prise ${check.source === 'exif' ? '(EXIF)' : '(fichier)'} le ${new Date(check.takenAt).toLocaleString('fr-FR')}, avant le déclenchement du protocole.`)
    if (check.takenAt > Date.now() + 120_000) check.problems.push('Heure de prise dans le futur.')
    if (check.cameraSerial && station.cameras.length && !station.cameras.includes(check.cameraSerial)) check.problems.push(`Caméra ${check.cameraSerial} non enrôlée pour ${station.code}.`)
    const preview = URL.createObjectURL(file)
    setShots((s) => { if (s[slot.key]) URL.revokeObjectURL(s[slot.key].preview); return { ...s, [slot.key]: { file, check, preview } } })
  }

  const fillDemo = async (slots: ShotSlot[]) => {
    if (!ac) return
    setBusy(true)
    const seed = Math.floor(Math.random() * 1e6)
    for (const [i, s] of slots.entries()) {
      const blob = await canvasToBlob(renderDemoShot(s.key, s.kind, { seed: seed + i, tone: ac.cabinTone, wear: 0.3 }, plateText))
      await addShot(s, new File([blob], `${s.key}.jpg`, { type: 'image/jpeg', lastModified: Date.now() }))
    }
    if (slots.some((s) => s.kind === 'plate')) { setSnRead(ac.serial) }
    setBusy(false)
  }

  function persist(cap: CaptureT) {
    setDb((s) => ({
      ...s,
      captures: [cap, ...s.captures],
      missions: s.missions.map((m) => (m.id === mission?.id ? { ...m, status: cap.status === 'sealed' ? 'done' : 'rejected', captureId: cap.id } : m)),
      stations: s.stations.map((x) => (x.code === station.code && cap.status === 'sealed' ? { ...x, capturesCount: x.capturesCount + 1 } : x)),
    }), ['captures', 'missions', 'stations'])
  }

  function reject(reason: string) {
    if (!ac || !t0) return
    const cap: CaptureT = {
      id: uid('REJ'), serial: ac.serial, reg, station: station.code, agent: db.profile.name, missionId: mission?.id,
      startedAt: t0, endedAt: Date.now(), status: 'rejected', reason,
      files: Object.entries(shots).map(([slot, sh]) => ({ slot, kind: SLOTS.find((x) => x.key === slot)!.kind, hash: '', takenAt: sh.check.takenAt, source: sh.check.source })),
    }
    persist(cap)
    setResult({ cap })
    setStep(4)
  }

  const seal = async () => {
    if (!ac || !t0) return
    setStep(3)
    const ordered = SLOTS.map((s) => ({ slot: s, shot: shots[s.key] }))
    const hashes: Uint8Array[] = []
    for (const [i, o] of ordered.entries()) {
      hashes.push(await hashFile(o.shot.file, (p) => setSealing({ step: 'hash', p: (i + p) / ordered.length })))
    }
    try {
      const payload = await createSeal(
        {
          serial: ac.serial, reg, aircraftType: `${ac.manufacturer} ${ac.model}`, station: station.code, agent: db.profile.name,
          startedAt: t0, capturedAt: Date.now(), geo: geo?.pos ?? null,
          files: ordered.map((o, i) => ({ slot: o.slot.key, kind: o.slot.kind, hash: hashes[i], takenAt: Math.max(o.shot.check.takenAt, t0) })),
        },
        (s) => setSealing({ step: s, p: 1 }),
      )
      if (payload.tst!.time - t0 > LIMIT) { reject(`Protocole dépassé : sceau obtenu ${fmtDuration(payload.tst!.time - t0)} après le déclenchement.`); return }
      // Diffuser : aperçus en local (ou stockage Supabase), dossier mis à jour
      const files: CaptureFile[] = []
      for (const [i, o] of ordered.entries()) {
        const key = `${payload.id}:${o.slot.key}`
        await putImage(key, await makePreview(o.shot.file, o.slot.kind === 'pano' ? 4096 : 1600)).catch(() => {})
        files.push({ slot: o.slot.key, kind: o.slot.kind, hash: b64uEncode(hashes[i]), imageKey: key, takenAt: o.shot.check.takenAt, source: o.shot.check.source, quality: { exposure: o.shot.check.exposure, sharpness: o.shot.check.sharpness } })
      }
      const cap: CaptureT = {
        id: payload.id, serial: ac.serial, reg, station: station.code, agent: db.profile.name, missionId: mission?.id,
        startedAt: t0, endedAt: payload.tst!.time, status: 'sealed', files, seal: payload, sealUrl: sealUrl(payload),
      }
      persist(cap)
      setResult({ cap, seal: payload })
      setStep(4)
    } catch (e) {
      reject(`Jeton d'horodatage impossible à obtenir : ${(e as Error).message}`)
    }
  }

  if (missionId !== 'libre' && !mission) return <div className="wrap"><div className="empty">Mission introuvable. <Link to="/handler">Retour</Link></div></div>

  return (
    <div className="wrap capture-shell stack" style={{ gap: 20 }}>
      <div className="spread">
        <Link to="/handler" className="small">← Missions</Link>
        {t0 && step < 4 && <Chrono remaining={remaining} />}
      </div>
      <div className="stepper" aria-hidden="true">{[1, 2, 3, 4].map((i) => <div key={i} className={step > i ? 'done' : step === i ? 'now' : ''} />)}</div>

      {step === 0 && (
        <div className="stack" style={{ gap: 18 }}>
          <h1>{ac ? reg : 'Prise hors mission'}</h1>
          {mission && ac && <p className="muted">{ac.manufacturer} {ac.model} · n° {ac.serial} · commandée par {mission.orderedBy}</p>}
          {missionId === 'libre' && (
            <label className="field"><span>Appareil (déjà enrôlé au registre)</span>
              <select className="input" value={freeSerial} onChange={(e) => setFreeSerial(e.target.value)}>
                <option value="">Choisir…</option>
                {db.aircraft.map((a) => <option key={a.serial} value={a.serial}>{currentReg(a)} · {a.model} · n° {a.serial}</option>)}
              </select>
            </label>
          )}
          <div className="card stack" style={{ gap: 10 }}>
            <p><b>Avant de démarrer.</b> Le chrono de 8 minutes part au premier geste. Préparez la caméra 360° chargée, la perche, et vérifiez que la cabine est prête.</p>
            <p className="small muted">Station {station.code} · horodatage : {activeAuthority.label}</p>
          </div>
          <button className="btn btn-primary btn-lg btn-block" disabled={!ac} onClick={start}><Camera /> Déclencher le protocole</button>
        </div>
      )}

      {step === 1 && ac && (
        <div className="stack" style={{ gap: 18 }}>
          <div><span className="label">Étape 1 sur 4</span><h2>Déclencher</h2></div>
          <label className="field"><span>Immatriculation lue sur le fuselage</span>
            <input className="input num" style={{ fontSize: 24, textTransform: 'uppercase' }} value={regRead} onChange={(e) => setRegRead(e.target.value)} placeholder={reg.replace(/[A-Z0-9]/g, '•')} autoCapitalize="characters" />
            {regRead && !regOk && <small style={{ color: 'var(--red-ink)' }}>Ne correspond pas à la mission ({reg}).</small>}
            {regOk && <small style={{ color: 'var(--seal-ink)' }}>✓ Conforme à la mission</small>}
          </label>
          <SlotInput slot={SLOTS[0]} shot={shots.plate} onFile={(f) => addShot(SLOTS[0], f)} />
          <label className="field"><span>N° de série lu sur la plaque</span>
            <input className="input mono" value={snRead} onChange={(e) => setSnRead(e.target.value)} placeholder="Numéro de série constructeur" />
            {snRead && !snOk && <small style={{ color: 'var(--red-ink)' }}>Discordant avec le dossier : prise impossible.</small>}
            {snOk && <small style={{ color: 'var(--seal-ink)' }}>✓ Même dossier ({ac.serial})</small>}
          </label>
          <div className="card stack" style={{ gap: 10 }}>
            <div className="spread"><b className="row" style={{ gap: 8 }}><Pin size={18} /> Position</b>{geo && <span className={`badge ${geoOk ? 'fresh' : 'expired'}`}>{geoOk ? `Dans le géorepère (${geo.km.toFixed(1)} km)` : `Hors zone (${geo.km.toFixed(0)} km)`}</span>}</div>
            <div className="row">
              <button className="btn btn-dark" onClick={locate}>Vérifier ma position</button>
              <button className="btn btn-ghost" onClick={simulate}>Simuler la station (démo)</button>
            </div>
            {geoErr && <small className="muted">{geoErr} En démo, vous pouvez simuler la position de la station.</small>}
            {geo?.simulated && <small className="muted">Position simulée : en production, le géorepère est obligatoire.</small>}
          </div>
          <fieldset className="stack" style={{ border: 0, padding: 0, margin: 0, gap: 8 }}>
            <legend className="label" style={{ marginBottom: 8 }}>Cabine prête</legend>
            {checklist.map((c) => (
              <label key={c} className={`check ${ready[c] ? 'on' : ''}`}>
                <input type="checkbox" checked={!!ready[c]} onChange={(e) => setReady((r) => ({ ...r, [c]: e.target.checked }))} />
                <span>{c}</span>
              </label>
            ))}
          </fieldset>
          <div className="row">
            <button className="btn btn-ghost" disabled={busy} onClick={() => { fillDemo([SLOTS[0]]); setRegRead(reg); simulate(); setReady(Object.fromEntries(checklist.map((c) => [c, true]))) }}><Spark /> Tout remplir (démo)</button>
          </div>
          <button className="btn btn-primary btn-lg btn-block" disabled={!step1Ok} onClick={() => setStep(2)}>Passer à la capture <Arrow /></button>
        </div>
      )}

      {step === 2 && (
        <div className="stack" style={{ gap: 18 }}>
          <div className="spread"><div><span className="label">Étape 2 sur 4</span><h2>Capturer</h2></div>
            <button className="btn btn-ghost" disabled={busy} onClick={() => fillDemo(captureSlots.filter((s) => !shots[s.key]))}><Spark /> {busy ? 'Génération…' : 'Vues de démonstration'}</button>
          </div>
          <p className="muted small">Importez les vues depuis la caméra 360° (format équirectangulaire 2:1) et les détails pris au téléphone. Chaque fichier est contrôlé : format, exposition, netteté, heure de prise, caméra enrôlée.</p>
          <div className="slot-grid">
            {captureSlots.map((s) => <SlotInput key={s.key} slot={s} shot={shots[s.key]} onFile={(f) => addShot(s, f)} />)}
          </div>
          <button className="btn btn-primary btn-lg btn-block" disabled={!step2Ok} onClick={seal}>Sceller la prise <Arrow /></button>
          <p className="small muted" style={{ textAlign: 'center' }}>{captureSlots.filter((s) => shots[s.key]?.check.problems.length === 0).length} vues valides sur {captureSlots.length}</p>
        </div>
      )}

      {step === 3 && <SealingView s={sealing} />}

      {step === 4 && result && (result.cap.status === 'sealed' && result.seal ? (
        <SealedView cap={result.cap} seal={result.seal} onDone={() => nav(`/registre/${result.cap.serial}`)} />
      ) : (
        <div className="stack" style={{ gap: 18 }}>
          <div className="verdict ko"><Cross size={40} /><div><div className="big">Prise rejetée</div><p>{result.cap.reason}</p></div></div>
          <p className="muted">Une prise rejetée n'est jamais publiée. Elle reste visible dans l'historique du dossier comme tentative, avec son motif.</p>
          <div className="row"><Link className="btn btn-dark" to="/handler">Retour aux missions</Link><Link className="btn btn-ghost" to={`/registre/${result.cap.serial}`}>Voir le dossier</Link></div>
        </div>
      ))}
    </div>
  )
}

function Chrono({ remaining }: { remaining: number }) {
  const r = 20, c = 2 * Math.PI * r
  const frac = remaining / LIMIT
  const color = remaining < 60_000 ? 'var(--red)' : remaining < 180_000 ? 'var(--amber)' : 'var(--seal)'
  const s = Math.ceil(remaining / 1000)
  return (
    <div className="chrono" role="timer" aria-label={`Temps restant ${Math.floor(s / 60)} minutes ${s % 60} secondes`}>
      <svg width="48" height="48" viewBox="0 0 48 48" style={{ transform: 'rotate(-90deg)' }}>
        <circle cx="24" cy="24" r={r} fill="none" stroke="var(--line)" strokeWidth="6" />
        <circle cx="24" cy="24" r={r} fill="none" stroke={color} strokeWidth="6" strokeDasharray={`${c * frac} ${c}`} />
      </svg>
      <span className="t" style={{ color: remaining < 60_000 ? 'var(--red-ink)' : undefined }}>{Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}</span>
    </div>
  )
}

function SlotInput({ slot, shot, onFile }: { slot: ShotSlot; shot?: Shot; onFile: (f: File) => void }) {
  const id = `f-${slot.key}`
  const state = !shot ? '' : shot.check.problems.length ? 'bad' : 'ok'
  return (
    <div className={`slot ${state} ${slot.kind !== 'pano' ? 'detail' : ''}`}>
      <div className="spread"><b>{slot.label}</b><span className="tag">{slot.kind === 'pano' ? '360°' : slot.kind === 'plate' ? 'Plaque' : 'Détail'}</span></div>
      {shot ? <img src={shot.preview} alt={slot.label} /> : <p className="small muted">{slot.hint}</p>}
      {shot?.check.problems.map((p) => <div key={p} className="issues">✕ {p}</div>)}
      {shot?.check.warnings.map((p) => <div key={p} className="warn">! {p}</div>)}
      {shot && !shot.check.problems.length && <div className="small" style={{ color: 'var(--seal-ink)' }}>✓ {shot.check.width}×{shot.check.height} · heure {shot.check.source === 'exif' ? 'EXIF' : 'fichier'} {new Date(shot.check.takenAt).toLocaleTimeString('fr-FR')}{shot.check.cameraModel ? ` · ${shot.check.cameraModel}` : ''}</div>}
      <label className="btn btn-ghost" htmlFor={id}><Upload size={18} /> {shot ? 'Remplacer' : 'Importer'}</label>
      <input id={id} className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" capture={slot.kind === 'pano' ? undefined : 'environment'} onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = '' }} />
    </div>
  )
}

function SealingView({ s }: { s: { step: SealStep | 'hash'; p: number } | null }) {
  const order: (SealStep | 'hash')[] = ['hash', 'merkle', 'sign', 'timestamp', 'done']
  const idx = s ? order.indexOf(s.step) : 0
  const items = [
    { k: 'hash', t: 'Empreinte SHA-256 de chaque fichier original', d: 'Calculée sur le téléphone, avant tout envoi.' },
    { k: 'merkle', t: 'Racine de Merkle des 11 empreintes', d: 'Un seul nombre qui change si un pixel change.' },
    { k: 'sign', t: "Signature du manifeste par la clé de l'appareil", d: 'ECDSA P-256, clé non exportable.' },
    { k: 'timestamp', t: "Jeton d'horodatage sur l'empreinte du manifeste", d: activeAuthority.label },
  ]
  return (
    <div className="stack" style={{ gap: 18 }}>
      <div><span className="label">Étape 3 sur 4</span><h2>Sceller</h2></div>
      <div className="seal-steps">
        {items.map((it, i) => (
          <div key={it.k} className={`seal-step ${i < idx ? 'done' : i === idx ? 'now' : ''}`}>
            <span className="ic">{i < idx ? <Check size={16} /> : i + 1}</span>
            <div style={{ flex: 1 }}><b>{it.t}</b><div className="small muted">{it.d}</div>
              {it.k === 'hash' && i === idx && <div className="progress" style={{ marginTop: 8 }}><div style={{ width: `${Math.round((s?.p ?? 0) * 100)}%` }} /></div>}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function SealedView({ cap, seal, onDone }: { cap: CaptureT; seal: SealPayload; onDone: () => void }) {
  const dur = useMemo(() => fmtDuration(seal.tst!.time - seal.t0), [seal])
  return (
    <div className="stack" style={{ gap: 18 }}>
      <div><span className="label">Étape 4 sur 4</span><h2>Diffusé</h2></div>
      <div className="verdict ok"><span className="stamp" style={{ display: 'grid', placeItems: 'center', width: 64, height: 64, borderRadius: 14, background: 'var(--seal)', color: '#062a16', flex: 'none' }}><Check size={36} /></span>
        <div><div className="big">Scellé en {dur}</div><p>Le dossier {cap.reg} est à jour. 70 € crédités à la station.</p></div>
      </div>
      <div className="cert">
        <div>
          <span className="badge plain" style={{ background: 'var(--seal)', color: '#062a16' }}>Sceau {seal.id}</span>
          <dl>
            <dt>Horodaté</dt><dd>{new Date(seal.tst!.time).toLocaleString('fr-FR')}</dd>
            <dt>Appareil</dt><dd>{seal.reg} · n° {seal.sn}</dd>
            <dt>Station</dt><dd>{seal.st} · {seal.ag}</dd>
            <dt>Racine</dt><dd className="mono">{seal.root.slice(0, 22)}…</dd>
          </dl>
        </div>
        <div className="qr"><Qr value={cap.sealUrl!} size={196} /></div>
      </div>
      <div className="row">
        <button className="btn btn-primary" onClick={onDone}>Voir le dossier cabine <Arrow /></button>
        <a className="btn btn-ghost" href={cap.sealUrl}>Vérifier le sceau</a>
        <Link className="btn btn-ghost" to="/handler">Missions</Link>
      </div>
    </div>
  )
}
