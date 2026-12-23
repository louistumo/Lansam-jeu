// ===== Système autonome de mise à jour =====
// Il compare la version qui tourne avec celle publiée en ligne.

const INTERVALLE_VERIF = 60 * 1000; // toutes les 60 secondes

class SystemeMaj {
  constructor(journal) {
    this.journal = journal;
    this.versionActuelle = null;
    this.source = "./";   // dossier où se trouve la version en ligne
    this.disponible = null;
    this.enCours = false;
  }

  async lireJSON(url) {
    const rep = await fetch(url, { cache: "no-store" });
    if (!rep.ok) throw new Error(`${url} : ${rep.status}`);
    return rep.json();
  }

  // L'éditeur p5 remplace les noms de fichiers écrits entre guillemets par une
  // adresse temporaire : on ne doit rien coller devant dans ce cas.
  adresse(fichier, local) {
    return this.source === "./" ? local : this.source + fichier + ".json";
  }

  async demarrer() {
    this.journal.auClicOuvrir = () => { if (this.disponible) this.afficherPopup(); };
    this.journal.btnVerifier.addEventListener("click", async () => {
      await this.verifier();
      if (this.disponible) this.afficherPopup();
    });
    await this.verifier();
    setInterval(() => this.verifier(), INTERVALLE_VERIF);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) this.verifier(); });
    window.addEventListener("online", () => this.verifier());
  }

  // Lit la version installée (une seule fois)
  async lireVersionInstallee() {
    const locale = await this.lireJSON("version.json");
    this.versionActuelle = locale.version;
    this.source = locale.source || "./";

    const precedente = memoire.lire("version-jouee");
    if (precedente && comparerVersions(this.versionActuelle, precedente) > 0) {
      this.annoncer(`Jeu mis à jour : ${precedente} → ${this.versionActuelle}`);
    }
    memoire.ecrire("version-jouee", this.versionActuelle);
  }

  async verifier() {
    if (this.enCours) return;
    this.enCours = true;
    const etat = this.journal.etatMaj;
    try {
      if (!this.versionActuelle) await this.lireVersionInstallee();
      const enLigne = await this.lireJSON(this.adresse("version", "version.json"));

      if (comparerVersions(enLigne.version, this.versionActuelle) > 0) {
        const logs = await this.lireJSON(this.adresse("logs", "logs.json"));
        const notes = logs
          .filter((l) => comparerVersions(l.version, this.versionActuelle) > 0 &&
                         comparerVersions(l.version, enLigne.version) <= 0)
          .sort((a, b) => comparerVersions(b.version, a.version));
        this.disponible = { version: enLigne.version, notes };
        this.journal.bulle.textContent = notes.length || 1;
        this.journal.bulle.hidden = false;
        this.journal.btnOuvrir.title = "Nouvelle version disponible";
        etat.textContent = `${this.versionActuelle} · ${enLigne.version} disponible`;
      } else {
        this.disponible = null;
        this.journal.bulle.hidden = true;
        this.journal.btnOuvrir.title = "";
        etat.textContent = `${this.versionActuelle} · à jour`;
      }
    } catch (e) {
      console.warn("Vérification de mise à jour impossible :", e);
      etat.textContent = "Vérification impossible (hors ligne ?)";
    } finally {
      this.enCours = false;
    }
  }

  afficherPopup() {
    if (document.querySelector(".fond-maj")) return;
    const { version, notes } = this.disponible;
    const nom = (v) => "V." + v.replace(/^v\.?/i, "");

    const fond = el("div", "fond fond-maj");
    const boite = el("div", "popup");
    boite.setAttribute("role", "alertdialog");
    boite.setAttribute("aria-label", "Nouvelle version disponible");

    const passage = el("p", "passage");
    passage.append(el("span", "", nom(this.versionActuelle)), el("span", "", "→"), el("strong", "", nom(version)));

    const contenu = el("div", "notes");
    if (!notes.length) contenu.append(el("p", "", "Pas de notes pour cette version."));
    for (const log of notes) {
      contenu.append(el("h4", "", `${log.version} · ${log.titre}`));
      const ul = el("ul");
      log.modifications.forEach((m) => ul.append(el("li", "", m)));
      contenu.append(ul);
    }

    const actions = el("div", "actions");
    const relancer = bouton("btn principal", "Redémarrer avec la mise à jour", () => {
      // En ligne : retour à la racine, qui redirige vers la dernière version
      if (this.source === "./") location.reload();
      else location.replace(this.source + "?maj=" + encodeURIComponent(version));
    });
    actions.append(bouton("btn", "Plus tard", () => fond.remove()), relancer);

    boite.append(el("h3", "", "Nouvelle version disponible"), passage, contenu, actions);
    fond.append(boite);
    fond.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); fond.remove(); } });
    document.body.append(fond);
    relancer.focus();
  }

  annoncer(message) {
    const bandeau = el("div", "bandeau", message);
    document.body.append(bandeau);
    setTimeout(() => bandeau.remove(), 4000);
  }
}