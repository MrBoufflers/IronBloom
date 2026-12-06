// Iron Bloom : interface locale (un seul écran, 2 à 6 Gouverneurs humains ou IA).
// Dépend de IB (src/engine.js), IBIA (src/ia.js), VERSIONS et LIVRET (fournis par tools/build.py).
"use strict";
(() => {
  const A = IB, IA = IBIA;
  const CLE = "iron-bloom-partie", CLE_CFG = "iron-bloom-config", CLE_VIT = "iron-bloom-vitesse";
  const COUL = ["#4f7fd9", "#d9532f", "#e2a72e", "#38a86f", "#a06ad6", "#c9c0ad"];
  const NOMS_COUL = ["Cobalt", "Vermillon", "Ambre", "Émeraude", "Améthyste", "Ivoire"];
  const nomAuto = n => /^(IA|Gouverneur) (Cobalt|Vermillon|Ambre|Émeraude|Améthyste|Ivoire)$/.test(n) || /^Joueur \d$/.test(n);
  function normaliserNoms(c) { c.joueurs.forEach((p, j) => { if (!p.nom || nomAuto(p.nom)) p.nom = (p.ia ? "IA " : "Gouverneur ") + NOMS_COUL[j]; }); return c; }
  const VITESSES = { normale: 700, rapide: 220 };
  const ROMAIN = { 1: "I", 2: "II", 3: "III" };
  const PHASES = { debut: "début de tour", avant: "avant l'action", action: "action", apres: "après l'action" };

  let S = null;
  const UI = { ecran: "accueil", modal: null, mode: null, slot: null, multi: [], sel: null, pretPour: null, iaPrevue: false, vitesse: lireLS(CLE_VIT) || "normale", info: null, chaud: false, surp: false, cfg: null };

  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  function lireLS(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function ecrireLS(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* stockage indisponible */ } }
  function sauver() { if (S) ecrireLS(CLE, JSON.stringify(S)); }
  function charger() { try { const s = JSON.parse(lireLS(CLE)); return s && s.v === A.VERSION ? s : null; } catch (e) { return null; } }

  const J = j => S.joueurs[j];
  const humain = j => j !== null && j !== undefined && J(j) && !J(j).ia;
  const nbHumains = () => S.joueurs.filter(p => !p.ia).length;
  const qui = () => (S.attente ? S.attente.j : S.actif);
  const tag = j => `<span class="tagj" style="--cj:${COUL[j]}"><i></i>${esc(J(j).nom)}${J(j).ia ? '<em class="ia">IA</em>' : ""}</span>`;
  // main affichée : celle du joueur humain qui doit décider ; sinon, s'il n'y a qu'un humain, la sienne (lecture seule)
  function mainVisible() {
    if (!S) return null;
    const q = qui();
    if (S.etape === "fin") return nbHumains() === 1 ? S.joueurs.findIndex(p => !p.ia) : null;
    if (humain(q)) return nbHumains() > 1 && UI.pretPour !== q ? null : q;
    if (nbHumains() === 1) return S.joueurs.findIndex(p => !p.ia);
    return null;
  }
  const doitPasser = () => S && S.etape === "jeu" && humain(qui()) && nbHumains() > 1 && UI.pretPour !== qui();
  const aMoi = () => { const v = mainVisible(); return v !== null && v === qui() && humain(v); };

  // ------------------------------------------------------------------ cartes
  const symCarte = t => (A.estDom(t) || t === "X" ? A.DOM[t].sym : A.estCal(t) ? "☄" : "⚙");
  const classeCarte = t => (A.estDom(t) ? "dom d-" + t : t === "X" ? "dom d-X" : A.estCal(t) ? "cal" : "bre");
  function carteHTML(c, o = {}) {
    const t = c.t;
    const attr = o.a ? `data-a="${o.a}" data-v="${o.v !== undefined ? o.v : c.id}"` : "";
    return `<div class="carte ${classeCarte(t)} ${o.cls || ""}" ${attr} data-info="c:${t}" title="${esc(A.nomCarte(t))}">
      <span class="sym">${symCarte(t)}</span><span class="nom">${esc(A.nomCarte(t))}</span>${o.badge ? `<span class="badge">${o.badge}</span>` : ""}</div>`;
  }
  const dos = (o = {}) => `<div class="carte dos ${o.cls || ""}" ${o.a ? `data-a="${o.a}" data-v="${o.v}"` : ""}><span class="sym">✿</span><span class="nom">Terre inexplorée</span></div>`;
  function coutHTML(cout) { return cout.split(" ").map(x => `<span class="pip d-${x.slice(-1)}" title="${A.DOM[x.slice(-1)].nom}">${x.slice(0, -1)}${A.DOM[x.slice(-1)].sym}</span>`).join(""); }
  function edificeHTML(e, o = {}) {
    const E = A.EDIFICES[e];
    return `<div class="edifice d-${E.d} ${o.cls || ""}" data-info="e:${e}" ${o.a ? `data-a="${o.a}" data-v="${o.v}"` : ""}>
      <div class="ed-haut"><span class="niv">${ROMAIN[E.n]}</span><span class="ed-nom">${esc(E.nom)}</span><span class="ray" title="Rayonnement">${E.r}</span></div>
      <div class="ed-cout">${coutHTML(E.cout)}</div>
      <div class="ed-type">${A.DOM[E.d].sym} ${A.TYPES_POUVOIR[E.type]}</div>${o.extra || ""}</div>`;
  }
  function infoCarte(t) {
    if (A.estDom(t)) return `<h4><span class="pastille d-${t}">${A.DOM[t].sym}</span>${A.DOM[t].nom}</h4><p>Carte Domaine. Sert à payer les Édifices (et à poser des fondations).</p>`;
    if (t === "X") return `<h4><span class="pastille d-X">✦</span>Vapeur</h4><p>Remplace n'importe quelle carte Domaine pour <b>payer un coût</b>. Ne compte pas comme un type de Domaine pour les effets. Ne peut pas être posée en fondations.</p>`;
    if (A.estCal(t)) return `<h4><span class="pastille cal">☄</span>${esc(A.CALAMITES[t].nom)}</h4><p class="muted">Calamité · ${t}</p><p>${esc(A.CALAMITES[t].txt)}</p>`;
    const B = A.BREVETS[t];
    return `<h4><span class="pastille bre">⚙</span>${esc(B.nom)}</h4><p class="muted">Brevet · ${t} · ${esc(B.fen)}</p><p>${esc(B.txt)}</p>`;
  }
  function infoEdifice(e) {
    const E = A.EDIFICES[e];
    let qui = "";
    if (S) { const k = S.joueurs.findIndex(p => p.edifices.includes(e)); if (k >= 0) qui = `<p>Bâti par ${tag(k)}</p>`; }
    return `<h4><span class="pastille d-${E.d}">${A.DOM[E.d].sym}</span>${esc(E.nom)}</h4>
      <p class="muted">${e} · ${A.DOM[E.d].nom} · niveau ${ROMAIN[E.n]} · ${E.r} Rayonnement</p>
      <p>Coût : ${coutHTML(E.cout)}</p><p><b>${A.TYPES_POUVOIR[E.type]}</b> : ${esc(E.txt)}</p>${qui}`;
  }
  function contenuInfo(k) {
    if (!k) return `<p class="muted">Survolez une carte ou un Édifice pour lire son effet.</p>`;
    const [type, v] = [k.slice(0, 1), k.slice(2)];
    return type === "e" ? infoEdifice(v) : infoCarte(v);
  }

  // ------------------------------------------------------------------ accueil
  const ORNEMENT = `<svg class="ornement" viewBox="0 0 200 200" aria-hidden="true">
    <g fill="none" stroke="currentColor" stroke-width="3">
      <circle cx="100" cy="100" r="46"/><circle cx="100" cy="100" r="18"/>
      ${Array.from({ length: 12 }, (_, i) => `<rect x="94" y="40" width="12" height="16" rx="2" transform="rotate(${i * 30} 100 100)"/>`).join("")}
      ${Array.from({ length: 6 }, (_, i) => `<path d="M100 100 C 118 70, 150 62, 168 76 C 150 84, 128 92, 100 100 Z" transform="rotate(${i * 60} 100 100)" opacity=".75"/>`).join("")}
    </g></svg>`;
  function pageAccueil() {
    const enCours = S && S.etape !== "fin";
    const btn = (a, v, t, prim) => `<button class="btn-noble ${prim ? "prim" : ""}" data-a="${a}" ${v ? `data-v="${v}"` : ""}>${t}</button>`;
    return `<div class="accueil">${ORNEMENT}
      <h1 class="titre-accueil">Iron Bloom</h1>
      <p class="sous-titre">Étendez · Bâtissez · Rayonnez</p>
      <p class="pitch">Un continent neuf, six cités rivales. Gouverneur, poussez votre Frontière, bâtissez des Édifices et faites de votre cité la plus rayonnante du continent.</p>
      <nav class="menu-accueil">
        <div class="ligne-menu">${enCours ? btn("reprendre", "", "Reprendre la partie", true) : ""}${btn("modal", "nouvelle", "Nouvelle partie", !enCours)}</div>
        <div class="ligne-menu secondaire">${btn("modal", "regles", "Règles")}${btn("modal", "cartes", "Les 107 cartes")}${btn("modal", "versions", "Nouveautés")}</div>
      </nav>
      <p class="version-accueil">Prototype v${A.VERSION} · titre provisoire</p></div>`;
  }

  // ------------------------------------------------------------------ écran de jeu
  function squelette() {
    $("#app").innerHTML = `<div class="ecran-jeu">
      <header class="barre-haut" id="haut"></header>
      <aside class="col-g" id="gauche"></aside>
      <main class="col-c" id="centre"></main>
      <aside class="col-d" id="droite"></aside>
      <footer class="barre-bas" id="bas"></footer>
    </div><div id="modale"></div><div id="toast"></div>`;
  }
  function rendreHaut() {
    const fin = S.finDeclenchee !== null ? `<span class="alerte">Dernier tour de table (déclenché par ${esc(J(S.finDeclenchee).nom)})</span>` : `<span class="muted">Fin de partie à ${A.SEUIL} Rayonnement</span>`;
    $("#haut").innerHTML = `<div class="logo">IRON BLOOM <small>v${A.VERSION}</small></div>
      <div class="haut-info"><span>Tour ${S.tourNo}</span>${S.etape === "fin" ? "<span>Partie terminée</span>" : `<span>Au tour de ${tag(S.actif)}</span>${S.attente && S.attente.j !== S.actif ? `<span>· décision de ${tag(S.attente.j)}</span>` : ""}`}${fin}</div>
      <div class="haut-outils"><button data-a="vitesse" title="Vitesse des IA">IA : ${UI.vitesse}</button><button data-a="modal" data-v="regles">Règles</button><button data-a="modal" data-v="cartes">Cartes</button><button data-a="modal" data-v="journal">Journal</button><button data-a="accueil">Accueil</button></div>`;
  }
  function statuts(j) {
    const p = J(j), s = [];
    if (p.crue) s.push(`<span class="statut" data-info="c:CL-01">☄ Crue : +1 carte au prochain Édifice</span>`);
    if (p.sabotage) s.push(`<span class="statut" data-info="c:CL-05">☄ Sabotage : limite 5</span>`);
    if (S.panne === j) s.push(`<span class="statut" data-info="c:CL-02">☄ Panne Générale (jusqu'à son tour)</span>`);
    return s.join("");
  }
  function rendreGauche() {
    const lignes = S.joueurs.map((p, j) => {
      const r = A.rayonnement(S, j), prim = A.DOMAINES.filter(d => S.primaute[d] === j);
      const par = {};
      p.edifices.forEach(e => { const d = A.EDIFICES[e].d; (par[d] = par[d] || []).push(e); });
      return `<div class="gouv ${j === S.actif ? "actif" : ""}" style="--cj:${COUL[j]}">
        <div class="gouv-tete">${tag(j)}<span class="ray-tot" title="Rayonnement (valeur imprimée + jetons)">${r}</span></div>
        <div class="jauge"><i style="width:${Math.min(100, r / A.SEUIL * 100)}%"></i></div>
        <div class="gouv-info"><span title="Cartes en main">🂠 ${p.main.length}</span><span title="Jetons de Rayonnement">✺ ${p.jetons}</span><span title="Brevets déposés : ${esc(p.brevets.map(b => A.nomCarte(b.t)).join(", ") || "aucun")}">⚙ ${p.brevets.length}</span><span title="Limite de main">✋ ${A.limiteMain(S, j)}</span>
          ${prim.map(d => `<span class="jeton-prim d-${d}" title="Primauté ${A.DOM[d].nom}">${A.DOM[d].sym}</span>`).join("")}</div>
        ${statuts(j)}
        <div class="gouv-ed">${A.DOMAINES.filter(d => par[d]).map(d => par[d].map(e => `<span class="mini-ed d-${d}" data-info="e:${e}">${A.DOM[d].sym} ${esc(A.EDIFICES[e].nom)} <b>${A.EDIFICES[e].r}</b></span>`).join("")).join("")}</div>
        ${p.brevets.length ? `<div class="gouv-br">${p.brevets.map(b => `<span class="mini-br" data-info="c:${b.t}">⚙ ${esc(A.nomCarte(b.t))}</span>`).join("")}</div>` : ""}
      </div>`;
    }).join("");
    $("#gauche").innerHTML = `<h3>Gouverneurs</h3>${lignes}`;
  }
  function rendreCentre() {
    const v = mainVisible(), monTour = aMoi() && !S.attente && v === S.actif;
    const rows = [3, 2, 1].map(n => {
      const slots = S.plan[n].map((s, i) => {
        const fond = s.fond ? `<div class="fond" style="--cj:${COUL[s.fond.j]}">Fondations de ${esc(J(s.fond.j).nom)} : ${s.fond.cartes.map(c => `<span class="pip d-${c.t}">${A.DOM[c.t].sym}</span>`).join("")}</div>` : "";
        const choisi = UI.slot && UI.slot.n === n && UI.slot.i === i;
        return edificeHTML(s.e, { a: monTour && A.peutAgir(S) ? "slot" : null, v: n + ":" + i, cls: (choisi ? "choisi " : "") + (monTour && A.peutAgir(S) ? "cliquable" : ""), extra: fond });
      }).join("");
      return `<div class="rangee"><div class="rangee-lbl">Niveau ${ROMAIN[n]}<small>${S.paquets[n].length} en paquet</small></div><div class="rangee-eds">${slots || '<span class="muted">Plus d\'Édifice</span>'}</div></div>`;
    }).join("");
    const etendre = UI.mode === "etendre" && monTour;
    const front = S.frontiere.map((s, i) => {
      const pos = `<span class="pos">${i + 1}</span>`;
      const clic = etendre && i < A.objectifMax(S) ? { a: "etendre", v: i + 1 } : {};
      let h;
      if (!s) h = `<div class="carte vide" ${clic.a ? `data-a="etendre" data-v="${i + 1}"` : ""}><span class="nom">—</span></div>`;
      else if (s.vis) h = carteHTML(s.c, Object.assign({}, clic, { v: clic.v }));
      else if (v !== null && J(v).connues.includes(s.c.id)) h = carteHTML(s.c, Object.assign({ cls: "vue-secrete", badge: "vue" }, clic));
      else h = dos(Object.assign({}, clic));
      return `<div class="slot-front ${etendre && i < A.objectifMax(S) ? "cible" : ""}">${pos}${h}</div>`;
    }).join("");
    const top = S.defausse[S.defausse.length - 1];
    $("#centre").innerHTML = `<section class="plan"><h3>Plan Directeur</h3>${rows}</section>
      <section class="frontiere"><h3>La Frontière ${etendre ? '<span class="aide">Choisissez votre objectif (définitif)</span>' : ""}</h3>
        <div class="ligne-front"><div class="slots">${front}</div>
          <div class="tas"><div class="tas-pile">${dos()}<span>Pioche : ${S.pioche.length}</span></div>
          <div class="tas-pile">${top ? carteHTML(top) : '<div class="carte vide"><span class="nom">—</span></div>'}<span>Défausse : ${S.defausse.length}</span></div></div></div></section>`;
  }
  function rendreDroite() {
    const prim = A.DOMAINES.map(d => `<div class="prim-l"><span class="pastille d-${d}">${A.DOM[d].sym}</span>${A.DOM[d].nom}<span>${S.primaute[d] === null ? '<span class="muted">libre</span>' : tag(S.primaute[d])}</span></div>`).join("");
    const jl = S.journal.slice(-14).map(e => `<p style="--cj:${e.j !== null ? COUL[e.j] : "transparent"}">${esc(e.txt)}</p>`).join("");
    $("#droite").innerHTML = `<h3>Primautés</h3><div class="prims">${prim}</div>
      <h3>Détail</h3><div class="info" id="info">${contenuInfo(UI.info)}</div>
      <h3>Journal</h3><div class="journal court">${jl}</div>`;
    const j = $(".journal.court"); if (j) j.scrollTop = j.scrollHeight;
  }

  // ------------------------------------------------------------------ barre du bas : main et actions
  function selectionnable(c) {
    const W = S.attente;
    if (W && W.type === "cartes") return W.ok.includes(c.id);
    if (UI.mode === "batir") return A.estDom(c.t) || c.t === "X";
    if (UI.mode === "fondations") { const ok = A.fondationsPossibles(S, S.actif, UI.slot.n, UI.slot.i) || []; return ok.some(x => x.id === c.id); }
    return false;
  }
  function rendreBas() {
    const v = mainVisible();
    if (v === null) { $("#bas").innerHTML = `<div class="main-cachee">${S.etape === "fin" ? "" : `Main de ${tag(qui())} : cachée`}</div>`; return; }
    const p = J(v), W = S.attente, moi = aMoi();
    const multi = moi && ((W && W.type === "cartes") || UI.mode === "batir" || UI.mode === "fondations");
    const cartes = p.main.slice().sort((a, b) => ordre(a.t) - ordre(b.t) || a.id - b.id).map(c => {
      if (multi) {
        const ok = selectionnable(c);
        return carteHTML(c, { a: ok ? "multi" : null, cls: (ok ? "jouable " : "terne ") + (UI.multi.includes(c.id) ? "choisie" : "") });
      }
      const jouable = moi && !W && A.estBre(c.t) && A.brevetJouable(S, v, c).ok;
      return carteHTML(c, { a: moi ? "sel" : null, cls: (jouable ? "jouable " : "") + (UI.sel === c.id ? "choisie" : "") });
    }).join("");
    $("#bas").innerHTML = `<div class="main-tete">${moi ? "Votre main" : "Main de " + esc(p.nom) + " (lecture seule)"} · ${p.main.length} carte${p.main.length > 1 ? "s" : ""} · limite ${A.limiteMain(S, v)}</div>
      <div class="bas-corps"><div class="main">${cartes || '<span class="muted">Main vide</span>'}</div><div class="actions">${moi ? panneauActions(v) : ""}</div></div>`;
  }
  const ordre = t => (A.estDom(t) ? A.DOMAINES.indexOf(t) : t === "X" ? 5 : 6 + Number(t.slice(3)));
  function panneauActions(j) {
    const W = S.attente;
    if (W && W.type === "cartes") {
      return `<div class="consigne">${esc(W.titre)}</div><div class="ligne-btn"><span class="compte">${UI.multi.length} / ${W.n}</span><button class="primaire" data-a="valider-cartes" ${UI.multi.length === W.n ? "" : "disabled"}>Valider</button></div>`;
    }
    if (W) return `<div class="consigne">${esc(W.titre)}</div>`;
    if (S.etape !== "jeu" || j !== S.actif) return "";
    if (UI.mode === "batir") return panneauBatir(j);
    if (UI.mode === "fondations") return panneauFondations(j);
    if (UI.mode === "etendre") return `<div class="consigne">Étendre : jusqu'à quelle position ?</div><div class="ligne-btn">${Array.from({ length: A.objectifMax(S) }, (_, i) => `<button data-a="etendre" data-v="${i + 1}">${i + 1}</button>`).join("")}<button data-a="annuler">Annuler</button></div>`;
    const out = [];
    const fen = `Fenêtre : ${PHASES[S.phase]}${A.fenetreLibre(S) ? " (Brevet possible)" : ["debut", "avant", "apres"].includes(S.phase) ? " (Brevet déjà joué)" : ""}`;
    out.push(`<div class="consigne">${fen}</div>`);
    if (UI.sel) {
      const c = J(j).main.find(x => x.id === UI.sel);
      if (c && A.estBre(c.t)) {
        const r = A.brevetJouable(S, j, c);
        out.push(`<div class="ligne-btn"><button class="primaire" data-a="brevet" data-v="${c.id}" ${r.ok ? "" : "disabled"}>Jouer « ${esc(A.nomCarte(c.t))} »</button>${r.ok ? "" : `<span class="muted">${esc(r.raison)}</span>`}</div>`);
      }
    }
    if (A.peutAgir(S)) {
      out.push(`<div class="ligne-btn"><button class="primaire" data-a="mode-etendre" ${A.objectifMax(S) ? "" : "disabled"}>Étendre…</button><button class="primaire" data-a="deliberer">Délibérer</button></div>
        <p class="muted aide">Pour Bâtir ou Poser les fondations : cliquez un Édifice du Plan Directeur.</p>`);
    } else if (A.peutRuche(S)) {
      out.push(`<div class="consigne">La Ruche Industrielle : action supplémentaire (facultative)</div><div class="ligne-btn"><button data-a="mode-etendre">Étendre…</button><button data-a="deliberer">Délibérer</button></div>`);
    }
    const pouvoirs = J(j).edifices.filter(e => A.POUVOIRS_TOUR.includes(e));
    if (pouvoirs.length) out.push(`<div class="ligne-btn pouvoirs">${pouvoirs.map(e => { const r = A.pouvoirUtilisable(S, j, e); return `<button data-a="pouvoir" data-v="${e}" data-info="e:${e}" ${r.ok ? "" : `disabled title="${esc(r.raison)}"`}>⟳ ${esc(A.EDIFICES[e].nom)}</button>`; }).join("")}</div>`);
    if (S.tour.action) out.push(`<div class="ligne-btn"><button class="primaire fin" data-a="fin">Terminer le tour</button></div>`);
    return out.join("");
  }
  function panneauBatir(j) {
    const { n, i } = UI.slot, s = S.plan[n][i], E = A.EDIFICES[s.e];
    const cs = A.couts(S, j, n, i);
    const fmt = c => A.DOMAINES.filter(d => c.req[d] > 0).map(d => `<span class="pip d-${d}">${c.req[d]}${A.DOM[d].sym}</span>`).join("") + (c.X ? `<span class="pip d-X">+${c.X} au choix</span>` : "") || "rien";
    const coutTxt = cs.length > 1 ? cs.map(c => `<div>Grande Banque −1 ${A.DOM[c.banque].nom} : ${fmt(c)}</div>`).join("") : `<div>${fmt(cs[0])}</div>`;
    const det = cs[0].det.filter(x => !/Grande Banque/.test(x));
    const ch = J(j).main.find(x => x.t === "BR-01"), su = J(j).main.find(x => x.t === "BR-10");
    const chOk = ch && !S.tour.fen.action;
    return `<div class="consigne">Bâtir ${esc(E.nom)} (${E.r} Rayonnement)</div>
      <div class="cout-final">Coût : ${coutTxt}${det.length ? `<div class="muted">${det.map(esc).join(" · ")}</div>` : ""}</div>
      ${chOk ? `<label class="option"><input type="checkbox" data-a="chaud" ${UI.chaud ? "checked" : ""}> Jouer la Chaudière Haute Pression (un Domaine compte double)</label>` : ""}
      ${chOk && UI.chaud && su ? `<label class="option"><input type="checkbox" data-a="surp" ${UI.surp ? "checked" : ""}> + Surpresseur (un 2e Domaine compte double)</label>` : ""}
      <div class="ligne-btn"><span class="compte">${UI.multi.length} carte${UI.multi.length > 1 ? "s" : ""}</span><button data-a="auto">Sélection auto</button><button class="primaire" data-a="batir" ${UI.multi.length || !cs.some(c => A.DOMAINES.some(d => c.req[d]) || c.X) ? "" : "disabled"}>Bâtir</button><button data-a="annuler">Annuler</button></div>
      ${A.fondationsPossibles(S, j, n, i) ? `<div class="ligne-btn"><button data-a="mode-fondations">Poser les fondations ici plutôt</button></div>` : ""}`;
  }
  function panneauFondations(j) {
    const { n, i } = UI.slot, E = A.EDIFICES[S.plan[n][i].e];
    return `<div class="consigne">Poser les fondations sur ${esc(E.nom)} : 1 ou 2 cartes Domaine de son coût (${coutHTML(E.cout)})</div>
      <div class="ligne-btn"><span class="compte">${UI.multi.length} / 2</span><button class="primaire" data-a="fondations" ${UI.multi.length >= 1 && UI.multi.length <= 2 ? "" : "disabled"}>Poser</button><button data-a="mode-batir">Bâtir plutôt</button><button data-a="annuler">Annuler</button></div>`;
  }

  // ------------------------------------------------------------------ fenêtres
  function modale() {
    const m = UI.modal;
    const fermer = '<button class="fermer" data-a="fermer" aria-label="Fermer">✕</button>';
    if (m === "nouvelle") return fenetreNouvelle();
    if (m === "regles") return `<div class="voile" data-a="fermer"><div class="fenetre large livret">${fermer}${LIVRET}</div></div>`;
    if (m === "cartes") return `<div class="voile" data-a="fermer"><div class="fenetre large">${fermer}${catalogue()}</div></div>`;
    if (m === "versions") return `<div class="voile" data-a="fermer"><div class="fenetre large">${fermer}<h2>Nouveautés</h2>${VERSIONS.map(v => `<h4>Version ${v.v}</h4><ul>${v.items.map(i => `<li>${esc(i)}</li>`).join("")}</ul>`).reverse().join("")}</div></div>`;
    if (m === "journal" && S) return `<div class="voile" data-a="fermer"><div class="fenetre large">${fermer}<h2>Journal</h2><div class="journal">${S.journal.map(e => `<p style="--cj:${e.j !== null ? COUL[e.j] : "transparent"}">${esc(e.txt)}</p>`).join("")}</div></div></div>`;
    if (!S || UI.ecran !== "jeu") return "";
    if (S.etape === "fin" && m !== "vu") return fenetreFin();
    if (doitPasser()) {
      const q = qui(), W = S.attente;
      return `<div class="voile opaque"><div class="fenetre passage" style="--cj:${COUL[q]}"><div class="blason"></div><h2>${W && q !== S.actif ? "Décision de" : "Au tour de"} ${esc(J(q).nom)}</h2>
        ${W ? `<p>${esc(W.titre)}</p>` : ""}<p class="muted">Les autres joueurs détournent les yeux : la main va s'afficher.</p><button class="primaire" data-a="pret">Je suis prêt</button></div></div>`;
    }
    const W = S.attente;
    if (W && W.type === "choix" && aMoi()) {
      const cal = W.calamite ? `<div class="cal-pop">${carteHTML({ t: W.calamite, id: 0 })}</div>` : "";
      return `<div class="voile"><div class="fenetre">${cal}<h2>${esc(W.titre)}</h2>${W.prive ? '<p class="muted">Consultation privée de la défausse.</p>' : ""}
        <div class="options">${W.options.map((o, k) => `<button class="${k === 0 && W.calamite ? "" : "primaire"}" data-a="choisir" data-v="${k}">${esc(o.lbl)}</button>`).join("")}</div></div></div>`;
    }
    return "";
  }
  function fenetreFin() {
    const cl = S.joueurs.map((p, j) => j).sort((a, b) => S.scores[b].total - S.scores[a].total);
    const lignes = cl.map(j => { const s = S.scores[j]; return `<tr class="${S.gagnants.includes(j) ? "gagnant" : ""}"><td>${tag(j)}</td><td>${s.imprime}</td><td>${s.jetons}</td><td>${s.bonus.map(b => `${esc(b.lbl)} +${b.v}`).join("<br>") || "—"}</td><td><b>${s.total}</b></td></tr>`; }).join("");
    return `<div class="voile"><div class="fenetre large victoire"><h2>${S.gagnants.map(g => esc(J(g).nom)).join(" et ")} ${S.gagnants.length > 1 ? "partagent la victoire" : "l'emporte"} !</h2>
      <p>${S.gagnants.length > 1 ? "Leurs cités deviennent" : "Sa cité devient"} la cité prépondérante du continent.</p>
      <table class="scores"><thead><tr><th>Gouverneur</th><th>Édifices</th><th>Jetons</th><th>Bonus de fin</th><th>Total</th></tr></thead><tbody>${lignes}</tbody></table>
      <div class="ligne-btn"><button class="primaire" data-a="modal" data-v="nouvelle">Nouvelle partie</button><button data-a="voir">Voir la table</button><button data-a="accueil">Accueil</button></div></div></div>`;
  }
  function catalogue() {
    const eds = [1, 2, 3].map(n => `<h3>Édifices de niveau ${ROMAIN[n]}</h3><div class="legende">${Object.keys(A.EDIFICES).filter(e => A.EDIFICES[e].n === n).map(e => `<div>${infoEdifice(e)}</div>`).join("")}</div>`).join("");
    return `<h2>Les 107 cartes</h2><p class="muted">Liste v1.1 : 50 cartes Domaine (5 × 10), 6 Vapeur, 9 Calamités, 12 Brevets (pioche principale de 77 cartes) et 30 Édifices.</p>
      <h3>Domaines</h3><div class="legende">${A.DOMAINES.concat("X").map(d => `<div>${infoCarte(d)}<p class="muted">× ${d === "X" ? 6 : 10}</p></div>`).join("")}</div>
      ${eds}
      <h3>Brevets</h3><div class="legende">${Object.keys(A.BREVETS).map(t => `<div>${infoCarte(t)}</div>`).join("")}</div>
      <h3>Calamités du Continent</h3><div class="legende">${Object.keys(A.CALAMITES).map(t => `<div>${infoCarte(t)}</div>`).join("")}</div>`;
  }
  function lireCfg() {
    try { const c = JSON.parse(lireLS(CLE_CFG)); if (c && c.joueurs) return normaliserNoms(c); } catch (e) { /* rien */ }
    return normaliserNoms({ n: 4, joueurs: [{ ia: false }, { ia: true }, { ia: true }, { ia: true }, { ia: true }, { ia: true }] });
  }
  function fenetreNouvelle() {
    const c = UI.cfg || (UI.cfg = lireCfg());
    while (c.joueurs.length < 6) c.joueurs.push({ ia: true });
    normaliserNoms(c);
    const profils = Object.entries(IA.PROFILS);
    const lignes = c.joueurs.slice(0, c.n).map((p, j) => `<div class="ligne-j" style="--cj:${COUL[j]}"><span class="blason petit"></span>
      <input type="text" maxlength="18" value="${esc(p.nom)}" data-nom="${j}" aria-label="Nom du Gouverneur ${j + 1}">
      <div class="bascule"><button class="${!p.ia ? "on" : ""}" data-a="cfg-ia" data-v="${j}:0">Humain</button><button class="${p.ia ? "on" : ""}" data-a="cfg-ia" data-v="${j}:1">IA</button></div>
      ${p.ia ? `<select data-profil="${j}" aria-label="Profil de l'IA">${profils.map(([k, d]) => `<option value="${k}" ${(p.profil || IA.PROFILS_DEFAUT[j]) === k ? "selected" : ""}>${d.nom}</option>`).join("")}</select>` : ""}</div>`).join("");
    return `<div class="voile"><div class="fenetre large"><button class="fermer" data-a="fermer" aria-label="Fermer">✕</button><h2>Nouvelle partie</h2>
      <h4>Nombre de Gouverneurs</h4><div class="bascule grande">${[2, 3, 4, 5, 6].map(n => `<button class="${c.n === n ? "on" : ""}" data-a="cfg-n" data-v="${n}">${n}</button>`).join("")}</div>
      <h4>Gouverneurs</h4><div class="pilotes">${lignes}</div>
      <p class="muted">Profils d'IA : Prudente étend moins loin, Audacieuse prend plus de risques à la Frontière. Le premier joueur est tiré au hasard.</p>
      <div class="ligne-btn"><button class="primaire" data-a="lancer">Fonder les cités</button></div></div></div>`;
  }

  // ------------------------------------------------------------------ rendu général
  function rendu() {
    const app = $("#app");
    if (UI.ecran === "accueil" || !S) { app.innerHTML = pageAccueil() + `<div id="modale">${modale()}</div><div id="toast"></div>`; return; }
    if (!$(".ecran-jeu")) squelette();
    if (S.attente && S.attente.type === "cartes" && UI.mode) { UI.mode = null; UI.slot = null; }
    rendreHaut(); rendreGauche(); rendreCentre(); rendreDroite(); rendreBas();
    $("#modale").innerHTML = modale();
    sauver();
    planifierIA();
  }

  // ------------------------------------------------------------------ IA
  function planifierIA() {
    if (UI.iaPrevue || !S || UI.ecran !== "jeu" || S.etape !== "jeu" || (UI.modal && UI.modal !== "vu")) return;
    const q = qui();
    if (humain(q)) return;
    UI.iaPrevue = true;
    setTimeout(() => {
      UI.iaPrevue = false;
      if (!S || UI.ecran !== "jeu" || S.etape !== "jeu" || (UI.modal && UI.modal !== "vu")) return;
      const k = qui();
      if (humain(k)) return rendu();
      const a = IA.decider(S, k);
      const r = A.apply(S, k, a);
      if (r.error) {
        console.warn("IA", r.error, a);
        if (S.attente) { const W = S.attente; A.apply(S, k, W.type === "cartes" ? { type: "cartes", ids: W.ok.slice(0, W.n) } : { type: "choisir", v: W.options[0].v }); }
        else if (A.apply(S, k, { type: "fin" }).error) A.apply(S, k, { type: "deliberer" });
      }
      rendu();
    }, S.attente ? VITESSES[UI.vitesse] * 0.6 : VITESSES[UI.vitesse]);
  }

  function toast(m) {
    const t = $("#toast");
    if (!t) return;
    t.textContent = m; t.className = "visible";
    clearTimeout(toast.t); toast.t = setTimeout(() => { t.className = ""; }, 3000);
  }

  // ------------------------------------------------------------------ actions humaines
  function reinit() { UI.mode = null; UI.slot = null; UI.multi = []; UI.sel = null; UI.chaud = false; UI.surp = false; }
  function agir(a) {
    const r = A.apply(S, qui(), a);
    if (r.error) { toast(r.error); return rendu(); }
    reinit();
    rendu();
  }
  function clic(ev) {
    const el = ev.target.closest("[data-a]");
    if (!el) return;
    if (el.classList.contains("voile") && ev.target !== el) return;
    const a = el.dataset.a, v = el.dataset.v;
    switch (a) {
      case "modal": UI.modal = v; if (v === "nouvelle") UI.cfg = lireCfg(); return rendu();
      case "fermer": UI.modal = null; return rendu();
      case "accueil": UI.modal = null; UI.ecran = "accueil"; return rendu();
      case "reprendre": UI.ecran = "jeu"; UI.modal = null; UI.pretPour = null; reinit(); return rendu();
      case "voir": UI.modal = "vu"; return rendu();
      case "vitesse": UI.vitesse = UI.vitesse === "rapide" ? "normale" : "rapide"; ecrireLS(CLE_VIT, UI.vitesse); return rendu();
      case "pret": UI.pretPour = qui(); reinit(); return rendu();
      case "cfg-n": UI.cfg.n = Number(v); return rendu();
      case "cfg-ia": { const [j, ia] = v.split(":").map(Number); UI.cfg.joueurs[j].ia = !!ia; normaliserNoms(UI.cfg); return rendu(); }
      case "lancer": return lancer();
      case "sel": UI.sel = UI.sel === Number(v) ? null : Number(v); return rendu();
      case "multi": {
        const id = Number(v), i = UI.multi.indexOf(id);
        const max = S.attente && S.attente.type === "cartes" ? S.attente.n : UI.mode === "fondations" ? 2 : 99;
        if (i >= 0) UI.multi.splice(i, 1);
        else { if (UI.multi.length >= max) UI.multi.shift(); UI.multi.push(id); }
        return rendu();
      }
      case "valider-cartes": return agir({ type: "cartes", ids: UI.multi.slice() });
      case "choisir": return agir({ type: "choisir", v: S.attente.options[Number(v)].v });
      case "slot": { const [n, i] = v.split(":").map(Number); UI.slot = { n, i }; UI.mode = "batir"; UI.multi = []; UI.sel = null; return rendu(); }
      case "mode-batir": UI.mode = "batir"; UI.multi = []; return rendu();
      case "mode-fondations": UI.mode = "fondations"; UI.multi = []; return rendu();
      case "mode-etendre": UI.mode = "etendre"; UI.slot = null; return rendu();
      case "annuler": reinit(); return rendu();
      case "etendre": return agir({ type: "etendre", obj: Number(v) });
      case "deliberer": return agir({ type: "deliberer" });
      case "fin": return agir({ type: "fin" });
      case "brevet": return agir({ type: "brevet", id: Number(v) });
      case "pouvoir": return agir({ type: "pouvoir", e: v });
      case "chaud": UI.chaud = !UI.chaud; if (!UI.chaud) UI.surp = false; return rendu();
      case "surp": UI.surp = !UI.surp; return rendu();
      case "auto": {
        const ids = A.paiementAuto(S, S.actif, UI.slot.n, UI.slot.i);
        if (!ids) { toast("Pas de paiement automatique trouvé : choisissez les cartes vous-même."); return; }
        UI.multi = ids; return rendu();
      }
      case "batir": {
        const ch = UI.chaud ? J(S.actif).main.find(x => x.t === "BR-01") : null, su = UI.surp ? J(S.actif).main.find(x => x.t === "BR-10") : null;
        return agir({ type: "batir", n: UI.slot.n, i: UI.slot.i, ids: UI.multi.slice(), chaudiere: ch ? ch.id : undefined, surpresseur: su ? su.id : undefined });
      }
      case "fondations": return agir({ type: "fondations", n: UI.slot.n, i: UI.slot.i, ids: UI.multi.slice() });
    }
  }
  function lancer() {
    const c = UI.cfg;
    document.querySelectorAll("[data-nom]").forEach(i => { c.joueurs[Number(i.dataset.nom)].nom = i.value.trim(); });
    normaliserNoms(c);
    document.querySelectorAll("[data-profil]").forEach(s => { c.joueurs[Number(s.dataset.profil)].profil = s.value; });
    ecrireLS(CLE_CFG, JSON.stringify(c));
    S = A.nouvellePartie({ joueurs: c.joueurs.slice(0, c.n).map((p, j) => ({ nom: p.nom, ia: p.ia, profil: p.ia ? p.profil || IA.PROFILS_DEFAUT[j] : null })), graine: (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0 });
    UI.ecran = "jeu"; UI.modal = null; UI.pretPour = null; UI.info = null; reinit();
    rendu();
  }
  function survol(ev) {
    if (!S || UI.ecran !== "jeu") return;
    const el = ev.target.closest("[data-info]");
    if (!el) return;
    const k = el.dataset.info;
    if (k === UI.info) return;
    UI.info = k;
    const box = $("#info");
    if (box) box.innerHTML = contenuInfo(k);
  }
  document.addEventListener("input", ev => { const i = ev.target; if (i.dataset && i.dataset.nom !== undefined && UI.cfg) UI.cfg.joueurs[Number(i.dataset.nom)].nom = i.value; });
  document.addEventListener("change", ev => { const i = ev.target; if (i.dataset && i.dataset.profil !== undefined && UI.cfg) UI.cfg.joueurs[Number(i.dataset.profil)].profil = i.value; });
  document.addEventListener("click", clic);
  document.addEventListener("mouseover", survol);
  document.addEventListener("keydown", ev => { if (ev.key === "Escape") { if (UI.modal) UI.modal = null; else reinit(); rendu(); } });

  S = charger();
  rendu();
  window.__IB = { get S() { return S; }, UI }; // pour le débogage
})();
