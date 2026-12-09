// Modèle de données JetPix (miroir du schéma supabase/migrations/001_init.sql).
import type { SealPayload } from './seal'

export type ShotKind = 'pano' | 'detail' | 'plate'

export interface ShotSlot {
  key: string
  kind: ShotKind
  label: string
  hint: string
}

/** Protocole : 6 vues 360°, 4 détails, plaque constructeur. */
export const SLOTS: ShotSlot[] = [
  { key: 'plate', kind: 'plate', label: 'Plaque constructeur', hint: 'Plaque d’identification avec le numéro de série, lisible.' },
  { key: 'entry', kind: 'pano', label: 'Entrée / galley', hint: 'Caméra 360° au centre du galley, porte fermée.' },
  { key: 'cockpit', kind: 'pano', label: 'Cockpit', hint: 'Entre les deux sièges pilotes, écrans allumés.' },
  { key: 'club-fwd', kind: 'pano', label: 'Club avant', hint: 'Au centre des quatre fauteuils, tablettes rangées.' },
  { key: 'club-aft', kind: 'pano', label: 'Club arrière', hint: 'Au centre du club arrière ou de la zone repas.' },
  { key: 'divan', kind: 'pano', label: 'Divan', hint: 'Face au divan, coussins en place.' },
  { key: 'lav', kind: 'pano', label: 'Toilettes', hint: 'Porte ouverte, caméra dans l’axe.' },
  { key: 'd-seat', kind: 'detail', label: 'Sellerie', hint: 'Assise et accoudoir du fauteuil le plus usé.' },
  { key: 'd-carpet', kind: 'detail', label: 'Moquette', hint: 'Zone de passage devant l’entrée.' },
  { key: 'd-veneer', kind: 'detail', label: 'Placages', hint: 'Tablette ou console, lumière rasante.' },
  { key: 'd-screens', kind: 'detail', label: 'Écrans', hint: 'Écrans cabine allumés.' },
]

export interface Station {
  code: string // OACI
  name: string
  city: string
  country: string
  lat: number
  lon: number
  radiusKm: number
  handler: string
  cameras: string[] // n° de série des caméras enrôlées
  active: boolean
  capturesCount: number
}

export interface RegistrationEvent {
  reg: string
  from: number
  to: number | null
}

export interface Aircraft {
  serial: string // clé du dossier : n° de série constructeur
  manufacturer: string
  model: string
  year: number
  registrations: RegistrationEvent[]
  base: string // code OACI
  operator: string
  seats: number
  cabinTone: string // couleur dominante du cuir (pour les vues de démo)
  plan: 'charter' | 'vente' | 'enhanced' | null
}

export type CaptureStatus = 'sealed' | 'rejected'

export interface CaptureFile {
  slot: string
  kind: ShotKind
  hash: string // b64url
  imageKey?: string // clé IndexedDB de l'aperçu
  takenAt: number
  source: 'exif' | 'file' | 'demo'
  quality?: { exposure: number; sharpness: number }
  /** Vues de démonstration : générées à la volée à partir de ces paramètres. */
  demo?: DemoShot
}

export interface DemoShot {
  seed: number
  tone: string
  wear: number // 0 neuf → 1 très usé
}

export interface Capture {
  id: string // = id du sceau (JPX-XXXX-XXXX) ou REJ-…
  serial: string
  reg: string
  station: string
  agent: string
  missionId?: string
  startedAt: number
  endedAt: number
  status: CaptureStatus
  reason?: string
  files: CaptureFile[]
  seal?: SealPayload
  sealUrl?: string
}

export type MissionStatus = 'planned' | 'done' | 'rejected'

export interface Mission {
  id: string
  serial: string
  reg: string
  station: string
  slot: number // ms
  orderedBy: string
  kind: 'standard' | 'enhanced' | 'pre-departure'
  status: MissionStatus
  captureId?: string
}

export type KitStatus = 'ordered' | 'forwarded' | 'shipped' | 'delivered' | 'enrolled'

export interface KitOrder {
  id: string
  station: string
  kit: 'eco' | 'pro'
  contact: string
  address: string
  createdAt: number
  status: KitStatus
  history: { status: KitStatus; at: number; note?: string }[]
  tracking?: string
  cameraSerial?: string
  total: number
}
