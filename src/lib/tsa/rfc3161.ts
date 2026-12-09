// Prestataire RFC 3161 (Universign, Disig ou tout TSA qualifié eIDAS).
// Le navigateur n'appelle jamais le TSA directement : il envoie l'empreinte à notre fonction
// serveur (supabase/functions/timestamp), qui détient les identifiants du contrat et renvoie
// le TimeStampToken DER. La vérification complète (chaîne de certificats, liste de confiance UE)
// se fait côté serveur et avec `openssl ts -verify` ; le client contrôle l'empreinte et l'heure.
import { b64uDecode, b64uEncode } from '../encoding'
import type { TimestampAuthority, TimestampToken } from './types'
import { parseTimeStampToken } from './asn1'

export function rfc3161Authority(opts: { id: string; label: string; endpoint: string; qualified: boolean; apiKey?: string }): TimestampAuthority {
  return {
    id: opts.id,
    label: opts.label,
    qualified: opts.qualified,
    async stamp(digest) {
      const res = await fetch(opts.endpoint, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(opts.apiKey ? { authorization: `Bearer ${opts.apiKey}`, apikey: opts.apiKey } : {}),
        },
        body: JSON.stringify({ digest: b64uEncode(digest), authority: opts.id }),
      })
      if (!res.ok) throw new Error(`Horodatage refusé par le serveur (${res.status}).`)
      const { der } = (await res.json()) as { der: string }
      const info = parseTimeStampToken(b64uDecode(der))
      const tok: TimestampToken = {
        authority: opts.id,
        label: opts.label,
        qualified: opts.qualified,
        time: info.genTime,
        digest: b64uEncode(info.messageImprint),
        der,
      }
      if (tok.digest !== b64uEncode(digest)) throw new Error("Le jeton reçu ne porte pas sur notre empreinte.")
      return tok
    },
    async verify(token, digest) {
      if (!token.der) return { ok: false, detail: 'Jeton RFC 3161 absent.' }
      try {
        const info = parseTimeStampToken(b64uDecode(token.der))
        const same = b64uEncode(info.messageImprint) === b64uEncode(digest)
        if (!same) return { ok: false, detail: "Le jeton ne porte pas sur l'empreinte de ce manifeste." }
        if (Math.abs(info.genTime - token.time) > 1000) return { ok: false, detail: 'Heure du jeton incohérente.' }
        return { ok: true, detail: `Jeton RFC 3161 cohérent (${opts.label}). Chaîne de certificats vérifiée côté serveur.` }
      } catch (e) {
        return { ok: false, detail: `Jeton illisible : ${(e as Error).message}` }
      }
    },
  }
}
