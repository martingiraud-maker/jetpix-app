import { demoAuthority } from './demo'
import { rfc3161Authority } from './rfc3161'
import type { TimestampAuthority, TimestampToken } from './types'

export type { TimestampAuthority, TimestampToken } from './types'

/**
 * Choix du prestataire par variables d'environnement :
 *   VITE_TSA=demo (défaut) | universign | disig
 *   VITE_TSA_ENDPOINT=https://<projet>.supabase.co/functions/v1/timestamp
 */
const mode = (import.meta.env.VITE_TSA as string | undefined) ?? 'demo'
const endpoint = import.meta.env.VITE_TSA_ENDPOINT as string | undefined
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

const registry: Record<string, TimestampAuthority> = { demo: demoAuthority }
if (endpoint) {
  registry.universign = rfc3161Authority({ id: 'universign', label: 'Universign, horodatage qualifié eIDAS', endpoint, qualified: true, apiKey: anon })
  registry.disig = rfc3161Authority({ id: 'disig', label: 'Disig, horodatage qualifié eIDAS', endpoint, qualified: true, apiKey: anon })
}

export const activeAuthority: TimestampAuthority = registry[mode] ?? demoAuthority

export function authorityFor(token: TimestampToken): TimestampAuthority {
  return registry[token.authority] ?? (token.der ? rfc3161Authority({ id: token.authority, label: token.label, endpoint: '', qualified: token.qualified }) : demoAuthority)
}
