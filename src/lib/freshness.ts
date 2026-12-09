// Badge de fraîcheur du dossier cabine : vert < 6 mois, orange 6–12 mois, expiré > 12 mois.
export type FreshnessLevel = 'fresh' | 'aging' | 'expired' | 'none'

export interface Freshness {
  level: FreshnessLevel
  label: string
  ageDays: number | null
  /** Indice 0–100 : 100 le jour de la prise, 0 à 12 mois. */
  score: number
  /** Jours restants avant le passage au niveau suivant. */
  daysToNext: number | null
}

const DAY = 86_400_000
export const FRESH_DAYS = 182
export const EXPIRE_DAYS = 365

export function freshness(lastSealAt: number | null | undefined, now = Date.now()): Freshness {
  if (!lastSealAt) return { level: 'none', label: 'Aucune prise', ageDays: null, score: 0, daysToNext: null }
  const ageDays = Math.max(0, Math.floor((now - lastSealAt) / DAY))
  const score = Math.max(0, Math.round(100 - (ageDays / EXPIRE_DAYS) * 100))
  if (ageDays < FRESH_DAYS) return { level: 'fresh', label: 'Fraîche', ageDays, score, daysToNext: FRESH_DAYS - ageDays }
  if (ageDays < EXPIRE_DAYS) return { level: 'aging', label: 'À renouveler', ageDays, score, daysToNext: EXPIRE_DAYS - ageDays }
  return { level: 'expired', label: 'Expirée', ageDays, score: 0, daysToNext: null }
}

export function ageText(days: number | null): string {
  if (days === null) return '—'
  if (days === 0) return "aujourd'hui"
  if (days === 1) return 'hier'
  if (days < 31) return `il y a ${days} jours`
  const m = Math.round(days / 30.4)
  if (m < 12) return `il y a ${m} mois`
  const y = Math.floor(days / 365)
  const rm = Math.round((days - y * 365) / 30.4)
  return `il y a ${y} an${y > 1 ? 's' : ''}${rm ? ` et ${rm} mois` : ''}`
}
