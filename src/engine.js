// Iron Bloom : moteur de règles pur (sans DOM), utilisable dans le navigateur et sous Node.
// État unique sérialisable (JSON). Toutes les actions passent par apply(S, joueur, action).
// Règles : docs/sources/livret-v1.1.md et docs/sources/cartes-v1.1.md (le livret fait foi) ; interprétations : docs/decisions.md.
// Les effets sont résolus par une file de tâches (S.pile) ; une décision attendue est posée dans S.attente.
"use strict";
(function (racine) {
  const VERSION = "0.0.1";
  const SEUIL = 35, MAIN_DEPART = 3, LIMITE_BASE = 7, FRONTIERE = 5;
  const DOMAINES = ["A", "S", "C", "V", "P"];
  const DOM = {
    A: { nom: "Armée", sym: "⚔", coul: "#9C4A2F" },
    S: { nom: "Savoir", sym: "◈", coul: "#3E8E86" },
    C: { nom: "Commerce", sym: "◯", coul: "#B8913A" },
    V: { nom: "Civisme", sym: "⚖", coul: "#6B4A7A" },
    P: { nom: "Population", sym: "⌂", coul: "#5E8A4A" },
    X: { nom: "Vapeur", sym: "✦", coul: "#D9D2C0" },
  };

  // ------------------------------------------------------------------ hasard à graine (mulberry32), état dans S.graine
  function alea(S) {
    let t = (S.graine = (S.graine + 0x6D2B79F5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function melanger(S, a) { for (let i = a.length - 1; i > 0; i--) { const k = Math.floor(alea(S) * (i + 1)); [a[i], a[k]] = [a[k], a[i]]; } return a; }

  // ------------------------------------------------------------------ cartes (texte repris de docs/sources/cartes-v1.1.md ; un test vérifie la concordance)
  const CALAMITES = {
    "CL-01": { nom: "La Crue du Grand Fleuve", txt: "Placez cette carte devant vous. Défaussez 3 cartes. Le coût de votre prochain Édifice est augmenté de 1 carte Domaine au choix. Défaussez cette carte après avoir bâti." },
    "CL-02": { nom: "La Panne Générale", txt: "Jusqu'à votre prochain tour, les pouvoirs de tous les Édifices (les vôtres aussi) sont désactivés. Défaussez 3 cartes." },
    "CL-03": { nom: "La Pluie de Météorites", txt: "Défaussez 3 cartes." },
    "CL-04": { nom: "La Révolte Ouvrière", txt: "Donnez une carte Domaine de votre main au Gouverneur ayant le moins de Rayonnement (autre que vous ; en cas d'égalité, vous choisissez). Défaussez 1 carte." },
    "CL-05": { nom: "Le Sabotage", txt: "Jusqu'à votre prochain tour, votre limite de main est de 5 cartes. Défaussez 3 cartes." },
    "CL-06": { nom: "Les Pillards de la Frontière", txt: "Un autre Gouverneur, de votre choix, doit vous payer une Réquisition. Défaussez 4 cartes." },
    "CL-07": { nom: "La Ruée vers la Frontière", txt: "Chaque joueur (vous compris) pioche 1 carte. Puis défaussez 4 cartes." },
    "CL-08": { nom: "L'Épidémie", txt: "Chaque Gouverneur (vous compris) défausse 1 carte de sa main. Puis défaussez 3 cartes." },
    "CL-09": { nom: "Le Marché Noir", txt: "Chaque joueur choisit une carte de sa main et la passe, face cachée, à son voisin de gauche. Défaussez 3 cartes." },
  };
  const BREVETS = {
    "BR-01": { nom: "La Chaudière Haute Pression", fen: "Pendant votre action (Bâtir)", txt: "Jouez en bâtissant un Édifice. Un des Domaines que vous utilisez compte double : toutes les cartes de ce Domaine que vous payez comptent pour 2." },
    "BR-02": { nom: "Le Paratonnerre", fen: "Réaction (Calamité subie)", txt: "Annulez 1 Calamité que vous venez de subir et placez-la au-dessus de la pioche. Votre Étendre en cours reprend à la carte suivante." },
    "BR-03": { nom: "Le Planisphère Mécanique", fen: "Toute fenêtre", txt: "Prenez 1 carte Domaine visible de la Frontière (positions 1-2) et ajoutez-la à votre main. La Frontière n'est pas reconstituée à la fin de ce tour." },
    "BR-04": { nom: "La Sirène d'Usine", fen: "Toute fenêtre", txt: "Piochez autant de cartes que de Brevets dans votre pile de Brevets déposés (celui-ci compris), puis défaussez 2 cartes." },
    "BR-05": { nom: "Le Télescope à Vapeur", fen: "Début de tour", txt: "Jouez au début de votre tour. Regardez secrètement toutes les cartes face cachée de la Frontière." },
    "BR-06": { nom: "Le Sismographe", fen: "Réaction (Calamité subie)", txt: "Lorsque vous subissez une Calamité, défaussez-la et remplacez-la par ce Brevet dans la Frontière. Votre Étendre reprend à la carte suivante (vous ne prenez pas ce Brevet)." },
    "BR-07": { nom: "Le Carnet de l'Ingénieur", fen: "Toute fenêtre", txt: "Échangez 1 carte de votre main avec 1 carte Domaine de la défausse (consultation privée)." },
    "BR-08": { nom: "La Soupape de Sécurité", fen: "Réaction (Calamité subie)", txt: "Jouez lorsque vous subissez une Calamité. Annulez son effet et placez la Calamité sous la pioche. Votre Étendre reprend à la carte suivante." },
    "BR-09": { nom: "La Rétro-Ingénierie", fen: "Toute fenêtre", txt: "Prenez 1 Brevet de votre choix dans la pile de Brevets déposés de chacun des autres Gouverneurs et ajoutez-les à votre main." },
    "BR-10": { nom: "Le Surpresseur", fen: "Juste après un autre Brevet", txt: "Doublez l'effet d'un Brevet que vous venez de jouer." },
    "BR-11": { nom: "L'Ordre de Réquisition", fen: "Toute fenêtre", txt: "Défaussez 1 carte Domaine de votre main pour exiger une Réquisition d'un Gouverneur." },
    "BR-12": { nom: "Le Registre des Brevets", fen: "Toute fenêtre", txt: "Reste dans votre pile de Brevets déposés après avoir été joué. Fin de partie : +1 Rayonnement par Brevet de votre pile (celui-ci compris)." },
  };
  const EDIFICES = {
    "ED-01": { nom: "Fort de la Frontière", d: "A", n: 1, r: 6, cout: "2A 1S 1P", type: "passif", txt: "Au début de votre tour, gagnez 1 jeton de Rayonnement." },
    "ED-02": { nom: "Arsenal des Brevets", d: "A", n: 1, r: 7, cout: "3A 1V", type: "fin", txt: "Gagnez +1 Rayonnement par Brevet de votre pile de Brevets déposés." },
    "ED-03": { nom: "Bureau des Cartographes", d: "S", n: 1, r: 4, cout: "2S 1C", type: "tour", txt: "Regardez une carte face cachée de la Frontière." },
    "ED-04": { nom: "Observatoire", d: "S", n: 1, r: 5, cout: "2S 1P 1V", type: "passif", txt: "Si vous piochez une Calamité, vous pouvez la placer sous la pioche, puis piocher de nouveau." },
    "ED-05": { nom: "Halle des Manufactures", d: "C", n: 1, r: 4, cout: "2C 1S", type: "permanent", txt: "Coût des Édifices −1 Commerce (C)." },
    "ED-06": { nom: "Gare Centrale", d: "C", n: 1, r: 5, cout: "2C 1P 1A", type: "permanent", txt: "Coût des Édifices −1 Population (P)." },
    "ED-07": { nom: "Hôtel des Contributions", d: "V", n: 1, r: 5, cout: "2V 1S 1C", type: "immediat", txt: "À la construction : exigez une Réquisition d'un Gouverneur." },
    "ED-08": { nom: "Palais de Justice", d: "V", n: 1, r: 6, cout: "3V 1P", type: "passif", txt: "Si un adversaire vous cible (Réquisition ou Pillage), il doit défausser 1 carte Domaine supplémentaire de sa main ; s'il n'en a pas, il ne peut pas vous cibler." },
    "ED-09": { nom: "Quartier d'Accueil des Colons", d: "P", n: 1, r: 4, cout: "2P 1C", type: "immediat", txt: "À la construction, piochez 2 cartes." },
    "ED-10": { nom: "Hôpital Public", d: "P", n: 1, r: 5, cout: "2P 1A 1S", type: "immediat", txt: "À la construction, chaque joueur (vous compris) pioche 1 carte." },
    "ED-11": { nom: "Grande Caserne", d: "A", n: 2, r: 11, cout: "3A 1C 1V", type: "passif", txt: "Quand un adversaire subit une Réquisition, gagnez 1 jeton de Rayonnement." },
    "ED-12": { nom: "Arc des Pionniers", d: "A", n: 2, r: 12, cout: "2A 2S 1C", type: "fin", txt: "+2 Rayonnement par Édifice de niveau III que vous avez bâti." },
    "ED-13": { nom: "Académie des Sciences", d: "S", n: 2, r: 10, cout: "3S 1A 1C", type: "tour", txt: "Défaussez 2 cartes Domaine identiques pour piocher 1 carte." },
    "ED-14": { nom: "Conseil des Ingénieurs", d: "S", n: 2, r: 11, cout: "2S 2V 1A", type: "permanent", txt: "Quand vous Délibérez, piochez 2 cartes avant de défausser (au lieu de 1)." },
    "ED-15": { nom: "Grands Magasins", d: "C", n: 2, r: 9, cout: "3C 1P 1A", type: "permanent", txt: "Coût des Édifices −1 Civisme (V)." },
    "ED-16": { nom: "La Bourse", d: "C", n: 2, r: 10, cout: "3C 1S 1V", type: "passif", txt: "Une carte Commerce dépensée pour bâtir un Édifice compte double." },
    "ED-17": { nom: "Palais du Gouverneur", d: "V", n: 2, r: 10, cout: "3V 1A 1S", type: "tour", txt: "Défaussez 1 carte Population ou Commerce pour exiger une Réquisition d'un Gouverneur." },
    "ED-18": { nom: "Hôtel des Douanes", d: "V", n: 2, r: 11, cout: "2V 2C 1P", type: "immediat", txt: "À la construction : pillez une carte au hasard dans la main d'un Gouverneur." },
    "ED-19": { nom: "Faubourg des Pionniers", d: "P", n: 2, r: 10, cout: "3P 1A 1C", type: "passif", txt: "Quand vous réussissez un Étendre en position 4 ou 5, prenez 1 Vapeur dans la défausse (consultation privée ; montrez la carte à la table)." },
    "ED-20": { nom: "Cité-Jardin", d: "P", n: 2, r: 11, cout: "2P 2V 1S", type: "permanent", txt: "Votre limite de main est de 8 cartes." },
    "ED-21": { nom: "Citadelle d'Acier", d: "A", n: 3, r: 17, cout: "4A 1C 1P", type: "fin", txt: "+2 Rayonnement par type de Domaine différent dans votre main (maximum +10). La Vapeur ne compte pas comme un type." },
    "ED-22": { nom: "Tour de Veille", d: "A", n: 3, r: 18, cout: "3A 1S 1V 1P", type: "passif", txt: "Gagnez 1 jeton de Rayonnement chaque fois qu'un adversaire joue un Brevet." },
    "ED-23": { nom: "Grande Bibliothèque", d: "S", n: 3, r: 15, cout: "4S 1A 1V", type: "permanent", txt: "Votre limite de main est de 9 cartes." },
    "ED-24": { nom: "Archives Centrales", d: "S", n: 3, r: 16, cout: "3S 2C 1P", type: "tour", txt: "Échangez 1 carte de votre main avec 1 carte Domaine de la défausse (consultation privée)." },
    "ED-25": { nom: "Galerie de Verre", d: "C", n: 3, r: 14, cout: "4C 1S 1A", type: "permanent", txt: "Coût des Édifices −1 Savoir (S) et −1 Armée (A)." },
    "ED-26": { nom: "La Grande Banque", d: "C", n: 3, r: 15, cout: "3C 1A 1V 1P", type: "permanent", txt: "Coût de chaque Édifice −1 carte d'un Domaine de votre choix." },
    "ED-27": { nom: "Parlement du Continent", d: "V", n: 3, r: 16, cout: "4V 1A 1S", type: "permanent", txt: "Quand vous exigez une Réquisition, le Gouverneur ciblé vous donne 2 cartes au lieu d'une." },
    "ED-28": { nom: "Bureau d'Urbanisme", d: "V", n: 3, r: 17, cout: "3V 2A 1C", type: "tour", txt: "Mettez 1 carte de la Frontière sous la pioche (position au choix, visible ou cachée sans la regarder)." },
    "ED-29": { nom: "La Ruche Industrielle", d: "P", n: 3, r: 15, cout: "4P 1C 1V", type: "permanent", txt: "Après votre action, effectuez une action Étendre ou Délibérer supplémentaire." },
    "ED-30": { nom: "La Ville-Nouvelle", d: "P", n: 3, r: 16, cout: "3P 2A 1S", type: "permanent", txt: "Quand vous réussissez un Étendre, prenez 1 carte Domaine visible supplémentaire (après glissement de la Frontière)." },
  };
  const TYPES_POUVOIR = { passif: "Passif", fin: "Fin de partie", tour: "Une fois par tour", permanent: "Permanent", immediat: "Immédiat" };
  const REVELES = { 1: 4, 2: 3, 3: 2 }; // Édifices visibles par niveau au Plan Directeur
  const REDUCTIONS = { "ED-05": ["C"], "ED-06": ["P"], "ED-15": ["V"], "ED-25": ["S", "A"] };
  const DOUBLABLES = ["BR-03", "BR-04", "BR-07", "BR-09", "BR-11"]; // Brevets que le Surpresseur peut doubler (docs/decisions.md)

  const estDom = t => DOMAINES.includes(t);
  const estCal = t => t.startsWith("CL-");
  const estBre = t => t.startsWith("BR-");
  const nomCarte = t => (estDom(t) || t === "X" ? DOM[t].nom : estCal(t) ? CALAMITES[t].nom : estBre(t) ? BREVETS[t].nom : t);
  function parseCout(s) { const r = { A: 0, S: 0, C: 0, V: 0, P: 0 }; s.split(" ").forEach(x => { r[x.slice(-1)] += Number(x.slice(0, -1)); }); return r; }

  // ------------------------------------------------------------------ outils d'état
  const J = (S, j) => S.joueurs[j];
  const nomJ = (S, j) => J(S, j).nom;
  function log(S, txt, j) { S.journal.push({ txt, j: j === undefined ? null : j }); if (S.journal.length > 400) S.journal.splice(0, S.journal.length - 400); }
  const panne = S => S.panne !== null;
  // un pouvoir d'Édifice est actif s'il est bâti et que la Panne Générale ne court pas
  const actifEd = (S, j, e) => !panne(S) && J(S, j).edifices.includes(e);
  const possede = (S, j, e) => J(S, j).edifices.includes(e);
  const autres = (S, j) => S.joueurs.map((p, k) => k).filter(k => k !== j);
  const depuis = (S, j) => S.joueurs.map((p, k) => (j + k) % S.joueurs.length); // ordre du tour à partir de j
  const imprime = (S, j) => J(S, j).edifices.reduce((s, e) => s + EDIFICES[e].r, 0);
  const rayonnement = (S, j) => imprime(S, j) + J(S, j).jetons;
  function limiteMain(S, j) {
    if (J(S, j).sabotage) return 5;
    let l = LIMITE_BASE;
    if (actifEd(S, j, "ED-20")) l = Math.max(l, 8);
    if (actifEd(S, j, "ED-23")) l = Math.max(l, 9);
    return l;
  }
  function jeton(S, j, n, pourquoi) { J(S, j).jetons += n; log(S, `${nomJ(S, j)} gagne ${n} jeton${n > 1 ? "s" : ""} de Rayonnement (${pourquoi}).`, j); }
  const carteMain = (S, j, id) => J(S, j).main.find(x => x.id === id);
  function retirerMain(S, j, id) { const m = J(S, j).main, i = m.findIndex(x => x.id === id); return i < 0 ? null : m.splice(i, 1)[0]; }
  function defausser(S, c) { S.defausse.push(c); if (estCal(c.t)) S.calDefaussees++; }

  // pioche : dessus = fin du tableau ; pioche vide → on mélange la défausse (V2)
  function tirer(S) {
    if (!S.pioche.length && S.defausse.length) {
      S.pioche = melanger(S, S.defausse.splice(0));
      S.calDefaussees = 0;
      log(S, "La pioche est vide : la défausse est mélangée pour former une nouvelle pioche.");
    }
    return S.pioche.pop() || null;
  }

  // ------------------------------------------------------------------ Frontière : 5 emplacements (null = vide) ; positions 1-2 visibles, 3-5 cachées
  function compacter(S) {
    const cartes = S.frontiere.filter(Boolean);
    S.frontiere = Array.from({ length: FRONTIERE }, (_, i) => (cartes[i] ? { c: cartes[i].c, vis: i < 2 } : null));
  }
  function reconstituer(S) {
    compacter(S);
    for (let i = 0; i < FRONTIERE; i++) if (!S.frontiere[i]) { const c = tirer(S); if (c) S.frontiere[i] = { c, vis: i < 2 }; }
  }
  const derniereFrontiere = S => { let n = 0; S.frontiere.forEach((x, i) => { if (x) n = i + 1; }); return n; };

  // ------------------------------------------------------------------ nouvelle partie
  function nouvellePartie(cfg) {
    const n = cfg.joueurs.length;
    if (n < 2 || n > 6) throw new Error("2 à 6 joueurs");
    const S = {
      v: VERSION, graine: (cfg.graine === undefined ? Date.now() : cfg.graine) >>> 0, uid: 1, etape: "jeu",
      joueurs: cfg.joueurs.map((p, j) => ({ nom: p.nom || "Gouverneur " + (j + 1), ia: !!p.ia, profil: p.profil || null, main: [], edifices: [], jetons: 0, brevets: [], crue: null, sabotage: false, connues: [] })),
      pioche: [], defausse: [], frontiere: [], plan: { 1: [], 2: [], 3: [] }, paquets: { 1: [], 2: [], 3: [] },
      primaute: { A: null, S: null, C: null, V: null, P: null }, panne: null, calDefaussees: 0,
      premier: 0, actif: 0, tourNo: 1, phase: "debut", tour: null, pile: [], attente: null, enCal: 0, calAttente: [],
      journal: [], finDeclenchee: null, scores: null, gagnants: null,
    };
    const neuve = t => ({ id: S.uid++, t });
    // 1. Pioche principale : 50 Domaine, 6 Vapeur, 9 Calamités, 12 Brevets
    DOMAINES.forEach(d => { for (let i = 0; i < 10; i++) S.pioche.push(neuve(d)); });
    for (let i = 0; i < 6; i++) S.pioche.push(neuve("X"));
    Object.keys(CALAMITES).forEach(t => S.pioche.push(neuve(t)));
    Object.keys(BREVETS).forEach(t => S.pioche.push(neuve(t)));
    melanger(S, S.pioche);
    // 2. Plan Directeur : 4 / 3 / 2 Édifices révélés
    for (const niv of [1, 2, 3]) {
      const paquet = melanger(S, Object.keys(EDIFICES).filter(e => EDIFICES[e].n === niv));
      S.plan[niv] = paquet.splice(0, REVELES[niv]).map(e => ({ e, fond: null }));
      S.paquets[niv] = paquet;
    }
    // 3. Frontière
    S.frontiere = Array.from({ length: FRONTIERE }, (_, i) => ({ c: S.pioche.pop(), vis: i < 2 }));
    // 5. Mains de départ : 3 cartes sans Calamité
    S.joueurs.forEach((p, j) => {
      while (p.main.length < MAIN_DEPART) {
        const c = S.pioche.pop();
        if (estCal(c.t)) { S.pioche.push(c); melanger(S, S.pioche); log(S, `${p.nom} pioche ${nomCarte(c.t)} pour sa main de départ : remise dans la pioche, qui est remélangée.`, j); }
        else p.main.push(c);
      }
    });
    // 7. Premier joueur au hasard
    S.premier = cfg.premier !== undefined ? cfg.premier : Math.floor(alea(S) * n);
    S.actif = S.premier;
    log(S, `Nouvelle partie à ${n} Gouverneurs. ${nomJ(S, S.premier)} commence.`);
    debutTour(S);
    resoudre(S);
    return S;
  }

  // ------------------------------------------------------------------ déroulement du tour
  function debutTour(S) {
    const j = S.actif;
    S.phase = "debut";
    S.tour = { j, fen: {}, pouvoirs: {}, action: false, ruche: false, dernier: null, pasRecharge: false, surpresseurChaudiere: false };
    log(S, `— Tour ${S.tourNo} : ${nomJ(S, j)} —`, j);
    S.pile.push({ k: "limite", j }, { k: "finEffets", j }, { k: "debutEffets", j });
  }
  function finTour(S) {
    const j = S.actif;
    if (S.tour.pasRecharge) { compacter(S); log(S, "La Frontière n'est pas reconstituée (Planisphère Mécanique)."); }
    else reconstituer(S);
    const r = rayonnement(S, j);
    if (r >= SEUIL && S.finDeclenchee === null) {
      S.finDeclenchee = j;
      log(S, `${nomJ(S, j)} atteint ${r} Rayonnement : la fin de partie est déclenchée. On termine le tour de table.`, j);
    }
    const n = S.joueurs.length;
    S.actif = (j + 1) % n;
    if (S.actif === S.premier) S.tourNo++;
    if (S.finDeclenchee !== null && S.actif === S.premier) return decompte(S);
    debutTour(S);
  }

  // ------------------------------------------------------------------ décompte final
  function bonusFin(S, j) {
    const p = J(S, j), b = [];
    const nbBrevets = p.brevets.length;
    if (possede(S, j, "ED-02")) b.push({ lbl: "Arsenal des Brevets", v: nbBrevets });
    if (possede(S, j, "ED-12")) b.push({ lbl: "Arc des Pionniers", v: 2 * p.edifices.filter(e => EDIFICES[e].n === 3).length });
    if (possede(S, j, "ED-21")) b.push({ lbl: "Citadelle d'Acier", v: Math.min(10, 2 * new Set(p.main.filter(x => estDom(x.t)).map(x => x.t)).size) });
    if (p.brevets.some(x => x.t === "BR-12")) b.push({ lbl: "Registre des Brevets", v: nbBrevets });
    return b;
  }
  function score(S, j) {
    const b = bonusFin(S, j);
    return { imprime: imprime(S, j), jetons: J(S, j).jetons, bonus: b, total: imprime(S, j) + J(S, j).jetons + b.reduce((s, x) => s + x.v, 0) };
  }
  function decompte(S) {
    S.etape = "fin"; S.attente = null; S.pile = [];
    S.scores = S.joueurs.map((p, j) => score(S, j));
    const max = Math.max(...S.scores.map(x => x.total));
    let g = S.scores.map((x, j) => j).filter(j => S.scores[j].total === max);
    if (g.length > 1) { // égalité : l'Édifice de plus grande valeur imprimée
      const meilleur = j => Math.max(0, ...J(S, j).edifices.map(e => EDIFICES[e].r));
      const m = Math.max(...g.map(meilleur));
      g = g.filter(j => meilleur(j) === m);
    }
    S.gagnants = g;
    log(S, `Décompte final. ${g.map(j => nomJ(S, j)).join(" et ")} ${g.length > 1 ? "partagent" : "remporte"} la victoire avec ${max} Rayonnement.`);
  }

  // ------------------------------------------------------------------ file de tâches
  function resoudre(S) {
    let garde = 0;
    while (S.etape === "jeu" && !S.attente && S.pile.length && garde++ < 10000) {
      const t = S.pile.shift();
      TACHES[t.k](S, t);
    }
  }
  const avant = (S, ...t) => S.pile.unshift(...t);
  // demander une décision : t est la tâche qui reprendra avec la réponse
  function demanderCartes(S, j, t, n, ok, titre, o = {}) {
    S.attente = Object.assign({ type: "cartes", j, n, ok: ok.map(x => x.id), titre, suite: t }, o);
  }
  function demanderChoix(S, j, t, options, titre, o = {}) {
    S.attente = Object.assign({ type: "choix", j, options, titre, suite: t }, o);
  }

  // défausse de n cartes au choix (moins de n : tout défausser, V22)
  function tacheDefausse(S, t, rep) {
    const p = J(S, t.j);
    if (rep) { rep.forEach(id => defausser(S, retirerMain(S, t.j, id))); log(S, `${p.nom} défausse ${rep.length} carte${rep.length > 1 ? "s" : ""}.`, t.j); return; }
    if (t.n <= 0 || !p.main.length) return;
    if (p.main.length <= t.n) { const n = p.main.length; p.main.splice(0).forEach(c => defausser(S, c)); log(S, `${p.nom} défausse toute sa main (${n} carte${n > 1 ? "s" : ""}).`, t.j); return; }
    demanderCartes(S, t.j, t, t.n, p.main, t.titre || `Défaussez ${t.n} carte${t.n > 1 ? "s" : ""}`);
  }

  // Réquisition : la cible choisit la ou les cartes qu'elle donne
  function tacheRequisition(S, t, rep) {
    const cible = J(S, t.de);
    if (rep) {
      rep.forEach(id => J(S, t.pour).main.push(retirerMain(S, t.de, id)));
      log(S, `${cible.nom} donne ${rep.length} carte${rep.length > 1 ? "s" : ""} à ${nomJ(S, t.pour)} (Réquisition).`, t.de);
      return;
    }
    if (!t.vu) {
      t.vu = true;
      // Grande Caserne : chaque propriétaire autre que la cible gagne 1 jeton
      S.joueurs.forEach((p, k) => { if (k !== t.de && actifEd(S, k, "ED-11")) jeton(S, k, 1, "Grande Caserne"); });
    }
    if (!cible.main.length) { log(S, `${cible.nom} n'a pas de carte : la Réquisition est sans effet.`, t.de); return; }
    if (cible.main.length <= t.n) {
      const n = cible.main.length;
      cible.main.splice(0).forEach(c => J(S, t.pour).main.push(c));
      log(S, `${cible.nom} donne ${n} carte${n > 1 ? "s" : ""} à ${nomJ(S, t.pour)} (Réquisition).`, t.de);
      return;
    }
    demanderCartes(S, t.de, t, t.n, cible.main, `Réquisition : donnez ${t.n} carte${t.n > 1 ? "s" : ""} à ${nomJ(S, t.pour)}`);
  }
  const nReq = (S, pour) => (actifEd(S, pour, "ED-27") ? 2 : 1);

  // ciblage (Réquisition ou Pillage) par un Édifice ou un Brevet, avec Palais de Justice (V13)
  // cout : "aucun" | "dom" (1 carte Domaine) | "PC" (1 Population ou Commerce)
  const cartesDom = (S, j, sauf = []) => J(S, j).main.filter(x => estDom(x.t) && !sauf.includes(x.id));
  function peutPayerCiblage(S, j, cout, palais) {
    const m = J(S, j).main;
    const doms = m.filter(x => estDom(x.t));
    if (cout === "aucun") return !palais || doms.length >= 1;
    if (cout === "dom") return doms.length >= (palais ? 2 : 1);
    const pc = m.filter(x => x.t === "P" || x.t === "C");
    return pc.length >= 1 && (!palais || doms.length >= 2);
  }
  const ciblesPossibles = (S, j, cout) => autres(S, j).filter(k => peutPayerCiblage(S, j, cout, actifEd(S, k, "ED-08")));
  function tacheCiblage(S, t, rep) {
    const j = t.j;
    if (!t.etape) {
      const opts = ciblesPossibles(S, j, t.cout);
      if (!opts.length) { log(S, `${nomJ(S, j)} : aucun Gouverneur ne peut être ciblé (${t.src}).`, j); return; }
      t.etape = "cible";
      if (opts.length === 1) return tacheCiblage(S, t, opts[0]);
      return demanderChoix(S, j, t, opts.map(k => ({ v: k, lbl: nomJ(S, k) })), `${t.src} : choisissez le Gouverneur ciblé (${t.quoi === "req" ? "Réquisition" : "Pillage"})`);
    }
    if (t.etape === "cible") {
      t.k2 = rep; t.palais = actifEd(S, t.k2, "ED-08"); t.paye = [];
      log(S, `${nomJ(S, j)} cible ${nomJ(S, t.k2)} (${t.src}).`, j);
      t.etape = "cout";
      if (t.cout !== "aucun") {
        const ok = t.cout === "PC" ? J(S, j).main.filter(x => x.t === "P" || x.t === "C") : cartesDom(S, j);
        return demanderCartes(S, j, t, 1, ok, t.cout === "PC" ? "Défaussez 1 carte Population ou Commerce" : "Défaussez 1 carte Domaine");
      }
      return tacheCiblage(S, t, null);
    }
    if (t.etape === "cout") {
      if (rep) { rep.forEach(id => { t.paye.push(id); defausser(S, retirerMain(S, j, id)); }); }
      t.etape = "palais";
      if (t.palais) return demanderCartes(S, j, t, 1, cartesDom(S, j), `Palais de Justice de ${nomJ(S, t.k2)} : défaussez 1 carte Domaine supplémentaire`);
      return tacheCiblage(S, t, null);
    }
    if (t.etape === "palais") {
      if (rep) { rep.forEach(id => defausser(S, retirerMain(S, j, id))); log(S, `${nomJ(S, j)} défausse 1 carte Domaine supplémentaire (Palais de Justice).`, j); }
      if (t.quoi === "req") avant(S, { k: "requisition", de: t.k2, pour: j, n: nReq(S, j) });
      else avant(S, { k: "pillage", de: t.k2, pour: j });
    }
  }
  function tachePillage(S, t) {
    const m = J(S, t.de).main;
    if (!m.length) { log(S, `${nomJ(S, t.de)} n'a pas de carte : le Pillage est sans effet.`, t.pour); return; }
    const c = m.splice(Math.floor(alea(S) * m.length), 1)[0];
    J(S, t.pour).main.push(c);
    log(S, `${nomJ(S, t.pour)} pille une carte au hasard dans la main de ${nomJ(S, t.de)}.`, t.pour);
  }

  // pioche d'une carte à la fois ; une Calamité piochée se résout (D1), ou attend si une autre est en cours (V4)
  function tachePiocher(S, t) {
    if (t.n <= 0) return;
    const c = tirer(S);
    if (!c) { log(S, "La pioche et la défausse sont vides : rien à piocher."); return; }
    if (t.n > 1) avant(S, { k: "piocher", j: t.j, n: t.n - 1 });
    // t.obs : nombre de Calamités déjà renvoyées sous la pioche par l'Observatoire pour cette même pioche
    if (estCal(c.t)) {
      log(S, `${nomJ(S, t.j)} pioche une Calamité : ${nomCarte(c.t)} !`, t.j);
      const cal = { k: "calamite", j: t.j, c, ctx: { pioche: true, obs: t.obs || 0 } };
      if (S.enCal > 0) S.calAttente.push(cal);
      else avant(S, cal);
      return;
    }
    J(S, t.j).main.push(c);
  }

  // ------------------------------------------------------------------ Calamités
  function optionsReaction(S, j, ctx) {
    const o = [];
    // garde-fou (docs/decisions.md) : pas plus de renvois que de cartes dans la pioche, sinon la même Calamité reviendrait sans fin
    if (ctx.pioche && actifEd(S, j, "ED-04") && (ctx.obs || 0) < S.pioche.length) o.push({ v: "observatoire", lbl: "Observatoire : la placer sous la pioche et piocher de nouveau" });
    if (j === S.actif && S.etape === "jeu") {
      for (const c of J(S, j).main) {
        if (c.t === "BR-02") o.push({ v: c.id, lbl: "Jouer le Paratonnerre : l'annuler (elle va au-dessus de la pioche)" });
        if (c.t === "BR-08") o.push({ v: c.id, lbl: "Jouer la Soupape de Sécurité : l'annuler (elle va sous la pioche)" });
        if (c.t === "BR-06" && ctx.etendre) o.push({ v: c.id, lbl: "Jouer le Sismographe : la défausser et le placer dans la Frontière" });
      }
    }
    return o;
  }
  function tacheCalamite(S, t, rep) {
    const j = t.j, c = t.c;
    if (rep === undefined) {
      log(S, `${nomJ(S, j)} subit ${nomCarte(c.t)}.`, j);
      const o = optionsReaction(S, j, t.ctx);
      if (!o.length) return avant(S, { k: "calEffet", j, c, ctx: t.ctx });
      return demanderChoix(S, j, t, [{ v: "subir", lbl: "Subir la Calamité" }].concat(o), `${nomCarte(c.t)} : ${CALAMITES[c.t].txt}`, { calamite: c.t });
    }
    if (rep === "subir") return avant(S, { k: "calEffet", j, c, ctx: t.ctx });
    if (rep === "observatoire") {
      S.pioche.unshift(c);
      log(S, `${nomJ(S, j)} place ${nomCarte(c.t)} sous la pioche (Observatoire) et pioche de nouveau.`, j);
      return avant(S, { k: "piocher", j, n: 1, obs: (t.ctx.obs || 0) + 1 });
    }
    const b = retirerMain(S, j, rep);
    brevetJoue(S, j, b, { reaction: true });
    if (b.t === "BR-02") { S.pioche.push(c); log(S, `${nomCarte(c.t)} est annulée et placée au-dessus de la pioche (Paratonnerre).`, j); }
    else if (b.t === "BR-08") { S.pioche.unshift(c); log(S, `${nomCarte(c.t)} est annulée et placée sous la pioche (Soupape de Sécurité).`, j); }
    else if (b.t === "BR-06") {
      defausser(S, c);
      S.frontiere[t.ctx.etendre.pos - 1] = { c: b, vis: true };
      log(S, `${nomCarte(c.t)} est défaussée ; le Sismographe prend sa place dans la Frontière.`, j);
    }
    if (t.ctx.etendre) { log(S, "L'Étendre reprend à la carte suivante.", j); avant(S, { k: "etendre", j, obj: t.ctx.etendre.obj, pos: t.ctx.etendre.pos + 1 }); }
  }
  function tacheCalEffet(S, t) {
    const j = t.j, c = t.c, p = J(S, j);
    S.enCal++;
    const fin = { k: "calFin", j, c, ctx: t.ctx };
    const d = n => ({ k: "defausse", j, n, titre: `${nomCarte(c.t)} : défaussez ${n} carte${n > 1 ? "s" : ""}` });
    switch (c.t) {
      case "CL-01": p.crue = c; log(S, `${p.nom} place la Crue du Grand Fleuve devant lui : son prochain Édifice coûtera 1 carte Domaine de plus.`, j); return avant(S, d(3), fin);
      case "CL-02": S.panne = j; log(S, `Panne Générale : les pouvoirs de tous les Édifices sont désactivés jusqu'au prochain tour de ${p.nom}.`, j); return avant(S, d(3), fin);
      case "CL-03": return avant(S, d(3), fin);
      case "CL-04": return avant(S, { k: "revolte", j }, d(1), fin);
      case "CL-05": p.sabotage = true; log(S, `Sabotage : la limite de main de ${p.nom} est de 5 cartes jusqu'à son prochain tour.`, j); return avant(S, d(3), fin);
      case "CL-06": return avant(S, { k: "pillards", j }, d(4), fin);
      case "CL-07": return avant(S, ...depuis(S, j).map(k => ({ k: "piocher", j: k, n: 1 })), d(4), fin);
      case "CL-08": return avant(S, ...depuis(S, j).map(k => ({ k: "defausse", j: k, n: 1, titre: "Épidémie : défaussez 1 carte" })), d(3), fin);
      case "CL-09": return avant(S, { k: "marcheNoir", j, ordre: depuis(S, j), i: 0, pris: [] }, d(3), fin);
    }
  }
  function tacheCalFin(S, t) {
    if (t.c.t !== "CL-01") defausser(S, t.c);
    S.enCal--;
    if (S.enCal === 0 && S.calAttente.length) avant(S, ...S.calAttente.splice(0));
  }
  function tacheRevolte(S, t, rep) {
    const j = t.j;
    if (t.k2 === undefined) {
      if (rep !== undefined) t.k2 = rep;
      else {
        const o = autres(S, j), min = Math.min(...o.map(k => rayonnement(S, k)));
        const ex = o.filter(k => rayonnement(S, k) === min);
        if (ex.length > 1) return demanderChoix(S, j, t, ex.map(k => ({ v: k, lbl: nomJ(S, k) })), "Révolte Ouvrière : égalité, choisissez le Gouverneur qui reçoit la carte");
        t.k2 = ex[0];
      }
      const doms = cartesDom(S, j);
      if (!doms.length) { log(S, `${nomJ(S, j)} n'a pas de carte Domaine à donner.`, j); return; }
      return demanderCartes(S, j, t, 1, doms, `Révolte Ouvrière : donnez 1 carte Domaine à ${nomJ(S, t.k2)}`);
    }
    J(S, t.k2).main.push(retirerMain(S, j, rep[0]));
    log(S, `${nomJ(S, j)} donne 1 carte Domaine à ${nomJ(S, t.k2)} (Révolte Ouvrière).`, j);
  }
  function tachePillards(S, t, rep) {
    const o = autres(S, t.j);
    if (rep === undefined && o.length > 1) return demanderChoix(S, t.j, t, o.map(k => ({ v: k, lbl: nomJ(S, k) })), "Pillards de la Frontière : quel Gouverneur doit vous payer une Réquisition ?");
    const k = rep === undefined ? o[0] : rep;
    log(S, `${nomJ(S, k)} doit payer une Réquisition à ${nomJ(S, t.j)} (Pillards de la Frontière).`, t.j);
    avant(S, { k: "requisition", de: k, pour: t.j, n: nReq(S, t.j) });
  }
  function tacheMarcheNoir(S, t, rep) {
    if (rep) { t.pris.push({ de: t.ordre[t.i], c: retirerMain(S, t.ordre[t.i], rep[0]) }); t.i++; }
    while (t.i < t.ordre.length) {
      const k = t.ordre[t.i];
      if (J(S, k).main.length) return demanderCartes(S, k, t, 1, J(S, k).main, "Marché Noir : choisissez la carte que vous passez, face cachée, à votre voisin de gauche");
      t.i++;
    }
    const n = S.joueurs.length;
    t.pris.forEach(x => J(S, (x.de + 1) % n).main.push(x.c));
    log(S, "Marché Noir : chaque Gouverneur passe une carte, face cachée, à son voisin de gauche.", t.j);
  }

  // ------------------------------------------------------------------ actions : Étendre
  function tacheEtendre(S, t) {
    const j = t.j;
    for (let pos = t.pos; pos <= t.obj; pos++) {
      const s = S.frontiere[pos - 1];
      if (!s) continue;
      S.frontiere[pos - 1] = null;
      if (estCal(s.c.t)) {
        log(S, `Position ${pos} : ${nomCarte(s.c.t)} ! L'Étendre s'arrête.`, j);
        return avant(S, { k: "calamite", j, c: s.c, ctx: { etendre: { obj: t.obj, pos } } });
      }
      J(S, j).main.push(s.c);
      log(S, `Position ${pos} : ${nomCarte(s.c.t)}.`, j);
    }
    avant(S, { k: "etendreReussi", j, obj: t.obj });
  }
  function tacheEtendreReussi(S, t, rep) {
    const j = t.j;
    if (rep === undefined && !t.vu) {
      t.vu = true;
      log(S, `${nomJ(S, j)} réussit son Étendre (position ${t.obj}).`, j);
      if (t.obj >= 4 && actifEd(S, j, "ED-19")) {
        const i = S.defausse.findIndex(x => x.t === "X");
        if (i >= 0) { J(S, j).main.push(S.defausse.splice(i, 1)[0]); log(S, `${nomJ(S, j)} prend 1 Vapeur dans la défausse et la montre à la table (Faubourg des Pionniers).`, j); }
        else log(S, "Faubourg des Pionniers : aucune Vapeur dans la défausse.", j);
      }
      if (actifEd(S, j, "ED-30")) {
        compacter(S);
        const opts = [0, 1].filter(i => S.frontiere[i] && estDom(S.frontiere[i].c.t));
        if (!opts.length) { log(S, "La Ville-Nouvelle : aucune carte Domaine visible après glissement.", j); return; }
        if (opts.length === 1 || S.frontiere[opts[0]].c.t === S.frontiere[opts[1]].c.t) return tacheEtendreReussi(S, t, opts[0]);
        return demanderChoix(S, j, t, opts.map(i => ({ v: i, lbl: `Position ${i + 1} : ${nomCarte(S.frontiere[i].c.t)}` })), "La Ville-Nouvelle : prenez 1 carte Domaine visible");
      }
      return;
    }
    if (rep !== undefined) {
      const s = S.frontiere[rep];
      S.frontiere[rep] = null;
      J(S, j).main.push(s.c);
      log(S, `${nomJ(S, j)} prend ${nomCarte(s.c.t)} en position ${rep + 1} (La Ville-Nouvelle).`, j);
    }
  }

  // ------------------------------------------------------------------ actions : Délibérer
  function tacheRetirerPos1(S, t) {
    const s = S.frontiere.shift();
    S.frontiere.push(null);
    if (s) { defausser(S, s.c); log(S, `${nomJ(S, t.j)} retire la carte en position 1 de la Frontière : ${nomCarte(s.c.t)}.`, t.j); }
  }

  // ------------------------------------------------------------------ actions : Bâtir (coût, paiement, Primautés)
  function slotPlan(S, n, i) { return S.plan[n] && S.plan[n][i]; }
  // coût final (V5) : réductions (plancher 0), puis augmentations, puis fondations posées par soi
  function cout(S, j, n, i, banque) {
    const s = slotPlan(S, n, i), E = EDIFICES[s.e], req = parseCout(E.cout), det = [];
    let X = 0;
    if (!panne(S)) {
      for (const e of J(S, j).edifices) for (const d of REDUCTIONS[e] || []) if (req[d] > 0) { req[d]--; det.push(`−1 ${DOM[d].nom} (${EDIFICES[e].nom})`); }
      if (possede(S, j, "ED-26") && banque && req[banque] > 0) { req[banque]--; det.push(`−1 ${DOM[banque].nom} (La Grande Banque)`); }
    }
    const h = S.primaute[E.d];
    if (h !== null && h !== j) { req[E.d]++; det.push(`+1 ${DOM[E.d].nom} (Primauté de ${nomJ(S, h)})`); }
    if (J(S, j).crue) { X++; det.push("+1 carte Domaine au choix (Crue du Grand Fleuve)"); }
    if (s.fond && s.fond.j !== j) { X++; det.push(`+1 carte au choix (fondations de ${nomJ(S, s.fond.j)})`); }
    if (s.fond && s.fond.j === j) for (const c of s.fond.cartes) if (req[c.t] > 0) { req[c.t]--; det.push(`−1 ${DOM[c.t].nom} (fondations posées)`); }
    return { req, X, det };
  }
  // options de coût : La Grande Banque (−1 au choix) multiplie les possibilités
  function couts(S, j, n, i) {
    if (!panne(S) && possede(S, j, "ED-26")) {
      const base = parseCout(EDIFICES[slotPlan(S, n, i).e].cout);
      const ds = DOMAINES.filter(d => base[d] > 0);
      return ds.map(d => Object.assign(cout(S, j, n, i, d), { banque: d }));
    }
    return [cout(S, j, n, i, null)];
  }
  // le paiement couvre-t-il le coût ? doubles : Domaines qui comptent double (Chaudière) ; bourse : 1 carte Commerce compte double
  function couvre(c, cartes, doubles, bourse) {
    const cnt = { A: 0, S: 0, C: 0, V: 0, P: 0 };
    let vap = 0;
    for (const x of cartes) { if (x.t === "X") vap++; else if (estDom(x.t)) cnt[x.t]++; else return false; }
    let deficit = 0, reste = 0;
    for (const d of DOMAINES) {
      const need = c.req[d], n = cnt[d];
      let used, units;
      if (doubles.includes(d)) { used = Math.min(n, Math.ceil(need / 2)); units = 2 * used; }
      else if (bourse && d === "C" && n > 0 && need > 0) { used = Math.min(n, Math.max(1, need - 1)); units = used + 1; }
      else { used = Math.min(n, need); units = used; }
      deficit += Math.max(0, need - units);
      reste += n - used;
    }
    if (deficit > vap) return false;
    return c.X <= reste + vap - deficit;
  }
  // paiement valide et sans carte superflue, pour au moins une option (Grande Banque, Domaine de la Chaudière)
  function paiementValide(S, j, n, i, cartes, nbDoubles) {
    const bourse = actifEd(S, j, "ED-16");
    for (const c of couts(S, j, n, i)) {
      const ds = DOMAINES.filter(d => c.req[d] > 0);
      const combis = nbDoubles === 0 ? [[]] : nbDoubles === 1 ? ds.map(d => [d]) : ds.flatMap((a, k) => ds.slice(k + 1).map(b => [a, b])).concat(ds.length === 1 ? [[ds[0]]] : []);
      for (const dbl of combis) {
        if (!couvre(c, cartes, dbl, bourse)) continue;
        if (cartes.some((x, k) => couvre(c, cartes.filter((y, m) => m !== k), dbl, bourse))) continue;
        return { ok: true, cout: c, doubles: dbl };
      }
    }
    for (const c of couts(S, j, n, i)) for (const dbl of nbDoubles ? DOMAINES.map(d => [d]) : [[]]) if (couvre(c, cartes, dbl, bourse)) return { ok: false, raison: "Il y a des cartes en trop dans le paiement." };
    return { ok: false, raison: "Ces cartes ne suffisent pas à payer le coût." };
  }
  // paiement automatique (aide de l'interface et de l'IA) : cartes du bon Domaine d'abord, puis Vapeur
  function paiementAuto(S, j, n, i) {
    const m = J(S, j).main, bourse = actifEd(S, j, "ED-16");
    let meilleur = null;
    for (const c of couts(S, j, n, i)) {
      const pris = [], dispo = m.filter(x => estDom(x.t) || x.t === "X").slice();
      const prendre = f => { const k = dispo.findIndex(f); if (k < 0) return null; const x = dispo.splice(k, 1)[0]; pris.push(x); return x; };
      let manque = 0;
      for (const d of DOMAINES) {
        let need = c.req[d];
        if (need > 0 && bourse && d === "C" && prendre(x => x.t === "C")) need -= 2;
        while (need > 0) { if (prendre(x => x.t === d)) need--; else { manque += need; need = 0; } }
      }
      for (let k = 0; k < manque; k++) if (!prendre(x => x.t === "X")) { pris.length = 0; break; }
      if (manque && !pris.length) continue;
      // supplément au choix : la carte Domaine la plus abondante restante, sinon une Vapeur
      for (let k = 0; k < c.X; k++) {
        const cnt = {}; dispo.forEach(x => { if (estDom(x.t)) cnt[x.t] = (cnt[x.t] || 0) + 1; });
        const d = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0];
        if (!(d ? prendre(x => x.t === d) : prendre(x => x.t === "X"))) { pris.length = 0; break; }
      }
      if (!pris.length && (DOMAINES.some(d => c.req[d] > 0) || c.X)) continue;
      const v = pris.filter(x => x.t === "X").length;
      if (!meilleur || pris.length + v * 0.5 < meilleur.n) meilleur = { ids: pris.map(x => x.id), n: pris.length + v * 0.5 };
    }
    if (!meilleur) return null;
    const cartes = meilleur.ids.map(id => carteMain(S, j, id));
    return paiementValide(S, j, n, i, cartes, 0).ok ? meilleur.ids : null;
  }
  function primautes(S, j, d) {
    const h = S.primaute[d];
    if (h !== null && h !== j) jeton(S, h, 1, `Primauté ${DOM[d].nom}`); // bonus avant tout transfert (V6)
    const nb = J(S, j).edifices.filter(e => EDIFICES[e].d === d).length;
    if (h === null || (h !== j && nb >= 2)) {
      S.primaute[d] = j;
      log(S, `${nomJ(S, j)} prend la Primauté ${DOM[d].nom}${h !== null ? " à " + nomJ(S, h) : ""}.`, j);
    }
  }

  // ------------------------------------------------------------------ Brevets
  // un Brevet joué va dans la pile de Brevets déposés (sauf le Sismographe) ; Tour de Veille des adversaires
  function brevetJoue(S, j, c, o = {}) {
    if (c.t !== "BR-06") J(S, j).brevets.push(c);
    log(S, `${nomJ(S, j)} joue le Brevet « ${nomCarte(c.t)} ».`, j);
    S.joueurs.forEach((p, k) => { if (k !== j && actifEd(S, k, "ED-22")) jeton(S, k, 1, "Tour de Veille"); });
    if (!o.reaction && !o.surpresseur && !o.chaudiere) {
      const ph = S.phase;
      S.tour.fen[ph] = true;
      if (ph === "debut") S.phase = "avant"; // la fenêtre de début de tour est consommée
    }
  }
  function fenetreLibre(S) { return ["debut", "avant", "apres"].includes(S.phase) && !S.tour.fen[S.phase]; }
  function tachePlanisphere(S, t, rep) {
    const j = t.j;
    if (rep === undefined) {
      const opts = [0, 1].filter(i => S.frontiere[i] && S.frontiere[i].vis && estDom(S.frontiere[i].c.t));
      if (!opts.length) { log(S, "Aucune carte Domaine visible en position 1-2.", j); return; }
      if (opts.length === 1 || S.frontiere[opts[0]].c.t === S.frontiere[opts[1]].c.t) return tachePlanisphere(S, t, opts[0]);
      return demanderChoix(S, j, t, opts.map(i => ({ v: i, lbl: `Position ${i + 1} : ${nomCarte(S.frontiere[i].c.t)}` })), "Planisphère Mécanique : prenez 1 carte Domaine visible");
    }
    const s = S.frontiere[rep];
    S.frontiere[rep] = null;
    J(S, j).main.push(s.c);
    log(S, `${nomJ(S, j)} prend ${nomCarte(s.c.t)} en position ${rep + 1}.`, j);
  }
  // échange d'une carte de la main avec une carte Domaine de la défausse (consultation privée, D3)
  function tacheEchange(S, t, rep) {
    const j = t.j;
    if (t.depose === undefined) {
      if (rep === undefined) {
        if (!J(S, j).main.length) { log(S, `${nomJ(S, j)} n'a pas de carte à échanger.`, j); return; }
        return demanderCartes(S, j, t, 1, J(S, j).main, `${t.src} : choisissez la carte de votre main à échanger`);
      }
      t.depose = rep[0];
      const doms = S.defausse.map((x, k) => ({ x, k })).filter(o => estDom(o.x.t));
      if (!doms.length) { log(S, `${t.src} : aucune carte Domaine dans la défausse.`, j); return; }
      const types = [...new Set(doms.map(o => o.x.t))];
      return demanderChoix(S, j, t, types.map(d => ({ v: d, lbl: `${DOM[d].nom} (${doms.filter(o => o.x.t === d).length} dans la défausse)` })), `${t.src} : quelle carte Domaine prenez-vous dans la défausse ? (consultation privée)`, { prive: true });
    }
    const k = S.defausse.map(x => x.t).lastIndexOf(rep);
    const pris = S.defausse[k];
    const donne = retirerMain(S, j, t.depose);
    S.defausse[k] = donne; // l'ordre de la défausse n'est pas changé : la carte donnée prend la place de la carte prise
    if (estCal(donne.t)) S.calDefaussees++;
    J(S, j).main.push(pris);
    log(S, `${nomJ(S, j)} échange 1 carte de sa main avec 1 carte Domaine de la défausse (${t.src}).`, j);
  }
  function tacheRetro(S, t, rep) {
    const j = t.j;
    if (rep !== undefined) {
      const k = t.ordre[t.i], p = J(S, k), m = p.brevets.findIndex(x => x.id === rep);
      J(S, j).main.push(p.brevets.splice(m, 1)[0]);
      log(S, `${nomJ(S, j)} prend « ${nomCarte(J(S, j).main[J(S, j).main.length - 1].t)} » dans la pile de Brevets de ${p.nom}.`, j);
      t.i++;
    }
    if (!t.ordre) { t.ordre = depuis(S, j).slice(1); t.i = 0; }
    while (t.i < t.ordre.length) {
      const k = t.ordre[t.i], b = J(S, k).brevets;
      if (b.length) return demanderChoix(S, j, t, b.map(x => ({ v: x.id, lbl: nomCarte(x.t) })), `Rétro-Ingénierie : prenez 1 Brevet dans la pile de ${nomJ(S, k)}`);
      t.i++;
    }
  }
  function tacheSirene(S, t) {
    log(S, `${nomJ(S, t.j)} pioche ${t.n} carte${t.n > 1 ? "s" : ""}, puis défausse 2 cartes (Sirène d'Usine).`, t.j);
    avant(S, { k: "piocher", j: t.j, n: t.n }, { k: "defausse", j: t.j, n: 2, titre: "Sirène d'Usine : défaussez 2 cartes" });
  }
  function tacheTelescope(S, t) {
    const p = J(S, t.j);
    S.frontiere.forEach(s => { if (s && !s.vis && !p.connues.includes(s.c.id)) p.connues.push(s.c.id); });
    log(S, `${p.nom} regarde secrètement les cartes cachées de la Frontière (Télescope à Vapeur).`, t.j);
  }

  // ------------------------------------------------------------------ pouvoirs « Une fois par tour »
  function tacheCartographes(S, t, rep) {
    const j = t.j, p = J(S, j);
    if (rep === undefined) {
      const o = S.frontiere.map((s, i) => ({ s, i })).filter(x => x.s && !x.s.vis);
      if (!o.length) { log(S, "Aucune carte cachée dans la Frontière.", j); return; }
      return demanderChoix(S, j, t, o.map(x => ({ v: x.i, lbl: `Position ${x.i + 1}` })), "Bureau des Cartographes : quelle carte cachée regardez-vous ?");
    }
    const c = S.frontiere[rep].c;
    if (!p.connues.includes(c.id)) p.connues.push(c.id);
    log(S, `${p.nom} regarde la carte cachée en position ${rep + 1} (Bureau des Cartographes).`, j);
  }
  function tacheAcademie(S, t, rep) {
    const j = t.j;
    if (rep === undefined) {
      const ok = cartesDom(S, j).filter(x => cartesDom(S, j).filter(y => y.t === x.t).length >= 2);
      return demanderCartes(S, j, t, 2, ok, "Académie des Sciences : défaussez 2 cartes Domaine identiques", { identiques: true });
    }
    rep.forEach(id => defausser(S, retirerMain(S, j, id)));
    log(S, `${nomJ(S, j)} défausse 2 cartes Domaine identiques pour piocher 1 carte (Académie des Sciences).`, j);
    avant(S, { k: "piocher", j, n: 1 });
  }
  function tacheUrbanisme(S, t, rep) {
    const j = t.j;
    if (rep === undefined) {
      const o = S.frontiere.map((s, i) => ({ s, i })).filter(x => x.s);
      return demanderChoix(S, j, t, o.map(x => ({ v: x.i, lbl: `Position ${x.i + 1} : ${x.s.vis ? nomCarte(x.s.c.t) : "carte cachée"}` })), "Bureau d'Urbanisme : quelle carte de la Frontière mettez-vous sous la pioche ?");
    }
    const s = S.frontiere[rep];
    S.frontiere[rep] = null;
    S.pioche.unshift(s.c);
    log(S, `${nomJ(S, j)} met la carte en position ${rep + 1} ${s.vis ? "(" + nomCarte(s.c.t) + ") " : ""}sous la pioche (Bureau d'Urbanisme).`, j);
  }

  const TACHES = {
    limite(S, t, rep) {
      const p = J(S, t.j);
      if (rep) { rep.forEach(id => defausser(S, retirerMain(S, t.j, id))); log(S, `${p.nom} défausse ${rep.length} carte${rep.length > 1 ? "s" : ""} (limite de main).`, t.j); return; }
      const n = p.main.length - limiteMain(S, t.j);
      if (n > 0) demanderCartes(S, t.j, t, n, p.main, `Limite de main (${limiteMain(S, t.j)}) : défaussez ${n} carte${n > 1 ? "s" : ""}`);
    },
    finEffets(S, t) {
      const p = J(S, t.j);
      if (S.panne === t.j) { S.panne = null; log(S, "La Panne Générale prend fin.", t.j); }
      if (p.sabotage) { p.sabotage = false; log(S, `Le Sabotage de ${p.nom} prend fin.`, t.j); }
    },
    debutEffets(S, t) { if (actifEd(S, t.j, "ED-01")) jeton(S, t.j, 1, "Fort de la Frontière"); },
    piocher: tachePiocher,
    defausse: tacheDefausse,
    calamite: tacheCalamite,
    calEffet: tacheCalEffet,
    calFin: tacheCalFin,
    revolte: tacheRevolte,
    pillards: tachePillards,
    marcheNoir: tacheMarcheNoir,
    requisition: tacheRequisition,
    ciblage: tacheCiblage,
    pillage: tachePillage,
    etendre: tacheEtendre,
    etendreReussi: tacheEtendreReussi,
    retirerPos1: tacheRetirerPos1,
    planisphere: tachePlanisphere,
    echange: tacheEchange,
    retro: tacheRetro,
    sirene: tacheSirene,
    telescope: tacheTelescope,
    cartographes: tacheCartographes,
    academie: tacheAcademie,
    urbanisme: tacheUrbanisme,
    dernier(S, t) { S.tour.dernier = { t: t.t, n: t.n }; },
    finAction(S) { S.phase = "apres"; },
  };

  // ------------------------------------------------------------------ actions possibles
  const enAttenteDeRien = S => S.etape === "jeu" && !S.attente && !S.pile.length;
  function peutAgir(S) { return enAttenteDeRien(S) && ["debut", "avant"].includes(S.phase) && !S.tour.action; }
  function peutRuche(S) { return enAttenteDeRien(S) && S.phase === "apres" && actifEd(S, S.actif, "ED-29") && !S.tour.ruche; }
  function objectifMax(S) { return derniereFrontiere(S); }
  // fondations : Édifices du Plan sans fondations adverses ; cartes Domaine du coût de base (V7, docs/decisions.md)
  function fondationsPossibles(S, j, n, i) {
    const s = slotPlan(S, n, i);
    if (!s || (s.fond && s.fond.j !== j)) return null;
    const base = parseCout(EDIFICES[s.e].cout);
    const deja = { A: 0, S: 0, C: 0, V: 0, P: 0 };
    if (s.fond) s.fond.cartes.forEach(c => deja[c.t]++);
    return J(S, j).main.filter(x => estDom(x.t) && base[x.t] > deja[x.t]);
  }
  function brevetJouable(S, j, c) {
    if (j !== S.actif || !enAttenteDeRien(S)) return { ok: false, raison: "Pas maintenant." };
    if (["BR-02", "BR-06", "BR-08"].includes(c.t)) return { ok: false, raison: "Se joue en réaction, quand vous subissez une Calamité." };
    if (c.t === "BR-01") return { ok: false, raison: "Se joue en bâtissant un Édifice (choisissez-la dans la fenêtre Bâtir)." };
    if (c.t === "BR-10") return S.tour.dernier && DOUBLABLES.includes(S.tour.dernier.t) ? { ok: true } : { ok: false, raison: "Se joue juste après un Brevet qu'il peut doubler." };
    if (!fenetreLibre(S)) return { ok: false, raison: S.phase === "action" ? "Pas pendant l'action." : "Un seul Brevet par fenêtre de jeu." };
    if (c.t === "BR-05" && S.phase !== "debut") return { ok: false, raison: "Se joue au début de votre tour." };
    if (c.t === "BR-11" && !cartesDom(S, j).filter(x => x.id !== c.id).length) return { ok: false, raison: "Il faut 1 carte Domaine à défausser." };
    return { ok: true };
  }
  const POUVOIRS_TOUR = ["ED-03", "ED-13", "ED-17", "ED-24", "ED-28"];
  function pouvoirUtilisable(S, j, e) {
    if (j !== S.actif || !enAttenteDeRien(S) || !["debut", "avant", "apres"].includes(S.phase)) return { ok: false, raison: "Pas maintenant." };
    if (!possede(S, j, e) || !POUVOIRS_TOUR.includes(e)) return { ok: false, raison: "Pouvoir indisponible." };
    if (panne(S)) return { ok: false, raison: "Panne Générale : pouvoirs désactivés." };
    if (S.tour.pouvoirs[e]) return { ok: false, raison: "Déjà utilisé ce tour." };
    if (e === "ED-03" && !S.frontiere.some(s => s && !s.vis)) return { ok: false, raison: "Aucune carte cachée." };
    if (e === "ED-13" && !DOMAINES.some(d => cartesDom(S, j).filter(x => x.t === d).length >= 2)) return { ok: false, raison: "Il faut 2 cartes Domaine identiques." };
    if (e === "ED-17" && !ciblesPossibles(S, j, "PC").length) return { ok: false, raison: "Il faut 1 carte Population ou Commerce (et une cible possible)." };
    if (e === "ED-24" && !J(S, j).main.length) return { ok: false, raison: "Main vide." };
    if (e === "ED-28" && !S.frontiere.some(Boolean)) return { ok: false, raison: "Frontière vide." };
    return { ok: true };
  }

  // ------------------------------------------------------------------ apply
  function apply(S, j, a) {
    if (S.etape !== "jeu") return { error: "La partie est terminée." };
    // réponse à une décision attendue
    if (S.attente) {
      const W = S.attente;
      if (W.j !== j) return { error: "Ce n'est pas à ce joueur de décider." };
      let rep;
      if (W.type === "cartes") {
        if (a.type !== "cartes" || !Array.isArray(a.ids)) return { error: "Choisissez des cartes." };
        const ids = [...new Set(a.ids)];
        if (ids.length !== W.n) return { error: `Choisissez exactement ${W.n} carte${W.n > 1 ? "s" : ""}.` };
        if (ids.some(id => !W.ok.includes(id))) return { error: "Carte non autorisée." };
        if (W.identiques && new Set(ids.map(id => carteMain(S, j, id).t)).size !== 1) return { error: "Les 2 cartes doivent être identiques." };
        rep = ids;
      } else {
        if (a.type !== "choisir" || !W.options.some(o => o.v === a.v)) return { error: "Choix invalide." };
        rep = a.v;
      }
      S.attente = null;
      TACHES[W.suite.k](S, W.suite, rep);
      resoudre(S);
      return { ok: true };
    }
    if (S.pile.length) { resoudre(S); return { error: "Résolution en cours." }; }
    if (j !== S.actif) return { error: "Ce n'est pas votre tour." };
    const p = J(S, j);
    // le Surpresseur se joue « juste après » : toute autre action efface le dernier Brevet doublable
    if (!(a.type === "brevet" && carteMain(S, j, a.id) && carteMain(S, j, a.id).t === "BR-10")) S.tour.dernier = null;
    switch (a.type) {
      case "etendre":
      case "deliberer": {
        const ruche = !peutAgir(S) && peutRuche(S);
        if (!peutAgir(S) && !ruche) return { error: "Vous avez déjà fait votre action." };
        if (ruche) { S.tour.ruche = true; compacter(S); log(S, `${p.nom} effectue une action supplémentaire (La Ruche Industrielle).`, j); }
        if (a.type === "etendre") {
          const max = objectifMax(S);
          if (!Number.isInteger(a.obj) || a.obj < 1 || a.obj > max) return { error: `Objectif entre 1 et ${max}.` };
          log(S, `${p.nom} étend jusqu'en position ${a.obj}.`, j);
          S.pile.push({ k: "etendre", j, obj: a.obj, pos: 1 });
        } else {
          const n = actifEd(S, j, "ED-14") ? 2 : 1;
          log(S, `${p.nom} délibère${n === 2 ? " (Conseil des Ingénieurs : pioche 2 cartes)" : ""}.`, j);
          S.pile.push({ k: "piocher", j, n }, { k: "defausse", j, n: 1, titre: "Délibérer : défaussez 1 carte" }, { k: "retirerPos1", j });
        }
        S.tour.action = true; S.phase = "action";
        S.pile.push({ k: "finAction", j });
        break;
      }
      case "batir": {
        if (!peutAgir(S)) return { error: "Vous avez déjà fait votre action." };
        const s = slotPlan(S, a.n, a.i);
        if (!s) return { error: "Édifice introuvable." };
        const ids = [...new Set(a.ids || [])];
        const cartes = ids.map(id => carteMain(S, j, id));
        if (cartes.some(x => !x)) return { error: "Carte absente de la main." };
        let nb = 0;
        const ch = a.chaudiere ? carteMain(S, j, a.chaudiere) : null, su = a.surpresseur ? carteMain(S, j, a.surpresseur) : null;
        if (a.chaudiere) { if (!ch || ch.t !== "BR-01") return { error: "Chaudière absente." }; nb = 1; }
        if (a.surpresseur) { if (!ch || !su || su.t !== "BR-10") return { error: "Le Surpresseur double la Chaudière jouée." }; nb = 2; }
        if (cartes.some(x => x === ch || x === su)) return { error: "Un Brevet ne paie pas un coût." };
        const v = paiementValide(S, j, a.n, a.i, cartes, nb);
        if (!v.ok) return { error: v.raison };
        // construction
        S.tour.action = true; S.phase = "action"; S.tour.dernier = null;
        const E = EDIFICES[s.e];
        if (ch) { retirerMain(S, j, ch.id); brevetJoue(S, j, ch, { chaudiere: true }); S.tour.fen.action = true; log(S, `Chaudière Haute Pression : les cartes ${v.doubles.map(d => DOM[d].nom).join(" et ")} comptent double.`, j); }
        if (su) { retirerMain(S, j, su.id); brevetJoue(S, j, su, { surpresseur: true }); }
        ids.forEach(id => defausser(S, retirerMain(S, j, id)));
        if (s.fond) { s.fond.cartes.forEach(c => defausser(S, c)); if (s.fond.j !== j) log(S, `${nomJ(S, s.fond.j)} perd les fondations posées sur ${E.nom}.`, s.fond.j); }
        if (p.crue) { defausser(S, p.crue); p.crue = null; }
        p.edifices.push(s.e);
        log(S, `${p.nom} bâtit ${E.nom} (+${E.r} Rayonnement)${v.cout.banque ? " (Grande Banque : −1 " + DOM[v.cout.banque].nom + ")" : ""}.`, j);
        primautes(S, j, E.d);
        // remplacement par le paquet du même niveau
        if (S.paquets[a.n].length) S.plan[a.n][a.i] = { e: S.paquets[a.n].pop(), fond: null };
        else S.plan[a.n].splice(a.i, 1);
        // pouvoirs immédiats (désactivés par la Panne Générale)
        if (E.type === "immediat" && panne(S)) log(S, "Panne Générale : le pouvoir immédiat est perdu.", j);
        else if (s.e === "ED-07") S.pile.push({ k: "ciblage", j, quoi: "req", cout: "aucun", src: E.nom });
        else if (s.e === "ED-09") S.pile.push({ k: "piocher", j, n: 2 });
        else if (s.e === "ED-10") S.pile.push(...depuis(S, j).map(k => ({ k: "piocher", j: k, n: 1 })));
        else if (s.e === "ED-18") S.pile.push({ k: "ciblage", j, quoi: "pil", cout: "aucun", src: E.nom });
        S.pile.push({ k: "finAction", j });
        break;
      }
      case "fondations": {
        if (!peutAgir(S)) return { error: "Vous avez déjà fait votre action." };
        const ok = fondationsPossibles(S, j, a.n, a.i);
        if (!ok) return { error: "Un adversaire a déjà posé des fondations sur cet Édifice." };
        const ids = [...new Set(a.ids || [])];
        if (ids.length < 1 || ids.length > 2) return { error: "Posez 1 ou 2 cartes Domaine." };
        const s = slotPlan(S, a.n, a.i), base = parseCout(EDIFICES[s.e].cout);
        const cartes = ids.map(id => carteMain(S, j, id));
        if (cartes.some(x => !x || !estDom(x.t))) return { error: "Seules des cartes Domaine peuvent être posées." };
        const deja = { A: 0, S: 0, C: 0, V: 0, P: 0 };
        if (s.fond) s.fond.cartes.forEach(c => deja[c.t]++);
        for (const c of cartes) { deja[c.t]++; if (deja[c.t] > base[c.t]) return { error: `Le coût de ${EDIFICES[s.e].nom} ne demande pas autant de ${DOM[c.t].nom}.` }; }
        if (!s.fond) s.fond = { j, cartes: [] };
        ids.forEach(id => s.fond.cartes.push(retirerMain(S, j, id)));
        S.tour.action = true; S.phase = "apres"; S.tour.dernier = null;
        log(S, `${p.nom} pose ${ids.length} carte${ids.length > 1 ? "s" : ""} en fondations sur ${EDIFICES[s.e].nom} (${cartes.map(c => DOM[c.t].nom).join(", ")}).`, j);
        break;
      }
      case "brevet": {
        const c = carteMain(S, j, a.id);
        if (!c || !estBre(c.t)) return { error: "Brevet absent de la main." };
        const v = brevetJouable(S, j, c);
        if (!v.ok) return { error: v.raison };
        retirerMain(S, j, c.id);
        if (c.t === "BR-10") {
          const d = S.tour.dernier;
          brevetJoue(S, j, c, { surpresseur: true });
          log(S, `Le Surpresseur double l'effet de « ${nomCarte(d.t)} ».`, j);
          S.tour.dernier = null;
          lancerEffetBrevet(S, j, d.t, d.n, true);
        } else {
          brevetJoue(S, j, c);
          lancerEffetBrevet(S, j, c.t, null, false);
        }
        break;
      }
      case "pouvoir": {
        const v = pouvoirUtilisable(S, j, a.e);
        if (!v.ok) return { error: v.raison };
        S.tour.pouvoirs[a.e] = true; S.tour.dernier = null;
        log(S, `${p.nom} utilise le pouvoir de ${EDIFICES[a.e].nom}.`, j);
        const k = { "ED-03": "cartographes", "ED-13": "academie", "ED-24": "echange", "ED-28": "urbanisme" }[a.e];
        if (k) S.pile.push({ k, j, src: EDIFICES[a.e].nom });
        else S.pile.push({ k: "ciblage", j, quoi: "req", cout: "PC", src: EDIFICES[a.e].nom });
        break;
      }
      case "fin": {
        if (!S.tour.action) return { error: "Effectuez d'abord votre action (Étendre, Bâtir, Délibérer ou Poser les fondations)." };
        finTour(S);
        resoudre(S);
        return { ok: true };
      }
      default: return { error: "Action inconnue." };
    }
    resoudre(S);
    return { ok: true };
  }
  // effet d'un Brevet (double : deuxième résolution par le Surpresseur, sans repayer de coût)
  function lancerEffetBrevet(S, j, t, n, double) {
    S.tour.dernier = null;
    const fin = double ? [] : DOUBLABLES.includes(t) ? [{ k: "dernier", t, n: null }] : [];
    switch (t) {
      case "BR-03": if (!double) S.tour.pasRecharge = true; S.pile.push({ k: "planisphere", j }, ...fin); break;
      case "BR-04": {
        const nb = double ? n : J(S, j).brevets.length;
        S.pile.push({ k: "sirene", j, n: nb });
        if (fin.length) fin[0].n = nb;
        S.pile.push(...fin);
        break;
      }
      case "BR-05": S.pile.push({ k: "telescope", j }); break;
      case "BR-07": S.pile.push({ k: "echange", j, src: "Carnet de l'Ingénieur" }, ...fin); break;
      case "BR-09": S.pile.push({ k: "retro", j }, ...fin); break;
      case "BR-11": S.pile.push({ k: "ciblage", j, quoi: "req", cout: double ? "aucun" : "dom", src: "Ordre de Réquisition" }, ...fin); break;
      case "BR-12": log(S, "Le Registre des Brevets reste dans la pile de Brevets déposés (bonus de fin de partie).", j); break;
    }
  }

  // ------------------------------------------------------------------ informations publiques utiles à l'IA (sans tricher)
  // probabilité qu'une carte inconnue (pioche ou Frontière cachée non vue) soit une Calamité, du point de vue de j
  function risqueCalamite(S, j) {
    const p = J(S, j);
    let calConnues = S.calDefaussees, inconnues = S.pioche.length;
    S.frontiere.forEach(s => {
      if (!s) return;
      if (s.vis || p.connues.includes(s.c.id)) { if (estCal(s.c.t)) calConnues++; }
      else inconnues++;
    });
    S.joueurs.forEach(q => { if (q.crue) calConnues++; });
    const calInconnues = Math.max(0, 9 - calConnues);
    return inconnues ? Math.min(1, calInconnues / inconnues) : 0;
  }
  const voitCarte = (S, j, s) => s && (s.vis || J(S, j).connues.includes(s.c.id));

  const IB = {
    VERSION, SEUIL, DOMAINES, DOM, CALAMITES, BREVETS, EDIFICES, TYPES_POUVOIR, REVELES, DOUBLABLES, POUVOIRS_TOUR, LIMITE_BASE,
    nouvellePartie, apply, estDom, estCal, estBre, nomCarte, parseCout, rayonnement, imprime, limiteMain, score, bonusFin,
    cout, couts, paiementValide, paiementAuto, peutAgir, peutRuche, objectifMax, fondationsPossibles, brevetJouable, pouvoirUtilisable,
    fenetreLibre, ciblesPossibles, risqueCalamite, compacter, voitCarte, panne, actifEd, possede,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = IB;
  else racine.IB = IB;
})(typeof globalThis !== "undefined" ? globalThis : this);
