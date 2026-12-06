// Iron Bloom : IA gloutonne et honnête (elle ne lit ni les cartes cachées, ni les mains adverses, ni la défausse).
// Chaque tour : quelques Brevets et pouvoirs simples, puis Bâtir l'Édifice payable de plus grande valeur,
// sinon Étendre jusqu'à l'objectif de meilleure espérance (risque de Calamité estimé sur les informations publiques), sinon Délibérer.
"use strict";
(function (racine) {
  const A = typeof module !== "undefined" && module.exports ? require("./engine.js") : racine.IB;

  const PROFILS = {
    equilibre: { nom: "Équilibrée", audace: 1 },
    prudent: { nom: "Prudente", audace: 0.7 },
    audacieux: { nom: "Audacieuse", audace: 1.4 },
  };
  const PROFILS_DEFAUT = ["equilibre", "prudent", "audacieux", "equilibre", "prudent", "audacieux"];
  // valeur d'un Brevet gardé en main (repère pour l'IA, pas une règle)
  const VAL_BREVET = { "BR-01": 2, "BR-02": 4, "BR-03": 2, "BR-04": 2.5, "BR-05": 0.5, "BR-06": 4, "BR-07": 1.5, "BR-08": 4, "BR-09": 2, "BR-10": 1.5, "BR-11": 2.5, "BR-12": 3 };
  const profil = (S, j) => PROFILS[S.joueurs[j].profil] || PROFILS[PROFILS_DEFAUT[j % 6]];

  // Édifice visé : meilleur rapport Rayonnement / cartes manquantes
  function cible(S, j) {
    const main = S.joueurs[j].main;
    let best = null;
    for (const n of [1, 2, 3]) S.plan[n].forEach((s, i) => {
      const c = A.cout(S, j, n, i, null);
      const cnt = {}; main.forEach(x => { cnt[x.t] = (cnt[x.t] || 0) + 1; });
      let manque = c.X;
      A.DOMAINES.forEach(d => { manque += Math.max(0, c.req[d] - (cnt[d] || 0)); });
      manque = Math.max(0, manque - (cnt.X || 0));
      const v = A.EDIFICES[s.e].r / (1 + manque * 1.6);
      if (!best || v > best.v) best = { n, i, e: s.e, req: c.req, v };
    });
    return best;
  }
  function valeurs(S, j) {
    const t = cible(S, j), p = S.joueurs[j];
    const besoin = t ? Object.assign({}, t.req) : {};
    const out = new Map();
    // les cartes utiles à l'Édifice visé valent plus ; la première carte d'un Domaine compte plus que les doublons
    const tri = p.main.slice().sort((a, b) => a.id - b.id);
    const vu = {};
    for (const c of tri) {
      let v;
      if (c.t === "X") v = 3.2;
      else if (A.estBre(c.t)) v = VAL_BREVET[c.t] || 2;
      else {
        vu[c.t] = (vu[c.t] || 0) + 1;
        v = 1 + (besoin[c.t] >= vu[c.t] ? 2 : 0) + (vu[c.t] === 1 ? 0.3 : 0);
      }
      out.set(c.id, v);
    }
    return out;
  }
  function moinsUtiles(S, j, ok, n) {
    const v = valeurs(S, j);
    return ok.slice().sort((a, b) => (v.get(a) || 0) - (v.get(b) || 0) || a - b).slice(0, n);
  }
  // espérance de cartes gagnées pour chaque objectif d'Étendre
  function meilleurEtendre(S, j) {
    const max = A.objectifMax(S);
    if (!max) return null;
    const p = S.joueurs[j], q = A.risqueCalamite(S, j);
    const parade = p.main.some(c => ["BR-02", "BR-08", "BR-06"].includes(c.t) && S.actif === j);
    let best = null;
    for (let obj = 1; obj <= max; obj++) {
      let ev = 0, survie = 1, gagnees = 0;
      for (let pos = 1; pos <= obj; pos++) {
        const s = S.frontiere[pos - 1];
        if (!s) continue;
        const perte = parade ? 0.6 : Math.min(3.5, p.main.length + gagnees) + 0.5;
        if (A.voitCarte(S, j, s)) {
          if (A.estCal(s.c.t)) { ev -= survie * perte; survie = parade ? survie : 0; break; }
          ev += survie; gagnees++;
        } else {
          ev += survie * (1 - q) - survie * q * perte;
          if (!parade) survie *= 1 - q;
          gagnees++;
        }
      }
      ev *= 1;
      if (!best || ev > best.ev) best = { obj, ev };
    }
    return best;
  }
  function action(o) { return o; }

  // ------------------------------------------------------------------ réponses aux décisions
  function repondre(S, j) {
    const W = S.attente, t = W.suite;
    if (W.type === "cartes") {
      if (W.identiques) {
        const v = valeurs(S, j), m = S.joueurs[j].main;
        const paires = A.DOMAINES.map(d => m.filter(x => x.t === d && W.ok.includes(x.id))).filter(g => g.length >= 2);
        paires.sort((a, b) => (v.get(a[0].id) + v.get(a[1].id)) - (v.get(b[0].id) + v.get(b[1].id)));
        return { type: "cartes", ids: [paires[0][0].id, paires[0][1].id] };
      }
      return { type: "cartes", ids: moinsUtiles(S, j, W.ok, W.n) };
    }
    const o = W.options;
    const pick = v => ({ type: "choisir", v });
    if (t.k === "calamite") {
      const obs = o.find(x => x.v === "observatoire");
      if (obs) return pick("observatoire");
      const br = o.filter(x => x.v !== "subir");
      const lourde = S.joueurs[j].main.length >= 3 || t.ctx.etendre || ["CL-01", "CL-02"].includes(t.c.t);
      if (br.length && lourde) return pick(br[0].v);
      return pick("subir");
    }
    if (t.k === "ciblage" || t.k === "pillards") {
      // le Gouverneur qui a le plus de cartes, puis le plus de Rayonnement
      const best = o.slice().sort((a, b) => S.joueurs[b.v].main.length - S.joueurs[a.v].main.length || A.rayonnement(S, b.v) - A.rayonnement(S, a.v))[0];
      return pick(best.v);
    }
    if (t.k === "etendreReussi" || t.k === "planisphere") {
      const tg = cible(S, j);
      const best = o.slice().sort((a, b) => ((tg && tg.req[S.frontiere[b.v].c.t]) || 0) - ((tg && tg.req[S.frontiere[a.v].c.t]) || 0))[0];
      return pick(best.v);
    }
    if (t.k === "echange") {
      const tg = cible(S, j);
      const best = o.slice().sort((a, b) => ((tg && tg.req[b.v]) || 0) - ((tg && tg.req[a.v]) || 0))[0];
      return pick(best.v);
    }
    if (t.k === "retro") {
      const best = o.slice().sort((a, b) => (VAL_BREVET[S.joueurs.flatMap(p => p.brevets).find(x => x.id === b.v).t] || 0) - (VAL_BREVET[S.joueurs.flatMap(p => p.brevets).find(x => x.id === a.v).t] || 0))[0];
      return pick(best.v);
    }
    if (t.k === "urbanisme") {
      const cal = o.find(x => { const s = S.frontiere[x.v]; return s && s.vis && A.estCal(s.c.t); });
      return pick((cal || o[o.length - 1]).v);
    }
    return pick(o[0].v);
  }

  // ------------------------------------------------------------------ tour de jeu
  function batirMeilleur(S, j) {
    let best = null;
    for (const n of [1, 2, 3]) S.plan[n].forEach((s, i) => {
      const ids = A.paiementAuto(S, j, n, i);
      if (!ids) return;
      const E = A.EDIFICES[s.e];
      const prim = S.primaute[E.d] === null ? 1.5 : 0;
      const v = E.r + prim - ids.length * 0.3;
      if (!best || v > best.v) best = { n, i, ids, v };
    });
    return best;
  }
  function decider(S, j) {
    if (S.attente) return repondre(S, j);
    const p = S.joueurs[j];
    const libre = A.fenetreLibre(S) && !S.attente;
    // Surpresseur juste après un Brevet doublable
    const sur = p.main.find(c => c.t === "BR-10");
    if (sur && A.brevetJouable(S, j, sur).ok) return { type: "brevet", id: sur.id };
    if (libre && ["debut", "avant", "apres"].includes(S.phase)) {
      const jouer = t => { const c = p.main.find(x => x.t === t); return c && A.brevetJouable(S, j, c).ok ? { type: "brevet", id: c.id } : null; };
      const essais = [];
      essais.push(jouer("BR-12"));
      if (p.brevets.length + 1 >= 2 && p.main.length <= A.limiteMain(S, j) - 2) essais.push(jouer("BR-04"));
      if (S.joueurs.some((q, k) => k !== j && q.brevets.length)) essais.push(jouer("BR-09"));
      if (A.ciblesPossibles(S, j, "dom").length && p.main.filter(x => A.estDom(x.t)).length >= 3) essais.push(jouer("BR-11"));
      if (!S.tour.action && [0, 1].some(i => S.frontiere[i] && S.frontiere[i].vis && A.estDom(S.frontiere[i].c.t))) essais.push(jouer("BR-03"));
      const a = essais.find(Boolean);
      if (a) return a;
    }
    // pouvoirs « Une fois par tour » simples
    if (["debut", "avant", "apres"].includes(S.phase)) {
      if (A.pouvoirUtilisable(S, j, "ED-17").ok && p.main.filter(x => x.t === "P" || x.t === "C").length >= 2) return { type: "pouvoir", e: "ED-17" };
      if (A.pouvoirUtilisable(S, j, "ED-13").ok && p.main.length >= 5) return { type: "pouvoir", e: "ED-13" };
      if (!S.tour.action && A.pouvoirUtilisable(S, j, "ED-28").ok && [0, 1].some(i => S.frontiere[i] && A.estCal(S.frontiere[i].c.t))) return { type: "pouvoir", e: "ED-28" };
      if (!S.tour.action && A.pouvoirUtilisable(S, j, "ED-03").ok) return { type: "pouvoir", e: "ED-03" };
    }
    if (A.peutAgir(S)) {
      const b = batirMeilleur(S, j);
      if (b) return { type: "batir", n: b.n, i: b.i, ids: b.ids };
      const e = meilleurEtendre(S, j);
      if (e && e.ev * profil(S, j).audace >= 0.8) return { type: "etendre", obj: e.obj };
      return { type: "deliberer" };
    }
    if (A.peutRuche(S)) {
      // l'action supplémentaire se fait sur la Frontière glissée (docs/decisions.md)
      const V = JSON.parse(JSON.stringify(S)); A.compacter(V);
      const e = meilleurEtendre(V, j);
      if (e && e.ev >= 0.8) return { type: "etendre", obj: e.obj };
      return { type: "deliberer" };
    }
    return action({ type: "fin" });
  }

  const IA = { decider, PROFILS, PROFILS_DEFAUT, cible, meilleurEtendre };
  if (typeof module !== "undefined" && module.exports) module.exports = IA;
  else racine.IBIA = IA;
})(typeof globalThis !== "undefined" ? globalThis : this);
