// Interface d'horodatage branchable.
// Un prestataire reçoit l'empreinte SHA-256 du manifeste et renvoie un jeton daté.
// Cible : horodatage qualifié eIDAS (RFC 3161) chez Universign ; alternative chiffrée : Disig.

export interface TimestampToken {
  /** Identifiant du prestataire (ex. "demo", "universign", "disig"). */
  authority: string
  /** Libellé lisible. */
  label: string
  /** true si le prestataire est qualifié eIDAS (liste de confiance UE). */
  qualified: boolean
  /** Heure qui fait foi, en ms depuis l'époque Unix. */
  time: number
  /** Empreinte horodatée (base64url). */
  digest: string
  /** Mode démo : signature ECDSA du prestataire sur `digest|time` (base64url). */
  sig?: string
  /** Mode RFC 3161 : TimeStampToken DER complet (base64url), vérifiable par OpenSSL. */
  der?: string
}

export interface TimestampAuthority {
  id: string
  label: string
  qualified: boolean
  stamp(digest: Uint8Array): Promise<TimestampToken>
  /** Vérifie que le jeton porte bien sur `digest`. */
  verify(token: TimestampToken, digest: Uint8Array): Promise<TsaCheck>
}

export interface TsaCheck {
  ok: boolean
  detail: string
}
