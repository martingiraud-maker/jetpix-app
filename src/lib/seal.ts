// Le sceau JetPix : manifeste signé par l'appareil + jeton d'horodatage sur l'empreinte du manifeste.
// Il est autoporteur : tout le nécessaire pour le vérifier tient dans l'URL / le QR code,
// sans base de données ni compte. « Le sceau se vérifie sans nous. »
import { b64uDecode, b64uEncode, bytesToHex, fromUtf8, utf8 } from './encoding'
import { getDeviceIdentity, keyFingerprint, merkleRoot, sha256, signBytes, verifyBytes, type PublicKeyXY } from './crypto'
import { activeAuthority, authorityFor, type TimestampToken } from './tsa'
import type { ShotKind } from './types'

export const SEAL_VERSION = 1

export interface SealPayload {
  v: number
  id: string
  sn: string // n° de série
  reg: string // immatriculation
  ac: string // type d'appareil
  st: string // code station (OACI)
  ag: string // agent
  t0: number // début du protocole
  t1: number // fin de capture (avant scellement)
  geo: [number, number] | null
  f: [string, ShotKind, string, number][] // [créneau, type, empreinte b64u, heure de prise]
  root: string // racine de Merkle b64u
  app: string
  dk: PublicKeyXY // clé publique de l'appareil
  ds?: string // signature de l'appareil
  tst?: TimestampToken
}

/** Sérialisation canonique : ordre de clés fixe, sans ds ni tst. */
function canonicalCore(p: SealPayload): Uint8Array {
  const core = {
    v: p.v, id: p.id, sn: p.sn, reg: p.reg, ac: p.ac, st: p.st, ag: p.ag, t0: p.t0, t1: p.t1,
    geo: p.geo, f: p.f, root: p.root, app: p.app, dk: { x: p.dk.x, y: p.dk.y },
  }
  return utf8(JSON.stringify(core))
}

function canonicalSigned(p: SealPayload): Uint8Array {
  return utf8(JSON.stringify({ core: fromUtf8(canonicalCore(p)), ds: p.ds }))
}

export function sealIdFromRoot(root: Uint8Array): string {
  const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ' // Crockford, sans I L O U
  let bits = ''
  for (const b of root.slice(0, 5)) bits += b.toString(2).padStart(8, '0')
  let s = ''
  for (let i = 0; i < 40; i += 5) s += alphabet[parseInt(bits.slice(i, i + 5), 2)]
  return `JPX-${s.slice(0, 4)}-${s.slice(4, 8)}`
}

export interface SealInput {
  serial: string
  reg: string
  aircraftType: string
  station: string
  agent: string
  startedAt: number
  capturedAt: number
  geo: [number, number] | null
  files: { slot: string; kind: ShotKind; hash: Uint8Array; takenAt: number }[]
}

export type SealStep = 'merkle' | 'sign' | 'timestamp' | 'done'

export async function createSeal(
  input: SealInput,
  onStep?: (s: SealStep) => void,
  stamp: (digest: Uint8Array) => Promise<TimestampToken> = (d) => activeAuthority.stamp(d),
): Promise<SealPayload> {
  onStep?.('merkle')
  const root = await merkleRoot(input.files.map((f) => f.hash))
  const device = await getDeviceIdentity()
  const p: SealPayload = {
    v: SEAL_VERSION,
    id: sealIdFromRoot(root),
    sn: input.serial,
    reg: input.reg,
    ac: input.aircraftType,
    st: input.station,
    ag: input.agent,
    t0: input.startedAt,
    t1: input.capturedAt,
    geo: input.geo ? [round(input.geo[0]), round(input.geo[1])] : null,
    f: input.files.map((f) => [f.slot, f.kind, b64uEncode(f.hash), f.takenAt]),
    root: b64uEncode(root),
    app: 'jetpix-web/0.1',
    dk: device.publicKey,
  }
  onStep?.('sign')
  p.ds = await signBytes(device.privateKey, canonicalCore(p))
  onStep?.('timestamp')
  const manifestDigest = await sha256(canonicalSigned(p))
  p.tst = await stamp(manifestDigest)
  onStep?.('done')
  return p
}

const round = (n: number) => Math.round(n * 1e4) / 1e4

// ——— Encodage URL / QR ———

export function encodeSeal(p: SealPayload): string {
  return b64uEncode(utf8(JSON.stringify(p)))
}

export function decodeSeal(s: string): SealPayload {
  const p = JSON.parse(fromUtf8(b64uDecode(s.trim()))) as SealPayload
  if (p.v !== SEAL_VERSION) throw new Error(`Version de sceau inconnue : ${p.v}`)
  return p
}

/** URL absolue de l'app, quel que soit le chemin de publication. */
export const appUrl = (path: string) => `${location.origin}${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`

export function sealUrl(p: SealPayload): string {
  return appUrl(`v#${encodeSeal(p)}`)
}

// ——— Vérification ———

export interface CheckLine {
  key: string
  label: string
  ok: boolean
  detail: string
}

export interface SealVerification {
  ok: boolean
  qualified: boolean
  lines: CheckLine[]
  deviceFingerprint: string
  durationMs: number
}

export async function verifySeal(p: SealPayload): Promise<SealVerification> {
  const lines: CheckLine[] = []

  const root = await merkleRoot(p.f.map((f) => b64uDecode(f[2])))
  const rootOk = b64uEncode(root) === p.root && sealIdFromRoot(root) === p.id
  lines.push({
    key: 'root',
    label: 'Empreintes des fichiers',
    ok: rootOk,
    detail: rootOk
      ? `${p.f.length} empreintes SHA-256 cohérentes avec la racine ${bytesToHex(root).slice(0, 12)}…`
      : 'La liste des empreintes ne correspond pas à la racine scellée.',
  })

  const sigOk = !!p.ds && (await verifyBytes(p.dk, p.ds, canonicalCore(p)))
  lines.push({
    key: 'device',
    label: "Signature de l'appareil",
    ok: sigOk,
    detail: sigOk ? 'Manifeste signé par la clé enrôlée de la station, non modifié depuis.' : 'Signature absente ou invalide : le manifeste a été modifié.',
  })

  let tsaOk = false
  if (p.tst) {
    const digest = await sha256(canonicalSigned(p))
    const r = await authorityFor(p.tst).verify(p.tst, digest)
    tsaOk = r.ok
    lines.push({ key: 'tsa', label: 'Horodatage', ok: r.ok, detail: `${r.detail} ${p.tst.label}.` })
  } else {
    lines.push({ key: 'tsa', label: 'Horodatage', ok: false, detail: 'Aucun jeton d’horodatage.' })
  }

  const durationMs = (p.tst?.time ?? p.t1) - p.t0
  const inWindow = durationMs > 0 && durationMs <= 8 * 60_000 && p.f.every((f) => f[3] >= p.t0 - 1000 && f[3] <= (p.tst?.time ?? p.t1) + 1000)
  lines.push({
    key: 'protocol',
    label: 'Protocole 8 minutes',
    ok: inWindow,
    detail: inWindow
      ? `Scellé ${fmtDuration(durationMs)} après le déclenchement, toutes les vues prises dans la fenêtre.`
      : 'Durée hors protocole ou fichier pris hors de la fenêtre.',
  })

  return {
    ok: rootOk && sigOk && tsaOk && inWindow,
    qualified: !!p.tst?.qualified,
    lines,
    deviceFingerprint: await keyFingerprint(p.dk),
    durationMs,
  }
}

/** Compare des fichiers déposés par un visiteur avec les empreintes scellées. */
export async function matchFiles(p: SealPayload, files: File[]): Promise<{ name: string; slot: string | null }[]> {
  const index = new Map(p.f.map((f) => [f[2], f[0]]))
  return Promise.all(
    files.map(async (file) => {
      const h = b64uEncode(await sha256(await file.arrayBuffer()))
      return { name: file.name, slot: index.get(h) ?? null }
    }),
  )
}

export function fmtDuration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  return `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`
}
