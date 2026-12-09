// Vérification publique d'un sceau. Tout se fait dans le navigateur, sans compte ni serveur.
import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import jsQR from 'jsqr'
import { decodeSeal, fmtDuration, matchFiles, verifySeal, type SealPayload, type SealVerification } from '../lib/seal'
import { SLOTS } from '../lib/types'
import { useDb } from '../lib/store/db'
import { Check, Cross, Shield, Upload } from '../components/Icons'
import { FreshBadge } from '../components/Fresh'

export function Verify() {
  const loc = useLocation()
  const nav = useNavigate()
  const db = useDb((s) => s)
  const [input, setInput] = useState('')
  const [seal, setSeal] = useState<SealPayload | null>(null)
  const [res, setRes] = useState<SealVerification | null>(null)
  const [err, setErr] = useState('')
  const [matches, setMatches] = useState<{ name: string; slot: string | null }[] | null>(null)
  const [over, setOver] = useState(false)

  const load = async (raw: string) => {
    setErr(''); setRes(null); setSeal(null); setMatches(null)
    const code = raw.includes('#') ? raw.slice(raw.indexOf('#') + 1) : raw
    if (!code.trim()) return
    try {
      const p = decodeSeal(code)
      setSeal(p)
      setRes(await verifySeal(p))
    } catch {
      setErr("Ce code n'est pas un sceau JetPix lisible. Vérifiez que le lien est complet.")
    }
  }

  useEffect(() => { if (loc.pathname === '/v' && loc.hash.length > 1) load(loc.hash.slice(1)) }, [loc.hash]) // eslint-disable-line react-hooks/exhaustive-deps

  const scanImage = async (f: File) => {
    setErr('')
    const bmp = await createImageBitmap(f)
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height))
    const c = new OffscreenCanvas(Math.round(bmp.width * scale), Math.round(bmp.height * scale))
    const ctx = c.getContext('2d')!
    ctx.drawImage(bmp, 0, 0, c.width, c.height)
    const img = ctx.getImageData(0, 0, c.width, c.height)
    const qr = jsQR(img.data, img.width, img.height)
    if (!qr) { setErr('Aucun QR code lisible sur cette image.'); return }
    if (qr.data.includes('#')) nav(`/v#${qr.data.slice(qr.data.indexOf('#') + 1)}`)
    else load(qr.data)
  }

  const drop = async (files: File[]) => { if (seal && files.length) setMatches(await matchFiles(seal, files)) }
  const ac = seal && db.aircraft.find((a) => a.serial === seal.sn)

  return (
    <div className="wrap stack" style={{ gap: 24, maxWidth: 900 }}>
      <div className="stack" style={{ gap: 8 }}>
        <h1>Vérifier un sceau</h1>
        <p className="muted">Scannez le QR code d'une prise, ou collez son lien. La vérification se fait entièrement sur votre appareil : empreintes, signature de la station, horodatage, respect du protocole.</p>
      </div>

      {!seal && (
        <div className="card stack">
          <form className="row" onSubmit={(e) => { e.preventDefault(); load(input) }}>
            <label className="sr-only" htmlFor="seal-in">Lien ou code du sceau</label>
            <input id="seal-in" className="input" style={{ flex: 1 }} placeholder="Collez le lien du sceau" value={input} onChange={(e) => setInput(e.target.value)} />
            <button className="btn btn-dark" type="submit">Vérifier</button>
          </form>
          <label className="btn btn-ghost" htmlFor="qr-img"><Upload size={18} /> Photographier ou importer un QR code</label>
          <input id="qr-img" className="sr-only" type="file" accept="image/*" capture="environment" onChange={(e) => { const f = e.target.files?.[0]; if (f) scanImage(f); e.target.value = '' }} />
          {err && <div className="notice">{err}</div>}
          {db.captures.filter((c) => c.status === 'sealed').slice(0, 1).map((c) => <p key={c.id} className="small muted">Pour essayer : <a href={c.sealUrl}>sceau {c.id} ({c.reg})</a>.</p>)}
        </div>
      )}
      {err && seal === null && loc.pathname === '/v' && <div className="notice">{err}</div>}

      {seal && res && (
        <>
          <div className={`verdict ${res.ok ? 'ok' : 'ko'}`}>
            <span className={res.ok ? 'stamp' : ''} style={{ display: 'grid', placeItems: 'center', width: 64, height: 64, borderRadius: 14, background: res.ok ? 'var(--seal)' : 'var(--red)', color: res.ok ? '#062a16' : '#fff', flex: 'none' }}>{res.ok ? <Shield size={36} /> : <Cross size={36} />}</span>
            <div>
              <div className="big">{res.ok ? 'Sceau authentique' : 'Sceau non valide'}</div>
              <p>{res.ok ? `Cabine ${seal.reg} photographiée par la station ${seal.st} et scellée le ${new Date(seal.tst!.time).toLocaleString('fr-FR')}. Personne n'a pu changer ces fichiers ni cette date depuis.` : 'Au moins un contrôle échoue : ne vous fiez pas à ces images.'}</p>
              {!res.qualified && res.ok && <p className="small" style={{ marginTop: 6 }}>Horodatage de démonstration : en production, un jeton qualifié eIDAS fait foi devant un tribunal européen.</p>}
            </div>
          </div>

          <div className="lines">
            {res.lines.map((l) => (
              <div key={l.key} className={`line ${l.ok ? 'ok' : 'ko'}`}>
                <span className="ic">{l.ok ? <Check size={16} /> : <Cross size={16} />}</span>
                <div><b>{l.label}</b><div className="small muted">{l.detail}</div></div>
              </div>
            ))}
          </div>

          <div className="card">
            <dl style={{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', gap: '8px 20px', margin: 0 }}>
              <dt className="muted">Sceau</dt><dd className="mono" style={{ margin: 0 }}>{seal.id}</dd>
              <dt className="muted">Appareil</dt><dd style={{ margin: 0 }}>{seal.ac} · {seal.reg} · n° {seal.sn}</dd>
              <dt className="muted">Station</dt><dd style={{ margin: 0 }}>{seal.st} · agent {seal.ag}</dd>
              <dt className="muted">Durée du protocole</dt><dd style={{ margin: 0 }}>{fmtDuration(res.durationMs)}</dd>
              <dt className="muted">Clé de l'appareil</dt><dd className="mono" style={{ margin: 0 }}>{res.deviceFingerprint}</dd>
              <dt className="muted">Horodatage</dt><dd style={{ margin: 0 }}>{seal.tst?.label}</dd>
              <dt className="muted">Racine de Merkle</dt><dd className="mono" style={{ margin: 0 }}>{seal.root}</dd>
            </dl>
          </div>

          <div
            className={`dropzone stack ${over ? 'over' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setOver(true) }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => { e.preventDefault(); setOver(false); drop(Array.from(e.dataTransfer.files)) }}
          >
            <b>Vous avez reçu les fichiers ? Vérifiez qu'ils sont intacts.</b>
            <p className="small muted">Déposez-les ici : leur empreinte est recalculée et comparée aux {seal.f.length} empreintes scellées. Rien n'est envoyé.</p>
            <div><label className="btn btn-ghost" htmlFor="cmp"><Upload size={18} /> Choisir des fichiers</label></div>
            <input id="cmp" className="sr-only" type="file" multiple onChange={(e) => { drop(Array.from(e.target.files ?? [])); e.target.value = '' }} />
            {matches && (
              <div className="lines" style={{ textAlign: 'left' }}>
                {matches.map((m) => (
                  <div key={m.name} className={`line ${m.slot ? 'ok' : 'ko'}`}>
                    <span className="ic">{m.slot ? <Check size={16} /> : <Cross size={16} />}</span>
                    <div><b className="mono">{m.name}</b><div className="small muted">{m.slot ? `Intact : c'est la vue « ${SLOTS.find((s) => s.key === m.slot)?.label} » scellée.` : 'Ce fichier ne fait pas partie de la prise, ou il a été modifié.'}</div></div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="row">
            {ac && <Link className="btn btn-dark" to={`/registre/${ac.serial}`}>Ouvrir le dossier cabine</Link>}
            {ac && <FreshBadge at={seal.tst?.time} />}
            <button className="btn btn-ghost" onClick={() => { setSeal(null); setRes(null); nav('/verifier') }}>Vérifier un autre sceau</button>
          </div>
        </>
      )}
    </div>
  )
}
