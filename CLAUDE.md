# Iron Bloom : prototype web (dépôt IronBloom)

Jeu de cartes de 2 à 6 joueurs, conçu par **Oni** (livret v1.1, titre provisoire ; refonte de TIANXIA v1.0) : chaque Gouverneur étend sa Frontière (5 cartes, risque de Calamité), bâtit des Édifices (Plan Directeur de 3 niveaux), domine des Domaines (Primautés), joue des Brevets ; le premier à 35 Rayonnement en fin de tour déclenche le dernier tour de table. Direction artistique **steampunk × Art nouveau** (provisoire). Jeu **local** sur un seul écran (humains et IA), pas de jeu en ligne pour l'instant.
Tout est **en français** : réponds à Oni en français. Même pile technique et même méthode que Neon-Rush, aucun lien de règles.

Règles (font foi) : `docs/sources/livret-v1.1.md` (le livret prime) et `docs/sources/cartes-v1.1.md` (107 cartes). Les repères D1–D4 et V1–V23 du livret sont appliqués tels qu'écrits, mais restent **à valider** par Oni. Interprétations ajoutées pour coder et incohérences relevées : `docs/decisions.md`. Versions : `docs/versions.md`.

## Règles de travail (Oni)
- **Co-pilote prudent** : aucun changement de gameplay sans validation d'Oni. Remonter les décisions au lieu de les trancher ; **signaler les incohérences** (moteur / interface / règles) au lieu de corriger en silence. Toute interprétation nouvelle va dans `docs/decisions.md`.
- **Lisibilité** : aucun texte sous **16 px** (1rem) dans l'interface.
- **Vérification avant livraison** : `npm test` (dont la concordance des cartes avec `docs/sources/cartes-v1.1.md`). Pas de séries de parties (simulation, équilibrage) sans demande d'Oni.
- Honnêteté plutôt que diplomatie ; information sourcée.

## Livraison
- Un seul site Netlify relié à `main`. On pousse **directement sur `main`**.
- À chaque livraison : version +1 au dernier chiffre (`VERSION` dans `src/engine.js`), entrée dans `docs/versions.md` (un test vérifie la concordance), commit, push sur `main`.

## Architecture (modèle : Neon-Rush)
- JavaScript sans compilation. `src/engine.js` : moteur pur, sans DOM, état unique sérialisable ; toutes les actions passent par `apply(état, joueur, action)` ; effets résolus par une file de tâches (`S.pile`) ; décisions attendues dans `S.attente` (`cartes` : choisir n cartes de sa main ; `choix` : une option) ; Calamité piochée pendant une autre mise en attente (`S.calAttente`, V4) ; hasard à graine.
- `src/ia.js` : IA gloutonne et honnête (ne lit ni les cartes cachées, ni les mains adverses, ni la défausse) ; Bâtir le meilleur Édifice payable, sinon Étendre à l'objectif de meilleure espérance (risque estimé sur l'information publique), sinon Délibérer ; trois profils.
- `src/ui.js`, `src/style.css` : interface ; `tools/build.py` assemble une page autonome (et convertit le livret en HTML pour le bouton Règles).
- `tests/` : scènes de règles (`rules.test.js`) et une partie entre IA (`ia.test.js`, conservation des 77 cartes).

## Commandes
```
npm test        # règles + une partie entre IA
npm run build   # dist/iron-bloom.html (page autonome) ; python3 tools/build.py --site → site/index.html (Netlify)
```
