import { ageText, freshness, type Freshness } from '../lib/freshness'

const COLORS = { fresh: '#1FBF68', aging: '#E8962A', expired: '#D2473A', none: '#c9c3b6' }

export function FreshBadge({ at, f }: { at?: number | null; f?: Freshness }) {
  const fr = f ?? freshness(at)
  return <span className={`badge ${fr.level}`}>{fr.label}</span>
}

export function FreshGauge({ at }: { at?: number | null }) {
  const f = freshness(at)
  const r = 54, c = 2 * Math.PI * r
  return (
    <div className="gauge" role="img" aria-label={`Indice de fraîcheur ${f.score} sur 100`}>
      <svg viewBox="0 0 132 132">
        <circle cx="66" cy="66" r={r} fill="none" stroke="#e2ded5" strokeWidth="12" />
        <circle cx="66" cy="66" r={r} fill="none" stroke={COLORS[f.level]} strokeWidth="12" strokeDasharray={`${(c * f.score) / 100} ${c}`} strokeLinecap="butt" />
      </svg>
      <div className="c"><div><b>{f.level === 'none' ? '—' : f.score}</b><span>indice de<br />fraîcheur</span></div></div>
    </div>
  )
}

export function freshSentence(at?: number | null): string {
  const f = freshness(at)
  if (f.level === 'none') return 'Aucune prise certifiée pour cet appareil.'
  if (f.level === 'fresh') return `Dernière prise ${ageText(f.ageDays)}. Passe à « À renouveler » dans ${f.daysToNext} jours.`
  if (f.level === 'aging') return `Dernière prise ${ageText(f.ageDays)}. Expire dans ${f.daysToNext} jours.`
  return `Dernière prise ${ageText(f.ageDays)}. Le dossier n'est plus à jour.`
}
