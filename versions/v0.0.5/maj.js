// ===== Détection des mises à jour =====
// Web (GitHub Pages) : recharge le jeu. Application installée : télécharge les fichiers publiés.
// Le publieur refuse un jeu sans ce fichier.
(function () {
  const J = window.LansamJournal;
  const INTERVALLE = 5 * 60 * 1000; // toutes les 5 minutes
  const installe = typeof require === "function" && typeof process === "object" && !!process.versions.electron;

  let local = null;      // contenu de version.json
  let version = null;    // version qui tourne
  let disponible = null;
  let pastille = null;
  let enCours = false;

  async function lireJSON(url) {
    if (url.startsWith("http")) url += "?t=" + Date.now(); // évite la copie en cache
    const rep = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10000) });
    if (!rep.ok) throw new Error(`${url} : ${rep.status}`);
    return rep.json();
  }

  async function lireVersionInstallee() {
    local = await lireJSON("version.json");
    version = window.LANSAM_VERSION ? "v" + window.LANSAM_VERSION : local.version;

    // L'application installée affiche déjà son numéro ; on l'ajoute pour la version web
    if (!document.getElementById("version-jeu")) {
      const etiquette = J.el("div", "", version);
      etiquette.id = "version-jeu";
      etiquette.style.cssText = "position:fixed;right:10px;bottom:6px;font:11px sans-serif;color:#fff8;pointer-events:none";
      document.body.append(etiquette);
      window.LANSAM_VERSION = version.replace(/^v/i, "");
    }

    const precedente = J.memoire.lire("version-jouee");
    if (precedente && J.comparer(version, precedente) > 0) {
      const bandeau = J.el("div", "lj lj-bandeau", `Jeu mis à jour : ${precedente} → ${version}`);
      J.ajouter(bandeau);
      setTimeout(() => bandeau.remove(), 4000);
    }
    J.memoire.ecrire("version-jouee", version);
  }

  async function verifier() {
    if (enCours || pourcent !== null) return;
    enCours = true;
    try {
      if (!version) await lireVersionInstallee();
      const source = local.source || "./";
      const enLigne = await lireJSON(source + "version.json");

      J.definirSource(source);
      // La « série » augmente quand des versions sont supprimées : un numéro plus petit devient alors le bon
      const serie = enLigne.serie || 0, serieLocale = local.serie || 0;
      if (enLigne.version && (serie > serieLocale || (serie === serieLocale && J.comparer(enLigne.version, version) > 0))) {
        const logs = await lireJSON(source + "logs.json");
        const notes = logs
          .filter((l) => serie > serieLocale ? l.version === enLigne.version
            : J.comparer(l.version, version) > 0 && J.comparer(l.version, enLigne.version) <= 0)
          .sort((a, b) => J.comparer(b.version, a.version));
        disponible = { version: enLigne.version, serie, notes, source };
        J.definirEtat(`${version} · ${enLigne.version} disponible`);
        if (!pastille) {
          pastille = J.bouton("lj lj-pastille", "", afficherPopup);
          J.ajouter(pastille);
        }
        pastille.textContent = `⬆ ${enLigne.version} disponible`;
      } else {
        disponible = null;
        if (pastille) { pastille.remove(); pastille = null; }
        J.definirEtat(`${version} · à jour`);
      }
    } catch (e) {
      console.warn("Vérification de mise à jour impossible :", e);
      J.definirEtat("Vérification impossible (hors ligne ?)");
    } finally {
      rafraichir();
      enCours = false;
    }
  }

  // ----- Application installée : récupère les fichiers mis en ligne par le publieur -----
  // Empreinte d'un fichier telle que la calcule GitHub
  function empreinte(contenu) {
    return require("crypto").createHash("sha1").update(`blob ${contenu.length}\0`).update(contenu).digest("hex");
  }

  async function installer(fenetre, progression) {
    const fs = require("fs"), path = require("path");
    const { Buffer } = require("buffer"); // absent des variables globales dans le code compilé de l'exe
    const nom = disponible.version;
    if (!/^v?\d+(\.\d+)*$/.test(nom) || !window.LANSAM_MAJ_DOSSIER) throw new Error("Mise à jour impossible");

    const depot = local.telechargement.match(/github\.com\/([^/]+\/[^/]+)/)[1];
    const arbre = await lireJSON(`https://api.github.com/repos/${depot}/git/trees/main?recursive=1`);
    const prefixe = `versions/${nom}/`;
    const fichiers = arbre.tree.filter((f) => f.type === "blob" && f.path.startsWith(prefixe));
    if (arbre.truncated || !fichiers.length) throw new Error("Fichiers de la version introuvables");

    const installation = path.dirname(require("url").fileURLToPath(location.href.split("?")[0]));
    const dossier = path.join(window.LANSAM_MAJ_DOSSIER, nom);
    fs.rmSync(dossier, { recursive: true, force: true });
    let fait = 0;
    for (const f of fichiers) {
      if (!fenetre.isConnected) throw new Error("Annulé");
      const chemin = f.path.slice(prefixe.length);
      if (chemin.split("/").includes("..")) throw new Error("Chemin refusé");

      // Un fichier déjà livré avec le jeu et inchangé n'est pas retéléchargé
      let contenu = null;
      try { contenu = fs.readFileSync(path.join(installation, chemin)); } catch (e) {}
      if (!contenu || empreinte(contenu) !== f.sha) {
        const adresse = disponible.source + f.path.split("/").map(encodeURIComponent).join("/");
        const rep = await fetch(`${adresse}?h=${f.sha}`, { cache: "no-store", signal: AbortSignal.timeout(60000) });
        if (!rep.ok) throw new Error("Fichiers pas encore en ligne, réessaie dans une minute");
        contenu = Buffer.from(await rep.arrayBuffer());
        if (empreinte(contenu) !== f.sha) throw new Error("Fichier abîmé, réessaie dans une minute");
      }
      const cible = path.join(dossier, chemin);
      fs.mkdirSync(path.dirname(cible), { recursive: true });
      fs.writeFileSync(cible, contenu);
      progression(Math.floor((++fait / fichiers.length) * 100));
    }
    if (!fenetre.isConnected) throw new Error("Annulé");
    // Le version.json en ligne pointe vers "../../" : on remet les adresses complètes
    fs.writeFileSync(path.join(dossier, "version.json"), JSON.stringify({ ...local, version: nom, serie: disponible.serie }));
    fs.writeFileSync(path.join(window.LANSAM_MAJ_DOSSIER, "actuelle.json"), JSON.stringify({ version: nom, serie: disponible.serie, essais: 0 }));
    location.reload(); // le chargeur lance la nouvelle version
  }

  // ----- Commandes d'installation (journal et fenêtre « Nouvelle version ») -----
  let pourcent = null; // null : aucun téléchargement en cours
  let texte = "Pense à sauvegarder ta partie avant de continuer.";
  let commandes = [];

  function rafraichir() {
    const occupe = pourcent !== null;
    for (const c of commandes) {
      c.bouton.disabled = occupe;
      c.bouton.textContent = occupe ? `Téléchargement… ${pourcent} %`
        : installe ? "Installer la mise à jour" : "Redémarrer avec la mise à jour";
      c.barre.hidden = !occupe;
      c.barre.value = pourcent || 0;
      c.message.textContent = texte;
      c.zone.hidden = !disponible;
    }
    J.bloquerVerification(occupe);
  }

  function creerCommande() {
    const c = {
      zone: J.el("div", "lj-maj"),
      message: J.el("p"),
      barre: J.el("progress"),
      bouton: J.bouton("lj-btn lj-principal", "", () => appliquer(c)),
    };
    c.barre.max = 100;
    c.zone.append(c.message, c.barre, c.bouton);
    commandes.push(c);
    return c;
  }

  async function appliquer(commande) {
    if (pourcent !== null) return; // un seul téléchargement à la fois
    if (!installe) {
      if (disponible.source === "./") location.reload();
      else location.replace(disponible.source + "?maj=" + encodeURIComponent(disponible.version));
      return;
    }
    pourcent = 0;
    texte = "Fermer cette fenêtre annule le téléchargement.";
    rafraichir();
    try {
      await installer(commande.zone.closest(".lj-fond"), (p) => { pourcent = p; rafraichir(); });
    } catch (e) {
      console.warn("Mise à jour impossible :", e);
      texte = e.message;
      pourcent = null;
      rafraichir();
    }
  }

  const commandeJournal = creerCommande();
  J.placerZoneMaj(commandeJournal.zone);
  rafraichir();

  function afficherPopup() {
    if (!disponible || document.querySelector(".lj-popup-fond")) return;
    const fond = J.el("div", "lj lj-fond lj-popup-fond");
    const boite = J.el("div", "lj-popup");
    boite.setAttribute("role", "alertdialog");
    boite.setAttribute("aria-label", "Nouvelle version disponible");

    const notes = J.el("div", "lj-liste");
    if (!disponible.notes.length) notes.append(J.el("p", "", "Pas de notes pour cette version."));
    for (const log of disponible.notes) {
      const ul = J.el("ul");
      log.modifications.forEach((m) => ul.append(J.el("li", "", m)));
      notes.append(J.el("h4", "", `${log.version} · ${log.titre}`), ul);
    }

    const actions = J.el("div", "lj-barre");
    actions.append(
      J.bouton("lj-btn", "Plus tard", () => J.fermerFenetre(fond))
    );
    commandes = [commandeJournal];
    const commande = creerCommande();
    boite.append(
      J.el("h3", "", "Nouvelle version disponible"),
      J.el("p", "", `${version} → ${disponible.version}`),
      notes,
      commande.zone,
      actions
    );
    fond.append(boite);
    J.ouvrirFenetre(fond);
    rafraichir();
  }

  J.quandVerifier(async () => { await verifier(); afficherPopup(); });

  function demarrer() {
    verifier();
    setInterval(verifier, INTERVALLE);
    window.addEventListener("online", verifier);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", demarrer);
  else demarrer();
})();
