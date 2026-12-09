// Synchronisation optionnelle avec Supabase (Postgres hébergé dans l'UE).
// Sans VITE_SUPABASE_URL, l'app tourne en mode démo local (navigateur).
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { getDb, onChange, setDb, type DbState } from './db'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const backend: 'supabase' | 'local' = url && anon ? 'supabase' : 'local'
export const supabase: SupabaseClient | null = url && anon ? createClient(url, anon) : null

const TABLES: Record<string, { table: string; key: string }> = {
  stations: { table: 'stations', key: 'code' },
  aircraft: { table: 'aircraft', key: 'serial' },
  captures: { table: 'captures', key: 'id' },
  missions: { table: 'missions', key: 'id' },
  kitOrders: { table: 'kit_orders', key: 'id' },
}

/** Ligne SQL : la clé, quelques colonnes indexées, et l'objet complet en jsonb. */
function toRow(name: string, o: Record<string, unknown>) {
  const { key } = TABLES[name]
  const row: Record<string, unknown> = { [key]: o[key], data: o }
  if (name === 'captures') Object.assign(row, { serial: o.serial, status: o.status, ended_at: new Date(o.endedAt as number).toISOString() })
  if (name === 'missions') Object.assign(row, { serial: o.serial, station: o.station, status: o.status })
  if (name === 'kitOrders') Object.assign(row, { station: o.station, status: o.status })
  return row
}

export async function startSync(): Promise<void> {
  if (!supabase) return
  const loaded: Partial<DbState> = {}
  for (const [name, { table }] of Object.entries(TABLES)) {
    const { data, error } = await supabase.from(table).select('data')
    if (error) { console.warn(`[jetpix] lecture ${table} :`, error.message); continue }
    ;(loaded as Record<string, unknown>)[name] = (data ?? []).map((r: { data: unknown }) => r.data)
  }
  const hasData = (loaded.aircraft?.length ?? 0) > 0
  if (hasData) setDb((s) => ({ ...s, ...loaded, seeded: true }))
  onChange(async (name, rows) => {
    const t = TABLES[name as string]
    if (!t || !supabase) return
    const { error } = await supabase.from(t.table).upsert(rows.map((r) => toRow(name as string, r as Record<string, unknown>)))
    if (error) console.warn(`[jetpix] écriture ${t.table} :`, error.message)
  })
  // Première mise en ligne : on pousse les données de démonstration.
  if (!hasData && getDb().seeded) for (const name of Object.keys(TABLES)) setDb((s) => s, [name as keyof DbState])
}
