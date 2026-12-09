// Lecteur DER minimal : extrait l'empreinte et l'heure (genTime) d'un TimeStampToken RFC 3161.
// Structure : ContentInfo { signedData { encapContentInfo { eContent = TSTInfo } } }
// TSTInfo ::= SEQUENCE { version, policy, messageImprint { alg, hashedMessage }, serialNumber, genTime, ... }

interface Node { tag: number; start: number; len: number; hdr: number }

function readNode(b: Uint8Array, pos: number): Node {
  const tag = b[pos]
  let len = b[pos + 1]
  let hdr = 2
  if (len & 0x80) {
    const n = len & 0x7f
    len = 0
    for (let i = 0; i < n; i++) len = (len << 8) | b[pos + 2 + i]
    hdr += n
  }
  return { tag, start: pos, len, hdr }
}

function children(b: Uint8Array, n: Node): Node[] {
  const out: Node[] = []
  let p = n.start + n.hdr
  const end = p + n.len
  while (p < end) {
    const c = readNode(b, p)
    out.push(c)
    p = c.start + c.hdr + c.len
  }
  return out
}

const body = (b: Uint8Array, n: Node) => b.subarray(n.start + n.hdr, n.start + n.hdr + n.len)

function parseGeneralizedTime(s: string): number {
  // AAAAMMJJhhmmss[.fff]Z
  const m = s.match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(?:\.(\d+))?Z$/)
  if (!m) throw new Error(`genTime illisible : ${s}`)
  const ms = m[7] ? Number(m[7].padEnd(3, '0').slice(0, 3)) : 0
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6], ms)
}

/** Trouve TSTInfo en descendant ContentInfo → SignedData → encapContentInfo → [0] → OCTET STRING. */
export function parseTimeStampToken(der: Uint8Array): { messageImprint: Uint8Array; genTime: number } {
  let root = readNode(der, 0)
  // Une TimeStampResp complète commence par { status, timeStampToken } : on accepte les deux formes.
  let kids = children(der, root)
  if (kids.length === 2 && kids[0].tag === 0x30 && kids[1].tag === 0x30) root = kids[1]
  kids = children(der, root) // ContentInfo: OID, [0]
  const explicit = kids[1]
  const signedData = children(der, explicit)[0]
  const sd = children(der, signedData)
  const encap = sd[2]
  const encapKids = children(der, encap)
  const octetWrapper = children(der, encapKids[1])[0]
  const tstBytes = body(der, octetWrapper)
  const tst = readNode(tstBytes, 0)
  const f = children(tstBytes, tst)
  const imprint = children(tstBytes, f[2])
  const hashed = body(tstBytes, imprint[1])
  const genTime = parseGeneralizedTime(new TextDecoder().decode(body(tstBytes, f[4])))
  return { messageImprint: new Uint8Array(hashed), genTime }
}
