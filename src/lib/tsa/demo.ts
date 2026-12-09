// Prestataire d'horodatage de DÉMONSTRATION.
// Il signe localement avec une clé publiée ici : il ne prouve rien juridiquement.
// Il existe pour que tout le parcours fonctionne sans contrat Universign.
import { b64uEncode, utf8 } from '../encoding'
import { concat, importPrivateJwk, signBytes, verifyBytes } from '../crypto'
import type { TimestampAuthority, TimestampToken } from './types'

export const DEMO_TSA_PUBLIC = {
  x: 'drxXMzlplgNJ9HGHvRMh35TYNefy3Kq9PjZpc7HC8iY',
  y: '5fgZ85YgrVlaSF7j8wEt2sGNUP4hqwAoLcZm1HHpIiU',
}

// Clé privée volontairement publique : démo uniquement.
const DEMO_TSA_PRIVATE: JsonWebKey = {
  kty: 'EC',
  crv: 'P-256',
  ...DEMO_TSA_PUBLIC,
  d: 'O99-Fu1450dqv5g2z4mPHdC2rxPLSD468HoEHMSoF4w',
}

const payload = (digest: string, time: number) => concat(utf8(digest), utf8('|'), utf8(String(time)))

const LABEL = 'Horodatage de démonstration (non qualifié)'

/** Utilisé aussi pour générer l'historique de démonstration à des dates passées. */
export async function demoStampAt(digest: Uint8Array, time: number): Promise<TimestampToken> {
  const d = b64uEncode(digest)
  const key = await importPrivateJwk(DEMO_TSA_PRIVATE)
  const sig = await signBytes(key, payload(d, time))
  return { authority: 'demo', label: LABEL, qualified: false, time, digest: d, sig }
}

export const demoAuthority: TimestampAuthority = {
  id: 'demo',
  label: LABEL,
  qualified: false,
  stamp: (digest) => demoStampAt(digest, Date.now()),
  async verify(token, digest) {
    if (token.digest !== b64uEncode(digest)) return { ok: false, detail: "Le jeton ne porte pas sur l'empreinte de ce manifeste." }
    if (!token.sig) return { ok: false, detail: 'Jeton sans signature.' }
    const ok = await verifyBytes(DEMO_TSA_PUBLIC, token.sig, payload(token.digest, token.time))
    return ok
      ? { ok: true, detail: 'Signature du prestataire de démonstration valide.' }
      : { ok: false, detail: 'Signature du prestataire invalide : jeton altéré.' }
  },
}
