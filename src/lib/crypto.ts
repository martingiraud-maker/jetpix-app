// Empreintes, arbre de Merkle et clé de l'appareil (ECDSA P-256 via WebCrypto).
import { get, set } from 'idb-keyval'
import { b64uDecode, b64uEncode, buf, bytesToHex, utf8 } from './encoding'

export async function sha256(data: ArrayBuffer | Uint8Array): Promise<Uint8Array> {
  const input = data instanceof Uint8Array ? buf(data) : data
  return new Uint8Array(await crypto.subtle.digest('SHA-256', input))
}

export async function sha256Hex(data: ArrayBuffer | Uint8Array): Promise<string> {
  return bytesToHex(await sha256(data))
}

/** Empreinte d'un fichier, lu par blocs pour afficher la progression. */
export async function hashFile(file: Blob, onProgress?: (p: number) => void): Promise<Uint8Array> {
  // WebCrypto n'a pas d'API incrémentale : on lit tout, mais on signale la lecture.
  const reader = file.stream().getReader()
  const chunks: Uint8Array[] = []
  let read = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    read += value.byteLength
    onProgress?.(Math.min(0.95, read / file.size))
  }
  const all = new Uint8Array(read)
  let o = 0
  for (const c of chunks) { all.set(c, o); o += c.byteLength }
  const h = await sha256(all)
  onProgress?.(1)
  return h
}

/** Racine de Merkle (SHA-256, feuilles préfixées 0x00, nœuds 0x01, dernier nœud dupliqué). */
export async function merkleRoot(leaves: Uint8Array[]): Promise<Uint8Array> {
  if (leaves.length === 0) return sha256(new Uint8Array())
  let level = await Promise.all(leaves.map((l) => sha256(concat(new Uint8Array([0]), l))))
  while (level.length > 1) {
    const next: Uint8Array[] = []
    for (let i = 0; i < level.length; i += 2) {
      const a = level[i]
      const b = level[i + 1] ?? level[i]
      next.push(await sha256(concat(new Uint8Array([1]), a, b)))
    }
    level = next
  }
  return level[0]
}

export function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.byteLength, 0))
  let o = 0
  for (const p of parts) { out.set(p, o); o += p.byteLength }
  return out
}

const EC = { name: 'ECDSA', namedCurve: 'P-256' } as const
const SIG = { name: 'ECDSA', hash: 'SHA-256' } as const

export interface PublicKeyXY { x: string; y: string }

export interface DeviceIdentity {
  privateKey: CryptoKey
  publicKey: PublicKeyXY
  fingerprint: string
  createdAt: number
}

/**
 * Clé de l'appareil : générée une fois, non exportable, conservée dans IndexedDB.
 * En production (app native), elle vit dans l'enclave sécurisée (Keystore / Secure Enclave)
 * et sa clé publique est enrôlée par JetPix pour la station.
 */
let memo: DeviceIdentity | undefined

export async function getDeviceIdentity(): Promise<DeviceIdentity> {
  if (memo) return memo
  let existing: DeviceIdentity | undefined
  try { existing = await get<DeviceIdentity>('jetpix.device.v1') } catch { existing = undefined }
  if (existing?.privateKey) return (memo = existing)
  const pair = await crypto.subtle.generateKey(EC, false, ['sign', 'verify'])
  const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey)
  const publicKey = { x: jwk.x!, y: jwk.y! }
  const id: DeviceIdentity = {
    privateKey: pair.privateKey,
    publicKey,
    fingerprint: await keyFingerprint(publicKey),
    createdAt: Date.now(),
  }
  try { await set('jetpix.device.v1', id) } catch { /* pas d'IndexedDB : clé de session */ }
  return (memo = id)
}

export async function keyFingerprint(pk: PublicKeyXY): Promise<string> {
  const h = await sha256(concat(b64uDecode(pk.x), b64uDecode(pk.y)))
  const hex = bytesToHex(h).toUpperCase()
  return `${hex.slice(0, 4)}·${hex.slice(4, 8)}·${hex.slice(8, 12)}·${hex.slice(12, 16)}`
}

export async function signBytes(key: CryptoKey, data: Uint8Array): Promise<string> {
  return b64uEncode(await crypto.subtle.sign(SIG, key, buf(data)))
}

export async function importPublicKey(pk: PublicKeyXY): Promise<CryptoKey> {
  return crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: pk.x, y: pk.y, ext: true }, EC, true, ['verify'])
}

export async function importPrivateJwk(jwk: JsonWebKey): Promise<CryptoKey> {
  return crypto.subtle.importKey('jwk', jwk, EC, false, ['sign'])
}

export async function verifyBytes(pk: PublicKeyXY, sigB64u: string, data: Uint8Array): Promise<boolean> {
  try {
    const key = await importPublicKey(pk)
    return await crypto.subtle.verify(SIG, key, buf(b64uDecode(sigB64u)), buf(data))
  } catch {
    return false
  }
}

export const textBytes = utf8
