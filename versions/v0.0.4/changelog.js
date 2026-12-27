// ===== Journal des mises à jour =====
// Isolé dans une fonction : le script de build réunit tous les .js dans une seule portée.
(function () {
  const TYPES = {
    fonctionnalite: { label: "Fonctionnalité", couleur: "#15803d" },
    maj: { label: "Mise à jour", couleur: "#7e22ce" },
    bugfix: { label: "Correction de bug", couleur: "#c2410c" },
    optimisation: { label: "Optimisation", couleur: "#1d4ed8" },
    refactor: { label: "Refactorisation", couleur: "#475569" },
    autre: { label: "Autre", couleur: "#a21caf" },
  };

  const CSS = `
@font-face{font-family:LansamTitre;src:url("assets/Polices/Police_8.ttf")}
.lj [hidden],.lj[hidden]{display:none!important}
.lj{font:14px 'Segoe UI',system-ui,sans-serif;color:#0b1a2e;user-select:none}
.lj button,.lj input,.lj select{font:inherit;color:inherit}
.lj button{cursor:pointer}
.lj-fond{position:fixed;inset:0;z-index:99000;display:flex;align-items:center;justify-content:center;padding:12px;box-sizing:border-box;background:#000a}
.lj-popup-fond{z-index:99001}
.lj-panneau,.lj-popup{width:100%;max-width:620px;max-height:100%;display:flex;flex-direction:column;gap:10px;padding:14px;box-sizing:border-box;background:rgb(167,210,255);border:2px solid #000}
.lj-panneau{height:100%}
.lj h2,.lj h3,.lj h4,.lj p{margin:0}
.lj h2,.lj h3{font-family:LansamTitre,serif;font-weight:400;font-size:26px}
.lj-barre{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
.lj-entete{background:rgb(56,152,255);margin:-14px -14px 0;padding:8px 14px}
.lj-btn,.lj input,.lj select{border:1px solid rgb(24,78,135);background:#fff;padding:6px 10px}
.lj-btn.lj-principal,.lj-btn[aria-pressed="true"]{background:rgb(24,78,135);color:rgb(209,231,255)}
.lj button:disabled{background:#9ca3af;color:#f3f4f6;border-color:#6b7280;cursor:not-allowed}
.lj-maj{display:flex;flex-direction:column;gap:6px}
.lj progress{width:100%;height:14px;accent-color:#15803d}
.lj input{flex:1;min-width:150px;user-select:text}
.lj-outils{display:flex;flex-wrap:wrap;gap:6px}
.lj-liste{flex:1;min-height:0;overflow-y:auto}
.lj-carte{background:#fff;margin-bottom:8px;border-left:6px solid var(--accent)}
.lj-tete{width:100%;display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:9px 12px;border:0;background:none;text-align:left}
.lj-tete strong{flex:1 0 100%}
.lj-badge{background:var(--accent);color:#fff;padding:1px 8px;font-size:12px}
.lj-nouveau{background:#dc2626}
.lj ul{margin:0;padding:0 14px 10px 30px}
.lj-pastille{position:fixed;top:10px;right:10px;z-index:98999;padding:8px 14px;background:rgb(24,78,135);color:rgb(209,231,255)!important;border:2px solid #000}
.lj-bandeau{position:fixed;left:50%;bottom:90px;transform:translateX(-50%);z-index:99002;padding:10px 16px;background:#15803d;color:#fff;pointer-events:none}
`;

  function el(balise, classe, texte) {
    const e = document.createElement(balise);
    if (classe) e.className = classe;
    if (texte !== undefined) e.textContent = texte; // textContent : pas d'injection possible
    return e;
  }

  function son() {
    try { if (typeof jouerSonClic === "function") jouerSonClic(); } catch (e) {}
  }

  function bouton(classe, texte, action) {
    const b = el("button", classe, texte);
    b.type = "button";
    b.addEventListener("click", () => { son(); action(); });
    return b;
  }

  // Compare "v1.2.10" et "v1.2.9" nombre par nombre
  function comparer(a, b) {
    const n = (v) => String(v).replace(/^v\.?/i, "").split(".").map(Number);
    const x = n(a), y = n(b);
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
      const d = (x[i] || 0) - (y[i] || 0);
      if (d) return Math.sign(d);
    }
    return 0;
  }

  const memoire = {
    lire(cle) { try { return localStorage.getItem(cle); } catch (e) { return null; } },
    ecrire(cle, val) { try { localStorage.setItem(cle, val); } catch (e) {} },
  };

  // Empêche les clics et la molette sur nos fenêtres d'atteindre le jeu
  function isoler(noeud) {
    noeud.setAttribute("data-lansam", "");
    for (const type of ["pointerdown", "pointerup", "mousedown", "mouseup", "click", "dblclick", "wheel", "touchstart", "touchend"]) {
      noeud.addEventListener(type, (e) => e.stopPropagation());
    }
  }

  let styleAjoute = false;
  function ajouter(noeud) {
    if (!styleAjoute) {
      styleAjoute = true;
      document.head.append(el("style", "", CSS));
    }
    isoler(noeud);
    document.body.append(noeud);
  }

  // Fenêtres ouvertes (la dernière est au-dessus). Le jeu est figé tant qu'il y en a une.
  const pile = [];
  let relancerBoucle = false;

  function ouvrirFenetre(noeud) {
    if (!pile.length && typeof noLoop === "function") {
      relancerBoucle = typeof isLooping !== "function" || isLooping();
      noLoop();
    }
    pile.push(noeud);
    ajouter(noeud);
  }

  function fermerFenetre(noeud) {
    const i = pile.indexOf(noeud);
    if (i < 0) return;
    pile.splice(i, 1);
    noeud.remove();
    if (noeud === fond && logs.length) memoire.ecrire("journal-vu", logs[0].version);
    if (!pile.length && relancerBoucle && typeof loop === "function") loop();
  }

  // Tant qu'une fenêtre est ouverte, le clavier ne commande plus le jeu
  window.addEventListener("keydown", (e) => {
    if (!pile.length) return;
    e.stopImmediatePropagation();
    if (e.key === "Escape") { e.preventDefault(); fermerFenetre(pile[pile.length - 1]); }
  }, true);

  let logs = [];
  let source = null; // adresse du site, pour lire le journal le plus récent
  let fond = null, liste, champ, tri, btnTout, puces, etat, dejaVu;
  let zoneMaj = null, boutonVerifier;
  let filtre = "tous";
  let texteEtat = "";
  let verifierMaintenant = () => {};
  const ouverts = new Set();

  function infoType(log) {
    const info = TYPES[log.type] || TYPES.autre;
    if (log.type !== "autre") return info;
    const c = log.customColor;
    return {
      label: log.customLabel || info.label,
      couleur: c ? `rgb(${c.map(Number).join(",")})` : info.couleur,
    };
  }

  function visibles() {
    const q = champ.value.trim().toLowerCase();
    return logs
      .filter((l) => (filtre === "tous" || l.type === filtre) &&
        [l.version, l.titre, infoType(l).label, ...l.modifications].join(" ").toLowerCase().includes(q))
      .sort((a, b) => tri.value === "importance"
        ? b.importance - a.importance || comparer(b.version, a.version)
        : comparer(b.version, a.version));
  }

  function carte(log) {
    const info = infoType(log);
    const ouvert = ouverts.has(log.version);
    const c = el("article", "lj-carte");
    c.style.setProperty("--accent", info.couleur);
    const tete = bouton("lj-tete", undefined, () => {
      ouvert ? ouverts.delete(log.version) : ouverts.add(log.version);
      afficher();
    });
    tete.setAttribute("aria-expanded", ouvert);
    tete.append(el("strong", "", `${ouvert ? "▲" : "▼"} ${log.version} · ${log.titre}`),
      el("span", "lj-badge", info.label), el("span", "", log.date), el("span", "", `Importance ${log.importance}/10`));
    if (dejaVu && comparer(log.version, dejaVu) > 0) tete.append(el("span", "lj-badge lj-nouveau", "Nouveau"));
    c.append(tete);
    if (ouvert) {
      const ul = el("ul");
      log.modifications.forEach((m) => ul.append(el("li", "", m)));
      c.append(ul);
    }
    return c;
  }

  function afficher() {
    const choix = [["tous", "Tous"], ...Object.entries(TYPES).map(([k, t]) => [k, t.label])];
    puces.replaceChildren(...choix.flatMap(([val, label]) => {
      const n = val === "tous" ? logs.length : logs.filter((l) => l.type === val).length;
      if (!n) return [];
      const b = bouton("lj-btn", `${label} (${n})`, () => { filtre = val; afficher(); });
      b.setAttribute("aria-pressed", filtre === val);
      return [b];
    }));
    const v = visibles();
    btnTout.textContent = v.length && v.every((l) => ouverts.has(l.version)) ? "Tout replier" : "Tout déplier";
    const defilement = liste.scrollTop;
    liste.replaceChildren(...v.map(carte));
    if (!v.length) liste.append(el("p", "", "Aucune mise à jour trouvée."));
    liste.scrollTop = defilement;
  }

  function construire() {
    fond = el("div", "lj lj-fond");
    fond.addEventListener("click", (e) => { if (e.target === fond) fermerFenetre(fond); });
    const panneau = el("section", "lj-panneau");
    panneau.setAttribute("role", "dialog");
    panneau.setAttribute("aria-label", "Journal des mises à jour");

    const entete = el("header", "lj-barre lj-entete");
    entete.append(el("h2", "", "Journal des mises à jour"), bouton("lj-btn", "✕", () => fermerFenetre(fond)));

    const outils = el("div", "lj-outils");
    champ = el("input");
    champ.type = "search";
    champ.placeholder = "Rechercher (mot-clé, version, type)…";
    champ.addEventListener("input", afficher);
    tri = el("select");
    tri.append(new Option("Plus récentes", "recent"), new Option("Plus importantes", "importance"));
    tri.addEventListener("change", afficher);
    btnTout = bouton("lj-btn", "Tout déplier", () => {
      const v = visibles();
      const tout = v.every((l) => ouverts.has(l.version));
      v.forEach((l) => tout ? ouverts.delete(l.version) : ouverts.add(l.version));
      afficher();
    });
    outils.append(champ, tri, btnTout);

    puces = el("div", "lj-outils");
    liste = el("div", "lj-liste");

    const pied = el("footer", "lj-barre");
    etat = el("span", "", texteEtat);
    boutonVerifier = bouton("lj-btn", "Vérifier les mises à jour", () => verifierMaintenant());
    pied.append(etat, boutonVerifier);

    panneau.append(entete, outils, puces, liste, pied);
    if (zoneMaj) panneau.append(zoneMaj);
    fond.append(panneau);
  }

  async function ouvrir() {
    if (!fond) construire();
    if (pile.includes(fond)) return;
    dejaVu = memoire.lire("journal-vu");
    ouvrirFenetre(fond);
    try {
      // Le journal en ligne d'abord (notes corrigées, versions retirées) ; hors ligne, celui du jeu
      const lire = async (adresse) => {
        const rep = await fetch(adresse, { cache: "no-store", signal: AbortSignal.timeout(5000) });
        if (!rep.ok) throw new Error(rep.status);
        return rep.json();
      };
      logs = source
        ? await lire(source + "logs.json?t=" + Date.now()).catch(() => lire("logs.json"))
        : await lire("logs.json");
      if (logs[0] && !ouverts.size) ouverts.add(logs[0].version);
      afficher();
    } catch (e) {
      console.warn("Journal illisible :", e);
      liste.replaceChildren(el("p", "", "Impossible de charger le journal."));
    }
  }

  window.LansamJournal = {
    ouvrir, el, bouton, comparer, memoire, ajouter, ouvrirFenetre, fermerFenetre,
    definirEtat(texte) { texteEtat = texte; if (etat) etat.textContent = texte; },
    quandVerifier(action) { verifierMaintenant = action; },
    definirSource(adresse) { source = adresse; },
    // Barre de progression et bouton d'installation, fournis par maj.js
    placerZoneMaj(noeud) { zoneMaj = noeud; if (fond) fond.firstElementChild.append(noeud); },
    bloquerVerification(oui) { if (boutonVerifier) boutonVerifier.disabled = oui; },
  };
})();
