// Base locale réactive. Toutes les vues lisent ici ; la synchronisation Supabase (sync.ts)
// remplit et pousse les mêmes collections quand VITE_SUPABASE_URL est configuré.
import { useSyncExternalStore } from 'react'
import { del, get, set } from 'idb-keyval'
import type { Aircraft, Capture, KitOrder, Mission, Station } from '../types'

export interface DbState {
  version: number
  stations: Station[]
  aircraft: Aircraft[]
  captures: Capture[]
  missions: Mission[]
  kitOrders: KitOrder[]
  profile: { name: string; station: string; org: string }
  seeded: boolean
}

const KEY = 'jetpix.db.v1'
const empty: DbState = {
  version: 1, stations: [], aircraft: [], captures: [], missions: [], kitOrders: [],
  profile: { name: 'Agent démo', station: 'LPPT', org: 'Atlântico Jet (démo)' }, seeded: false,
}

let state: DbState = load()
const listeners = new Set<() => void>()
type ChangeHook = (table: keyof DbState, rows: unknown[]) => void
const hooks = new Set<ChangeHook>()

function load(): DbState {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return { ...empty, ...(JSON.parse(raw) as DbState) }
  } catch { /* stockage indisponible : base en mémoire */ }
  return structuredClone(empty)
}

function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* quota ou mode privé */ }
}

export function getDb(): DbState { return state }

export function setDb(update: (s: DbState) => DbState, changed?: (keyof DbState)[]) {
  state = update(state)
  persist()
  listeners.forEach((l) => l())
  changed?.forEach((t) => hooks.forEach((h) => h(t, state[t] as unknown[])))
}

export function onChange(h: ChangeHook) { hooks.add(h); return () => hooks.delete(h) }

export function useDb<T>(select: (s: DbState) => T): T {
  return useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => listeners.delete(cb) },
    () => select(state),
  )
}

export async function resetDb() {
  try { localStorage.removeItem(KEY) } catch { /* rien */ }
  for (const c of state.captures) for (const f of c.files) if (f.imageKey) await del(f.imageKey).catch(() => {})
  state = structuredClone(empty)
  listeners.forEach((l) => l())
}

// ——— Images (aperçus) dans IndexedDB ———
export const putImage = (key: string, blob: Blob) => set(`img:${key}`, blob)
export const getImage = (key: string) => get<Blob>(`img:${key}`)

// ——— Requêtes ———
export const currentReg = (a: Aircraft) => a.registrations.find((r) => r.to === null)?.reg ?? a.registrations.at(-1)?.reg ?? '—'

export function capturesOf(s: DbState, serial: string): Capture[] {
  return s.captures.filter((c) => c.serial === serial).sort((a, b) => b.endedAt - a.endedAt)
}

export function lastSealed(s: DbState, serial: string): Capture | undefined {
  return capturesOf(s, serial).find((c) => c.status === 'sealed')
}

export function findAircraft(s: DbState, q: string): Aircraft[] {
  const n = q.trim().toUpperCase().replace(/\s+/g, '')
  if (!n) return s.aircraft
  return s.aircraft.filter((a) =>
    a.serial.toUpperCase().includes(n) ||
    a.registrations.some((r) => r.reg.replace('-', '').includes(n.replace('-', ''))) ||
    `${a.manufacturer} ${a.model}`.toUpperCase().replace(/\s+/g, '').includes(n),
  )
}

export const uid = (p: string) => `${p}-${Date.now().toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 6).toUpperCase()}`
