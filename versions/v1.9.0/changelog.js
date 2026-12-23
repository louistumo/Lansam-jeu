// ===== Journal des mises à jour =====

const TYPES = {
  fonctionnalite: { label: "Fonctionnalité", couleur: "#15803d" },
  maj: { label: "Mise à jour", couleur: "#7e22ce" },
  bugfix: { label: "Correction de bug", couleur: "#c2410c" },
  optimisation: { label: "Optimisation", couleur: "#1d4ed8" },
  refactor: { label: "Refactorisation", couleur: "#475569" },
  autre: { label: "Autre", couleur: "#a21caf" },
};

// Petit raccourci pour créer des éléments HTML (textContent = pas d'injection possible)
function el(balise, classe, texte) {
  const e = document.createElement(balise);
  if (classe) e.className = classe;
  if (texte !== undefined) e.textContent = texte;
  return e;
}

function bouton(classe, texte, action) {
  const b = el("button", classe, texte);
  b.type = "button";
  b.addEventListener("click", action);
  return b;
}

// Compare "v1.2.10" et "v1.2.9" nombre par nombre
function comparerVersions(a, b) {
  const n = (v) => String(v).replace(/^v\.?/i, "").split(".").map(Number);
  const x = n(a), y = n(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] || 0) - (y[i] || 0);
    if (d) return Math.sign(d);
  }
  return 0;
}

// localStorage peut être bloqué : on ne plante jamais à cause de lui
const memoire = {
  lire(cle) { try { return localStorage.getItem(cle); } catch { return null; } },
  ecrire(cle, val) { try { localStorage.setItem(cle, val); } catch {} },
};

class Journal {
  constructor() {
    this.logs = [];
    this.ouverts = new Set();
    this.filtre = "tous";
    this.recherche = "";
    this.tri = "recent";
    this.dejaVu = memoire.lire("journal-vu");
    this.auClicOuvrir = null; // utilisé par le système de mise à jour
    this.construire();
    this.charger();
  }

  async charger() {
    try {
      const rep = await fetch("logs.json", { cache: "no-store" });
      if (!rep.ok) throw new Error(rep.status);
      this.logs = await rep.json();
      // La version la plus récente est dépliée au départ
      if (this.logs[0]) this.ouverts.add(this.logs[0].version);
      this.afficher();
    } catch (e) {
      this.liste.replaceChildren(el("p", "vide", "Impossible de charger le journal."));
    }
  }

  construire() {
    // Bouton d'ouverture + bulle
    this.btnOuvrir = bouton("btn-ouvrir", "📰 Journal", () => {
      this.ouvrir();
      if (this.auClicOuvrir) this.auClicOuvrir();
    });
    this.bulle = el("span", "bulle");
    this.bulle.hidden = true;
    this.btnOuvrir.append(this.bulle);

    // Panneau
    this.fond = el("div", "fond");
    this.fond.hidden = true;
    this.fond.addEventListener("click", (e) => { if (e.target === this.fond) this.fermer(); });
    const panneau = el("section", "panneau");
    panneau.setAttribute("role", "dialog");
    panneau.setAttribute("aria-label", "Journal des mises à jour");

    const entete = el("header", "entete");
    const btnFermer = bouton("btn-fermer", "✕", () => this.fermer());
    btnFermer.setAttribute("aria-label", "Fermer le journal");
    entete.append(el("h2", "", "Journal des mises à jour"), btnFermer);

    const outils = el("div", "outils");
    const champ = el("input");
    champ.type = "search";
    champ.placeholder = "Rechercher (mot-clé, version, type)…";
    champ.addEventListener("input", () => { this.recherche = champ.value; this.afficher(); });

    const tri = el("select");
    tri.append(new Option("Plus récentes", "recent"), new Option("Plus importantes", "importance"));
    tri.addEventListener("change", () => { this.tri = tri.value; this.afficher(); });

    this.btnTout = bouton("btn", "Tout déplier", () => {
      const visibles = this.logsVisibles();
      const toutOuvert = visibles.every((l) => this.ouverts.has(l.version));
      visibles.forEach((l) => toutOuvert ? this.ouverts.delete(l.version) : this.ouverts.add(l.version));
      this.afficher();
    });
    outils.append(champ, tri, this.btnTout);

    this.puces = el("div", "puces");
    this.liste = el("div", "liste");

    const pied = el("footer", "pied");
    this.etatMaj = el("span", "", "");
    this.btnVerifier = el("button", "btn", "Vérifier les mises à jour");
    this.btnVerifier.type = "button";
    pied.append(this.etatMaj, this.btnVerifier);

    panneau.append(entete, outils, this.puces, this.liste, pied);
    this.fond.append(panneau);
    document.body.append(this.btnOuvrir, this.fond);

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !document.querySelector(".fond-maj")) this.fermer();
    });
  }

  ouvrir() {
    this.fond.hidden = false;
    this.afficher();
  }

  fermer() {
    if (this.fond.hidden) return;
    this.fond.hidden = true;
    if (this.logs.length) {
      this.dejaVu = this.logs[0].version;
      memoire.ecrire("journal-vu", this.dejaVu);
    }
  }

  infoType(log) {
    const info = TYPES[log.type] || TYPES.autre;
    if (log.type !== "autre") return info;
    const c = log.customColor;
    return {
      label: log.customLabel || info.label,
      couleur: c ? `rgb(${c.map(Number).join(",")})` : info.couleur,
    };
  }

  logsVisibles() {
    const q = this.recherche.trim().toLowerCase();
    const res = this.logs.filter((l) => {
      if (this.filtre !== "tous" && l.type !== this.filtre) return false;
      const texte = [l.version, l.titre, this.infoType(l).label, ...l.modifications].join(" ").toLowerCase();
      return texte.includes(q);
    });
    res.sort((a, b) => this.tri === "importance"
      ? b.importance - a.importance || comparerVersions(b.version, a.version)
      : comparerVersions(b.version, a.version));
    return res;
  }

  afficher() {
    // Filtres par type, avec compteurs
    const choix = [["tous", "Tous"], ...Object.entries(TYPES).map(([k, t]) => [k, t.label])];
    this.puces.replaceChildren(...choix.flatMap(([val, label]) => {
      const n = val === "tous" ? this.logs.length : this.logs.filter((l) => l.type === val).length;
      if (!n) return [];
      const b = bouton("puce", `${label} (${n})`, () => { this.filtre = val; this.afficher(); });
      b.setAttribute("aria-pressed", this.filtre === val);
      return [b];
    }));

    const visibles = this.logsVisibles();
    this.btnTout.textContent =
      visibles.length && visibles.every((l) => this.ouverts.has(l.version)) ? "Tout replier" : "Tout déplier";

    const defilement = this.liste.scrollTop;
    this.liste.replaceChildren(...visibles.map((l) => this.carte(l)));
    if (!visibles.length) this.liste.append(el("p", "vide", "Aucune mise à jour trouvée."));
    this.liste.scrollTop = defilement;
  }

  carte(log) {
    const info = this.infoType(log);
    const ouvert = this.ouverts.has(log.version);
    const carte = el("article", "carte");
    carte.style.setProperty("--accent", info.couleur);

    const tete = bouton("tete", undefined, () => {
      ouvert ? this.ouverts.delete(log.version) : this.ouverts.add(log.version);
      this.afficher();
    });
    tete.setAttribute("aria-expanded", ouvert);

    const titre = el("span", "titre");
    titre.append(el("strong", "", `${log.version} · ${log.titre}`));
    if (this.dejaVu && comparerVersions(log.version, this.dejaVu) > 0) titre.append(el("em", "nouveau", "Nouveau"));

    const infos = el("span", "infos");
    const jauge = el("span", "jauge");
    const plein = el("span");
    plein.style.width = `${Math.min(10, Math.max(0, log.importance)) * 10}%`;
    jauge.append(plein);
    infos.append(el("span", "badge", info.label), el("span", "", log.date), jauge, el("span", "", `${log.importance}/10`));

    tete.append(titre, el("span", "fleche", ouvert ? "▲" : "▼"), infos);
    carte.append(tete);

    if (ouvert) {
      const ul = el("ul");
      log.modifications.forEach((m) => ul.append(el("li", "", m)));
      carte.append(ul);
    }
    return carte;
  }
}
