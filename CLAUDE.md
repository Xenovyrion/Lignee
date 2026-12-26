# Lignée - règles du projet

Application Windows qui guide l'élevage de montures dans Dofus 3.7 (Tauri 2, React, TypeScript).
**Priorités : ne jamais perdre l'étable de l'utilisateur, puis un plan d'élevage juste.**

Dépôt **public**, code sous licence PolyForm Strict : ni secret, ni donnée personnelle, ni image d'Ankama.

## Langue

- Tout est en français : interface, documentation, noms dans le code, commits.
- L'application et les notes de version tutoient l'utilisateur.

## Architecture

```
src/moteur      règles, planificateur, enclos, actions sur la sauvegarde (TypeScript pur, testé)
src/ecrans      interface React
src/donnees     arbres de croisement, caractéristiques, courbe d'XP
src-tauri       application Windows : fichiers, mises à jour, notifications
relais          relais Discord facultatif (Cloudflare Worker)
scripts         vérification des données, images
```

- `src/moteur` n'importe jamais React ni Tauri : il reste testable seul.
- Les règles du jeu et leurs sources sont dans `docs/REFERENCE_ELEVAGE_3.7.md`. En cas de doute,
  l'interface de génétique du jeu fait foi.

## Vérifier avant de pousser

```
npx tsc --noEmit
npm run lint
npm test
```

- `npm run lint` tolère les 48 avertissements d'origine. Baisser ce nombre après une correction.
- Après une mise à jour de Dofus : `npm run verifier-donnees` (appelle `api.dofusdb.fr`).

## Sauvegarde

- Fichier `lignee-sauvegarde.json` dans `%APPDATA%\io.github.xenovyrion.lignee`, réécrit après chaque changement.
- La sauvegarde et les copies automatiques s'écrivent seulement par `src/ecriture.ts` (fichier temporaire puis
  remplacement), jamais avec `writeTextFile` : une coupure laisserait un fichier tronqué.
- Un nouveau champ a toujours une valeur par défaut, pour que les anciennes sauvegardes se lisent.
- Tout changement de `stockage.ts`, `ecriture.ts`, `sauvegardes.ts` ou `cloud.ts` s'accompagne d'un test.

## Git et publication

- Travail sur `main` ; branche au nom parlant pour un essai risqué.
- **Publier une version seulement avec l'accord explicite du propriétaire.** Pousser l'étiquette publie
  aussitôt, et les installations existantes proposent la mise à jour.
- Monter la version juste avant de publier, pas à chaque commit, au même numéro dans `package.json`,
  `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` et les deux fichiers de verrouillage.
- Notes obligatoires dans `docs/notes/vX.Y.Z.md`, sans jargon : le workflow échoue sans elles.
- Pousser `main`, attendre la CI, puis pousser l'étiquette `vX.Y.Z`.
- Actions GitHub figées par empreinte de commit, version en commentaire.
- `ROADMAP.md` tenu à jour avec le code.
