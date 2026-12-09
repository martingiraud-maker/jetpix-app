// Données de démonstration : stations, appareils, historique de prises réellement scellées.
import { createSeal, sealUrl } from '../seal'
import { demoStampAt } from '../tsa/demo'
import { sha256 } from '../crypto'
import { utf8 } from '../encoding'
import { SLOTS, type Aircraft, type Capture, type Mission, type Station } from '../types'
import { getDb, setDb } from './db'

const DAY = 86_400_000

export const SEED_STATIONS: Station[] = [
  { code: 'LPPT', name: 'Lisbonne Humberto Delgado', city: 'Lisbonne', country: 'Portugal', lat: 38.7813, lon: -9.1359, radiusKm: 3, handler: 'Handler partenaire LPPT', cameras: ['IXE5-0001-LIS'], active: true, capturesCount: 0 },
  { code: 'LPCS', name: 'Cascais Tires', city: 'Cascais', country: 'Portugal', lat: 38.7256, lon: -9.3553, radiusKm: 2, handler: 'Handler partenaire LPCS', cameras: ['IXE5-0002-CAS'], active: true, capturesCount: 0 },
  { code: 'LFPB', name: 'Paris-Le Bourget', city: 'Paris', country: 'France', lat: 48.9694, lon: 2.4414, radiusKm: 3, handler: 'Handler partenaire LFPB', cameras: ['IXE5-0003-PAR'], active: true, capturesCount: 0 },
  { code: 'LFMN', name: "Nice Côte d'Azur", city: 'Nice', country: 'France', lat: 43.6584, lon: 7.2159, radiusKm: 3, handler: 'Handler partenaire LFMN', cameras: ['IXE5-0004-NCE'], active: true, capturesCount: 0 },
  { code: 'LSGG', name: 'Genève Cointrin', city: 'Genève', country: 'Suisse', lat: 46.2381, lon: 6.109, radiusKm: 3, handler: 'Handler partenaire LSGG', cameras: ['RTZ1-0005-GVA'], active: true, capturesCount: 0 },
  { code: 'LEBL', name: 'Barcelone El Prat', city: 'Barcelone', country: 'Espagne', lat: 41.2971, lon: 2.0785, radiusKm: 3, handler: 'En recrutement', cameras: [], active: false, capturesCount: 0 },
  { code: 'EGGW', name: 'Londres Luton', city: 'Londres', country: 'Royaume-Uni', lat: 51.8747, lon: -0.3683, radiusKm: 3, handler: 'En recrutement', cameras: [], active: false, capturesCount: 0 },
  { code: 'OMDW', name: 'Dubaï Al Maktoum', city: 'Dubaï', country: 'Émirats arabes unis', lat: 24.8962, lon: 55.1614, radiusKm: 4, handler: 'Ouverture prévue', cameras: [], active: false, capturesCount: 0 },
]

const now = Date.now()
const ago = (d: number) => now - d * DAY

export const SEED_AIRCRAFT: (Aircraft & { history: { days: number; station: string; wear: number; rejected?: string }[] })[] = [
  { serial: '50500612', manufacturer: 'Embraer', model: 'Phenom 300E', year: 2019, registrations: [{ reg: 'D-CPHX', from: ago(2400), to: ago(900) }, { reg: 'CS-PHX', from: ago(900), to: null }], base: 'LPCS', operator: 'Atlântico Jet (démo)', seats: 8, cabinTone: '#b89b72', plan: 'charter',
    history: [{ days: 41, station: 'LPCS', wear: 0.35 }, { days: 222, station: 'LPCS', wear: 0.25 }, { days: 228, station: 'LPCS', wear: 0.25, rejected: 'Protocole dépassé : sceau obtenu après 9 min 12 s.' }, { days: 401, station: 'LPPT', wear: 0.15 }] },
  { serial: '312', manufacturer: 'Dassault', model: 'Falcon 2000LXS', year: 2017, registrations: [{ reg: 'F-HLXS', from: ago(3000), to: null }], base: 'LFPB', operator: 'Aérien Privé (démo)', seats: 10, cabinTone: '#d8cbb3', plan: 'vente',
    history: [{ days: 9, station: 'LFPB', wear: 0.3 }, { days: 191, station: 'LFPB', wear: 0.22 }, { days: 372, station: 'LFPB', wear: 0.18 }] },
  { serial: '20844', manufacturer: 'Bombardier', model: 'Challenger 350', year: 2018, registrations: [{ reg: 'N350CX', from: ago(2600), to: ago(1200) }, { reg: '9H-CLX', from: ago(1200), to: null }], base: 'LSGG', operator: 'Alpine Wings (démo)', seats: 9, cabinTone: '#8a6a50', plan: 'charter',
    history: [{ days: 251, station: 'LSGG', wear: 0.45 }, { days: 430, station: 'LSGG', wear: 0.4 }] },
  { serial: '4312', manufacturer: 'Gulfstream', model: 'G450', year: 2012, registrations: [{ reg: 'M-YGLF', from: ago(2000), to: null }], base: 'LFMN', operator: 'Riviera Air (démo)', seats: 14, cabinTone: '#c7b08a', plan: 'vente',
    history: [{ days: 420, station: 'LFMN', wear: 0.6 }] },
  { serial: '560-6201', manufacturer: 'Cessna', model: 'Citation XLS+', year: 2021, registrations: [{ reg: 'CS-DXL', from: ago(1500), to: null }], base: 'LPPT', operator: 'Atlântico Jet (démo)', seats: 9, cabinTone: '#a88866', plan: 'enhanced',
    history: [{ days: 5, station: 'LPPT', wear: 0.12 }, { days: 186, station: 'LPPT', wear: 0.08 }] },
  { serial: '55000088', manufacturer: 'Embraer', model: 'Legacy 500', year: 2016, registrations: [{ reg: 'OY-LGC', from: ago(3200), to: ago(600) }, { reg: 'CS-LGC', from: ago(600), to: null }], base: 'LPPT', operator: 'Atlântico Jet (démo)', seats: 10, cabinTone: '#9c7c5c', plan: 'charter',
    history: [{ days: 152, station: 'LPPT', wear: 0.4 }, { days: 340, station: 'LPPT', wear: 0.33 }] },
  { serial: '101', manufacturer: 'Pilatus', model: 'PC-24', year: 2018, registrations: [{ reg: 'HB-VPX', from: ago(2200), to: null }], base: 'LSGG', operator: 'Alpine Wings (démo)', seats: 8, cabinTone: '#bfae94', plan: null, history: [] },
  { serial: '9654', manufacturer: 'Bombardier', model: 'Global 6000', year: 2015, registrations: [{ reg: 'A6-GLX', from: ago(1800), to: null }], base: 'OMDW', operator: 'Gulf Executive (démo)', seats: 13, cabinTone: '#d2c2a4', plan: null, history: [] },
]

const AGENTS: Record<string, string> = { LPPT: 'A. Costa', LPCS: 'R. Mendes', LFPB: 'C. Laurent', LFMN: 'J. Rossi', LSGG: 'M. Keller' }

function regAt(a: Aircraft, t: number) {
  return a.registrations.find((r) => r.from <= t && (r.to === null || r.to > t))?.reg ?? a.registrations.at(-1)!.reg
}

let seeding: Promise<void> | null = null

export function ensureSeed(): Promise<void> {
  if (getDb().seeded) return Promise.resolve()
  seeding ??= doSeed()
  return seeding
}

async function doSeed() {
  const captures: Capture[] = []
  let seed = 7
  for (const ac of SEED_AIRCRAFT) {
    for (const h of ac.history) {
      const day = new Date(ago(h.days)); day.setHours(9, 0, 0, 0)
      const t0 = day.getTime() + ((seed * 37) % 480) * 60_000
      const st = SEED_STATIONS.find((s) => s.code === h.station)!
      const dur = h.rejected ? 9 * 60_000 + 12_000 : (5 + (seed % 3)) * 60_000 + (seed * 7919) % 50_000
      const files = await Promise.all(
        SLOTS.map(async (s, i) => {
          const demo = { seed: seed * 31 + i, tone: ac.cabinTone, wear: h.wear }
          const hash = await sha256(utf8(`jetpix-demo|${ac.serial}|${t0}|${s.key}|${demo.seed}`))
          return { slot: s.key, kind: s.kind, hash, takenAt: t0 + 60_000 + i * 15_000, demo }
        }),
      )
      seed++
      const reg = regAt(ac, t0)
      const base = {
        serial: ac.serial, reg, station: st.code, agent: AGENTS[st.code] ?? 'Agent', startedAt: t0,
        files: files.map((f) => ({ slot: f.slot, kind: f.kind, hash: '', takenAt: f.takenAt, source: 'demo' as const, demo: f.demo })),
      }
      if (h.rejected) {
        captures.push({ ...base, id: `REJ-${ac.serial}-${h.days}`, endedAt: t0 + dur, status: 'rejected', reason: h.rejected })
        continue
      }
      const seal = await createSeal(
        { serial: ac.serial, reg, aircraftType: `${ac.manufacturer} ${ac.model}`, station: st.code, agent: base.agent, startedAt: t0, capturedAt: t0 + dur - 15_000, geo: [st.lat, st.lon], files },
        undefined,
        (d) => demoStampAt(d, t0 + dur),
      )
      captures.push({
        ...base,
        files: base.files.map((f, i) => ({ ...f, hash: seal.f[i][2] })),
        id: seal.id, endedAt: t0 + dur, status: 'sealed', seal, sealUrl: sealUrl(seal),
      })
    }
  }
  const missions: Mission[] = [
    { id: 'MIS-LGC-01', serial: '55000088', reg: 'CS-LGC', station: 'LPPT', slot: now + 2 * 3600_000, orderedBy: 'Atlântico Jet (démo)', kind: 'standard', status: 'planned' },
    { id: 'MIS-PHX-02', serial: '50500612', reg: 'CS-PHX', station: 'LPCS', slot: now + 26 * 3600_000, orderedBy: 'Atlântico Jet (démo)', kind: 'standard', status: 'planned' },
    { id: 'MIS-CLX-03', serial: '20844', reg: '9H-CLX', station: 'LSGG', slot: now + 3 * DAY, orderedBy: 'Broker (démo)', kind: 'standard', status: 'planned' },
  ]
  const stations = SEED_STATIONS.map((s) => ({ ...s, capturesCount: captures.filter((c) => c.station === s.code && c.status === 'sealed').length }))
  setDb((s) => ({
    ...s,
    stations,
    aircraft: SEED_AIRCRAFT.map(({ history: _h, ...a }) => a),
    captures,
    missions,
    kitOrders: [],
    seeded: true,
  }), ['stations', 'aircraft', 'captures', 'missions'])
}
