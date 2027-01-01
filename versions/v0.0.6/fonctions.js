// ============================================================
// FONCTIONS UTILITAIRES ET COURBES D'ANIMATION (EASING)
// ============================================================

/**
 * Calcule la progression animée pour un temps normalisé t entre 0 et 1.
 *
 * @param {string} type   Nom de la courbe (ex. "linear", "step", "hold",
 *                        "easeIn", "easeOut", "easeInOut",
 *                        "easeInSine", "easeOutSine", "easeInOutSine",
 *                        "easeInQuad", "easeOutQuad", "easeInOutQuad",
 *                        "easeInCubic", "easeOutCubic", "easeInOutCubic",
 *                        "easeInQuart", "easeOutQuart", "easeInOutQuart",
 *                        "easeInQuint", "easeOutQuint", "easeInOutQuint",
 *                        "easeInExpo", "easeOutExpo", "easeInOutExpo",
 *                        "easeInCirc", "easeOutCirc", "easeInOutCirc",
 *                        "backIn", "backOut", "backInOut",
 *                        "elasticIn", "elasticOut", "elasticInOut",
 *                        "bounceIn", "bounceOut", "bounceInOut",
 *                        "spring", "cubicBezier")
 * @param {number} t      Progression temporelle entre 0 (début) et 1 (fin)
 * @param {any}    params Paramètres optionnels :
 *                        - Pour "cubicBezier" : tableau [x1, y1, x2, y2]
 *                        - Pour "spring"      : objet { stiffness, damping, mass }
 * @returns {number}      Valeur interpolée
 */
function Easing(type, t, params = null) {
  t = Math.min(Math.max(t, 0), 1);

  // Normalise le nom ("Ease-in-out" -> "easeinout", "Back Out" -> "backout")
  let nom = String(type || "linear")
    .toLowerCase()
    .replace(/[\s_-]+/g, "");

  // Constantes mathématiques standard (Robert Penner)
  const c1 = 1.70158;
  const c2 = c1 * 1.525;
  const c3 = c1 + 1;
  const c4 = (2 * Math.PI) / 3;
  const c5 = (2 * Math.PI) / 4.5;

  // Fonction interne réutilisée par bounceIn, bounceOut et bounceInOut
  const calculerBounceOut = (x) => {
    const n1 = 7.5625;
    const d1 = 2.75;
    if (x < 1 / d1) {
      return n1 * x * x;
    } else if (x < 2 / d1) {
      return n1 * (x -= 1.5 / d1) * x + 0.75;
    } else if (x < 2.5 / d1) {
      return n1 * (x -= 2.25 / d1) * x + 0.9375;
    } else {
      return n1 * (x -= 2.625 / d1) * x + 0.984375;
    }
  };

  switch (nom) {
    // ----------------------------------------------------------
    // 1. LINEAR
    // ----------------------------------------------------------
    case "linear":
      return t;

    // ----------------------------------------------------------
    // 2. STEP / HOLD
    // ----------------------------------------------------------
    case "step":
    case "hold":
      return t < 1 ? 0 : 1;

    // ----------------------------------------------------------
    // 3. EASE-IN (Défaut = Quad + 7 intensités)
    // ----------------------------------------------------------
    case "easein":
    case "easeinquad":
      return t * t;

    case "easeinsine":
      return 1 - Math.cos((t * Math.PI) / 2);

    case "easeincubic":
      return t * t * t;

    case "easeinquart":
      return t * t * t * t;

    case "easeinquint":
      return t * t * t * t * t;

    case "easeinexpo":
      return t === 0 ? 0 : Math.pow(2, 10 * t - 10);

    case "easeincirc":
      return 1 - Math.sqrt(1 - Math.pow(t, 2));

    // ----------------------------------------------------------
    // 4. EASE-OUT (Défaut = Quad + 7 intensités)
    // ----------------------------------------------------------
    case "easeout":
    case "easeoutquad":
      return 1 - (1 - t) * (1 - t);

    case "easeoutsine":
      return Math.sin((t * Math.PI) / 2);

    case "easeoutcubic":
      return 1 - Math.pow(1 - t, 3);

    case "easeoutquart":
      return 1 - Math.pow(1 - t, 4);

    case "easeoutquint":
      return 1 - Math.pow(1 - t, 5);

    case "easeoutexpo":
      return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);

    case "easeoutcirc":
      return Math.sqrt(1 - Math.pow(t - 1, 2));

    // ----------------------------------------------------------
    // 5. EASE-IN-OUT (Défaut = Quad + 7 intensités)
    // ----------------------------------------------------------
    case "easeinout":
    case "easeinoutquad":
      return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

    case "easeinoutsine":
      return -(Math.cos(Math.PI * t) - 1) / 2;

    case "easeinoutcubic":
      return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

    case "easeinoutquart":
      return t < 0.5 ? 8 * Math.pow(t, 4) : 1 - Math.pow(-2 * t + 2, 4) / 2;

    case "easeinoutquint":
      return t < 0.5 ? 16 * Math.pow(t, 5) : 1 - Math.pow(-2 * t + 2, 5) / 2;

    case "easeinoutexpo":
      if (t === 0) return 0;
      if (t === 1) return 1;
      return t < 0.5
        ? Math.pow(2, 20 * t - 10) / 2
        : (2 - Math.pow(2, -20 * t + 10)) / 2;

    case "easeinoutcirc":
      return t < 0.5
        ? (1 - Math.sqrt(1 - Math.pow(2 * t, 2))) / 2
        : (Math.sqrt(1 - Math.pow(-2 * t + 2, 2)) + 1) / 2;

    // ----------------------------------------------------------
    // 6. BACK (In, Out, In-Out)
    // ----------------------------------------------------------
    case "backin":
      return c3 * t * t * t - c1 * t * t;

    case "backout":
      return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);

    case "backinout":
      return t < 0.5
        ? (Math.pow(2 * t, 2) * ((c2 + 1) * 2 * t - c2)) / 2
        : (Math.pow(2 * t - 2, 2) * ((c2 + 1) * (t * 2 - 2) + c2) + 2) / 2;

    // ----------------------------------------------------------
    // 7. ELASTIC (In, Out, In-Out)
    // ----------------------------------------------------------
    case "elasticin":
      if (t === 0) return 0;
      if (t === 1) return 1;
      return -Math.pow(2, 10 * t - 10) * Math.sin((t * 10 - 10.75) * c4);

    case "elasticout":
      if (t === 0) return 0;
      if (t === 1) return 1;
      return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1;

    case "elasticinout":
      if (t === 0) return 0;
      if (t === 1) return 1;
      return t < 0.5
        ? -(Math.pow(2, 20 * t - 10) * Math.sin((20 * t - 11.125) * c5)) / 2
        : (Math.pow(2, -20 * t + 10) * Math.sin((20 * t - 11.125) * c5)) / 2 + 1;

    // ----------------------------------------------------------
    // 8. BOUNCE (In, Out, In-Out)
    // ----------------------------------------------------------
    case "bouncein":
      return 1 - calculerBounceOut(1 - t);

    case "bounceout":
      return calculerBounceOut(t);

    case "bounceinout":
      return t < 0.5
        ? (1 - calculerBounceOut(1 - 2 * t)) / 2
        : (1 + calculerBounceOut(2 * t - 1)) / 2;

    // ----------------------------------------------------------
    // 9. SPRING (Oscillateur harmonique amorti sur t dans [0, 1])
    // ----------------------------------------------------------
    case "spring": {
      if (t === 0) return 0;
      if (t === 1) return 1;

      let stiffness = (params && params.stiffness) || 170;
      let damping = (params && params.damping) || 12;
      let mass = (params && params.mass) || 1;

      let w0 = Math.sqrt(stiffness / mass);
      let zeta = damping / (2 * Math.sqrt(stiffness * mass));

      if (zeta < 1) {
        let wd = w0 * Math.sqrt(1 - zeta * zeta);
        return (
          1 -
          Math.exp(-zeta * w0 * t) *
          (Math.cos(wd * t) + ((zeta * w0) / wd) * Math.sin(wd * t))
        );
      } else {
        return 1 - Math.exp(-w0 * t) * (1 + w0 * t);
      }
    }

    // ----------------------------------------------------------
    // 10. CUBIC-BEZIER (params = [x1, y1, x2, y2])
    // ----------------------------------------------------------
    case "cubicbezier": {
      let pts = Array.isArray(params) && params.length === 4
        ? params
        : [0.25, 0.1, 0.25, 1.0]; // Courbe "ease" standard par défaut
      return _calculerCubicBezier(pts[0], pts[1], pts[2], pts[3], t);
    }

    default:
      return t;
  }
}

// Résout la courbe paramétrique Cubic-Bezier(x1, y1, x2, y2) pour un temps t donné
function _calculerCubicBezier(x1, y1, x2, y2, t) {
  if (t <= 0) return 0;
  if (t >= 1) return 1;

  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;

  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;

  const sampleX = (u) => ((ax * u + bx) * u + cx) * u;
  const sampleY = (u) => ((ay * u + by) * u + cy) * u;
  const sampleDerivX = (u) => (3 * ax * u + 2 * bx) * u + cx;

  // Recherche de u tel que sampleX(u) = t (Newton-Raphson puis dichotomie)
  let u = t;
  for (let i = 0; i < 6; i++) {
    let err = sampleX(u) - t;
    if (Math.abs(err) < 1e-6) return sampleY(u);
    let d = sampleDerivX(u);
    if (Math.abs(d) < 1e-6) break;
    u -= err / d;
  }

  let u0 = 0;
  let u1 = 1;
  u = t;
  while (u0 < u1) {
    let xEst = sampleX(u);
    if (Math.abs(xEst - t) < 1e-6) return sampleY(u);
    if (t > xEst) u0 = u;
    else u1 = u;
    u = (u1 - u0) * 0.5 + u0;
  }

  return sampleY(u);
}

// ============================================================
// RESSORT DYNAMIQUE TEMPS RÉEL (Spring physique sans durée fixe)
// Utile quand la cible change en continu (curseur, barre de vie)
// ============================================================
class Ressort {
  constructor(valeurInitiale = 0, raideur = 0.12, amortissement = 0.78) {
    this.valeur = valeurInitiale;
    this.cible = valeurInitiale;
    this.vitesse = 0;
    this.raideur = raideur;
    this.amortissement = amortissement;
  }

  update(dt = 1) {
    let force = (this.cible - this.valeur) * this.raideur;
    this.vitesse = (this.vitesse + force * dt) * Math.pow(this.amortissement, dt);
    this.valeur += this.vitesse * dt;
    return this.valeur;
  }
}
// ============================================================
// SLOTS DE TOURELLES : 5 colonnes × 8 lignes
// ------------------------------------------------------------
// Colonne 0 = la plus proche du rempart du château (ancienne colonne unique, x = largeurTerrain() - 200), colonnes 1 à 4 = de plus en plus à gauche.
// Ligne 1 à 8 (y = ligne * 50 + 100). Un slot libre est identifié par une clé numérique : colonne * 10 + ligne (voir cleSlot()).
// ============================================================

// ============================================================
// LONGUEUR DU TERRAIN (monde) : le décor est 1,5 fois plus long que l'écran (seule la longueur change, pas la largeur)
// ------------------------------------------------------------
// L'antre des monstres reste à gauche du monde (x = 0), le château et les slots de tourelles restent à droite (x = largeurTerrain()).
// La caméra est scrollTerrain : 0 = on voit l'antre (bord gauche du terrain), scrollTerrainMin() = on voit le château (bord droit).
// Tout ce qui est en coordonnées monde se dessine à x + scrollTerrain.
// ============================================================

const FACTEUR_LONGUEUR_TERRAIN = 1.5;

// Longueur totale du terrain en pixels (width = largeur de l'écran de jeu)
function largeurTerrain() {
  return width * FACTEUR_LONGUEUR_TERRAIN;
}

// Distance dont le côté château est décalé vers la droite par rapport à l'ancien terrain de la taille de l'écran
function decalageChateau() {
  return largeurTerrain() - width;
}

// Valeur minimale de scrollTerrain (caméra tout à droite, sur le château)
function scrollTerrainMin() {
  return -decalageChateau();
}

// Garde la caméra dans les limites du terrain
function limiterScrollTerrain() {
  scrollTerrain = constrain(scrollTerrain, scrollTerrainMin(), 0);
}

// ============================================================
// ZOOM / DÉZOOM DU MONDE (flèche gauche : +10, flèche droite : -10)
// ------------------------------------------------------------
// valeurZoom est en pourcentage : 100 = aucun zoom, 110 = zoom x1,1, 90 = dézoom x0,9.
// Le zoom suit en permanence la position du canon du joueur en X et en Y :
// - en X, il suit instantanément la bouche du canon (largeurTerrain() - 100 + scrollTerrain - taille / 2),
//   bornée à l'écran [0, width] ;
// - en Y, il suit canonJoueurYActuel avec un lissage proportionnel au facteur de zoom
//   (évite les rebonds en dézoom à 70 % et les emballements lors de la visée).
// Seul le monde (calques 0 à 2 : décor, entités, UI en espace monde) est zoomé, le HUD et les menus restent fixes.
// ============================================================

let valeurZoom = 100;
const PAS_ZOOM = 10;
const ZOOM_MIN = 70;  // 70 % : vue large du terrain
const ZOOM_MAX = 300;

let zoomPivotX = null;
let zoomPivotY = null;
// Vitesse de suivi vertical (entre 0.15 et 0.4 recommandé ; 1 = suivi le plus vif)
let zoomLissage = 0.25;

function facteurZoom() {
  return valeurZoom / 100;
}

// Position horizontale cible du pivot (bouche du canon joueur, gardée dans l'écran)
function positionCibleZoomX() {
  let decalageCanon = (typeof taille !== "undefined") ? taille / 2 : 0;
  let posX = (largeurTerrain() - 100 + scrollTerrain) - decalageCanon;
  return constrain(posX, 0, width);
}

// Position verticale cible du pivot (position Y actuelle du canon joueur)
function positionCibleZoomY() {
  let posY = (typeof canonJoueurYActuel !== "undefined") ? canonJoueurYActuel : height / 2;
  return constrain(posY, 0, height);
}

// À appeler à chaque frame dans jeu() de sketch_7.js, après la mise à jour de canonJoueurYActuel
// et AVANT le premier appliquerZoom().
function mettreAJourZoomJoueur(instantane = false) {
  let cibleX = positionCibleZoomX();
  let cibleY = positionCibleZoomY();

  // Suivi horizontal instantané pour rester verrouillé pendant le scroll du terrain
  zoomPivotX = cibleX;

  if (instantane || zoomPivotY === null || valeurZoom === 100) {
    zoomPivotY = cibleY;
  } else {
    let dt = (typeof deltemps !== "undefined" && deltemps > 0) ? deltemps : 1;
    let alpha = 1 - Math.pow(1 - constrain(zoomLissage, 0, 1), dt);
    let z = facteurZoom();
    // Facteur proportionnel au zoom, plafonné pour garantir zéro oscillation entre 70 % et 300 %
    let facteurPivot = constrain(alpha * z, 0, Math.min(1, z * 0.85));
    zoomPivotY = lerp(zoomPivotY, cibleY, facteurPivot);
  }
}

// Ajoute delta (ex : +10 ou -10) à la valeur du zoom
function changerZoom(delta) {
  let etaitNeutre = (valeurZoom === 100);
  valeurZoom = constrain(valeurZoom + delta, zoomMin(), ZOOM_MAX);
  mettreAJourZoomJoueur(etaitNeutre || valeurZoom === 100);
}

function reinitialiserZoom() {
  valeurZoom = 100;
  mettreAJourZoomJoueur(true);
}

// Coordonnées écran du point d'ancrage du zoom
function centreZoomX() {
  return zoomPivotX !== null ? zoomPivotX : positionCibleZoomX();
}

function centreZoomY() {
  return zoomPivotY !== null ? zoomPivotY : positionCibleZoomY();
}

// À appeler avant de dessiner le monde, et finZoom() juste après.
function appliquerZoom() {
  let cx = centreZoomX();
  let cy = centreZoomY();
  push();
  translate(cx, cy);
  scale(facteurZoom());
  translate(-cx, -cy);
}

function finZoom() {
  pop();
}

// Position de la souris dans le repère du monde avant zoom (transformation inverse de appliquerZoom).
// Permet de garder tous les clics, tirs et survols alignés avec le curseur quel que soit valeurZoom.
function sourisMondeX() {
  let cx = centreZoomX();
  return cx + (mouseX - cx) / facteurZoom();
}

function sourisMondeY() {
  let cy = centreZoomY();
  return cy + (mouseY - cy) / facteurZoom();
}

const NB_COLONNES_TOURELLES = 5;
const NB_LIGNES_TOURELLES = 8;
const ECART_COLONNES_TOURELLES = 50; // Distance en pixels entre deux colonnes de slots

// Position X du centre d'un slot (colonne 0 à NB_COLONNES_TOURELLES - 1)
function xSlotTourelle(colonne) {
  return largeurTerrain() - 200 - colonne * ECART_COLONNES_TOURELLES;
}

// Position Y du centre d'un slot (ligne 1 à 8)
function ySlotTourelle(ligne) {
  return ligne * 50 + 100;
}

// Clé unique d'un slot, utilisée dans tabSlotsDispo
function cleSlot(colonne, ligne) {
  return colonne * 10 + ligne;
}

// Remplit tabSlotsDispo (sans changer sa référence, partagée avec magasins) avec tous les slots libres
function reinitialiserSlotsDispo() {
  tabSlotsDispo.length = 0;
  for (let colonne = 0; colonne < NB_COLONNES_TOURELLES; colonne++) {
    for (let ligne = 1; ligne <= NB_LIGNES_TOURELLES; ligne++) {
      tabSlotsDispo.push(cleSlot(colonne, ligne));
    }
  }
}

// Remet un slot dans la liste des slots libres (sans doublon)
function libererSlot(colonne, ligne) {
  let cle = cleSlot(colonne, ligne);
  if (!tabSlotsDispo.includes(cle)) {
    tabSlotsDispo.push(cle);
  }
}

// Retire un slot de la liste des slots libres (il vient d'être occupé)
function occuperSlot(colonne, ligne) {
  let idx = tabSlotsDispo.indexOf(cleSlot(colonne, ligne));
  if (idx !== -1) {
    tabSlotsDispo.splice(idx, 1);
  }
}