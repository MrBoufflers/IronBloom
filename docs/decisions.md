# Décisions et interprétations provisoires (prototype 0.0.1, livret v1.1)

Les règles font foi : `docs/sources/livret-v1.1.md` (le livret prime) et `docs/sources/cartes-v1.1.md`.
Ce fichier liste **ce qui vient d'Oni**, puis **ce que Claude a dû interpréter** pour coder, puis **les incohérences relevées dans les sources** (non corrigées). Tout est à confirmer ou à corriger.

## Repris du livret v1.1 (Oni)
- Les lectures **D1–D4** et **V1–V23** de la section « Points à valider » sont appliquées **telles qu'écrites**. Le livret lui-même les marque « à valider » : rien n'y est considéré comme tranché.
- Points « À surveiller en test » du livret (Ruche Industrielle, Grands Magasins, limite de main et niveau III, Étendre en position 5, densité des Brevets d'annulation) : aucune règle modifiée.

## Interprétations de Claude (à valider)
### Frontière et Étendre
- **Positions pendant un tour** : une carte prise laisse un emplacement vide jusqu'à la fin du tour ; un Étendre saute les emplacements vides. Exceptions écrites : Délibérer fait glisser aussitôt (sans retourner la carte qui arrive en position 2, comme dans l'exemple du livret), La Ville-Nouvelle fait glisser et retourner avant de prendre sa carte.
- **Reconstitution** : la visibilité suit strictement la position (1-2 visibles, 3-5 cachées), même pour une carte déjà vue (ex. le Sismographe qui glisse en position 3 redevient caché).
- **Objectif d'Étendre** : de 1 à la dernière position occupée (après un Planisphère, la Frontière peut compter moins de 4 cartes si le joueur a aussi étendu ce tour-là).
- **La Ruche Industrielle** : action supplémentaire **facultative**, une fois par tour, après l'action ; la Frontière glisse (sans être complétée) avant cette action.

### Bâtir
- **Paiement exact** : les cartes choisies doivent couvrir le coût sans carte superflue (le surplus d'une carte qui compte double n'est pas rendu).
- **« +1 carte au choix »** (Crue du Grand Fleuve, vol de fondations) : payable par n'importe quelle carte Domaine ou par une Vapeur ; pas par un Brevet.
- **Chaudière Haute Pression** : la Vapeur ne compte pas double. Chaudière et Bourse sur le Commerce ne se cumulent pas (une carte vaut au plus 2).
- **La Grande Banque** : le Domaine réduit est choisi au moment du paiement (le moteur accepte le paiement s'il convient pour au moins un Domaine du coût).
- **Panne Générale** : le pouvoir « Immédiat » d'un Édifice bâti pendant la Panne est **perdu** (pas différé). Les réductions et limites de main sont désactivées pour tous.

### Poser les fondations
- Seulement des cartes d'un Domaine présent dans le **coût de base**, et pas plus que ce coût n'en demande (sinon les cartes ne serviraient à rien).
- Les cartes posées sont **visibles de tous**.
- Fondations posées par soi : déduites **après** tout le calcul (réductions puis augmentations), plancher à 0.

### Calamités
- **Brevets de réaction** : Paratonnerre et Soupape s'appliquent à toute Calamité subie pendant son propre tour, piochée comprise ; le **Sismographe** seulement pendant un Étendre (il remplace la Calamité « dans la Frontière »). Calamité annulée après une pioche : pas de nouvelle pioche (Délibérer : la carte piochée est simplement perdue).
- **Observatoire** : facultatif. Garde-fou : pas plus de renvois successifs que de cartes dans la pioche (sinon, avec une pioche faite de Calamités, la même carte revient sans fin).
- **Ruée vers la Frontière, Hôpital Public, Épidémie** : dans l'ordre du tour, en commençant par le joueur qui subit (ou bâtit).
- **Marché Noir** : chacun choisit dans l'ordre du tour, puis toutes les cartes passent en même temps.
- **Révolte Ouvrière** : « moins de Rayonnement » = valeur imprimée + jetons.
- **Grande Caserne** : 1 jeton par Réquisition dont la cible n'est pas le propriétaire, Pillards compris, même si la Réquisition donne 2 cartes (Parlement).
- **Parlement du Continent** : s'applique aussi aux Pillards de la Frontière (Réquisition payée au joueur qui subit).

### Brevets et pouvoirs
- **Fenêtres** : le premier Brevet joué avant l'action occupe la fenêtre « début de tour », le second la fenêtre « avant l'action ». Le Télescope n'est jouable que si aucun Brevet n'a encore été joué ce tour avant l'action.
- **Surpresseur** (« doublez l'effet ») : l'effet du Brevet est résolu une seconde fois. Planisphère : une 2e carte visible ; Sirène : on repioche le même nombre et on redéfausse 2 ; Carnet : un 2e échange ; Rétro-Ingénierie : un 2e passage ; Ordre de Réquisition : une 2e Réquisition sans repayer la carte (le Palais de Justice s'applique) ; Chaudière : un 2e Domaine compte double. Sans effet sur Télescope, Registre et Brevets de réaction (non jouable après eux). Il n'occupe pas de fenêtre.
- **Tour de Veille** : 1 jeton pour tout Brevet joué par un adversaire (réactions, Chaudière et Surpresseur compris).
- Un Brevet « Toute fenêtre » peut être joué même sans effet (pour le déposer dans sa pile).
- **Palais de Justice** : on choisit la cible, on paie le coût de l'effet, puis la carte Domaine supplémentaire ; les cibles impossibles ne sont pas proposées.
- **Pouvoirs « Une fois par tour »** : hors de l'action et hors de la résolution d'un effet.
- **Carnet, Archives** : la carte donnée prend la place de la carte prise dans la défausse (l'ordre ne change pas) ; « carte Domaine » exclut la Vapeur (aussi pour le Planisphère et La Ville-Nouvelle).
- Réquisition et Pillage : la carte donnée ou prise n'est pas révélée aux autres.

### Tour et fin
- Début de tour : vérification de la main, fin des effets « jusqu'à votre prochain tour », puis effets de début de tour (Fort de la Frontière).
- Pioche et défausse toutes deux vides : on ne pioche rien ; la Frontière reste incomplète.

### Interface et IA
- Cités : de pures décorations ; chaque Gouverneur a une couleur (Cobalt, Vermillon, Ambre, Émeraude, Améthyste, Ivoire).
- IA : heuristiques simples (pas une règle) ; elle ne pose jamais de fondations et ignore la Chaudière, le Carnet et le Télescope dans cette version.

## Incohérences relevées dans les sources (non corrigées)
1. **Ruche Industrielle** : la FAQ du livret (« Puis-je bâtir plusieurs Édifices en un tour ? Non… sauf La Ruche Industrielle ») contredit la carte (action supplémentaire **Étendre ou Délibérer**, pas Bâtir). Le moteur suit la carte.
2. **V4** cite « Serment d'Unité », carte absente de la v1.1 (reste de TIANXIA).
3. **Vol de fondations** : « 1 carte supplémentaire de n'importe quel type » (livret) contre « Coût +1 » (lexique des cartes). Lecture retenue ci-dessus (Domaine ou Vapeur).
4. **Sismographe** hors d'un Étendre (Calamité piochée) : « remplacez-la par ce Brevet dans la Frontière » n'a pas de position. Lecture retenue : non jouable dans ce cas.
5. **Paratonnerre** pendant une pioche multiple (Quartier d'Accueil, Sirène) : la Calamité remise au-dessus de la pioche est repiochée aussitôt. Lecture littérale conservée, à confirmer.
6. **Observatoire** : boucle infinie possible quand la pioche ne contient plus que des Calamités (garde-fou ci-dessus).
7. **V9 (Planisphère)** suppose une Frontière à 4 cartes pour le joueur suivant ; si le joueur a aussi étendu ce tour, elle peut être bien plus courte.
