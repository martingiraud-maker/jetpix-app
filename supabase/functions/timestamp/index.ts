// Fonction serveur d'horodatage (Supabase Edge Function, Deno).
// Reçoit l'empreinte SHA-256 du manifeste, construit une TimeStampReq RFC 3161,
// l'envoie au prestataire qualifié eIDAS (Universign, Disig…) et renvoie le jeton.
// Les identifiants du contrat restent ici, jamais dans le navigateur.
//
// Secrets (supabase secrets set …) :
//   TSA_URL       URL RFC 3161 fournie avec le contrat (ex. Universign)
//   TSA_USER      identifiant (authentification HTTP Basic), si exigé
//   TSA_PASSWORD  mot de passe, si exigé

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, apikey, content-type',
  'access-control-allow-methods': 'POST, OPTIONS',
}

function b64uDecode(s: string): Uint8Array {
  const pad = s.length % 4 ? '='.repeat(4 - (s.length % 4)) : ''
  return Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + pad), (c) => c.charCodeAt(0))
}
function b64uEncode(b: Uint8Array): string {
  let s = ''
  for (const x of b) s += String.fromCharCode(x)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

// ——— DER minimal ———
function len(n: number): number[] {
  if (n < 0x80) return [n]
  const out: number[] = []
  while (n > 0) { out.unshift(n & 0xff); n >>= 8 }
  return [0x80 | out.length, ...out]
}
const tlv = (tag: number, body: Uint8Array | number[]) => new Uint8Array([tag, ...len(body.length), ...body])
const cat = (...p: Uint8Array[]) => { const o = new Uint8Array(p.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of p) { o.set(x, i); i += x.length } return o }

const SHA256_OID = new Uint8Array([0x06, 0x09, 0x60, 0x86, 0x48, 0x01, 0x65, 0x03, 0x04, 0x02, 0x01])

export function timeStampReq(digest: Uint8Array): Uint8Array {
  const nonce = crypto.getRandomValues(new Uint8Array(8)); nonce[0] &= 0x7f
  const alg = tlv(0x30, cat(SHA256_OID, new Uint8Array([0x05, 0x00])))
  const imprint = tlv(0x30, cat(alg, tlv(0x04, digest)))
  return tlv(0x30, cat(new Uint8Array([0x02, 0x01, 0x01]), imprint, tlv(0x02, nonce), new Uint8Array([0x01, 0x01, 0xff])))
}

/** Statut PKI de la réponse : 0 (granted) ou 1 (grantedWithMods) acceptés. */
function responseStatus(der: Uint8Array): number {
  // SEQUENCE { SEQUENCE status { INTEGER … } … }
  let p = 1; p += der[p] & 0x80 ? 1 + (der[p] & 0x7f) : 1 // en-tête externe
  p += 1; p += der[p] & 0x80 ? 1 + (der[p] & 0x7f) : 1 // en-tête PKIStatusInfo
  return der[p] === 0x02 ? der[p + 2] : -1
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors })
  if (req.method !== 'POST') return new Response('Méthode non autorisée', { status: 405, headers: cors })
  const url = Deno.env.get('TSA_URL')
  if (!url) return Response.json({ error: 'TSA_URL non configuré' }, { status: 500, headers: cors })
  const { digest } = (await req.json()) as { digest: string }
  const d = b64uDecode(digest ?? '')
  if (d.length !== 32) return Response.json({ error: 'Empreinte SHA-256 attendue' }, { status: 400, headers: cors })

  const user = Deno.env.get('TSA_USER'), pass = Deno.env.get('TSA_PASSWORD')
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/timestamp-query',
      ...(user ? { authorization: `Basic ${btoa(`${user}:${pass ?? ''}`)}` } : {}),
    },
    body: timeStampReq(d),
  })
  if (!res.ok) return Response.json({ error: `TSA ${res.status}` }, { status: 502, headers: cors })
  const der = new Uint8Array(await res.arrayBuffer())
  const status = responseStatus(der)
  if (status !== 0 && status !== 1) return Response.json({ error: `Horodatage refusé (statut ${status})` }, { status: 502, headers: cors })
  return Response.json({ der: b64uEncode(der) }, { headers: cors })
})
