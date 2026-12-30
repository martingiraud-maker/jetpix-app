# JetPix

**Le registre des cabines d'avions d'affaires.** Chaque cabine a un âge. JetPix lui donne une preuve.

Le dépôt contient deux pages servies ensemble :

- **Site vitrine** à la racine (`/`) : `index.html` + `src/site/` (TypeScript, shader WebGL2, sans dépendance). Le visiteur est assis dans une cabine à 360°, y grave son immatriculation, voit l'ancienne cabine remplacée par la vraie, puis essaie de falsifier une photo scellée (SHA-256 calculé dans le navigateur). Ses boutons mènent aux espaces de l'app.
  Les images de cabine sont des rendus 3D originaux, produits par `tools/cabine/cabin.py` (Blender : `pip install bpy`, puis `python cabin.py state=new view=pano w=4800 spp=36 out=neuf.png`).
- **Application** (`app.html`) servie pour toutes ses routes, avec son accueil sur `/app`.

Application web progressive (installable sur téléphone) qui couvre tout le cycle :

| Espace | Ce qu'on y fait |
|---|---|
| **Handler** (`/handler`) | Missions de la station, protocole 4 étapes chronométré (8 min), import et contrôle des 6 vues 360° + 4 détails + plaque constructeur, scellement sur le téléphone, 70 € par prise. |
| **Registre** (`/registre`, `/registre/:serial`) | Recherche par immatriculation ou n° de série. Dossier cabine rattaché au n° de série (survit aux ré-immatriculations), badge et indice de fraîcheur, visionneuse 360° WebGL, historique daté, comparateur d'usure avant / après. |
| **Opérateur & broker** (`/operateur`) | Flotte et fraîcheur, prises à renouveler, commande de prises en station (Standard, Enhanced, « Preuve avant départ » annoncée), partage du dossier à un acheteur. |
| **Vérifier** (`/verifier`, `/v#…`) | Vérification publique d'un sceau par QR code ou lien, entièrement dans le navigateur. Contrôle aussi que des fichiers reçus sont intacts. |
| **Kit station** (`/kit`) | Commande du kit en **dropshipping** : JetPix transmet la commande, le fournisseur expédie directement à la station, puis enrôlement du n° de série de la caméra. JetPix n'achète ni ne stocke de matériel. |

## Le sceau

1. **Empreinte** SHA-256 de chaque fichier original, calculée sur le téléphone avant tout envoi.
2. **Racine de Merkle** des 11 empreintes → identifiant du sceau `JPX-XXXX-XXXX`.
3. **Manifeste** (n° de série, immatriculation, station, agent, position, heures, empreintes) **signé** par la clé ECDSA P-256 de l'appareil, non exportable.
4. **Jeton d'horodatage** sur l'empreinte du manifeste, via une interface branchable (`src/lib/tsa`) :
   - `demo` : prestataire de démonstration (clé publique dans le code, **sans valeur juridique**) ;
   - `universign` / `disig` : horodatage qualifié eIDAS RFC 3161 via la fonction serveur `supabase/functions/timestamp`.
5. Le sceau est **autoporteur** : tout tient dans l'URL `/v#…` et le QR code. N'importe qui peut le vérifier, même sans JetPix.

Contrôles à la vérification : cohérence empreintes / racine, signature de l'appareil, jeton d'horodatage, protocole ≤ 8 min et heures de prise dans la fenêtre. Toute modification (immatriculation, date, fichier) fait échouer le sceau.

## Démarrer

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # tests du sceau, de la fraîcheur et du lecteur RFC 3161
npm run build      # build de production dans dist/
```

Sans configuration, l'app tourne en **démo locale** : données dans le navigateur, historique de démonstration réellement scellé au premier lancement, vues de cabine générées pour essayer le parcours sans caméra.

## Mise en production

### 1. Hébergement (Vercel)
1. Sur vercel.com : *Add New › Project*, importer ce dépôt. Framework détecté : Vite. Rien d'autre à régler (`vercel.json` gère les routes).
2. *Settings › Domains* : ajouter `getjetpix.com`, puis créer chez le registraire les enregistrements DNS indiqués par Vercel. Le site vitrine et l'app partent ensemble sur le même domaine.

Netlify fonctionne aussi (`public/_redirects` est fourni).

### 2. Base de données (Supabase, région UE)
1. Créer un projet Supabase en région **Europe** (Francfort ou Paris).
2. Exécuter `supabase/migrations/001_init.sql` (SQL editor ou `supabase db push`). `002_demo_open.sql` ouvre l'écriture anonyme : **démo publique uniquement**.
3. Dans Vercel, ajouter `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY` puis redéployer. Au premier lancement, les données de démonstration sont poussées dans la base.

### 3. Horodatage qualifié eIDAS
1. Contrat API d'horodatage chez Universign (devis) ou Disig (prix publics).
2. `supabase functions deploy timestamp` puis `supabase secrets set TSA_URL=… TSA_USER=… TSA_PASSWORD=…` (valeurs fournies par le prestataire).
3. Dans Vercel : `VITE_TSA=universign` et `VITE_TSA_ENDPOINT=https://<projet>.supabase.co/functions/v1/timestamp`.

La fonction construit une `TimeStampReq` RFC 3161 (testée contre `openssl ts`), et le client vérifie que le jeton porte bien sur l'empreinte du manifeste. Un jeton se vérifie aussi hors JetPix : `openssl ts -verify -digest <empreinte> -in jeton.tsr -CAfile chaine_prestataire.pem`.

## Architecture

```
src/
  lib/
    crypto.ts        SHA-256, Merkle, clé de l'appareil (WebCrypto + IndexedDB)
    seal.ts          création, encodage URL/QR et vérification du sceau
    tsa/             interface d'horodatage : démo, RFC 3161, lecteur DER
    imageTools.ts    contrôles à l'import : format 2:1, exposition, netteté, EXIF (heure, n° caméra)
    freshness.ts     badge et indice de fraîcheur (vert < 6 mois, orange 6–12, expiré)
    cabinGen.ts      vues de cabine de démonstration (canvas)
    store/           base locale réactive, synchro Supabase, données de démo
  components/        visionneuse 360° WebGL, QR, carte du réseau, jauges
  views/             Accueil, Registre, Dossier, Handler, Prise, Opérateur, Vérifier, Kit
supabase/
  migrations/        schéma Postgres, règles d'accès, prises scellées immuables
  functions/timestamp  passerelle RFC 3161 vers le prestataire qualifié
```

## Ce qui reste à faire pour la production

- **Comptes et rôles** (Supabase Auth) : station, exploitant, broker, équipe JetPix ; resserrer les règles d'accès en conséquence.
- **Envoi des originaux** vers le stockage privé (bucket `captures`) avec reprise sur coupure réseau ; aujourd'hui seuls les aperçus sont gardés sur l'appareil.
- **App native Android puis iOS** pour la clé en enclave sécurisée, l'attestation d'intégrité (Play Integrity, App Attest) et le pilotage direct de la caméra par le SDK Insta360. Le cœur (`seal.ts`, `tsa/`) se réutilise tel quel.
- **Manifeste C2PA** intégré aux fichiers, en plus du sceau JetPix.
- **Paiements** (abonnements, kits) et **notifications** propriétaire / exploitant.
- Détection de visages (RGPD) avant publication.

---
JetPix · Lisbonne
