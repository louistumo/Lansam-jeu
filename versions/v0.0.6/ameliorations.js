// ===== Système d'amélioration du joueur (bouton du Hub) =====

// nb = projectiles par tir, ecart = angle entre eux, deg / rech = multiplicateurs de dégâts et de recharge
const ARMES = [
  { nom: "Arbalète",          nb: 1, ecart: 0,    deg: 1,   rech: 1,    taille: 20 },
  { nom: "Arbalète renforcée",nb: 1, ecart: 0,    deg: 1.6, rech: 1,    taille: 22 },
  { nom: "Double carreau",    nb: 2, ecart: 0.06, deg: 1.1, rech: 1,    taille: 20 },
  { nom: "Arc rapide",        nb: 1, ecart: 0,    deg: 1.3, rech: 0.55, taille: 18 },
  { nom: "Triple tir",        nb: 3, ecart: 0.1,  deg: 1.3, rech: 1,    taille: 20 },
  { nom: "Baliste",           nb: 1, ecart: 0,    deg: 6,   rech: 1.7,  taille: 36 },
  { nom: "Tromblon",          nb: 6, ecart: 0.09, deg: 1.2, rech: 1.4,  taille: 14 },
  { nom: "Mitrailleuse",      nb: 1, ecart: 0,    deg: 1.5, rech: 0.25, taille: 14 },
  { nom: "Éventail",          nb: 7, ecart: 0.12, deg: 1.8, rech: 1.2,  taille: 18 },
  { nom: "Canon",             nb: 1, ecart: 0,    deg: 14,  rech: 1.8,  taille: 48 },
  { nom: "Canon double",      nb: 2, ecart: 0.05, deg: 11,  rech: 1.3,  taille: 40 },
  { nom: "Fureur de Lansam",  nb: 5, ecart: 0.07, deg: 6,   rech: 0.6,  taille: 26 },
];

const AMELIORATIONS = {
  arme:    { nom: "Arme",    max: 12, prix: 500, subs: { degats: "Dégâts", vitesse: "Déplacement", vision: "Champ de vision", recharge: "Recharge" } },
  slots:   { nom: "Slots",   max: 20, prix: 400, subs: { fabrication: "Vitesse de fabrication", repartition: "Fabrications simultanées" } },
  recolte: { nom: "Récolte", max: Infinity, prix: 300, subs: { chance: "Chance", frequence: "Fréquence" } },
};
const NIV_MAX_SUB = 10;
let ameliorations;

function reinitialiserAmeliorations() {
  ameliorations = {};
  for (let id in AMELIORATIONS) {
    ameliorations[id] = { niv: 1, subs: {} };
    for (let s in AMELIORATIONS[id].subs) ameliorations[id].subs[s] = 1;
  }
}
reinitialiserAmeliorations();

function importerAmeliorations(data) {
  reinitialiserAmeliorations();
  if (!data) return;
  for (let id in AMELIORATIONS) {
    if (!data[id]) continue;
    ameliorations[id].niv = constrain(data[id].niv || 1, 1, AMELIORATIONS[id].max);
    for (let s in AMELIORATIONS[id].subs) ameliorations[id].subs[s] = constrain(data[id].subs?.[s] || 1, 1, NIV_MAX_SUB);
  }
}

// Progression cumulée : ne baisse jamais quand les sous-niveaux repassent à 1
function progression(id, s) {
  return (ameliorations[id].niv - 1) * 9 + ameliorations[id].subs[s] - 1;
}
// De 0 à 1. Pour la récolte (infinie), se rapproche de 1 sans jamais l'atteindre
function ratio(id, s) {
  let p = progression(id, s), max = AMELIORATIONS[id].max;
  return max === Infinity ? p / (p + 40) : p / (max * 9);
}

// ----- Effets -----
function armeActuelle() { return ARMES[ameliorations.arme.niv - 1]; }
function cooldownTir() { return 30 * armeActuelle().rech * (1 - 0.6 * ratio("arme", "recharge")); }
function zoomMin() { return 100 - 30 * ratio("arme", "vision"); }
function deplacerCanon(cible) {
  let pas = (3 + 17 * ratio("arme", "vitesse")) * deltemps * vitJeu;
  return canonJoueurYActuel + constrain(cible - canonJoueurYActuel, -pas, pas);
}
function tirerArme() {
  let a = armeActuelle();
  let base = capaciteJoueur ? capaciteJoueur.degatsActuels : 10;
  let degats = base * a.deg * (1 + 2 * ratio("arme", "degats"));
  for (let i = 0; i < a.nb; i++) {
    let angle = (i - (a.nb - 1) / 2) * a.ecart;
    // Type 1 = tir droit, type 3 = tir orienté (PI = vers la gauche)
    let p = new Projectile(largeurTerrain() - 100 - taille / 2, canonJoueurYActuel, a.taille,
      color(125, 97, 65), a.nb > 1 ? 3 : 1, degats, null, null, a.nb > 1 ? PI + angle : 0);
    p.capacite = capaciteJoueur;
    tabProjectile.push(p);
  }
}

// Ordre de déblocage : colonne la plus proche du rempart d'abord, lignes centrales en premier
const ORDRE_LIGNES = [4, 5, 3, 6, 2, 7, 1, 8];
function slotDebloque(colonne, ligne) {
  return colonne * 8 + ORDRE_LIGNES.indexOf(ligne) < ameliorations.slots.niv * 2;
}
function slotCleDebloque(cle) { return slotDebloque(Math.floor(cle / 10), cle % 10); }
function vitesseCraft() { return 1 + 3 * ratio("slots", "fabrication"); }
function nbFabrications() { return 1 + Math.floor(progression("slots", "repartition") / 30); } // 1 à 7

function multiplicateurRecolte() { return ameliorations.recolte.niv; }
function delaiMinerai() { return 180 * (1 - 0.75 * ratio("recolte", "frequence")); }

// ----- Achats -----
function prixSub(id, s) {
  let a = ameliorations[id];
  return Math.round(AMELIORATIONS[id].prix / 10 * a.subs[s] * Math.pow(a.niv, 1.5));
}
function prixPrincipal(id) { return AMELIORATIONS[id].prix * ameliorations[id].niv * 2; }
function subsAuMax(id) { return Object.values(ameliorations[id].subs).every(n => n >= NIV_MAX_SUB); }

function ameliorerSub(id, s) {
  if (ameliorations[id].subs[s] >= NIV_MAX_SUB || coins < prixSub(id, s)) return;
  coins -= prixSub(id, s);
  ameliorations[id].subs[s]++;
}
function ameliorerPrincipal(id) {
  let a = ameliorations[id];
  if (a.niv >= AMELIORATIONS[id].max || !subsAuMax(id) || coins < prixPrincipal(id)) return;
  coins -= prixPrincipal(id);
  a.niv++;
  for (let s in a.subs) a.subs[s] = 1;
}

// ----- Panneau latéral (menu.feOuverte == 7), même style que Tourelles et Capacités -----
let ongletAmel = "arme";
let boutonsAmel = [];

function panneauAmelOuvert() { return menu && menu.feOuverte == 7; }

function bouton(x, y, w, texte, actif, action) {
  fill(actif ? "rgb(122, 199, 255)" : "rgb(132, 163, 186)");
  rect(x, y, w, 30, 2);
  fill("black");
  textSize(14);
  textAlign(CENTER, CENTER);
  text(texte, x + w / 2, y + 15);
  if (actif) boutonsAmel.push({ x, y, w, h: 30, action });
}

// Appelée dans jeu() juste après magasins.afficher()
function afficherAmeliorations() {
  boutonsAmel = [];
  if (!panneauAmelOuvert()) return;
  if (v.pause == false) { menu.feOuverte = 0; return; } // se ferme au lancement d'une vague

  push();
  rectMode(CORNER);
  noStroke();
  let g = width - 250;
  fill("grey");
  rect(g, 0, 250, height);

  // Bouton X et titre
  fill("red");
  rect(width - 240, 10, 40, 40, 3);
  boutonsAmel.push({ x: width - 240, y: 10, w: 40, h: 40, action: () => feOuvrir(7) });
  fill("black");
  textAlign(CENTER, CENTER);
  textFont(Police_5);
  textSize(20);
  text("X", width - 220, 30);
  textSize(24);
  text("Améliorations", width - 98, 30);

  // Onglets
  textFont("Georgia");
  Object.keys(AMELIORATIONS).forEach((id, i) => {
    let x = g + 5 + i * 81;
    bouton(x, 60, 78, AMELIORATIONS[id].nom, true, () => ongletAmel = id);
    if (id === ongletAmel) { fill("rgb(255, 246, 178)"); rect(x, 92, 78, 4); }
  });

  let id = ongletAmel, def = AMELIORATIONS[id], a = ameliorations[id];
  let info = id === "arme" ? armeActuelle().nom : id === "slots" ? a.niv * 2 + " slots débloqués" : "Récolte x" + a.niv;
  fill("white");
  textAlign(CENTER, CENTER);
  textSize(18);
  text("Niveau " + a.niv + (def.max === Infinity ? "" : "/" + def.max), width - 125, 120);
  textSize(14);
  text(info, width - 125, 142);

  Object.keys(def.subs).forEach((s, j) => {
    let y = 172 + j * 68, n = a.subs[s], max = n >= NIV_MAX_SUB;
    fill("white");
    textAlign(LEFT, CENTER);
    textSize(14);
    text(def.subs[s] + " : " + n + "/" + NIV_MAX_SUB, g + 10, y);
    bouton(g + 10, y + 14, 230, max ? "MAX" : "+1  (" + prixSub(id, s) + " coins)", !max && coins >= prixSub(id, s), () => ameliorerSub(id, s));
  });

  let fini = a.niv >= def.max;
  let label = fini ? "NIVEAU MAX" : !subsAuMax(id) ? "Tout à 10 requis" : "Niveau suivant (" + prixPrincipal(id) + " coins)";
  bouton(g + 10, 480, 230, label, !fini && subsAuMax(id) && coins >= prixPrincipal(id), () => ameliorerPrincipal(id));

  fill("white");
  textAlign(CENTER, CENTER);
  text(coins + " coins", width - 125, 540);
  pop();
}

// Renvoie true si le clic est dans le panneau (il ne doit alors rien déclencher derrière)
function clicAmeliorations() {
  if (!panneauAmelOuvert() || mouseX < width - 250) return false;
  let b = boutonsAmel.find(b => mouseX >= b.x && mouseX <= b.x + b.w && mouseY >= b.y && mouseY <= b.y + b.h);
  if (b) { jouerSonClic(); b.action(); }
  return true;
}