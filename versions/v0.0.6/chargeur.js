// Application installée : au démarrage, lance la version téléchargée si elle est plus récente.
// Renvoie false pour lancer le jeu livré avec l'exe.
module.exports = function () {
  const fs = require("fs"), path = require("path"), os = require("os"), url = require("url");
  const base = process.platform === "win32" ? process.env.APPDATA
    : process.platform === "darwin" ? path.join(os.homedir(), "Library", "Application Support")
    : process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config");
  const racine = path.join(base, "Lansam", "maj");
  window.LANSAM_MAJ_DOSSIER = racine;
  const fiche = path.join(racine, "actuelle.json");
  const plusRecente = (a, b) => String(a).replace(/^v/i, "").localeCompare(String(b).replace(/^v/i, ""), undefined, { numeric: true }) > 0;

  try {
    const maj = JSON.parse(fs.readFileSync(fiche, "utf8"));
    // Deux démarrages ratés de suite : on revient au jeu d'origine
    // Version et série livrées avec l'exe
    const installee = JSON.parse(fs.readFileSync(path.join(path.dirname(url.fileURLToPath(location.href.split("?")[0])), "version.json"), "utf8"));
    const serie = maj.serie || 0, serieExe = installee.serie || 0;
    const utile = serie > serieExe || (serie === serieExe && plusRecente(maj.version, window.LANSAM_VERSION));
    if (!utile || maj.essais >= 2) return false;
    const dossier = path.join(racine, maj.version);
    const html = fs.readFileSync(path.join(dossier, "index.html"), "utf8");
    const scripts = [...html.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi)]
      .map((m) => m[1])
      .filter((s) => !/^[a-z]+:|^\/\//i.test(s) && !/(^|\/)p5(\.sound)?(\.min)?\.js$/.test(s));
    if (!scripts.length || !scripts.every((s) => fs.existsSync(path.join(dossier, s)))) return false;

    const noter = (essais) => fs.writeFileSync(fiche, JSON.stringify({ version: maj.version, serie, essais }));
    noter((maj.essais || 0) + 1);

    const balise = document.createElement("base");
    balise.href = url.pathToFileURL(dossier).href + "/";
    document.head.prepend(balise);
    window.LANSAM_VERSION = maj.version.replace(/^v/i, "");
    const etiquette = document.getElementById("version-jeu");
    if (etiquette) etiquette.textContent = maj.version;
    window.SOUNDTOUCH_PROCESSOR_URL = "./soundtouch-processor.js";

    for (const src of scripts) {
      const s = document.createElement("script");
      s.src = src;
      s.async = false;
      document.body.append(s);
    }
    window.addEventListener("load", () => {
      const attente = setInterval(() => {
        if (!(window.frameCount > 2)) return;
        clearInterval(attente);
        noter(0); // démarrage réussi
        window.dispatchEvent(new Event("lansam-pret")); // ferme l'écran de chargement
      }, 100);
    });
    return true;
  } catch (e) {
    if (e.code !== "ENOENT") console.warn("Version téléchargée inutilisable :", e);
    return false;
  }
};
