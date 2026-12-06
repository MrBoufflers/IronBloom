// Tests de règles ciblés (scènes préparées à la main). node tests/rules.test.js
"use strict";
const fs = require("fs"), path = require("path");
const A = require("../src/engine.js");
let ok = 0, ko = 0;
function test(nom, f) { try { f(); ok++; } catch (e) { ko++; console.error("✗ " + nom + "\n  " + e.message); } }
function egal(a, b, m) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || "") + " attendu " + JSON.stringify(b) + ", obtenu " + JSON.stringify(a)); }
function vrai(x, m) { if (!x) throw new Error(m || "faux"); }

let uid = 5000;
const carte = t => ({ id: uid++, t });
// partie à n joueurs, joueur 0 actif au début de son tour, rien en attente
function partie(n = 3) {
  const S = A.nouvellePartie({ joueurs: Array.from({ length: n }, (_, i) => ({ nom: "J" + (i + 1) })), graine: 11, premier: 0 });
  S.attente = null; S.pile = [];
  return S;
}
const main = (S, j, types) => { S.joueurs[j].main = types.map(carte); return S.joueurs[j].main; };
const front = (S, types, vis) => { S.frontiere = types.map((t, i) => (t ? { c: carte(t), vis: vis ? vis[i] : i < 2 } : null)); };
const plan = (S, n, ids) => { S.plan[n] = ids.map(e => ({ e, fond: null })); };
const jouer = (S, j, a) => { const r = A.apply(S, j, a); if (r.error) throw new Error("refusé : " + r.error + " " + JSON.stringify(a)); return r; };
const types = (S, j) => S.joueurs[j].main.map(c => c.t).sort();
const ids = (S, j, ...ts) => { const pris = []; ts.forEach(t => { const c = S.joueurs[j].main.find(x => x.t === t && !pris.includes(x.id)); pris.push(c.id); }); return pris; };
function finirTour(S) { jouer(S, S.actif, { type: "fin" }); }

test("version : concordance avec docs/versions.md", () => {
  const v = fs.readFileSync(path.join(__dirname, "../docs/versions.md"), "utf8").match(/^## (\d+\.\d+\.\d+)/gm).pop().slice(3);
  egal(A.VERSION, v);
});

test("cartes : noms, Domaines, Rayonnement, coûts et effets identiques à docs/sources/cartes-v1.1.md", () => {
  const md = fs.readFileSync(path.join(__dirname, "../docs/sources/cartes-v1.1.md"), "utf8");
  const TYPES = { "Passif": "passif", "Fin de partie": "fin", "Une fois par tour": "tour", "Permanent": "permanent", "Immédiat": "immediat" };
  let n = 0;
  for (const l of md.split("\n")) {
    const c = l.split("|").slice(1, -1).map(x => x.trim());
    if (/^ED-\d\d$/.test(c[0])) {
      const E = A.EDIFICES[c[0]]; n++;
      egal([E.nom, E.d, E.r, E.cout, E.type, E.txt], [c[1].replace(/\*/g, ""), c[2].match(/\((\w)\)/)[1], Number(c[3]), c[4], TYPES[c[5]], c[6]], c[0]);
      egal(E.n, Number(c[0].slice(3)) <= 10 ? 1 : Number(c[0].slice(3)) <= 20 ? 2 : 3, c[0] + " niveau");
    } else if (/^CL-\d\d$/.test(c[0])) { n++; egal([A.CALAMITES[c[0]].nom, A.CALAMITES[c[0]].txt], [c[1].replace(/\*/g, ""), c[2]], c[0]); }
    else if (/^BR-\d\d$/.test(c[0])) { n++; egal([A.BREVETS[c[0]].nom, A.BREVETS[c[0]].fen, A.BREVETS[c[0]].txt], [c[1].replace(/\*/g, ""), c[2], c[3]], c[0]); }
  }
  egal(n, 51, "30 Édifices + 9 Calamités + 12 Brevets");
});

test("mise en place : 77 cartes, Plan 4/3/2, Frontière 5 (1-2 visibles), mains de 3 sans Calamité", () => {
  const S = A.nouvellePartie({ joueurs: [{}, {}, {}, {}], graine: 99 });
  egal([S.plan[1].length, S.plan[2].length, S.plan[3].length], [4, 3, 2]);
  egal([S.paquets[1].length, S.paquets[2].length, S.paquets[3].length], [6, 7, 8]);
  egal(S.frontiere.map(s => s.vis), [true, true, false, false, false]);
  S.joueurs.forEach(p => { egal(p.main.length, 3); vrai(!p.main.some(c => A.estCal(c.t))); });
  egal(S.pioche.length + 5 + 12, 77);
  egal(Object.values(S.primaute), [null, null, null, null, null]);
});

test("Étendre réussi : toutes les cartes parcourues vont en main", () => {
  const S = partie(); main(S, 0, []);
  front(S, ["A", "S", "C", "BR-03", "P"]);
  jouer(S, 0, { type: "etendre", obj: 4 });
  egal(types(S, 0), ["A", "BR-03", "C", "S"]);
  egal(S.frontiere.map(s => s && s.c.t), [null, null, null, null, "P"]);
});

test("Étendre échoué : cartes avant la Calamité prises, Calamité défaussée, la suite reste cachée (exemple B)", () => {
  const S = partie(); main(S, 0, []);
  front(S, ["A", "S", "C", "CL-03", "P"]);
  jouer(S, 0, { type: "etendre", obj: 5 });
  // Pluie de Météorites : défaussez 3 cartes → la main entière (3 cartes) part
  egal(types(S, 0), []);
  egal(S.defausse.slice(-1)[0].t, "CL-03");
  egal(S.frontiere[4].c.t, "P"); egal(S.frontiere[4].vis, false);
});

test("Étendre : une Calamité visible en position 1-2 arrête aussi", () => {
  const S = partie(); main(S, 0, ["V", "V", "V", "V"]);
  front(S, ["A", "CL-03", "C", "S", "P"]);
  jouer(S, 0, { type: "etendre", obj: 3 });
  // A pris, puis 3 cartes à défausser parmi 5 → choix
  egal(S.attente.type, "cartes"); egal(S.attente.n, 3);
});

test("Soupape de Sécurité : Calamité annulée, sous la pioche, l'Étendre reprend et prend la suite", () => {
  const S = partie(); main(S, 0, ["BR-08"]);
  front(S, ["A", "S", "CL-03", "C", "P"]);
  jouer(S, 0, { type: "etendre", obj: 5 });
  egal(S.attente.type, "choix");
  const soupape = S.attente.options.find(o => /Soupape/.test(o.lbl)).v;
  jouer(S, 0, { type: "choisir", v: soupape });
  egal(types(S, 0), ["A", "C", "P", "S"]);
  egal(S.pioche[0].t, "CL-03");
  egal(S.joueurs[0].brevets.map(c => c.t), ["BR-08"]);
});

test("Sismographe : la Calamité est défaussée, le Brevet reste dans la Frontière, hors pile", () => {
  const S = partie(); main(S, 0, ["BR-06"]);
  front(S, ["A", "CL-03", "C", "S", "P"]);
  jouer(S, 0, { type: "etendre", obj: 4 });
  jouer(S, 0, { type: "choisir", v: S.attente.options.find(o => /Sismographe/.test(o.lbl)).v });
  egal(types(S, 0), ["A", "C", "S"]);
  egal(S.frontiere[1].c.t, "BR-06");
  egal(S.joueurs[0].brevets.length, 0);
});

test("coût : exemple du livret (Grande Bibliothèque, réductions inutiles, Primauté adverse +1S → 5S 1A 1V)", () => {
  const S = partie(); plan(S, 3, ["ED-23"]);
  S.joueurs[0].edifices = ["ED-05", "ED-06"];
  S.primaute.S = 1;
  const c = A.cout(S, 0, 3, 0, null);
  egal(c.req, { A: 1, S: 5, C: 0, V: 1, P: 0 }); egal(c.X, 0);
});

test("coût : réductions cumulables, plancher à 0, puis augmentations", () => {
  const S = partie(); plan(S, 1, ["ED-09"]); // 2P 1C
  S.joueurs[0].edifices = ["ED-05"]; // −1C
  S.primaute.P = 2; // +1P
  egal(A.cout(S, 0, 1, 0, null).req, { A: 0, S: 0, C: 0, V: 0, P: 3 });
});

test("paiement : Vapeur remplace un Domaine ; les cartes en trop sont refusées", () => {
  const S = partie(); plan(S, 1, ["ED-09"]); main(S, 0, ["P", "X", "C", "A"]);
  vrai(A.apply(S, 0, { type: "batir", n: 1, i: 0, ids: ids(S, 0, "P", "X", "C", "A") }).error, "carte en trop");
  jouer(S, 0, { type: "batir", n: 1, i: 0, ids: ids(S, 0, "P", "X", "C") });
  egal(S.joueurs[0].edifices, ["ED-09"]);
});

test("Bâtir : Rayonnement = valeur imprimée, pas de jeton ; Primauté prise ; remplacement du même niveau", () => {
  const S = partie(); plan(S, 1, ["ED-05", "ED-06"]); S.paquets[1] = ["ED-01"];
  main(S, 0, ["C", "C", "S"]);
  jouer(S, 0, { type: "batir", n: 1, i: 0, ids: ids(S, 0, "C", "C", "S") });
  egal(A.rayonnement(S, 0), 4); egal(S.joueurs[0].jetons, 0);
  egal(S.primaute.C, 0);
  egal(S.plan[1].map(x => x.e), ["ED-01", "ED-06"]);
});

test("Primauté : 1er Édifice adverse ne la prend pas (bonus +1 au détenteur), le 2e la prend (V6)", () => {
  const S = partie(); S.primaute.C = 1; S.joueurs[1].edifices = ["ED-05"];
  plan(S, 1, ["ED-06"]); S.paquets[1] = [];
  main(S, 0, ["C", "C", "C", "P", "A"]); // 2C 1P 1A + taxe 1C
  jouer(S, 0, { type: "batir", n: 1, i: 0, ids: ids(S, 0, "C", "C", "C", "P", "A") });
  egal(S.primaute.C, 1); egal(S.joueurs[1].jetons, 1);
  // deuxième Édifice de Commerce : prise
  S.tour.action = false; S.phase = "avant";
  plan(S, 2, ["ED-15"]); main(S, 0, ["C", "C", "C", "C", "A"]); // 3C 1P 1A + 1C, −1P (Gare Centrale bâtie)
  jouer(S, 0, { type: "batir", n: 2, i: 0, ids: ids(S, 0, "C", "C", "C", "C", "A") });
  egal(S.joueurs[1].jetons, 2, "bonus avant le transfert");
  egal(S.primaute.C, 0);
});

test("Délibérer : pioche 1, défausse 1, retire la position 1 ; la Frontière n'est pas reconstituée avant la fin du tour", () => {
  const S = partie(); main(S, 0, ["A"]); S.pioche.push(carte("S"));
  front(S, ["V", "P", "C", "A", "S"]);
  jouer(S, 0, { type: "deliberer" });
  egal(S.attente.type, "cartes");
  jouer(S, 0, { type: "cartes", ids: ids(S, 0, "A") });
  egal(types(S, 0), ["S"]);
  egal(S.frontiere.map(s => s && s.c.t), ["P", "C", "A", "S", null]);
  egal(S.frontiere[1].vis, false, "la carte qui glisse en position 2 reste cachée jusqu'à la reconstitution");
  finirTour(S);
  egal(S.frontiere.filter(Boolean).length, 5);
  egal(S.frontiere.map(s => s.vis), [true, true, false, false, false]);
});

test("Délibérer : une Calamité piochée se résout, tient lieu de carte piochée, puis étapes 2 et 3 (D1, V3)", () => {
  const S = partie(); main(S, 0, ["A", "S"]); S.pioche.push(carte("CL-08")); // Épidémie
  front(S, ["V", "P", "C", "A", "S"]);
  const avantDef = S.defausse.length;
  jouer(S, 0, { type: "deliberer" });
  // Épidémie : chaque Gouverneur défausse 1 carte (J1 d'abord)
  let g = 0;
  while (S.attente && g++ < 20) jouer(S, S.attente.j, { type: "cartes", ids: S.attente.ok.slice(0, S.attente.n) });
  egal(types(S, 0), []);
  egal(S.frontiere[0].c.t, "P");
  vrai(S.defausse.some(c => c.t === "CL-08"));
  vrai(S.defausse.length > avantDef);
});

test("limite de main : 7, vérifiée au début du tour seulement ; Cité-Jardin 8 ; Sabotage 5 prime", () => {
  const S = partie(2);
  egal(A.limiteMain(S, 0), 7);
  S.joueurs[0].edifices = ["ED-20"]; egal(A.limiteMain(S, 0), 8);
  S.joueurs[0].sabotage = true; egal(A.limiteMain(S, 0), 5);
  S.joueurs[0].sabotage = false;
  // tour de J2 avec 9 cartes : défausse de 2
  main(S, 1, ["A", "A", "A", "S", "S", "S", "C", "C", "C"]);
  S.tour.action = true; finirTour(S);
  egal(S.attente.type, "cartes"); egal(S.attente.n, 2); egal(S.attente.j, 1);
});

test("Sabotage : la limite de 5 s'applique à la vérification du prochain tour, puis prend fin (V8)", () => {
  const S = partie(2); S.joueurs[0].sabotage = true;
  main(S, 0, ["A", "A", "A", "S", "S", "S"]);
  S.tour.action = true; finirTour(S); // J2
  main(S, 1, []); S.tour.action = true; finirTour(S); // retour à J1
  egal(S.attente.n, 1, "6 cartes, limite 5");
  jouer(S, 0, { type: "cartes", ids: S.attente.ok.slice(0, 1) });
  egal(S.joueurs[0].sabotage, false);
});

test("Panne Générale : réductions et limites désactivées pour tous jusqu'au prochain tour de la victime ; Primautés intactes", () => {
  const S = partie(2); plan(S, 1, ["ED-09"]);
  S.joueurs[0].edifices = ["ED-05"]; S.panne = 1;
  egal(A.cout(S, 0, 1, 0, null).req.C, 1, "réduction désactivée");
  S.tour.action = true; finirTour(S); // J2 commence : la Panne prend fin après sa vérification de main
  egal(S.panne, null);
});

test("Fondations : 1 ou 2 cartes Domaine du coût, pas de Vapeur ; on paie la différence", () => {
  const S = partie(2); plan(S, 3, ["ED-21"]); // 4A 1C 1P
  main(S, 0, ["A", "A", "X"]);
  vrai(A.apply(S, 0, { type: "fondations", n: 3, i: 0, ids: ids(S, 0, "X") }).error, "Vapeur refusée");
  jouer(S, 0, { type: "fondations", n: 3, i: 0, ids: ids(S, 0, "A", "A") });
  egal(S.plan[3][0].fond.cartes.length, 2);
  egal(A.cout(S, 0, 3, 0, null).req, { A: 2, S: 0, C: 1, V: 0, P: 1 });
});

test("Vol de fondations : coût complet + 1 carte au choix ; les fondations sont perdues", () => {
  const S = partie(2); plan(S, 1, ["ED-05"]); S.paquets[1] = [];
  S.plan[1][0].fond = { j: 1, cartes: [carte("C")] };
  main(S, 0, ["C", "C", "S", "A"]);
  const c = A.cout(S, 0, 1, 0, null);
  egal(c.req, { A: 0, S: 1, C: 2, V: 0, P: 0 }); egal(c.X, 1);
  jouer(S, 0, { type: "batir", n: 1, i: 0, ids: ids(S, 0, "C", "C", "S", "A") });
  vrai(S.defausse.some(x => x.t === "C"));
  egal(S.joueurs[0].edifices, ["ED-05"]);
});

test("Crue du Grand Fleuve : +1 carte Domaine au choix sur le prochain Édifice, puis défaussée", () => {
  const S = partie(2); plan(S, 1, ["ED-05"]);
  S.joueurs[0].crue = carte("CL-01");
  main(S, 0, ["C", "C", "S", "X"]);
  egal(A.cout(S, 0, 1, 0, null).X, 1);
  jouer(S, 0, { type: "batir", n: 1, i: 0, ids: ids(S, 0, "C", "C", "S", "X") });
  egal(S.joueurs[0].crue, null);
  vrai(S.defausse.some(x => x.t === "CL-01"));
});

test("La Bourse : une carte Commerce compte double ; Chaudière : tout un Domaine compte double", () => {
  const S = partie(2); plan(S, 1, ["ED-05"]); // 2C 1S
  S.joueurs[0].edifices = ["ED-16"];
  main(S, 0, ["C", "S"]);
  jouer(S, 0, { type: "batir", n: 1, i: 0, ids: ids(S, 0, "C", "S") });
  const T = partie(2); plan(T, 3, ["ED-21"]); // 4A 1C 1P
  main(T, 0, ["A", "A", "C", "P", "BR-01"]);
  vrai(A.apply(T, 0, { type: "batir", n: 3, i: 0, ids: ids(T, 0, "A", "A", "C", "P") }).error, "sans Chaudière : insuffisant");
  jouer(T, 0, { type: "batir", n: 3, i: 0, ids: ids(T, 0, "A", "A", "C", "P"), chaudiere: ids(T, 0, "BR-01")[0] });
  egal(T.joueurs[0].brevets.map(c => c.t), ["BR-01"]);
});

test("Réquisition : la cible choisit ; Parlement 2 cartes ; Grande Caserne +1 ; Palais de Justice exige 1 carte Domaine de plus", () => {
  const S = partie(3); S.phase = "avant";
  S.joueurs[0].edifices = ["ED-27"]; S.joueurs[2].edifices = ["ED-11"];
  main(S, 0, ["BR-11", "A"]); main(S, 1, ["S", "C", "P"]); main(S, 2, []);
  S.joueurs[1].edifices = ["ED-08"]; // Palais : il faut 2 cartes Domaine → J2 n'est pas ciblable, J3 a la main vide
  egal(A.ciblesPossibles(S, 0, "dom"), [2]);
  main(S, 0, ["BR-11", "A", "V"]);
  egal(A.ciblesPossibles(S, 0, "dom"), [1, 2]);
  jouer(S, 0, { type: "brevet", id: ids(S, 0, "BR-11")[0] });
  jouer(S, 0, { type: "choisir", v: 1 });
  jouer(S, 0, { type: "cartes", ids: ids(S, 0, "A") });
  jouer(S, 0, { type: "cartes", ids: ids(S, 0, "V") });
  egal(S.attente.j, 1); egal(S.attente.n, 2);
  jouer(S, 1, { type: "cartes", ids: ids(S, 1, "S", "C") });
  egal(types(S, 0), ["C", "S"]); egal(S.joueurs[2].jetons, 1);
});

test("Brevets : un seul par fenêtre ; Télescope seulement au début du tour ; Surpresseur juste après", () => {
  const S = partie(2); main(S, 0, ["BR-12", "BR-05", "BR-03", "BR-10", "BR-04"]);
  front(S, ["A", "S", "C", "P", "V"]);
  jouer(S, 0, { type: "brevet", id: ids(S, 0, "BR-12")[0] }); // fenêtre de début
  vrai(A.apply(S, 0, { type: "brevet", id: ids(S, 0, "BR-05")[0] }).error, "Télescope hors début de tour");
  jouer(S, 0, { type: "brevet", id: ids(S, 0, "BR-03")[0] }); // fenêtre avant l'action
  vrai(S.attente, "choix entre A et S");
  jouer(S, 0, { type: "choisir", v: 0 });
  jouer(S, 0, { type: "brevet", id: ids(S, 0, "BR-10")[0] }); // Surpresseur : 2e carte visible
  egal(types(S, 0).filter(t => A.estDom(t)), ["A", "S"]);
  vrai(A.apply(S, 0, { type: "brevet", id: ids(S, 0, "BR-04")[0] }).error, "fenêtre avant l'action déjà prise");
  egal(S.joueurs[0].brevets.length, 3);
});

test("Planisphère : la Frontière n'est pas reconstituée à la fin du tour (V9)", () => {
  const S = partie(2); main(S, 0, ["BR-03"]);
  front(S, ["A", "S", "C", "P", "V"]);
  jouer(S, 0, { type: "brevet", id: ids(S, 0, "BR-03")[0] });
  jouer(S, 0, { type: "choisir", v: 1 });
  jouer(S, 0, { type: "deliberer" });
  if (S.attente) jouer(S, 0, { type: "cartes", ids: S.attente.ok.slice(0, 1) });
  finirTour(S);
  egal(S.frontiere.filter(Boolean).length, 3);
  egal(A.objectifMax(S), 3);
});

test("Observatoire : une Calamité piochée peut être placée sous la pioche, puis on pioche de nouveau", () => {
  const S = partie(2); S.joueurs[0].edifices = ["ED-04"]; plan(S, 1, ["ED-09"]); main(S, 0, ["P", "P", "C"]);
  S.pioche.push(carte("A"), carte("CL-03"), carte("S")); // ordre de pioche : S, CL-03, A
  jouer(S, 0, { type: "batir", n: 1, i: 0, ids: ids(S, 0, "P", "P", "C") }); // Quartier d'Accueil : piochez 2
  egal(S.attente.type, "choix");
  jouer(S, 0, { type: "choisir", v: "observatoire" });
  egal(types(S, 0), ["A", "S"]);
  egal(S.pioche[0].t, "CL-03");
});

test("Calamité piochée pendant une autre Calamité : elle attend la fin de la première (V4)", () => {
  const S = partie(2); main(S, 0, []); main(S, 1, []);
  S.pioche.push(carte("CL-03"), carte("A")); // Ruée : J1 pioche A, J2 pioche Pluie de Météorites
  front(S, ["CL-07", "S", "C", "P", "V"]);
  jouer(S, 0, { type: "etendre", obj: 1 });
  // Ruée : J1 a 1 carte (A) → défausse tout ; puis la Pluie de J2 se résout
  egal(types(S, 0), []);
  const j = S.journal.map(e => e.txt);
  vrai(j.findIndex(t => /J1 défausse toute sa main/.test(t)) < j.findIndex(t => /J2 subit La Pluie/.test(t)));
});

test("Marché Noir : chaque joueur passe une carte face cachée à son voisin de gauche", () => {
  const S = partie(3); main(S, 0, ["A", "A", "A", "A"]); main(S, 1, ["S"]); main(S, 2, ["C"]);
  front(S, ["CL-09", "S", "C", "P", "V"]);
  jouer(S, 0, { type: "etendre", obj: 1 });
  jouer(S, 0, { type: "cartes", ids: ids(S, 0, "A") });
  jouer(S, 1, { type: "cartes", ids: ids(S, 1, "S") });
  jouer(S, 2, { type: "cartes", ids: ids(S, 2, "C") });
  egal(types(S, 1), ["A"]); egal(types(S, 2), ["S"]);
  // J1 reçoit C : main A A A C → défausse 3
  egal(S.attente.n, 3);
});

test("pioche vide : la défausse est mélangée pour former une nouvelle pioche (V2)", () => {
  const S = partie(2); main(S, 0, []);
  S.pioche = []; S.defausse = [carte("A"), carte("S")];
  front(S, ["V", "P", "C", "A", "S"]);
  jouer(S, 0, { type: "deliberer" });
  egal(S.pioche.length + S.joueurs[0].main.length + S.defausse.length, 3);
});

test("fin de partie : seuil de 35 à la fin de son tour ; on termine le tour de table ; décompte (exemple du livret)", () => {
  const S = partie(3);
  S.joueurs[1].edifices = ["ED-10", "ED-11", "ED-21"]; S.joueurs[1].jetons = 2;
  S.tour.action = true; finirTour(S); // J2 joue
  S.tour.action = true; finirTour(S); // J2 termine à 35 : fin déclenchée
  egal(S.finDeclenchee, 1);
  egal(S.etape, "jeu");
  main(S, 1, ["A", "S", "C", "X"]);
  S.joueurs[1].brevets = [carte("BR-12"), carte("BR-04")];
  S.tour.action = true; finirTour(S); // J3 joue le dernier tour de table
  egal(S.etape, "fin");
  egal(S.scores[1].total, 43);
  egal(S.gagnants, [1]);
});

test("égalité : l'Édifice de plus grande valeur imprimée départage", () => {
  const S = partie(2);
  S.joueurs[0].edifices = ["ED-22"]; S.joueurs[0].jetons = 0; // 18
  S.joueurs[1].edifices = ["ED-21"]; S.joueurs[1].jetons = 1; // 17 + 1
  main(S, 0, []); main(S, 1, []); // Citadelle : 0 type en main
  S.finDeclenchee = 0; S.tour.action = true; S.actif = 1; S.tour.j = 1; finirTour(S);
  egal(S.etape, "fin"); egal(S.gagnants, [0]);
});

console.log(`${ok} tests de règles réussis${ko ? `, ${ko} en échec` : ""}.`);
if (ko) process.exit(1);
