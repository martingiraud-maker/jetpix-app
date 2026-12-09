import { describe, expect, it } from 'vitest'
import { createSeal, decodeSeal, encodeSeal, verifySeal } from '../seal'
import { sha256 } from '../crypto'
import { utf8 } from '../encoding'
import { freshness } from '../freshness'
import { demoStampAt } from '../tsa/demo'

const DAY = 86_400_000

async function sample() {
  const t0 = Date.now() - 5 * 60_000
  const files = await Promise.all(['plate', 'entry', 'cockpit'].map(async (slot, i) => ({ slot, kind: 'pano' as const, hash: await sha256(utf8(slot)), takenAt: t0 + i * 1000 })))
  return createSeal({ serial: '50500612', reg: 'CS-PHX', aircraftType: 'Embraer Phenom 300E', station: 'LPCS', agent: 'Test', startedAt: t0, capturedAt: t0 + 4 * 60_000, geo: [38.72, -9.35], files }, undefined, (d) => demoStampAt(d, t0 + 4.5 * 60_000))
}

describe('sceau', () => {
  it('se vérifie après un aller-retour par URL', async () => {
    const s = decodeSeal(encodeSeal(await sample()))
    const v = await verifySeal(s)
    expect(v.ok).toBe(true)
    expect(s.id).toMatch(/^JPX-[0-9A-Z]{4}-[0-9A-Z]{4}$/)
  })
  it("détecte une immatriculation modifiée", async () => {
    const s = await sample()
    const v = await verifySeal({ ...s, reg: 'F-FAKE' })
    expect(v.ok).toBe(false)
    expect(v.lines.find((l) => l.key === 'device')!.ok).toBe(false)
  })
  it("détecte une empreinte de fichier remplacée", async () => {
    const s = await sample()
    const f = s.f.map((x, i) => (i === 1 ? [x[0], x[1], s.f[0][2], x[3]] : x)) as typeof s.f
    expect((await verifySeal({ ...s, f })).ok).toBe(false)
  })
  it('détecte un horodatage déplacé', async () => {
    const s = await sample()
    expect((await verifySeal({ ...s, tst: { ...s.tst!, time: s.tst!.time - DAY } })).ok).toBe(false)
  })
  it('rejette un protocole de plus de 8 minutes', async () => {
    const s = await sample()
    const late = await createSeal({ serial: s.sn, reg: s.reg, aircraftType: s.ac, station: s.st, agent: s.ag, startedAt: s.t0, capturedAt: s.t0 + 60_000, geo: null, files: s.f.map((x) => ({ slot: x[0], kind: x[1], hash: new Uint8Array(Buffer.from(x[2], 'base64url')), takenAt: x[3] })) }, undefined, (d) => demoStampAt(d, s.t0 + 9 * 60_000))
    const v = await verifySeal(late)
    expect(v.lines.find((l) => l.key === 'protocol')!.ok).toBe(false)
  })
})

describe('fraîcheur', () => {
  it('suit les seuils 6 et 12 mois', () => {
    const now = Date.now()
    expect(freshness(now - 10 * DAY, now).level).toBe('fresh')
    expect(freshness(now - 200 * DAY, now).level).toBe('aging')
    expect(freshness(now - 400 * DAY, now).level).toBe('expired')
    expect(freshness(null).level).toBe('none')
  })
})
