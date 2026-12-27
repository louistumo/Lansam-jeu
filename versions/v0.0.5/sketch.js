// ============================================================
// ATTENTION : La modification de ce code, même accidentelle, par une autre personne que Azorio ou Batniplayer peut entrainer une perte définitive et / ou une corruption du code du jeu !!!!!!
// ============================================================


let vitesseRefFPS = 60;
let affichageFPS = 60;
let deltemps = 0;

let policeMenuI = null;
let Police_2 = null;
let Police_3 = null;
let Police_4 = null;
let Police_5 = null;
let Police_6 = null;
let Police_7 = null;
let Police_8 = null;
let Police_9 = null;

let vitJeu = 1;

let bloqClic = false;

let menuPrinc = new MenuPrincipal();

// Sprites des ennemis (Chauve-souris, Loup-garou, Zombie, Momie), des tombes et du feu (utilisés dans ennemi.js)
let imgCS;
let imgLG;
let imgLGnuit;
let imgZB;
let imgMM;
let imgSA;

let imgFleche;

let imgTombe;
let imgFeu;
let backgroundimg; // Déclarée mais pas utilisée (le fond est géré par Terrain dans terrain.js)
let banniereGauche;

let gAudios;

// Sert à savoir si on doit lancer la musique de l'intro une fois chargée
let sonPlay = true;

// Playlists musicales de fin de partie (utilisées dans victoire.js et defaite.js)
let cheminsMusiquesVictoire = ["assets/Musiques/musiqueVictoire.mp3"];
let musiquesVictoire = [];
let cheminsMusiquesDefaite = ["assets/Musiques/musiqueDefaite.mp3"];
let musiquesDefaite = [];

let sonClic = null;
let sonSurvBtn = null;
let sonsDejaLances = false;

// Chronos : chronometrePrincipal gère la cinématique dans intro.js (chrono1 à 6 sont juste remis à 0)
// chrono8 sert de compteur pour la durée d'affichage des tombes (180 frames de réf.)
let chronometrePrincipal = 0;
let chrono1 = 0;
let chrono2 = 0;
let chrono3 = 0;
let chrono4 = 0;
let chrono5 = 0;
let chrono6 = 0;
let chrono8 = 0;
let musIntro;
let skip = 1; // Vitesse de défilement de l'intro

// Options de dev pour passer directement le menu d'accueil et/ou l'intro
let skipIntroEtMenu = false; // true = passe directement le menu d'accueil ET la cinématique d'intro
let skipIntroSeule = false;  // true = affiche le menu d'accueil, mais passe directement la cinématique d'intro

// États pour savoir si on est sur le menu d'accueil, dans l'intro ou en jeu (gérés avec intro.js)
let introJeu;
let enMenuIntro = true;
let enIntro = false;
let enJeu = false;

// Cinématiques de fin de partie (victoire.js et defaite.js)
let victoireJeu;
let defaiteJeu;

// Passe à true une fois l'onde de choc de victoire (victoire.js) ou de défaite (defaite.js) terminée
let jeuTermine = false;

// Cooldown de tir du joueur (30 frames de réf. = 0,5 seconde entre deux tirs)
let chrono7 = 0;

// Réglages du canon du joueur, des projectiles (projectile.js), du mur (ui.js) et des pièces
let x = 100;
let y = 100;
let taille = 50;
let couleur = "white";
let couleur2 = "white"; // Aussi utilisée pour les projectiles de plusieurs tourelles dans tourelles.js
let tabProjectile = [];
let tempsApparitionEnnemi = 0;
let vieMurMax = 200;
let vieMur = vieMurMax;
let opacite = 255;
let coins = 10000000;
let canonJoueurYActuel = 325;

// Gestion des vagues d'ennemis (vagues.js et vaguesInfinies.js)
let vague = 1;
let vagueDepart = 1;
let v = new Vagues();
let modeVague = 0; // 0 = vagues normales, 1 = mode victoire directe après la vague 8, 2 = vagues infinies (vaguesInfinies.js)
let vInf;
let popupModeAffiche = false;

let scrollTerrain = 0;

// Gestion de la sauvegarde et de la migration des vagues (liée à sauvegarde.js)
let sauvegardeJeu = null;
let sauvegardeChargee = false;
let popUpMigrationOuvert = false;
let bloqueClicMigration = false;
let popUpMigrationConfig = null;
let popUpMigrationAnim = 0;
let zonesBoutonsPopUpMigration = { principal: null, secondaire: null };

// Configuration des vagues : quantités [Chauve-souris, Loup-garou, Zombie, Momie] et délais d'apparition (en frames de réf.)
const CONFIG_VAGUES = [
  { quantites: [5, 0, 0, 0, 100], delaiMin: 140, delaiMax: 160 }, // Vague 1
  { quantites: [20, 0, 0, 0, 0], delaiMin: 120, delaiMax: 140 }, // Vague 2
  { quantites: [13, 6, 0, 0, 0], delaiMin: 110, delaiMax: 130 }, // Vague 3
  { quantites: [13, 6, 1, 0, 0], delaiMin: 100, delaiMax: 120 }, // Vague 4
  { quantites: [15, 6, 5, 0, 0], delaiMin: 90, delaiMax: 110 }, // Vague 5
  { quantites: [30, 10, 10, 1, 0], delaiMin: 90, delaiMax: 110 }, // Vague 6
  { quantites: [20, 20, 20, 1, 0], delaiMin: 80, delaiMax: 100 }, // Vague 7
  { quantites: [20, 20, 30, 2, 0], delaiMin: 90, delaiMax: 100 }, // Vague 8
];

// Vagues prioritaires exécutées avant CONFIG_VAGUES (remplies lors d'une sauvegarde/migration)
let CONFIG_VAGUES_PRIORITAIRES = [];

// Valeur que prendra v.nVague une fois que toutes les vagues de CONFIG_VAGUES_PRIORITAIRES auront été terminées
let nVagueApresPrioritaires = 0;

// Objets pour l'interface (ui.js), le menu (menu.js), la fenêtre d'aide (aide.js), la fenêtre réglages (reglages.js), les crédits (credits.js) et la console (commandes.js)
let ui = new UI(0, 0, 0, 0, 0, 0);
let menu;
let aide;
let commandes;
let reglages;
let credits;

// Variables pour faire trembler l'écran quand un ennemi touche le mur (configurable dans reglages.js)
let shakeActif = true;
let screenShakeFrames = 0;
let shakeIntensity = 5;

function declencherShake(duree = 10, intensite = 5) {
  if (!shakeActif) return;
  screenShakeFrames = duree;
  shakeIntensity = intensite;
}

// Infos des 8 tourelles et capacités envoyées à Magasin (magasin.js)
let tabNoms = ["Tourelle classique", "Tourelle minigun", "Tourelle rotative", "Tourelle laser", "Tourelle sniper", "Générateur de pièges", "Tourelle bombardier", "Tourelle lance-flammes"];
let tabDegats = ["10/tir (10/s)", "5/tir (30/s)", "12/tir (12/s)", "4/s", "50/tir (50/2s)", "25/piège (total = 50)", "25/explosion (25/sec)", "10/s"];
let tabPrix = [[3, 0], [3, 5], [3, 5], [3, 5], [3, 5], [3, 5], [3, 5], [3, 5]];
let tabPrixCapa = [75, 200, 150, 250, 300, 350, 400, 450];
let tabTempsCraft = [5, 10, 8, 12, 15, 20, 25, 30];
let tabSlotsDispo = []; // Clés (colonne * 10 + ligne, voir fonctions.js) des 40 slots (5 colonnes × 8 lignes) encore libres pour poser une tourelle
let magasins;
let progressCraftTourelles = [];

// Difficulté par type d'ennemi [Chauve-souris, Loup-garou, Zombie, Momie] utilisée par vaguesInfinies.js
let diffictultesENN = [2, 2, 2, 3, 4];
let caracteristiquesENN = [22, 11, 21, 12, 12];
let taillesImagesENN = [1, 1, 1, 1, 3];

// Tourelles posées sur le terrain (tourelles.js) et leurs capacités associées (capacites.js)
let tabTourelles = [];
let tabCapacites = [];
let imgCapacites = ["degatsAmeliores.png", "folie.png"];
let capaciteJoueur = null;

// Gestion du décor et de la brume (classes définies dans terrain.js)
let terrain;
let brume;
let seedTerrain = 42;

// Variables de la barre de chargement (lancée quand on clique sur "COMMENCER" dans intro.js)
let currentLoadStep = 0;
let stepProgress = 0;
let frameCounterFor1Percent = 0;
let loadingTermine = false;
let assetLoadStarted = [false, false, false];
let fadeLance = false;

let cycle;

// Réglages et stock des minerais du joueur (utilisés dans minerai.js et magasin.js)
let rocherX = 100;
let rocherY = 75;
let imgMinerai;

let imgMinerais = ["acier.png", "diamant.png"];
let rareteMinerais = [20, 12];
let divisionTailleMinerais = [9, 60];
let mineraiGestion;
let nomsMinerais = ["Acier", "Minerai de diamant"];

let mineraisJoueur = [1000000, 1005620000]; // Stock du joueur : [Acier, Minerai de diamant]

// Textes affichés sur la barre de chargement pendant l'intro
let nomsEtapes = [
  "Chargement des sons",
  "Chargement des images",
  "Chargement des polices",
  "Chargement de la sauvegarde",
  "Chargement des langues",
  "Chargement des paramètres",
  "Chargement de la carte"
];

// ============================================================
// CHARGEMENT DES SONS, IMAGES ET POLICES
// ============================================================

// Joue le son de clic des boutons (appelée par tous les écrans : menu, aide, réglages, crédits, jeu, victoire, défaite)
const CHEMIN_SON_CLIC = "assets/Sons/Clic boutons.mp3";
let audioClicSecours = null;

function jouerSonClic() {
  let joue = false;

  // 1. Lecture via p5.sound (GAudios, sinon lecture directe)
  if (sonClic) {
    try {
      if (gAudios) {
        gAudios.jouerSuperposition(sonClic, true, { maxInstances: 4 });
      } else {
        sonClic.play();
      }
      joue = true;
    } catch (e) {
      console.error("[Audio] Erreur à la lecture du son de clic :", e);
    }
  }

  // 2. Secours : balise audio HTML5 si p5.sound n'a pas pu charger ou lire le son
  if (!joue) {
    try {
      if (!audioClicSecours) {
        audioClicSecours = new Audio(encodeURI(CHEMIN_SON_CLIC));
        audioClicSecours.preload = "auto";
      }
      const instance = audioClicSecours.cloneNode();
      instance.volume = 1;
      const promesse = instance.play();
      if (promesse && typeof promesse.catch === "function") {
        promesse.catch((err) => console.warn("[Audio] Clic (secours) bloqué :", err));
      }
    } catch (e) {
      console.error("[Audio] Son de clic indisponible (" + CHEMIN_SON_CLIC + ") :", e);
    }
  }
}

// Lance (une seule fois) la musique d'intro : appelée à la fin du chargement ET au clic sur "COMMENCER"
// (le clic est un geste utilisateur : il débloque l'AudioContext, que les navigateurs bloquent avant)
function lancerMusiqueIntro() {
  if (!musIntro || typeof musIntro.play !== "function") return;
  if (sonPlay != true || enIntro != true || fadeLance) return;
  if (typeof musIntro.isPlaying === "function" && musIntro.isPlaying()) return;

  let volIntro = (typeof introJeu !== "undefined" && introJeu && typeof introJeu._obtenirVolumeMaxIntro === "function")
    ? introJeu._obtenirVolumeMaxIntro()
    : 0.62;

  const jouer = () => {
    if (!musIntro || sonPlay != true || enIntro != true || fadeLance) return;
    if (typeof musIntro.isPlaying === "function" && musIntro.isPlaying()) return;

    if (typeof introJeu !== "undefined" && introJeu && typeof introJeu._appliquerVolumeIntro === "function") {
      introJeu._appliquerVolumeIntro(volIntro);
    } else {
      if (typeof musIntro.setVolume === "function") musIntro.setVolume(volIntro);
      if (musIntro.elt && typeof musIntro.elt.volume === "number") musIntro.elt.volume = volIntro;
    }
    musIntro.play();
  };

  // Déverrouille l'AudioContext s'il est encore suspendu (politique autoplay des navigateurs)
  if (typeof getAudioContext === "function" && getAudioContext().state !== "running" && typeof userStartAudio === "function") {
    userStartAudio().then(jouer);
  } else {
    jouer();
  }
}

async function chargerSons() {
  if (sonsDejaLances) return;
  sonsDejaLances = true;

  // Charge un son en gérant les deux comportements possibles de loadSound() :
  // callback de succès OU promesse retournée (selon la version de p5.sound). Ne reste jamais bloqué.
  const chargerUnSon = (chemin) => new Promise((resolve) => {
    let termine = false;
    let minuteur = null;
    const finir = (son) => {
      if (termine) return;
      termine = true;
      if (minuteur) clearTimeout(minuteur);
      resolve(son || null);
    };
    minuteur = setTimeout(() => {
      console.error("Chargement audio trop long (abandon) :", chemin);
      finir(null);
    }, 30000);

    try {
      const res = loadSound(
        chemin,
        (son) => finir(son),
        (err) => {
          console.error("Erreur chargement audio :", chemin, err);
          finir(null);
        }
      );
      if (res && typeof res.then === "function") {
        res.then((son) => { if (son) finir(son); })
          .catch((err) => {
            console.error("Erreur chargement audio :", chemin, err);
            finir(null);
          });
      } else if (res && typeof res.isLoaded === "function" && res.isLoaded()) {
        finir(res);
      }
    } catch (e) {
      console.error("Exception au chargement audio :", chemin, e);
      finir(null);
    }
  });

  // Chaque son devient utilisable dès qu'il est prêt (sans attendre les autres)
  const chargerIntro = chargerUnSon("assets/Musiques/musiqueIntro.mp3").then((son) => {
    musIntro = son;
    if (!musIntro) console.warn("[Audio] Musique d'intro introuvable : assets/Musiques/musiqueIntro.mp3");
    // Si le joueur a déjà cliqué sur "COMMENCER" pendant le chargement, la musique démarre maintenant
    lancerMusiqueIntro();
  });
  const chargerClic = (async () => {
    let son = await chargerUnSon(CHEMIN_SON_CLIC);
    if (!son) son = await chargerUnSon(encodeURI(CHEMIN_SON_CLIC));
    sonClic = son;
    if (!sonClic) {
      console.warn("[Audio] Son de clic non chargé par p5.sound (" + CHEMIN_SON_CLIC + ") : lecture de secours HTML5 utilisée");
    } else {
      console.log("[Audio] Son de clic chargé, durée :", sonClic.duration());
    }
  })();
  const chargerSurvol = chargerUnSon("assets/Sons/Survol boutons.mp3").then((son) => {
    sonSurvBtn = son;
  });
  await Promise.all([chargerIntro, chargerClic, chargerSurvol]);

  for (let i = 0; i < cheminsMusiquesVictoire.length; i++) {
    if (cheminsMusiquesVictoire[i]) {
      musiquesVictoire[i] = await chargerUnSon(cheminsMusiquesVictoire[i]);
    }
  }

  for (let i = 0; i < cheminsMusiquesDefaite.length; i++) {
    if (cheminsMusiquesDefaite[i]) {
      musiquesDefaite[i] = await chargerUnSon(cheminsMusiquesDefaite[i]);
    }
  }
}

async function chargerImages() {
  imgCS = await loadImage("assets/Ennemis/bat.png");
  imgLG = await loadImage("assets/Ennemis/loupGarou.png");
  imgLGnuit = await loadImage("assets/Ennemis/hommeLoup.png");
  imgZB = await loadImage("assets/Ennemis/zombie.png");
  imgMM = await loadImage("assets/Ennemis/momie.png");
  imgSA = await loadImage("assets/Ennemis/archer.png");

  imgFleche = await loadImage("assets/Projectiles/fleche.png");

  imgTombe = await loadImage("assets/Effets_Ennemis/tombe.png");
  imgFeu = await loadImage("assets/Effets_Ennemis/feu.png");
  banniereGauche = await loadImage("assets/banniere/banniereGauche.png");

  for (let b = 0; b < imgMinerais.length; b++) {
    let mineraiChemin = "assets/Minerais/" + imgMinerais[b];
    imgMinerais[b] = await loadImage(mineraiChemin);
  }
  imgMinerai = await loadImage("assets/Minerais/acier.png");

  for (let b = 0; b < imgCapacites.length; b++) {
    let mineraiChemin = "assets/Capacites/" + imgCapacites[b];
    imgCapacites[b] = await loadImage(mineraiChemin);
  }

  mineraiGestion = new Minerai(true, 0, 0, null, 0, 0);
}

async function chargerPolices() {
  policeMenuI = await loadFont("assets/Polices/Police_1.ttf");
  Police_2 = await loadFont("assets/Polices/Police_2.ttf");
  Police_3 = await loadFont("assets/Polices/Police_3.ttf");
  Police_4 = await loadFont("assets/Polices/Police_4.ttf");
  Police_5 = await loadFont("assets/Polices/Police_5.ttf");
  Police_6 = await loadFont("assets/Polices/Police_6.ttf");
  Police_7 = await loadFont("assets/Polices/Police_7.ttf");
  Police_8 = await loadFont("assets/Polices/Police_8.ttf");
  Police_9 = await loadFont("assets/Polices/Police_9.ttf");
}

const LARGEUR_BASE_JEU = 1000;
const HAUTEUR_BASE_JEU = 600;
let cnvJeu;

// Adapte automatiquement la taille visuelle du jeu à la place disponible
function adapterTailleJeu() {
  if (!cnvJeu || !cnvJeu.elt) return;

  let dispoW = document.documentElement.clientWidth || window.innerWidth;
  let dispoH = document.documentElement.clientHeight || window.innerHeight;

  const parent = cnvJeu.elt.parentElement;
  if (parent && parent !== document.body && parent !== document.documentElement) {
    if (parent.clientWidth > 0 && parent.clientWidth < dispoW) {
      dispoW = parent.clientWidth;
    }
    if (parent.clientHeight > 0 && parent.clientHeight < dispoH) {
      dispoH = parent.clientHeight;
    }
  }

  const ratio = LARGEUR_BASE_JEU / HAUTEUR_BASE_JEU;
  let largeurCible = dispoW;
  let hauteurCible = dispoW / ratio;

  if (hauteurCible > dispoH) {
    hauteurCible = dispoH;
    largeurCible = dispoH * ratio;
  }

  cnvJeu.elt.style.width = Math.floor(largeurCible) + "px";
  cnvJeu.elt.style.height = Math.floor(hauteurCible) + "px";
  cnvJeu.elt.style.display = "block";
}

function initialiserAdaptationTaille() {
  document.documentElement.style.margin = "0";
  document.documentElement.style.padding = "0";
  document.documentElement.style.width = "100%";
  document.documentElement.style.height = "100%";
  document.documentElement.style.overflow = "hidden";
  document.documentElement.style.backgroundColor = "#000";

  document.body.style.margin = "0";
  document.body.style.padding = "0";
  document.body.style.width = "100%";
  document.body.style.height = "100%";
  document.body.style.overflow = "hidden";
  document.body.style.backgroundColor = "#000";
  document.body.style.display = "flex";
  document.body.style.justifyContent = "center";
  document.body.style.alignItems = "center";

  const parent = cnvJeu && cnvJeu.elt ? cnvJeu.elt.parentElement : null;
  if (parent && parent !== document.body) {
    parent.style.margin = "0";
    parent.style.padding = "0";
    parent.style.width = "100%";
    parent.style.height = "100%";
    parent.style.display = "flex";
    parent.style.justifyContent = "center";
    parent.style.alignItems = "center";
  }

  adapterTailleJeu();
  window.addEventListener("resize", adapterTailleJeu);
  document.addEventListener("fullscreenchange", adapterTailleJeu);
}

function windowResized() {
  adapterTailleJeu();
}

// ============================================================
// GESTION DE LA SAUVEGARDE, DU CHARGEMENT ET DE LA MIGRATION
// ============================================================

// Délègue la sauvegarde complète du jeu à Sauvegarde (sauvegarde.js)
function sauvegarderPartie() {
  if (typeof gestionSauvegarde !== "undefined" && gestionSauvegarde) {
    sauvegardeJeu = gestionSauvegarde.sauvegarderTout(vInf);
  }
}

// Supprime les balises HTML (<strong>, <em>...) des textes du pop-up de migration
function nettoyerBalisesPopUp(texte) {
  return String(texte || "").replace(/<[^>]*>/g, "");
}

// Découpe un texte en lignes selon une largeur maximale en pixels
function decouperLignesPopUp(texte, maxLarg, taillePolice, police = "Georgia", stylePolice = NORMAL) {
  push();
  textFont(police);
  textStyle(stylePolice);
  textSize(taillePolice);

  let mots = nettoyerBalisesPopUp(texte).split(/\s+/);
  let lignes = [];
  let ligneCourante = "";

  for (let mot of mots) {
    if (!mot) continue;
    let test = ligneCourante ? ligneCourante + " " + mot : mot;
    if (textWidth(test) <= maxLarg) {
      ligneCourante = test;
    } else {
      if (ligneCourante) lignes.push(ligneCourante);
      ligneCourante = mot;
    }
  }
  if (ligneCourante) lignes.push(ligneCourante);
  pop();
  return lignes;
}

// Active le pop-up de migration p5.js sans interrompre la boucle draw()
function afficherPopUpMigration(config) {
  popUpMigrationConfig = config;
  popUpMigrationAnim = 0;
  popUpMigrationOuvert = true;
}

// Ferme le pop-up de migration p5.js et exécute l'action du bouton choisi
function fermerPopUpMigration(callbackChoix) {
  popUpMigrationOuvert = false;
  bloqueClicMigration = true;
  popUpMigrationConfig = null;
  zonesBoutonsPopUpMigration = { principal: null, secondaire: null };
  cursor(ARROW);

  if (typeof callbackChoix === "function") {
    callbackChoix();
  }
}

// Vérifie si la souris survole un bouton centré du pop-up de migration
function sourisSurBoutonPopUpMigration(btn) {
  if (!btn) return false;
  return (
    mouseX >= btn.x - btn.w / 2 &&
    mouseX <= btn.x + btn.w / 2 &&
    mouseY >= btn.y - btn.h / 2 &&
    mouseY <= btn.y + btn.h / 2
  );
}

// À appeler dans mousePressed() de sketch.js
function gererClicPopUpMigration() {
  if (!popUpMigrationOuvert || !popUpMigrationConfig) return false;

  if (sourisSurBoutonPopUpMigration(zonesBoutonsPopUpMigration.principal)) {
    jouerSonClic();

    fermerPopUpMigration(popUpMigrationConfig.boutonPrincipal.action);
    return true;
  }
  if (
    popUpMigrationConfig.boutonSecondaire &&
    sourisSurBoutonPopUpMigration(zonesBoutonsPopUpMigration.secondaire)
  ) {
    jouerSonClic();

    fermerPopUpMigration(popUpMigrationConfig.boutonSecondaire.action);
    return true;
  }
  return true; // Bloque tous les clics derrière la fenêtre
}

// À appeler à la fin de draw() dans sketch.js
function dessinerPopUpMigration() {
  if (!popUpMigrationOuvert || !popUpMigrationConfig) return;

  let cfg = popUpMigrationConfig;
  popUpMigrationAnim = lerp(popUpMigrationAnim, 1, 0.22);

  let estBleu = cfg.theme === "bleu";
  let cBordure = estBleu ? color(104, 168, 232) : color(212, 175, 55);
  let cBordureInt = estBleu ? color(155, 210, 255, 55) : color(255, 220, 110, 60);
  let cBadgeFond = estBleu ? color(104, 168, 232, 42) : color(212, 175, 55, 42);
  let cBadgeBord = estBleu ? color(145, 205, 255, 145) : color(255, 215, 90, 145);
  let cAccent = estBleu ? color(155, 208, 255) : color(255, 224, 115);
  let cLosange = estBleu ? color(124, 192, 255) : color(255, 215, 90);

  const w = min(width - 40, 590);
  const padX = 24;
  const innerW = w - padX * 2;

  // Pré-calcul des lignes pour ajuster automatiquement la hauteur de la modale
  let blocsParagraphes = (cfg.paragraphes || []).map(p =>
    decouperLignesPopUp(p, innerW, 13.5, "Georgia", NORMAL)
  );
  let blocsOptions = (cfg.detailsOptions || []).map(opt =>
    decouperLignesPopUp(opt, innerW - 24, 12.5, "Georgia", NORMAL)
  );

  let hCartes = (Array.isArray(cfg.cartes) && cfg.cartes.length > 0) ? 66 : 0;
  let hParagraphes = blocsParagraphes.reduce((acc, lignes) => acc + lignes.length * 18 + 8, 0);
  let hOptions = 0;
  if (blocsOptions.length > 0) {
    hOptions = 16 + blocsOptions.reduce((acc, lignes, idx) => acc + lignes.length * 17 + (idx > 0 ? 12 : 0), 0);
  }
  let hBoutons = 48;
  let h = 22 + 78 + (hCartes ? hCartes + 12 : 0) + hParagraphes + (hOptions ? hOptions + 14 : 0) + hBoutons + 22;

  const cx = width / 2;
  const cy = height / 2;
  const topY = cy - h / 2;

  push();

  // 1. Fond assombri sur tout l'écran
  rectMode(CORNER);
  noStroke();
  fill(6, 8, 15, 185 * popUpMigrationAnim);
  rect(0, 0, width, height);

  // Animation de zoom léger à l'ouverture
  translate(cx, cy);
  scale(0.92 + 0.08 * popUpMigrationAnim);
  translate(-cx, -cy);

  // 2. Fenêtre modale principale
  rectMode(CENTER);
  fill(16, 20, 34, 248);
  stroke(cBordure);
  strokeWeight(2);
  rect(cx, cy, w, h, 12);

  noFill();
  stroke(cBordureInt);
  strokeWeight(1);
  rect(cx, cy, w - 8, h - 8, 9);

  let curY = topY + 22;

  // 3. Badge supérieur
  textFont("sans-serif");
  textStyle(BOLD);
  textSize(10.5);
  let badgeTxt = nettoyerBalisesPopUp(cfg.badge).toUpperCase();
  let badgeW = textWidth(badgeTxt) + 24;
  rectMode(CENTER);
  fill(cBadgeFond);
  stroke(cBadgeBord);
  strokeWeight(1);
  rect(cx, curY + 11, badgeW, 22, 11);

  noStroke();
  fill(cAccent);
  textAlign(CENTER, CENTER);
  text(badgeTxt, cx, curY + 11);
  curY += 34;

  // 4. Titre principal
  textFont("Georgia");
  textStyle(BOLD);
  textSize(18.5);
  fill(cAccent);
  text(nettoyerBalisesPopUp(cfg.titre), cx, curY + 10);
  curY += 28;

  // 5. Séparateur avec losange central
  strokeWeight(1.5);
  for (let i = 0; i < 85; i++) {
    let alpha = map(i, 0, 85, 220, 0);
    stroke(red(cBordure), green(cBordure), blue(cBordure), alpha);
    line(cx - 12 - i, curY, cx - 13 - i, curY);
    line(cx + 12 + i, curY, cx + 13 + i, curY);
  }
  noStroke();
  translate(cx, curY);
  rotate(PI / 4);
  fill(cLosange);
  rectMode(CENTER);
  rect(0, 0, 7, 7, 1);

  pop();

  curY += 16;

  // 6. Cartes de résumé (2 ou 3 colonnes)
  if (hCartes > 0) {
    let nbCartes = cfg.cartes.length;
    let gapCartes = 10;
    let cardW = (innerW - gapCartes * (nbCartes - 1)) / nbCartes;
    let startX = cx - innerW / 2 + cardW / 2;

    for (let i = 0; i < nbCartes; i++) {
      let c = cfg.cartes[i];
      let cardX = startX + i * (cardW + gapCartes);
      let cardCy = curY + hCartes / 2;

      push();

      rectMode(CENTER);
      fill(9, 12, 22, 230);
      stroke(red(cBordure), green(cBordure), blue(cBordure), 85);
      strokeWeight(1);
      rect(cardX, cardCy, cardW, hCartes, 8);

      noStroke();
      textAlign(CENTER, CENTER);

      textFont("sans-serif");
      textStyle(BOLD);
      textSize(9.5);
      fill(169, 161, 140);
      text(nettoyerBalisesPopUp(c.label).toUpperCase(), cardX, cardCy - 19);

      textFont("Georgia");
      textStyle(BOLD);
      textSize(15);
      fill(cAccent);
      text(nettoyerBalisesPopUp(c.valeur), cardX, cardCy + 1);

      if (c.detail) {
        textFont("sans-serif");
        textStyle(NORMAL);
        textSize(10.5);
        fill(207, 198, 176);
        text(nettoyerBalisesPopUp(c.detail), cardX, cardCy + 20);
      }

      pop();
    }
    curY += hCartes + 12;
  }

  push();

  // 7. Paragraphes explicatifs
  textFont("Georgia");
  textStyle(NORMAL);
  textSize(13.5);
  textAlign(LEFT, TOP);
  noStroke();
  fill(223, 214, 192);

  for (let lignes of blocsParagraphes) {
    for (let ligne of lignes) {
      text(ligne, cx - innerW / 2, curY);
      curY += 18;
    }
    curY += 8;
  }

  pop();

  // 8. Encadré des options avec barre verticale colorée à gauche
  if (hOptions > 0) {
    let optX = cx - innerW / 2;

    push();

    rectMode(CORNER);
    fill(10, 13, 24, 195);
    noStroke();
    rect(optX, curY, innerW, hOptions, 0, 6, 6, 0);

    fill(cBordure);
    rect(optX, curY, 3.5, hOptions);

    let optY = curY + 8;
    textFont("Georgia");
    textStyle(NORMAL);
    textSize(12.5);
    textAlign(LEFT, TOP);

    for (let idx = 0; idx < blocsOptions.length; idx++) {
      if (idx > 0) {
        stroke(255, 255, 255, 22);
        strokeWeight(1);
        line(optX + 12, optY + 2, optX + innerW - 12, optY + 2);
        noStroke();
        optY += 12;
      }
      fill(211, 201, 178);
      for (let ligne of blocsOptions[idx]) {
        text(ligne, optX + 14, optY);
        optY += 17;
      }
    }

    pop();

    curY += hOptions + 14;
  }

  // 9. Boutons d'action en bas
  let btnY = curY + hBoutons / 2;
  let aSecondaire = Boolean(cfg.boutonSecondaire);
  let gapBtn = 12;
  let btnW = aSecondaire ? (innerW - gapBtn) / 2 : min(320, innerW);

  zonesBoutonsPopUpMigration.secondaire = aSecondaire
    ? { x: cx - btnW / 2 - gapBtn / 2, y: btnY, w: btnW, h: hBoutons }
    : null;
  zonesBoutonsPopUpMigration.principal = aSecondaire
    ? { x: cx + btnW / 2 + gapBtn / 2, y: btnY, w: btnW, h: hBoutons }
    : { x: cx, y: btnY, w: btnW, h: hBoutons };

  let surSec = sourisSurBoutonPopUpMigration(zonesBoutonsPopUpMigration.secondaire);
  let surPri = sourisSurBoutonPopUpMigration(zonesBoutonsPopUpMigration.principal);

  if (aSecondaire) {
    let bSec = zonesBoutonsPopUpMigration.secondaire;

    push();

    rectMode(CENTER);
    fill(surSec ? color(37, 49, 77) : color(26, 34, 54));
    stroke(surSec ? color(155, 208, 255) : color(115, 165, 215, 155));
    strokeWeight(1.5);
    rect(bSec.x, bSec.y, bSec.w, bSec.h, 7);

    noStroke();
    textAlign(CENTER, CENTER);
    textFont("Georgia");
    textStyle(BOLD);
    textSize(13);
    fill(surSec ? color(234, 245, 255) : color(197, 224, 250));
    text(nettoyerBalisesPopUp(cfg.boutonSecondaire.texte), bSec.x, bSec.y - (cfg.boutonSecondaire.sousTexte ? 8 : 0));

    if (cfg.boutonSecondaire.sousTexte) {
      textFont("sans-serif");
      textStyle(NORMAL);
      textSize(10.5);
      fill(185, 205, 228, 220);
      text(nettoyerBalisesPopUp(cfg.boutonSecondaire.sousTexte), bSec.x, bSec.y + 10);
    }

    pop();
  }

  let bPri = zonesBoutonsPopUpMigration.principal;
  push();

  rectMode(CENTER);
  if (estBleu) {
    fill(surPri ? color(39, 79, 130) : color(29, 60, 99));
    stroke(surPri ? color(168, 216, 255) : color(104, 168, 232));
  } else {
    fill(surPri ? color(99, 62, 36) : color(75, 47, 27));
    stroke(surPri ? color(255, 230, 128) : color(212, 175, 55));
  }
  strokeWeight(1.5);
  rect(bPri.x, bPri.y, bPri.w, bPri.h, 7);

  noStroke();
  textAlign(CENTER, CENTER);
  textFont("Georgia");
  textStyle(BOLD);
  textSize(13);
  fill(estBleu ? (surPri ? color(255) : color(214, 236, 255)) : (surPri ? color(255, 244, 184) : color(255, 222, 115)));
  text(nettoyerBalisesPopUp(cfg.boutonPrincipal.texte), bPri.x, bPri.y - (cfg.boutonPrincipal.sousTexte ? 8 : 0));

  if (cfg.boutonPrincipal.sousTexte) {
    textFont("sans-serif");
    textStyle(NORMAL);
    textSize(10.5);
    fill(estBleu ? color(210, 232, 255, 225) : color(245, 225, 170, 225));
    text(nettoyerBalisesPopUp(cfg.boutonPrincipal.sousTexte), bPri.x, bPri.y + 10);
  }

  cursor(surPri || surSec ? HAND : ARROW);
  pop();
}

// Initialise la vague appropriée (prioritaire, officielle ou infinie) et met le jeu en pause avant lancement
function demarrerVagueApresChargement() {
  if (!vInf) {
    vInf = new VInfinie();
  }

  if (CONFIG_VAGUES_PRIORITAIRES.length > 0) {
    modeVague = (v.nVague > CONFIG_VAGUES.length) ? 2 : 0;
    let premierePrio = CONFIG_VAGUES_PRIORITAIRES[0];
    v.pause = true;
    initSpawn(v.nVague, premierePrio.quantites, premierePrio.delaiMin, premierePrio.delaiMax);
  } else if (v.nVague <= CONFIG_VAGUES.length) {
    if (modeVague !== 1 && modeVague !== 2) {
      modeVague = 0;
    }
    let cfg = CONFIG_VAGUES[v.nVague - 1];
    v.pause = true;
    initSpawn(v.nVague, cfg.quantites, cfg.delaiMin, cfg.delaiMax);
  } else {
    modeVague = 2;
    v.nVague -= 1;
    vInf.vagueInitie = false;
    vInf.update();
    v.pause = true;
    initSpawn(v.nVague, vInf.configVagueGEN, vInf.dernVDEV.delaiMin, vInf.dernVDEV.delaiMax);
  }

  if (typeof gestionSauvegarde !== "undefined" && gestionSauvegarde && typeof gestionSauvegarde.verifierChangement === "function") {
    gestionSauvegarde.verifierChangement();
  }
}

// Charge la sauvegarde JSON via sauvegarde.js et vérifie la compatibilité avec CONFIG_VAGUES
function chargerEtVerifierSauvegarde() {
  sauvegardeChargee = true;

  if (!vInf) {
    vInf = new VInfinie();
  }

  let dernVDEV = CONFIG_VAGUES[CONFIG_VAGUES.length - 1];
  let difficulteVDEV = vInf.calculerDifficulteVague(dernVDEV);
  vInf.dernVDEV = dernVDEV;
  vInf.difficulteVDEV = difficulteVDEV;

  if (typeof gestionSauvegarde !== "undefined" && gestionSauvegarde) {
    sauvegardeJeu = gestionSauvegarde.chargerTout();
  }

  // Aucune sauvegarde JSON existante : on démarre une partie neuve
  if (!sauvegardeJeu || !sauvegardeJeu.progression) {
    if (typeof gestionSauvegarde !== "undefined" && gestionSauvegarde && typeof gestionSauvegarde.verifierChangement === "function") {
      gestionSauvegarde.verifierChangement();
    }
    return;
  }

  const progVagues = sauvegardeJeu.progression.vagues;
  const progInf = sauvegardeJeu.progression.vaguesInfinies;
  const compat = progInf.compatibilite;

  const vagueSauvegardee = progVagues.numeroVagueActuelle || 1;
  const nbVaguesDevSauvegardees = compat.nbVaguesDevLorsSauvegarde || CONFIG_VAGUES.length;
  const diffSauvegarde = compat.difficulteReference || 0;
  const estVagueInfinie = Boolean(compat.estVagueInfinie);
  const quantitesSauvegardees = (progInf.compositionVague && Array.isArray(progInf.compositionVague.quantitesParEnnemi))
    ? [...progInf.compositionVague.quantitesParEnnemi]
    : [0, 0, 0, 0];

  // Restaure la file de vagues prioritaires enregistrée dans la sauvegarde JSON
  if (CONFIG_VAGUES_PRIORITAIRES.length === 0 && progVagues.filePrioritaire) {
    if (Array.isArray(progVagues.filePrioritaire.vaguesEnAttente)) {
      CONFIG_VAGUES_PRIORITAIRES = progVagues.filePrioritaire.vaguesEnAttente.map(vp =>
        creerElementVaguePrioritaire(
          vp.quantites || [0, 0, 0, 0],
          vp.delaiMin ?? 80,
          vp.delaiMax ?? 90,
          vp.type ?? 4,
          vp.niveauAffiche ?? 1,
          vp.typeAffiche
        )
      );
    }
    if (typeof progVagues.filePrioritaire.vagueRepriseApresPrioritaires === "number" &&
      progVagues.filePrioritaire.vagueRepriseApresPrioritaires > 0) {
      nVagueApresPrioritaires = progVagues.filePrioritaire.vagueRepriseApresPrioritaires;
    }
  }

  if (CONFIG_VAGUES_PRIORITAIRES.length > 0) {
    v.nVague = vagueSauvegardee;
    demarrerVagueApresChargement();
    return;
  }

  // Difficulté théorique attendue pour le numéro de vague sauvegardé selon CONFIG_VAGUES actuel
  let difficulteAttendue = Math.ceil(
    (difficulteVDEV + 10 * Math.floor((vagueSauvegardee - CONFIG_VAGUES.length) / 6)) / 10
  ) * 10;

  if (!estVagueInfinie) {
    // Sauvegarde d'une vague officielle (mode non infini)
    v.nVague = constrain(vagueSauvegardee, 1, CONFIG_VAGUES.length);
    demarrerVagueApresChargement();
  } else if (difficulteAttendue != diffSauvegarde || CONFIG_VAGUES.length != nbVaguesDevSauvegardees) {
    // Décalage détecté entre la sauvegarde infinie et CONFIG_VAGUES (ajout ou modification de vagues devs)
    vInf.vObsolete = vagueSauvegardee;

    let nbNouvellesVaguesDev = Math.max(0, CONFIG_VAGUES.length - nbVaguesDevSauvegardees);

    let estRattrapeByDev = (difficulteVDEV > diffSauvegarde) ||
      (nbNouvellesVaguesDev > 0 && difficulteVDEV >= diffSauvegarde);

    if (estRattrapeByDev) {
      // Cas 1 (thème or) : la difficulté des vagues officielles atteint ou dépasse celle de la sauvegarde
      let indexDebutRecherche = (nbNouvellesVaguesDev > 0) ? nbVaguesDevSauvegardees : 0;
      vInf.vInsertion = CONFIG_VAGUES.length - 1;

      for (let i = indexDebutRecherche; i < CONFIG_VAGUES.length; i++) {
        if (vInf.calculerDifficulteVague(CONFIG_VAGUES[i]) >= diffSauvegarde) {
          vInf.vInsertion = i;
          break;
        }
      }

      let vagueDevAdaptee = vInf.vInsertion + 1;
      let diffVagueDevAdaptee = vInf.calculerDifficulteVague(CONFIG_VAGUES[vInf.vInsertion]);
      let premiereNouvelleVagueDev = (nbNouvellesVaguesDev > 0) ? (nbVaguesDevSauvegardees + 1) : 1;
      let diffPremiereNouvelleDev = vInf.calculerDifficulteVague(CONFIG_VAGUES[premiereNouvelleVagueDev - 1]);

      afficherPopUpMigration({
        theme: "or",
        badge: "Mise à jour des vagues développeurs",
        titre: "Votre progression a été rattrapée !",
        cartes: [
          {
            label: "Vague sauvegardée",
            valeur: "Vague " + vInf.vObsolete,
            detail: "Difficulté : " + diffSauvegarde
          },
          {
            label: "1ère nouvelle vague dev",
            valeur: "Vague " + premiereNouvelleVagueDev,
            detail: "Difficulté : " + diffPremiereNouvelleDev
          },
          {
            label: "Vague dev adaptée",
            valeur: "Vague " + vagueDevAdaptee,
            detail: "Difficulté : " + diffVagueDevAdaptee
          }
        ],
        paragraphes: [
          `Les développeurs ont ajouté ou renforcé des vagues officielles dont la difficulté rattrape désormais votre <strong>vague générée sauvegardée n°${vInf.vObsolete}</strong> (difficulté ${diffSauvegarde}).`
        ],
        detailsOptions: [
          `<strong>• Accepter la migration transitionnelle :</strong> vous terminez d'abord votre vague sauvegardée (marquée <em>« Vague obsolète »</em>), puis vous passez directement à la <strong>vague développeur n°${vagueDevAdaptee}</strong> (niveau de difficulté adapté).`,
          `<strong>• Refuser la migration :</strong> votre vague sauvegardée est ignorée et vous êtes redirigé vers la <strong>vague développeur n°${premiereNouvelleVagueDev}</strong> pour refaire toutes les nouvelles vagues depuis le début, même si les premières sont plus faciles.`
        ],
        boutonSecondaire: {
          texte: "Refuser la migration",
          sousTexte: `Reprendre à la vague ${premiereNouvelleVagueDev} et tout refaire`,
          action: () => {
            CONFIG_VAGUES_PRIORITAIRES = [];
            nVagueApresPrioritaires = 0;
            v.nVague = premiereNouvelleVagueDev;
            demarrerVagueApresChargement();
          }
        },
        boutonPrincipal: {
          texte: "Accepter la migration transitionnelle",
          sousTexte: `Jouer la vague ${vInf.vObsolete} puis passer à la vague ${vagueDevAdaptee}`,
          action: () => {
            CONFIG_VAGUES_PRIORITAIRES = [
              creerElementVaguePrioritaire(
                quantitesSauvegardees,
                80,
                90,
                2,
                vInf.vObsolete,
                "Vague obsolète"
              )
            ];
            nVagueApresPrioritaires = vagueDevAdaptee;
            v.nVague = vagueDevAdaptee;
            demarrerVagueApresChargement();
          }
        }
      });
    } else {
      // Cas 2 (thème bleu) : la sauvegarde reste plus difficile que toutes les vagues officielles
      let nVagueGenereeCible = CONFIG_VAGUES.length + 1;
      while (true) {
        let nVagueInfTemp = nVagueGenereeCible - CONFIG_VAGUES.length;
        let diffTotTemp = Math.ceil((difficulteVDEV + 10 * Math.floor(nVagueInfTemp / 6)) / 10) * 10;
        if (diffTotTemp >= diffSauvegarde) {
          break;
        }
        nVagueGenereeCible++;
        if (nVagueGenereeCible > 1000) break;
      }

      let diffGenereeAdaptee = Math.ceil(
        (difficulteVDEV + 10 * Math.floor((nVagueGenereeCible - CONFIG_VAGUES.length) / 6)) / 10
      ) * 10;

      let cartesResume = [
        {
          label: "Ancienne sauvegarde",
          valeur: "Vague " + vInf.vObsolete,
          detail: "Difficulté : " + diffSauvegarde
        },
        {
          label: "Vague générée adaptée",
          valeur: "Vague " + nVagueGenereeCible,
          detail: "Nouvelle difficulté : " + diffGenereeAdaptee
        }
      ];

      if (nbNouvellesVaguesDev > 0) {
        let debutNouv = nbVaguesDevSauvegardees + 1;
        let finNouv = CONFIG_VAGUES.length;
        cartesResume.push({
          label: "Nouvelles vagues devs",
          valeur: debutNouv === finNouv ? ("Vague " + debutNouv) : ("Vagues " + debutNouv + " à " + finNouv),
          detail: nbNouvellesVaguesDev + (nbNouvellesVaguesDev > 1 ? " vagues ajoutées" : " vague ajoutée")
        });
      }

      let detailsOptions = [
        `<strong>• Redirection immédiate :</strong> vous poursuivez directement votre partie sur la <strong>vague générée adaptée n°${nVagueGenereeCible}</strong>.`
      ];
      if (nbNouvellesVaguesDev > 0) {
        let debutNouv = nbVaguesDevSauvegardees + 1;
        let finNouv = CONFIG_VAGUES.length;
        let plageTexte = debutNouv === finNouv
          ? `la nouvelle vague développeur n°${debutNouv}`
          : `toutes les nouvelles vagues développeurs (${debutNouv} à ${finNouv})`;
        detailsOptions.push(
          `<strong>• Découvrir les nouvelles vagues :</strong> vous jouez d'abord ${plageTexte}, puis vous êtes automatiquement redirigé vers la <strong>vague générée n°${nVagueGenereeCible}</strong>.`
        );
      }

      afficherPopUpMigration({
        theme: "bleu",
        badge: "Recalibrage des vagues générées",
        titre: "Redirection vers une vague générée adaptée",
        cartes: cartesResume,
        paragraphes: [
          `Suite à une mise à jour des vagues développeurs, l'équilibrage et la numérotation des vagues infinies ont évolué. Votre <strong>vague sauvegardée n°${vInf.vObsolete}</strong> (difficulté ${diffSauvegarde}) reste plus difficile que l'ensemble des vagues développeurs et n'a pas été rattrapée.`
        ],
        detailsOptions: detailsOptions,
        boutonSecondaire: nbNouvellesVaguesDev > 0 ? {
          texte: "Faire les nouvelles vagues devs",
          sousTexte: `Puis redirection vers la vague générée ${nVagueGenereeCible}`,
          action: () => {
            CONFIG_VAGUES_PRIORITAIRES = [];
            for (let i = nbVaguesDevSauvegardees; i < CONFIG_VAGUES.length; i++) {
              CONFIG_VAGUES_PRIORITAIRES.push(
                creerElementVaguePrioritaire(
                  CONFIG_VAGUES[i].quantites,
                  CONFIG_VAGUES[i].delaiMin,
                  CONFIG_VAGUES[i].delaiMax,
                  1,
                  i + 1,
                  false
                )
              );
            }
            nVagueApresPrioritaires = nVagueGenereeCible;
            v.nVague = nbVaguesDevSauvegardees;
            demarrerVagueApresChargement();
          }
        } : null,
        boutonPrincipal: {
          texte: `Aller immédiatement à la vague ${nVagueGenereeCible}`,
          sousTexte: "Rejoindre directement la vague générée adaptée",
          action: () => {
            CONFIG_VAGUES_PRIORITAIRES = [];
            nVagueApresPrioritaires = 0;
            v.nVague = nVagueGenereeCible;
            demarrerVagueApresChargement();
          }
        }
      });
    }
  } else {
    v.nVague = vagueSauvegardee;
    demarrerVagueApresChargement();
  }
}

// ============================================================
// INITIALISATION ET BOUCLE PRINCIPALE DU JEU
// ============================================================

// Initialisation du canvas, des instances et du chargement rapide si le skip dev est actif
async function setup() {
  cnvJeu = createCanvas(LARGEUR_BASE_JEU, HAUTEUR_BASE_JEU);
  initialiserAdaptationTaille();

  // Les polices servent dès l'écran d'accueil : elles doivent être chargées avant le premier draw()
  await chargerPolices();

  reinitialiserSlotsDispo();

  gAudios = new GAudios();
  assetLoadStarted[0] = true;
  chargerSons();

  introJeu = new Intro();
  magasins = new Magasin(tabNoms, tabDegats, tabPrix, tabPrixCapa, tabSlotsDispo, tabTempsCraft);
  menu = new Hub();
  aide = new Aide();
  credits = new Credits();
  commandes = new Commandes();
  reglages = new Reglages();

  victoireJeu = new Victoire();
  defaiteJeu = new Defaite();

  vInf = new VInfinie();

  cycle = new cycleJourNuit();

  capaciteJoueur = new Capacite(1, 0, null);

  if (typeof gestionSauvegarde !== "undefined" && gestionSauvegarde) {
    sauvegardeJeu = gestionSauvegarde.chargerTout();
  }

  if (skipIntroEtMenu || skipIntroSeule) {
    chargerSons();
    await chargerImages();

    terrain = new Terrain(largeurTerrain(), height, seedTerrain);
    let gardeFouTerrain = 0;
    while (!terrain.estPret && gardeFouTerrain < 100) {
      terrain.genererProgressivement();
      gardeFouTerrain++;
    }
    brume = new BrumeManager(largeurTerrain(), height);
    scrollTerrain = scrollTerrainMin(); // la partie commence face au château

    currentLoadStep = 6;
    stepProgress = 100;
    loadingTermine = true;

    if (skipIntroEtMenu) {
      enMenuIntro = false;
      enIntro = false;
      enJeu = true;
      if (introJeu && typeof introJeu.resetPourNouvellePartie === "function") {
        introJeu.resetPourNouvellePartie();
      }
      if (introJeu) {
        introJeu.gameRevealAlpha = 0;
      }
    }
  }
}

// Boucle principale du jeu (cadencée à affichageFPS, avec deltemps calé sur vitesseRefFPS)
function draw() {
  if (menuPrinc && menuPrinc.ouvert) {
    menuPrinc.afficher();
    return;
  }

  chrono8 += 1 * deltemps * vitJeu;

  background(0);

  // Secousse de caméra appliquée uniquement au plateau et à l'UI en jeu (pas aux écrans pleins ni aux modales système)
  push();
  if (screenShakeFrames > 0) {
    let offsetX = random(-shakeIntensity, shakeIntensity);
    let offsetY = random(-shakeIntensity, shakeIntensity);
    translate(offsetX, offsetY);
    screenShakeFrames -= 1 * deltemps * vitJeu;
  }

  if (skipIntroSeule && enIntro == true && loadingTermine) {
    enIntro = false;
    enJeu = true;
    if (musIntro && typeof musIntro.stop === "function") {
      musIntro.stop();
    }
    if (introJeu && typeof introJeu.resetPourNouvellePartie === "function") {
      introJeu.resetPourNouvellePartie();
    }
    if (introJeu) {
      introJeu.gameRevealAlpha = 0;
    }
  }

  frameRate(affichageFPS);
  deltemps = Math.min(deltaTime / (1000 / vitesseRefFPS), 3);

  if (enMenuIntro == true) {
    introJeu.afficherMenu();
    aide.afficher();
    reglages.afficher();
    if (credits) credits.gerer();
  } else if (enIntro == true && enJeu == false) {
    introJeu.afficherCinematique();
  } else if (enIntro == false && enJeu == false) {
    finIntro();
  } else if (enIntro == false && enJeu == true) {
    jeu();
  }

  pop();

  if (enIntro == true && !loadingTermine) {
    mettreAJourChargement();
  }

  // CALQUE 6 : Transitions plein écran et cinématiques de fin (victoire / défaite)
  if (enJeu == true) {
    if (introJeu) {
      introJeu.afficherTransitionJeu();
    }

    let dtAudioFin = (typeof deltemps !== "undefined" && deltemps > 0)
      ? min(deltemps / vitesseRefFPS, 0.05)
      : (1 / 60);
    if (victoireJeu && !victoireJeu.actif && victoireJeu.musique && victoireJeu.musique.actif) {
      victoireJeu.musique.mettreAJour(dtAudioFin);
    }
    if (defaiteJeu && !defaiteJeu.actif && defaiteJeu.musique && defaiteJeu.musique.actif) {
      defaiteJeu.musique.mettreAJour(dtAudioFin);
    }

    if (defaiteJeu && defaiteJeu.actif) {
      defaiteJeu.afficher();
    } else if (victoireJeu && victoireJeu.actif) {
      victoireJeu.afficher();
    } else if (ui && ui.fin == true && victoireJeu) {
      victoireJeu.afficher();
    } else if (vieMur < 1 && defaiteJeu) {
      defaiteJeu.afficher();
    }

    if ((defaiteJeu && defaiteJeu.actif) || (victoireJeu && victoireJeu.actif)) {
      if (credits) credits.ouvert = false;
    }
  }

  // CALQUE 7 : Pop-ups système prioritaires (au-dessus de tout)
  if (ui) {
    ui.dessinerPopup();
  }

  dessinerPopUpMigration();
}

// Fait avancer les 7 étapes du chargement (0 à 6) une par une
function mettreAJourChargement() {
  let gererPause95a100 = function (prochaineEtapeCallback) {
    if (stepProgress < 95) {
      stepProgress += 2 * deltemps * vitJeu;
      if (stepProgress > 95) stepProgress = 95;
    } else {
      frameCounterFor1Percent += 1 * deltemps * vitJeu;
      if (frameCounterFor1Percent >= 6) {
        frameCounterFor1Percent = 0;
        stepProgress++;
      }
      if (stepProgress >= 100) {
        stepProgress = 0;
        currentLoadStep = prochaineEtapeCallback;
        frameCounterFor1Percent = 0;
      }
    }
  };

  if (currentLoadStep === 0) {
    if (!assetLoadStarted[0]) {
      assetLoadStarted[0] = true;
      chargerSons();
    }
    gererPause95a100(1);
  }
  else if (currentLoadStep === 1) {
    if (!assetLoadStarted[1]) {
      assetLoadStarted[1] = true;
      chargerImages();
    }
    gererPause95a100(2);
  }
  else if (currentLoadStep === 2) {
    if (!assetLoadStarted[2]) {
      assetLoadStarted[2] = true;
      chargerPolices();
    }
    gererPause95a100(3);
  }
  else if (currentLoadStep === 3) {
    gererPause95a100(4);
  }
  else if (currentLoadStep === 4) {
    gererPause95a100(5);
  }
  else if (currentLoadStep === 5) {
    gererPause95a100(6);
    if (currentLoadStep === 6 && !terrain) {
      terrain = new Terrain(largeurTerrain(), height, seedTerrain);
      brume = new BrumeManager(largeurTerrain(), height);
      scrollTerrain = scrollTerrainMin(); // la partie commence face au château
    }
  }
  else if (currentLoadStep === 6) {
    if (terrain && !terrain.estPret) {
      terrain.genererProgressivement();
      stepProgress = Math.floor(map(terrain.etape, 0, 16, 0, 95));
      stepProgress = constrain(stepProgress, 0, 95);
    } else if (terrain && terrain.estPret) {
      if (stepProgress < 95) stepProgress = 95;

      frameCounterFor1Percent++;
      if (frameCounterFor1Percent >= 6) {
        frameCounterFor1Percent = 0;
        stepProgress++;
      }
      if (stepProgress >= 100) {
        stepProgress = 100;
        loadingTermine = true;
      }
    }
  }
}

// Fait défiler les crédits de fin ou le magasin avec la molette de la souris
function mouseWheel(event) {
  if (
    (ui && ui.popup && ui.popup.actif) ||
    (commandes && commandes.consoleOuvert) ||
    popUpMigrationOuvert ||
    (aide && aide.ouvert) ||
    (reglages && reglages.ouvert)
  ) {
    return;
  }

  if (credits && credits.ouvert) {
    credits.gererScroll(event);
    return false;
  }

  if (defaiteJeu && defaiteJeu.actif) {
    defaiteJeu.gererMolette(event);
    return false;
  }
  if (victoireJeu && victoireJeu.actif) {
    victoireJeu.gererMolette(event);
    return false;
  }
  if (ui && ui.fin == true) {
    if (victoireJeu) {
      victoireJeu.gererMolette(event);
    }
    return false;
  } else if (vieMur < 1) {
    if (defaiteJeu) {
      defaiteJeu.gererMolette(event);
    }
    return false;
  }

  if (magasins) {
    magasins.gererScroll(event);
  }
  return false;
}

// Gère tous les clics de la souris dans l'ordre strict des calques (Calque 7 -> Calque 1)
function mouseClicked() {
  if (menuPrinc && menuPrinc.ouvert == true) return;

  // CALQUE 5 : Fenêtres modales centrées (Aide / Réglages / Crédits) — bloquent tout clic derrière elles
  if (aide && aide.ouvert == true) {
    aide.gererClic(mouseX, mouseY);
    return;
  }

  if (reglages && reglages.ouvert == true) {
    reglages.gererClic(mouseX, mouseY);
    return;
  }

  if (credits && credits.ouvert == true) {
    credits.gererClic(mouseX, mouseY);
    return;
  }

  // CALQUE 7 : Pop-ups système et console
  if (ui && ui.popup && (ui.popup.actif || ui.popup.bloqueClicSuivant)) {
    ui.popup.bloqueClicSuivant = false;
    return;
  }

  if (bloqClic == true) {
    bloqClic = false;
    return;
  }

  if (popUpMigrationOuvert || bloqueClicMigration) {
    bloqueClicMigration = false;
    return;
  }

  if (commandes && commandes.consoleOuvert) return;

  // CALQUE 6 : Écrans cinématiques de fin et cinématique d'intro
  if (defaiteJeu && defaiteJeu.actif) {
    defaiteJeu.gererClic(mouseX, mouseY);
    return;
  }
  if (victoireJeu && victoireJeu.actif) {
    victoireJeu.gererClic(mouseX, mouseY);
    return;
  }
  if (ui && ui.fin == true) {
    if (victoireJeu) {
      victoireJeu.gererClic(mouseX, mouseY);
    }
    return;
  } else if (vieMur < 1) {
    if (defaiteJeu) {
      defaiteJeu.gererClic(mouseX, mouseY);
    }
    return;
  }

  if (jeuTermine == true || !magasins || !introJeu) return;

  if (introJeu.gererClic(mouseX, mouseY)) {
    return;
  }

  // Clics en jeu (ignorés tant que l'écran noir de début de partie est encore trop opaque)
  if (enJeu == true && introJeu.gameRevealAlpha < 180) {
    // CALQUE 4 : Panneaux latéraux droits (Menu, Magasin Tourelles, Magasin Capacités)
    if (menu && menu.ouvert == true) {
      if (verifContact(mouseX, mouseY, 0, 0, width - 270, 30, 40, 40) == true) {
        jouerSonClic();

        feOuvrir(1); // Ferme le menu
        return;
      } else if (verifContact(mouseX, mouseY, 0, 0, width - 150, height / 2 - 50, 280, 40) == true) {
        jouerSonClic();

        feOuvrir(2); // Ouvre le magasin des tourelles
        return;
      } else if (verifContact(mouseX, mouseY, 0, 0, width - 150, height / 2, 280, 40) == true) {
        jouerSonClic();

        feOuvrir(4); // Ouvre le magasin des capacités
        return;
      }
      // Bloque les clics dans la zone du panneau latéral menu (300 px à droite)
      if (mouseX >= width - 300) {
        return;
      }
    }

    if (magasins.ouvertTour == true && ui.placageTourelle == false) {
      if (magasins.ongletOuvert == 1) {
        for (let i = 0; i < magasins.tabNoms.length; i++) {
          let btnX = width - 132.5;
          let btnY = 200 * i + 220 + magasins.scrollY;
          let btnW = 100;
          let btnH = 35;

          if (verifContact(mouseX, mouseY, 0, 0, btnX, btnY, btnW, btnH) == true) {
            if (tabSlotsDispo.length > 0 && ui.placageTourelle == false) {
              jouerSonClic();

              magasins.key("achat" + (i + 1));
            }
            return;
          }
        }
      }

      // Bouton "X" pour fermer le magasin des tourelles
      if (verifContact(mouseX, mouseY, 0, 0, width - 220, 30, 40, 40) == true) {
        jouerSonClic();

        feOuvrir(2);
        return;
      }

      // Onglets "Tourelles" (1) et "Ressources" (2) en bas du magasin
      if (verifContact(mouseX, mouseY, 0, 0, width - 187.5, 1800 + magasins.scrollY, 125, 40) == true) {
        jouerSonClic();

        magasins.ongletOuvert = 1;
        return;
      } else if (verifContact(mouseX, mouseY, 0, 0, width - 62.5, 1800 + magasins.scrollY, 125, 40) == true) {
        jouerSonClic();

        magasins.ongletOuvert = 2;
        return;
      }

      // Bloque les clics dans le fond du magasin (250 px à droite)
      if (mouseX >= width - 250) {
        return;
      }
    } else if (magasins.ouvertCapa == true && ui.placageCapa == false) {
      let nbCapacites = capaciteJoueur ? capaciteJoueur.tabNiveauxNoms.length : 0;

      for (let i = 0; i < nbCapacites; i++) {
        let posY = 200 * i + 190 + magasins.scrollY;
        let btnY = posY + 42;
        let btnW = 92;
        let btnH = 34;
        let btnAcheterX = width - 183;
        let btnPlacerX = width - 82;

        if (verifContact(mouseX, mouseY, 0, 0, btnAcheterX, btnY, btnW, btnH) == true) {
          jouerSonClic();

          magasins.keyCapa("achatCapa" + (i + 1));
          return;
        }

        if (verifContact(mouseX, mouseY, 0, 0, btnPlacerX, btnY, btnW, btnH) == true) {
          jouerSonClic();

          magasins.keyCapa("placerCapa" + (i + 1));
          return;
        }
      }

      // Bouton "X" pour fermer le magasin des capacités
      if (verifContact(mouseX, mouseY, 0, 0, width - 220, 30, 40, 40) == true) {
        jouerSonClic();

        feOuvrir(4);
        return;
      }

      // Bloque les clics dans le fond du magasin (250 px à droite)
      if (mouseX >= width - 250) {
        return;
      }
    }

    // CALQUE 3 : Boutons fixes du HUD (Menu en haut à gauche, Play/Restart au centre)
    if (verifContact(mouseX, mouseY, 0, 0, 40, 40, 40, 40) == true) {
      jouerSonClic();

      feOuvrir(1);
      return;
    }

    if (verifContact(mouseX, mouseY, 0, 0, width / 2, 90, 40, 40) == true) {
      jouerSonClic();

      if (v.pause == true) {
        v.pause = false;
      } else {
        for (let i = v.tabEnnemi.length - 1; i >= 0; i--) {
          v.tabEnnemi.splice(i, 1);
          v.tabEnnemiViv.splice(i, 1);
        }
        for (let i = v.tabTombes.length - 1; i >= 0; i--) {
          v.tabTombes.splice(i, 1);
        }
        v.restart = true;
      }
      return;
    }

    // CALQUE 2 & 1 : Interactions en espace monde (pose capacité/tourelle, suppression, récolte minerai, tir)
    if (ui.placageCapa == true) {
      if (verifContact(sourisMondeX(), sourisMondeY(), 0, 0, ui.joueurCapaX + scrollTerrain, ui.joueurCapaY, 64, 64) == true) {
        jouerSonClic();

        magasins.placerCapacite("joueur", -1);
        return;
      }

      for (let k = 0; k < tabTourelles.length; k++) {
        if (tabTourelles[k].craftTermine == true) {
          let slotX = xSlotTourelle(tabTourelles[k].colonne) + scrollTerrain;
          let slotY = ySlotTourelle(tabTourelles[k].position);
          if (verifContact(sourisMondeX(), sourisMondeY(), 0, 0, slotX, slotY, 46, 46) == true) {
            jouerSonClic();

            magasins.placerCapacite("tourelle", k);
            return;
          }
        }
      }
      return;
    }

    if (ui.placageTourelle == true) {
      if (ui.caseDispo == true) {
        let colonnePosee = ui.colonne;
        let lignePosee = ui.case;
        jouerSonClic();

        magasins.placerTourelle();
        occuperSlot(colonnePosee, lignePosee);
      }
      return;
    }

    // Suppression d'une tourelle ou d'une capacité survolée en pause
    if (v.pause == true) {
      for (let i = tabTourelles.length - 1; i >= 0; i--) {
        if (verifContact(sourisMondeX(), sourisMondeY(), 0, 0, tabTourelles[i].posXTourelle() + scrollTerrain - 60, tabTourelles[i].position * 50 + 123, 70, 20) == true && tabTourelles[i].survol == true) {
          if (tabTourelles[i].confirmerSuppr == false) {
            jouerSonClic();

            tabTourelles[i].confirmerSuppr = true;
          } else {
            jouerSonClic();

            libererSlot(tabTourelles[i].colonne, tabTourelles[i].position);

            // Supprime également les pièges associés à ce générateur de pièges
            if (tabTourelles[i].mesPieges) {
              for (let p = tabProjectile.length - 1; p >= 0; p--) {
                if (tabTourelles[i].mesPieges.includes(tabProjectile[p])) {
                  tabProjectile.splice(p, 1);
                }
              }
            }

            let cleCraft = String(tabTourelles[i].position) + "_" + String(tabTourelles[i].colonne);
            let idxCraft = progressCraftTourelles.indexOf(cleCraft);
            if (idxCraft !== -1) {
              progressCraftTourelles.splice(idxCraft, 1);
            }
            tabTourelles.splice(i, 1);
            tabCapacites.splice(i, 1);
          }
          return;
        } else if (tabTourelles[i].capacite && tabTourelles[i].capacite.tabTypes) {
          for (let capacitePos = 0; capacitePos < tabTourelles[i].capacite.tabTypes.length; capacitePos++) {
            let posX = tabTourelles[i].posXTourelle() + scrollTerrain;
            let posY = tabTourelles[i].position * 50 + 100;

            let rayon = 38;
            let pasAngle = PI / 6;

            let typeCapa = tabTourelles[i].capacite.tabTypes[capacitePos];
            let indexType = typeCapa - 1;
            let angle = (capacitePos - (tabTourelles[i].capacite.tabTypes.length - 1) / 2) * pasAngle;
            let canonXFin = posX + cos(angle) * rayon;
            let canonYFin = posY + sin(angle) * rayon;

            push();
            textSize(10);
            let texteCap = tabTourelles[i].capacite.tabNiveauxNoms[indexType] + " " + tabTourelles[i].capacite.tabNiveaux[capacitePos];
            let ajout = textWidth(texteCap) * 1.2 + 26;
            pop();

            if (verifContact(sourisMondeX(), sourisMondeY(), 0, 0, canonXFin + ajout - 3, canonYFin, 16, 18) == true && tabTourelles[i].survolCapacite == capacitePos) {
              jouerSonClic();

              tabTourelles[i].capacite.tabTypes.splice(capacitePos, 1);
              tabTourelles[i].capacite.tabNiveaux.splice(capacitePos, 1);
              tabTourelles[i].capacite.mettreajour();
              tabTourelles[i].survolCapacite = -1;
              return;
            }
          }
        }
      }

      // Suppression d'une capacité sur le canon du joueur en pause
      if (capaciteJoueur && capaciteJoueur.tabTypes.length > 0) {
        let canonJoueurX = largeurTerrain() - 100 + scrollTerrain;
        let canonJoueurY = canonJoueurYActuel;
        let rayon = 38;
        let pasAngle = PI / 6;

        for (let capacitePos = 0; capacitePos < capaciteJoueur.tabTypes.length; capacitePos++) {
          let typeCapa = capaciteJoueur.tabTypes[capacitePos];
          let indexType = typeCapa - 1;
          let angle = (capacitePos - (capaciteJoueur.tabTypes.length - 1) / 2) * pasAngle;
          let canonJoueurXFin = canonJoueurX + cos(angle) * rayon;
          let canonJoueurYFin = canonJoueurY + sin(angle) * rayon;

          push();
          textSize(10);
          let texteCap = capaciteJoueur.tabNiveauxNoms[indexType] + " " + capaciteJoueur.tabNiveaux[capacitePos];
          let ajout = textWidth(texteCap) + 24;
          pop();

          let crossX = canonJoueurXFin - ajout + 1;
          if (verifContact(sourisMondeX(), sourisMondeY(), 0, 0, crossX, canonJoueurYFin, 16, 18) == true && capaciteJoueur.survolCapacite == capacitePos) {
            jouerSonClic();

            capaciteJoueur.tabTypes.splice(capacitePos, 1);
            capaciteJoueur.tabNiveaux.splice(capacitePos, 1);
            capaciteJoueur.mettreajour();
            capaciteJoueur.survolCapacite = -1;
            return;
          }
        }
      }
    }

    // Récolte d'un minerai au sol
    if (mineraiGestion && Array.isArray(mineraiGestion.minerais)) {
      for (let i = mineraiGestion.minerais.length - 1; i >= 0; i--) {
        let m = mineraiGestion.minerais[i];
        if (!m || !m.imgMinerai) continue;
        if (verifierClicFormePrecise(m.imgMinerai, m.x + scrollTerrain, m.y, m.imgMinerai.width / m.w, m.imgMinerai.height / m.h)) {
          mineraisJoueur[m.typeMinerai - 1] += 1;
          m.recupere = true;
          return;
        }
      }
    }

    // Tir manuel du canon du joueur (en coordonnées monde)
    if (chrono7 >= 30 && v.pause == false) {
      chrono7 = 0;
      couleur2 = color(125, 97, 65);
      let projJoueur = new Projectile(
        largeurTerrain() - 100 - taille / 2,
        constrain(sourisMondeY(), 150, 500),
        20,
        couleur2,
        1,
        capaciteJoueur ? capaciteJoueur.degatsActuels : 10,
        null
      );
      projJoueur.capacite = capaciteJoueur;
      tabProjectile.push(projJoueur);
    }
  }
}

// Gestion de la scrollbar du magasin quand on clique et glisse dessus (magasin.js)
function mouseWheel(event) {
  if (
    (ui && ui.popup && ui.popup.actif) ||
    (commandes && commandes.consoleOuvert) ||
    popUpMigrationOuvert ||
    (aide && aide.ouvert) ||
    (reglages && reglages.ouvert)
  ) {
    return;
  }

  if (credits && credits.ouvert) {
    credits.gererScroll(event);
    return false;
  }

  // ... laissez la suite de mouseWheel() inchangée
}

function mousePressed() {
  if (typeof getAudioContext === "function" && getAudioContext().state !== "running" && typeof userStartAudio === "function") {
    userStartAudio();
  }

  if (ui && ui.clicPopup()) {
    jouerSonClic();

    return;
  }
  if (gererClicPopUpMigration()) return;
  if ((commandes && commandes.consoleOuvert) || (aide && aide.ouvert) || (reglages && reglages.ouvert)) return;

  if (credits && credits.ouvert) {
    credits.verifierClic(mouseX, mouseY);
    return;
  }

  if (enJeu == true && magasins) {
    if (magasins.ouvertTour == true || magasins.ouvertCapa == true) {
      magasins.verifierClic(mouseX, mouseY);
    }
  }
}

function mouseReleased() {
  if ((ui && ui.popup && ui.popup.actif) || (commandes && commandes.consoleOuvert) || popUpMigrationOuvert) {
    return;
  }

  if (credits && (credits.ouvert || credits.enTrainDeScroller)) {
    credits.relacherClic();
    return;
  }

  if (magasins && magasins.enTrainDeScroller == true) {
    bloqClic = true;
  }

  if (enJeu == true && magasins) {
    if (magasins.ouvertTour == true || magasins.ouvertCapa == true) {
      magasins.relacherClic();
    }
  }
}

function mouseDragged() {
  if ((ui && ui.popup && ui.popup.actif) || (commandes && commandes.consoleOuvert) || popUpMigrationOuvert || (aide && aide.ouvert) || (reglages && reglages.ouvert)) {
    return;
  }

  if (credits && credits.ouvert) {
    credits.gererGlissement(mouseY);
    return;
  }

  if (enJeu == true && magasins) {
    if (magasins.ouvertTour == true || magasins.ouvertCapa == true) {
      magasins.gererGlissement();
    }
  }
}

// Cinématiques (Échap / S / Entrée) | Flèche gauche/droite : zoom | Échap : annule un placement ou ferme une fenêtre | 'S' : sauvegarde
function keyPressed() {
  if (
    (ui && ui.popup && ui.popup.actif) ||
    (commandes && commandes.consoleOuvert) ||
    popUpMigrationOuvert
  ) {
    return;
  }

  // Permet de fermer Aide, Réglages ou Crédits avec Échap avant de bloquer les autres touches
  if (keyCode === ESCAPE || keyCode === 27 || key === "Escape") {
    if (aide && aide.ouvert) {
      feOuvrir(3);
      cursor(ARROW);
      return false;
    }
    if (reglages && reglages.ouvert) {
      feOuvrir(5);
      cursor(ARROW);
      return false;
    }
    if (credits && credits.ouvert) {
      feOuvrir(6);
      cursor(ARROW);
      return false;
    }
  }

  if ((aide && aide.ouvert) || (reglages && reglages.ouvert) || (credits && credits.ouvert)) {
    return;
  }

  if (defaiteJeu && defaiteJeu.actif && defaiteJeu.gererTouche(keyCode)) {
    return false;
  }
  if (victoireJeu && victoireJeu.actif && victoireJeu.gererTouche(keyCode)) {
    return false;
  }
  if (ui && ui.fin == true && victoireJeu && victoireJeu.gererTouche(keyCode)) {
    return false;
  }
  if (vieMur < 1 && defaiteJeu && defaiteJeu.gererTouche(keyCode)) {
    return false;
  }

  if ((keyCode === LEFT_ARROW || keyCode === 37 || key === "ArrowLeft") && enJeu == true) {
    changerZoom(PAS_ZOOM); // flèche gauche : +10 sur la valeur du zoom, centré sur la souris
    return false;
  } else if ((keyCode === RIGHT_ARROW || keyCode === 39 || key === "ArrowRight") && enJeu == true) {
    changerZoom(-PAS_ZOOM); // flèche droite : -10 sur la valeur du zoom, centré sur la souris
    return false;
  } else if ((keyCode === ESCAPE || keyCode === 27 || key === "Escape") && enJeu == true) {
    if (ui && (ui.placageTourelle || ui.placageCapa)) {
      if (magasins) magasins.annulerPlacement();
      return false;
    }
    if (menu && menu.feOuverte !== 0) {
      menu.feOuverte = 0;
      return false;
    }
  } else if ((keyCode === 83 || key === "s" || key === "S") && enJeu == true && !ui.fin && vieMur >= 1 && !jeuTermine) {
    sauvegarderPartie();
  } else if ((keyCode === UP_ARROW || keyCode === 38) && enJeu == true) {
    scrollTerrain += 10;
    limiterScrollTerrain();
    return false;
  } else if ((keyCode === DOWN_ARROW || keyCode === 40) && enJeu == true) {
    scrollTerrain -= 10;
    limiterScrollTerrain();
    return false;
  }
}

// Raccourcis clavier (cinématiques de fin, console commandes.js, intro et actions en jeu)
function keyTyped() {
  if ((ui && ui.popup && ui.popup.actif) || (commandes && commandes.consoleOuvert) || popUpMigrationOuvert) {
    return;
  }

  if ((aide && aide.ouvert) || (reglages && reglages.ouvert) || (credits && credits.ouvert)) {
    return;
  }

  let codeTouche = keyCode || (key && key.length === 1 ? key.toUpperCase().charCodeAt(0) : 0);

  if (defaiteJeu && defaiteJeu.actif && defaiteJeu.gererTouche(codeTouche)) {
    return;
  }
  if (victoireJeu && victoireJeu.actif && victoireJeu.gererTouche(codeTouche)) {
    return;
  }
  if (ui && ui.fin == true && victoireJeu && victoireJeu.gererTouche(codeTouche)) {
    return;
  }
  if (vieMur < 1 && defaiteJeu && defaiteJeu.gererTouche(codeTouche)) {
    return;
  }

  if (keyCode === 191 || key === "/" || key === ":") {
    if (commandes) commandes.ouvrirConsole();
    return;
  } else if (jeuTermine == true) return;

  if (introJeu && introJeu.gererTouche(codeTouche)) {
    return;
  }

  if (enJeu != true) return;

  if (key === "t" || key === "T") {
    // Touche 'T' : ouvre ou ferme le magasin des tourelles
    feOuvrir(2);
  } else if (key === "m" || key === "M") {
    // Touche 'M' : ouvre ou ferme le menu
    feOuvrir(1);
  } else if (key === "r" || key === "R") {
    // Touche 'R' : régénère un nouveau décor (terrain.js)
    if (terrain) terrain.regenerer();
    return;
  } else if (key === " " || keyCode === 32) {
    // Espace : tire un projectile manuel avec le canon du joueur (en coordonnées monde)
    if (chrono7 >= 30 && v.pause == false) {
      chrono7 = 0;
      couleur2 = color(125, 97, 65);
      let projJoueur = new Projectile(
        largeurTerrain() - 100 - taille / 2,
        constrain(sourisMondeY(), 150, 500),
        20,
        couleur2,
        1,
        capaciteJoueur ? capaciteJoueur.degatsActuels : 10,
        null
      );
      projJoueur.capacite = capaciteJoueur;
      tabProjectile.push(projJoueur);
    }
  } else if (key === "v" || key === "V") {
    // Touche 'V' : lance la vague en pause ou recommence la vague en cours
    if (v.pause == true) {
      v.pause = false;
      return;
    } else if (v.pause == false) {
      for (let i = v.tabEnnemi.length - 1; i >= 0; i--) {
        v.tabEnnemi.splice(i, 1);
        v.tabEnnemiViv.splice(i, 1);
      }

      for (let i = v.tabTombes.length - 1; i >= 0; i--) {
        v.tabTombes.splice(i, 1);
      }

      v.restart = true;
      return;
    }
  }
}

// Prépare une nouvelle vague dans vagues.js et remet la vie du mur au max
function initSpawn(nb, cs, lg, t1, t2) {
  if (jeuTermine == true) return;

  vieMur = vieMurMax;
  tabProjectile = [];
  mineraiGestion.minerais = [];

  v.vagueTerminee = false;
  v.initSpawn(nb, cs, lg, t1, t2);
  if (ui) {
    ui.ennemisReste = v.ennemisRestants;
  }
}

// Fait apparaître les ennemis de la vague via vagues.js
function spawn() {
  if (jeuTermine == true) return;

  v.spawn();
}

// CALQUE 0 : Affiche le fond du jeu (terrain dans terrain.js + brume)
function scene() {
  background(0);

  if (terrain) terrain.afficher();
  if (brume) {
    brume.update();
    brume.afficher();
  }
}

// Boucle de jeu organisée par calques (Calque 0 -> Calque 5)
function jeu() {
  // Chargement initial de la sauvegarde et vérification de mise à jour des vagues développeurs
  if (!sauvegardeChargee) {
    chargerEtVerifierSauvegarde();
  }

  skipIntroSeule = true;

  // Choix du mode de jeu au début de la partie (une seule fois)
  if (!popupModeAffiche && !popUpMigrationOuvert && v.nVague <= CONFIG_VAGUES.length && (!introJeu || introJeu.gameRevealAlpha < 180)) {
    popupModeAffiche = true;
    ui.afficherPopup({
      titre: "Mode de jeu",
      message: "Souhaites-tu continuer en vagues infinies après la vague 8 ?",
      texteAnnuler: "Mode normal",
      texteConfirmer: "Vagues infinies",
      onAnnuler: () => {
        modeVague = 1; // Victoire directe après la vague 8
      },
      onConfirmer: () => {
        modeVague = 2; // Enchaîne sur les vagues infinies
      }
    });
  }

  // Le zoom s'applique à tout le monde (calques 0, 1 et 2), pas au HUD ni aux menus
  appliquerZoom();

  // CALQUE 0 : Décor, brume, minerais au sol et grille des slots (sous les tourelles auto)
  scene();

  if (mineraiGestion) {
    mineraiGestion.gestionMinerais();
  }

  ui.afficherSlots();

  if (chrono7 < 30) {
    chrono7 += 1 * deltemps * vitJeu;
  } else if (chrono7 > 30) {
    chrono7 = 30;
  }

  let ennemisActifs = 0;
  for (let e of v.tabEnnemi) {
    if (e.tombe == false) ennemisActifs++;
  }
  ui.ennemisReste = v.ennemisRestants + ennemisActifs;

  if (capaciteJoueur) {
    capaciteJoueur.mettreajour();
  }

  // CALQUE 1 : Entités de jeu (tourelles au-dessus des slots, projectiles, ennemis, canon du joueur)
  for (let i = tabTourelles.length - 1; i >= 0; i--) {
    tabTourelles[i].afficher();
    tabCapacites[i].mettreajour();
    tabTourelles[i].tirer();
    tabTourelles[i].verifierTouche();

    if (tabTourelles[i].existant == false) {
      libererSlot(tabTourelles[i].colonne, tabTourelles[i].position);

      if (tabTourelles[i].mesPieges) {
        for (let p = tabProjectile.length - 1; p >= 0; p--) {
          if (tabTourelles[i].mesPieges.includes(tabProjectile[p])) {
            tabProjectile.splice(p, 1);
          }
        }
      }

      let cleCraft = String(tabTourelles[i].position) + "_" + String(tabTourelles[i].colonne);
      let idxCraft = progressCraftTourelles.indexOf(cleCraft);
      if (idxCraft !== -1) {
        progressCraftTourelles.splice(idxCraft, 1);
      }
      tabTourelles.splice(i, 1);
      tabCapacites.splice(i, 1);
    }
  }

  for (let i = tabProjectile.length - 1; i >= 0; i--) {
    tabProjectile[i].afficher();
    tabProjectile[i].bouger();

    if (tabProjectile[i].vivant == false) {
      if (tabProjectile[i].type == 5) {
        tabProjectile[i].vivant = true;
      } else {
        tabProjectile.splice(i, 1);
      }
    }
  }

  for (let i = v.tabEnnemi.length - 1; i >= 0; i--) {
    v.tabEnnemi[i].afficher();
    v.tabEnnemi[i].bouger();

    if (v.tabEnnemi[i].vivant == false) {
      if (v.tabEnnemi[i].tuee == false && !v.tabEnnemi[i].estFou) {
        vieMur -= v.tabEnnemi[i].degats;
        v.tabEnnemi.splice(i, 1);
        v.tabTombes.splice(i, 1);
        v.tabEnnemiViv.splice(i, 1);
        declencherShake(8, 4);
      } else {
        v.tabEnnemi.splice(i, 1);
        v.tabTombes.splice(i, 1);
        v.tabEnnemiViv.splice(i, 1);
      }
    }
  }

  // Gestion de l'avancement des vagues (bloquée si le pop-up de migration attend un choix)
  if (!popUpMigrationOuvert) {
    let aDesVaguesPrioritaires = Array.isArray(CONFIG_VAGUES_PRIORITAIRES) && CONFIG_VAGUES_PRIORITAIRES.length > 0;

    if (aDesVaguesPrioritaires) {
      let cfgPrio = CONFIG_VAGUES_PRIORITAIRES[0];

      if (v.ennemisVague == 0 && v.vagueTerminee == true && v.pause == false) {
        v.pause = true;
        initSpawn(v.nVague, cfgPrio.quantites, cfgPrio.delaiMin, cfgPrio.delaiMax);
      } else if (v.pause == false) {
        if (v.ennemisRestants + ennemisActifs > 0 && v.restart == false) {
          v.vagueTerminee = false;
          spawn();
        } else if (v.restart == true) {
          v.restart = false;
          v.pause = true;
          v.vagueTerminee = true;
          initSpawn(v.nVague, cfgPrio.quantites, cfgPrio.delaiMin, cfgPrio.delaiMax);
        } else if (
          v.ennemisRestants + ennemisActifs == 0 &&
          v.vagueTerminee == false
        ) {
          CONFIG_VAGUES_PRIORITAIRES.shift();
          v.pause = true;
          v.vagueTerminee = true;

          if (CONFIG_VAGUES_PRIORITAIRES.length > 0) {
            let cfgPrioSuivante = CONFIG_VAGUES_PRIORITAIRES[0];
            initSpawn(v.nVague, cfgPrioSuivante.quantites, cfgPrioSuivante.delaiMin, cfgPrioSuivante.delaiMax);
          } else {
            let vagueCible = nVagueApresPrioritaires > 0
              ? nVagueApresPrioritaires
              : (v.nVague > 0 ? v.nVague : constrain(vagueDepart, 1, CONFIG_VAGUES.length));
            nVagueApresPrioritaires = 0;

            if (vagueCible <= CONFIG_VAGUES.length) {
              modeVague = 0;
              let cfgSuivante = CONFIG_VAGUES[vagueCible - 1];
              initSpawn(vagueCible, cfgSuivante.quantites, cfgSuivante.delaiMin, cfgSuivante.delaiMax);
            } else {
              modeVague = 2;
              v.nVague = vagueCible - 1;
              if (!vInf) {
                vInf = new VInfinie();
              }
              vInf.vagueInitie = false;
              vInf.update();
              initSpawn(v.nVague, vInf.configVagueGEN, vInf.dernVDEV.delaiMin, vInf.dernVDEV.delaiMax);
            }
          }
        }
      }
    } else if (v.nVague == 0 && v.pause == false) {
      let numVagueDepart = constrain(vagueDepart, 1, CONFIG_VAGUES.length);
      let cfgPremiere = CONFIG_VAGUES[numVagueDepart - 1];
      v.pause = true;
      initSpawn(numVagueDepart, cfgPremiere.quantites, cfgPremiere.delaiMin, cfgPremiere.delaiMax);
    } else if (v.nVague >= 1 && v.nVague <= CONFIG_VAGUES.length && v.pause == false) {
      let cfgActuelle = CONFIG_VAGUES[v.nVague - 1];

      if (v.ennemisRestants + ennemisActifs > 0 && v.restart == false) {
        v.vagueTerminee = false;
        spawn();
      } else if (v.restart == true) {
        v.restart = false;
        v.pause = true;
        v.vagueTerminee = true;
        initSpawn(v.nVague, cfgActuelle.quantites, cfgActuelle.delaiMin, cfgActuelle.delaiMax);
      } else if (
        v.ennemisRestants + ennemisActifs == 0 &&
        v.vagueTerminee == false
      ) {
        v.pause = true;
        v.vagueTerminee = true;

        if (v.nVague < CONFIG_VAGUES.length) {
          let cfgSuivante = CONFIG_VAGUES[v.nVague];
          initSpawn(v.nVague + 1, cfgSuivante.quantites, cfgSuivante.delaiMin, cfgSuivante.delaiMax);
        }
      }
    } else if (v.nVague > CONFIG_VAGUES.length && v.pause == false) {
      if (v.ennemisRestants + ennemisActifs > 0 && v.restart == false) {
        v.vagueTerminee = false;
        spawn();
      } else if (v.restart == true) {
        v.restart = false;
        v.pause = true;
        v.vagueTerminee = true;
        initSpawn(v.nVague, vInf.configVagueGEN, vInf.dernVDEV.delaiMin, vInf.dernVDEV.delaiMax);
      } else if (
        v.ennemisRestants + ennemisActifs == 0 &&
        v.vagueTerminee == false
      ) {
        v.pause = true;
        v.vagueTerminee = true;
      }
    }
  }

  // Dessin du canon du joueur à sa position écran (Calque 1)
  push();

  let epaisseurContour = 4;
  let couleurRemplissage1 = color("white");
  let couleurRemplissage2 = color("black");
  let couleurContour = color("black");

  let canonJoueurX = largeurTerrain() - 100 + scrollTerrain;

  if (ui.placageCapa == true) {
    canonJoueurYActuel = ui.joueurCapaY;
  } else if (v.pause == false) {
    canonJoueurYActuel = constrain(sourisMondeY(), 150, 500);
  } else if (capaciteJoueur) {
    let survolZoneCanon = verifContact(sourisMondeX(), sourisMondeY(), 0, 0, canonJoueurX - 10, canonJoueurYActuel, 160, 100);
    if (!survolZoneCanon && capaciteJoueur.survolCapacite == -1) {
      canonJoueurYActuel = constrain(sourisMondeY(), 150, 500);
    }
  }

  let canonJoueurY = canonJoueurYActuel;

  noStroke();

  fill(couleurContour);
  ellipse(canonJoueurX, canonJoueurY, taille + epaisseurContour);
  ellipse(canonJoueurX - taille / 2, canonJoueurY, 20 + epaisseurContour);

  fill(couleurRemplissage1);
  ellipse(canonJoueurX, canonJoueurY, taille);
  fill(couleurRemplissage2);
  ellipse(canonJoueurX - taille / 2, canonJoueurY, 20);

  pop();
  finZoom();

  // Cycle jour / nuit et voile d'obscurité
  cycle.cycleCont();
  cycle.effetsEnnemis();
  cycle.eclairage();

  // CALQUE 2 : UI en espace monde au-dessus du voile de la nuit (textes flottants, prévisualisation de pose, capacités & survols tourelles)
  ui.verifierConditionFin();
  appliquerZoom(); // UI en espace monde zoomée comme le décor
  ui.afficherMonde();

  let interfaceBloqueSurvol = (menu && menu.ouvert) ||
    (magasins && (magasins.ouvertTour || magasins.ouvertCapa)) ||
    (aide && aide.ouvert) ||
    (reglages && reglages.ouvert) ||
    (credits && credits.ouvert);

  // Icônes et pop-ups de capacités de la tourelle du joueur (au-dessus du voile de la nuit)
  if (capaciteJoueur && capaciteJoueur.tabTypes.length > 0 && v.pause == true) {
    push();
    if (capaciteJoueur.survolCapacite === undefined) {
      capaciteJoueur.survolCapacite = -1;
    }

    let canonJoueurX = largeurTerrain() - 100 + scrollTerrain;
    let canonJoueurY = canonJoueurYActuel;
    let rayon = 38;
    let pasAngle = PI / 6;
    let infobulleActive = null;

    for (let capacitePos = 0; capacitePos < capaciteJoueur.tabTypes.length; capacitePos++) {
      let typeCapa = capaciteJoueur.tabTypes[capacitePos];
      let indexType = typeCapa - 1;
      let angle = (capacitePos - (capaciteJoueur.tabTypes.length - 1) / 2) * pasAngle;
      let canonJoueurXFin = canonJoueurX + cos(angle) * rayon;
      let canonJoueurYFin = canonJoueurY + sin(angle) * rayon;

      textSize(10);
      let texteCap = capaciteJoueur.tabNiveauxNoms[indexType] + " " + capaciteJoueur.tabNiveaux[capacitePos];
      let ajout = textWidth(texteCap) + 24;

      let surIcone = verifContact(sourisMondeX(), sourisMondeY(), 0, 0, canonJoueurXFin, canonJoueurYFin, 16, 16) == true;
      let surInfobulleCap = verifContact(sourisMondeX(), sourisMondeY(), 0, 0, canonJoueurXFin - ajout / 2, canonJoueurYFin, 16 + ajout, 20) == true && capaciteJoueur.survolCapacite == capacitePos;

      if (!interfaceBloqueSurvol && (surIcone || surInfobulleCap)) {
        capaciteJoueur.survolCapacite = capacitePos;
        infobulleActive = {
          posX: canonJoueurXFin,
          posY: canonJoueurYFin,
          ajout: ajout,
          texte: texteCap,
          indexType: indexType
        };
      } else if (capaciteJoueur.survolCapacite == capacitePos) {
        capaciteJoueur.survolCapacite = -1;
      }

      push();

      fill(255, 215, 90);
      stroke("black");
      strokeWeight(1.5);
      rectMode(CENTER);
      rect(canonJoueurXFin, canonJoueurYFin, 16, 16);
      imageMode(CENTER);
      image(imgCapacites[indexType], canonJoueurXFin, canonJoueurYFin, 12, 12);

      pop();
    }

    if (infobulleActive) {
      let crossX = infobulleActive.posX - infobulleActive.ajout + 1;

      push();

      stroke("black");
      strokeWeight(1.5);
      fill(255, 215, 90);
      rectMode(CENTER);
      rect(infobulleActive.posX - infobulleActive.ajout / 2, infobulleActive.posY, 16 + infobulleActive.ajout, 20);

      line(crossX - 3, infobulleActive.posY - 3, crossX + 3, infobulleActive.posY + 3);
      line(crossX - 3, infobulleActive.posY + 3, crossX + 3, infobulleActive.posY - 3);

      textAlign(RIGHT);
      textSize(10);
      noStroke();
      fill("black");
      text(infobulleActive.texte, infobulleActive.posX - 12, infobulleActive.posY + 4);

      fill(255, 215, 90);
      stroke("black");
      strokeWeight(1.5);
      rectMode(CENTER);
      rect(infobulleActive.posX, infobulleActive.posY, 16, 16);
      imageMode(CENTER);
      image(imgCapacites[infobulleActive.indexType], infobulleActive.posX, infobulleActive.posY, 12, 12);

      pop();
    }
    pop();
  } else if (capaciteJoueur) {
    capaciteJoueur.survolCapacite = -1;
  }

  if (!interfaceBloqueSurvol) {
    // Les colonnes étant proches, une seule tourelle à la fois affiche son infobulle :
    // celle déjà survolée tant que la souris reste dans sa zone, sinon celle qui est sous la souris
    let indexSurvole = -1;
    for (let i = 0; i < tabTourelles.length; i++) {
      if (tabTourelles[i].survol == true && tabTourelles[i].sourisDansZoneSurvol() && tabTourelles[i].craftTermine == true) {
        indexSurvole = i;
        break;
      }
    }
    if (indexSurvole == -1) {
      for (let i = tabTourelles.length - 1; i >= 0; i--) {
        if (tabTourelles[i].sourisSurCorps() && tabTourelles[i].craftTermine == true) {
          indexSurvole = i;
          break;
        }
      }
    }

    for (let i = 0; i < tabTourelles.length; i++) {
      if (i != indexSurvole) {
        tabTourelles[i].afficherSurvol(false);
      }
    }
    if (indexSurvole != -1) {
      tabTourelles[indexSurvole].afficherSurvol(true); // Dessinée en dernier pour passer au-dessus des tourelles voisines
    }
  }

  finZoom();

  // CALQUE 3 : HUD permanent (jauges, pièces, vague, boutons fixes)
  ui.habitantsReste = vieMur;
  ui.pieces = coins;
  ui.vague = v.nVague;
  ui.afficherHUD();

  // CALQUE 4 : Panneaux latéraux droits (Menu et Magasins)
  menu.afficher();
  magasins.afficher();

  // CALQUE 5 : Fenêtres modales centrées (Aide, Réglages et Crédits)
  aide.afficher();
  reglages.afficher();
  if (credits) credits.gerer();

  // Bannière d'annonce de vague (au-dessus du canon joueur, des jauges, des textes fixes et des panneaux)
  if (v) {
    v.afficherBanniere();
  }

  // --- Collisions projectile / ennemi (en coordonnées monde) ---
  for (let i = tabProjectile.length - 1; i >= 0; i--) {
    let proj = tabProjectile[i];
    let x0 = proj.prevX !== undefined ? proj.prevX : proj.x;
    let y0 = proj.prevY !== undefined ? proj.prevY : proj.y;
    let nbPas = Math.max(1, Math.ceil(dist(x0, y0, proj.x, proj.y) / 20));
    let impactEffectue = false;

    for (let pas = 1; pas <= nbPas && !impactEffectue; pas++) {
      let t = pas / nbPas;
      let px = lerp(x0, proj.x, t);
      let py = lerp(y0, proj.y, t);

      for (let a = v.tabEnnemi.length - 1; a >= 0; a--) {
        if (!v.tabEnnemi[a]) continue;
        if (v.tabEnnemi[a].tombe == true || v.tabEnnemi[a].estFou == true) continue;

        let ennemiY = (typeof v.tabEnnemi[a].getYVisuel === "function")
          ? v.tabEnnemi[a].getYVisuel()
          : v.tabEnnemi[a].y;

        let demiTailleEnnemi = v.tabEnnemi[a].taille;
        let demiLargeurProj = (proj.type == 5) ? 2.5 : proj.taille / 2;
        let demiHauteurProj = (proj.type == 5) ? proj.taille : proj.taille / 2;

        if (
          ennemiY + demiTailleEnnemi > py - demiHauteurProj &&
          ennemiY - demiTailleEnnemi < py + demiHauteurProj &&
          v.tabEnnemi[a].x + demiTailleEnnemi > px - demiLargeurProj &&
          v.tabEnnemi[a].x - demiTailleEnnemi < px + demiLargeurProj &&
          v.tabEnnemi[a].projectileIgnores.indexOf(proj) == -1 &&
          proj.type != 6
        ) {
          v.tabEnnemi[a].projectileIgnores.push(proj);
          let degatsArrondis = Math.round(proj.degats * 100) / 100;

          ui.tabDegatsOpa[ui.tabDegats.length] = 100;
          ui.tabDegatsX[ui.tabDegats.length] = v.tabEnnemi[a].x;
          ui.tabDegatsY[ui.tabDegats.length] = ennemiY;
          ui.tabDegats[ui.tabDegats.length] = degatsArrondis;

          if (v.tabEnnemi[a].vie <= degatsArrondis) {
            coins += v.tabEnnemi[a].coins;

            ui.tabRewardsOpa[ui.tabRewards.length] = 100;
            ui.tabRewardsX[ui.tabRewards.length] = v.tabEnnemi[a].x;
            ui.tabRewardsY[ui.tabRewards.length] = ennemiY;
            ui.tabRewards[ui.tabRewards.length] = v.tabEnnemi[a].coins;

            v.tabEnnemi[a].tombe = true;
            v.tabTombes[a] = chrono8 + 180;
          } else {
            v.tabEnnemi[a].vie = Math.round((v.tabEnnemi[a].vie - degatsArrondis) * 100) / 100;
            if (proj.capacite) {
              proj.capacite.appliquerEffetImpact(v.tabEnnemi[a]);
            }
          }

          if (proj.type == 5) {
            proj.vivant = true;
          } else {
            tabProjectile.splice(i, 1);
          }
          impactEffectue = true;
          break;
        }
      }
    }
  }

  for (let a = v.tabEnnemi.length - 1; a >= 0; a--) {
    if (
      (v.tabEnnemi[a].tombe == true &&
        v.tabTombes[a] !== undefined &&
        chrono8 >= v.tabTombes[a]) || v.pause == true
    ) {
      v.tabEnnemi.splice(a, 1);
      v.tabTombes.splice(a, 1);
      v.tabEnnemiViv.splice(a, 1);
    }
  }

  // Sauvegarde automatique lorsqu'un changement persistant est détecté
  if (
    sauvegardeChargee &&
    !popUpMigrationOuvert &&
    typeof gestionSauvegarde !== "undefined" &&
    gestionSauvegarde &&
    typeof gestionSauvegarde.verifierChangement === "function" &&
    gestionSauvegarde.verifierChangement()
  ) {
    sauvegarderPartie();
  }
}

// Transition entre la fin de l'intro et le lancement de la partie
function finIntro() {
  chronometrePrincipal += 1 / affichageFPS;
  background(0);
  if (introJeu) {
    introJeu.demarrerTransitionJeu();
    jeu();
  } else {
    enJeu = true;
    jeu();
  }
}

// Vérifie si la souris est sur un pixel non transparent d'une image
function verifierClicFormePrecise(img, posX, posY, largeur, hauteur) {
  if (largeur === undefined) largeur = img.width;
  if (hauteur === undefined) hauteur = img.height;

  let xMin = posX - largeur / 2;
  let yMin = posY - hauteur / 2;

  if (sourisMondeX() >= xMin && sourisMondeX() <= xMin + largeur && sourisMondeY() >= yMin && sourisMondeY() <= yMin + hauteur) {
    let imgX = floor(map(sourisMondeX(), xMin, xMin + largeur, 0, img.width));
    let imgY = floor(map(sourisMondeY(), yMin, yMin + hauteur, 0, img.height));

    let c = img.get(imgX, imgY);
    let canalAlpha = c[3];

    if (canalAlpha > 0) {
      return true;
    }
  }
  return false;
}

// Vérifie si deux rectangles centrés se touchent
function verifContact(
  objet1x,
  objet1y,
  objet1taillex,
  objet1tailley,
  objet2x,
  objet2y,
  objet2taillex,
  objet2tailley
) {
  if (
    objet1y + objet1tailley / 2 > objet2y - objet2tailley / 2 &&
    objet1y - objet1tailley / 2 < objet2y + objet2tailley / 2 &&
    objet1x + objet1taillex / 2 > objet2x - objet2taillex / 2 &&
    objet1x - objet1taillex / 2 < objet2x + objet2taillex / 2
  ) {
    return true;
  }
  return false;
}

// Ouvre ou ferme une fenêtre via menu.feOuverte (1 : Menu, 2 : Tourelles, 3 : Aide, 4 : Capacités, 5 : Réglages, 6 : Crédits)
function feOuvrir(fe) {
  if (magasins && ui && (ui.placageTourelle || ui.placageCapa)) {
    magasins.annulerPlacement();
  }

  if (menu.feOuverte == fe) {
    menu.feOuverte = 0;
  } else {
    menu.feOuverte = fe;
  }

  if (credits) {
    credits.ouvert = (menu.feOuverte == 6);
  }
}

// Remet toutes les variables à zéro pour recommencer une partie (appelée depuis victoire.js, defaite.js et commandes.js)
function newGame() {
  if (victoireJeu) {
    victoireJeu.reset(true);
  }
  if (defaiteJeu) {
    defaiteJeu.reset(true);
  }

  if (menu) {
    menu.feOuverte = 0;
  }
  if (credits) {
    credits.ouvert = false;
  }

  vitJeu = 1;
  scrollTerrain = scrollTerrainMin(); // retour face au château
  reinitialiserZoom();

  vieMur = vieMurMax;
  coins = 0;

  for (let mNb = 0; mNb < mineraisJoueur.length; mNb++) {
    mineraisJoueur[mNb] = 0;
  }

  if (mineraiGestion) {
    mineraiGestion.minerais = [];
    mineraiGestion.notificationMineraisRamasses = [];
  }

  tabTourelles = [];
  progressCraftTourelles = [];
  tabCapacites = [];
  tabProjectile = [];

  capaciteJoueur = new Capacite(1, 0, null);

  tabSlotsDispo = [];
  reinitialiserSlotsDispo();

  cycle.heure = 14;

  CONFIG_VAGUES_PRIORITAIRES = [];
  nVagueApresPrioritaires = 0;

  v = new Vagues();
  modeVague = 0;
  popupModeAffiche = false;
  vInf = new VInfinie();
  sauvegardeChargee = true;
  popUpMigrationOuvert = false;
  bloqueClicMigration = false;
  popUpMigrationConfig = null;
  ui = new UI(0, 0, 0, 0, 0, 0);
  magasins = new Magasin(tabNoms, tabDegats, tabPrix, tabPrixCapa, tabSlotsDispo, tabTempsCraft);

  chrono7 = 0;
  chrono8 = 0;
  chronometrePrincipal = 0;
  chrono1 = 0;
  chrono2 = 0;
  chrono3 = 0;
  chrono4 = 0;
  chrono5 = 0;
  chrono6 = 0;

  screenShakeFrames = 0;

  jeuTermine = false;
  enJeu = true;
  enMenuIntro = false;
  enIntro = false;
  fadeLance = false;
  if (introJeu) {
    introJeu.resetPourNouvellePartie();
  }

  loop();
}