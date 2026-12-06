// Une partie entre IA, jusqu'au bout (pas de simulation en série). node tests/ia.test.js
"use strict";
const A = require("../src/engine.js"), IA = require("../src/ia.js");
const n = Number(process.argv[2]) || 4, graine = Number(process.argv[3]) || 2026;
const S = A.nouvellePartie({ joueurs: Array.from({ length: n }, (_, i) => ({ nom: "IA" + (i + 1), ia: true })), graine });
let k = 0;
while (S.etape !== "fin" && k < 20000) {
  const j = S.attente ? S.attente.j : S.actif;
  const a = IA.decider(S, j);
  const r = A.apply(S, j, a);
  if (r.error) { console.error("✗ action refusée", r.error, JSON.stringify(a), S.attente && S.attente.titre, S.phase); process.exit(1); }
  k++;
}
if (S.etape !== "fin") { console.error("✗ la partie ne se termine pas (tour " + S.tourNo + ")"); process.exit(1); }
// conservation des 77 cartes de la pioche principale
const total = S.pioche.length + S.defausse.length + S.frontiere.filter(Boolean).length
  + S.joueurs.reduce((s, p) => s + p.main.length + p.brevets.length + (p.crue ? 1 : 0), 0)
  + [1, 2, 3].reduce((s, niv) => s + S.plan[niv].reduce((t, x) => t + (x.fond ? x.fond.cartes.length : 0), 0), 0);
if (total !== 77) { console.error("✗ cartes perdues ou créées : " + total + " au lieu de 77"); process.exit(1); }
const brevets = S.journal.filter(e => /joue le Brevet/.test(e.txt)).length;
const cal = S.journal.filter(e => / subit /.test(e.txt)).length;
console.log(`partie entre ${n} IA : ${S.gagnants.map(g => S.joueurs[g].nom).join(", ")} gagne en ${S.tourNo} tours (${k} actions, ${brevets} Brevets joués, ${cal} Calamités subies) ; scores : ${S.scores.map(s => s.total).join(", ")}`);
