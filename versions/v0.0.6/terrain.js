// ============================================================
// Gestion du décor du jeu (sol, végétation, château, antre des monstres et brume)
// Appelé par sketch.js pendant le chargement et à chaque frame dans scene()
// ------------------------------------------------------------
// Le décor raconte l'histoire du jeu : à gauche l'antre d'Ombrane, dont la corruption ronge le sol (terre cendrée,
// fissures rougeoyantes, ossements) ; plus on avance vers le château de LANSAM à droite, plus la terre est saine
// (prairie dense, forêt, fleurs, buissons, mousse). Les 8 couloirs où marchent les ennemis (y = 150 à 500) sont marqués par
// un sentier de terre battue très discret. Tout est dessiné une seule fois dans un buffer : aucun coût pendant le jeu.
// ============================================================

// Les 8 lignes de jeu (même formule que posY = position * 50 + 100 dans tourelles.js et vagues.js)
const TERRAIN_VOIES = [150, 200, 250, 300, 350, 400, 450, 500];

// ============================================================
// Qualité visuelle adaptative (décor animé et brume)
// ------------------------------------------------------------
// niveau 2 = tous les effets ; 1 = sans ombres de nuages, voile de brume, hautes herbes ni lucioles ; 0 = sans lumières animées
// (reste : torches, yeux, volutes de brume). Les volutes passent de 3 à 2 au niveau 0.
// Si le jeu ralentit durablement, le niveau baisse tout seul ; il remonte si la fluidité revient (avec prudence, pour
// ne jamais osciller). Pour imposer un niveau : QUALITE_DECOR.fixe = true; QUALITE_DECOR.niveau = 2 (ou 1, ou 0).
// ============================================================
const QUALITE_DECOR = {
  niveau: 2,
  fixe: false,
  _ms: 0, // durée moyenne d'une frame (en ms), lissée
  _lent: 0, // frames consécutives trop lentes
  _rapide: 0, // frames consécutives très fluides
  _blocage: 0, // frames pendant lesquelles on ne remonte pas le niveau (après une baisse)
  _baisses: 0,

  mettreAJour(ms = typeof deltaTime !== "undefined" ? deltaTime : 0) {
    if (this.fixe || !(ms > 0) || ms > 250) return; // pause, changement d'onglet... : on ignore la mesure

    let cadence = typeof affichageFPS !== "undefined" ? affichageFPS : 60;
    let cible = 1000 / cadence;
    // "Trop lent" = bien au-dessus de la cadence visée ET sous environ 48 FPS (un écran 60 Hz en mode 120 FPS n'est pas un ralentissement)
    let seuilLent = Math.max(cible * 1.4, 21);

    this._ms = this._ms === 0 ? ms : this._ms + (ms - this._ms) * 0.05;
    if (this._blocage > 0) this._blocage--;

    if (this._ms > seuilLent) {
      this._lent++;
      this._rapide = 0;
    } else if (this._ms < seuilLent * 0.8) {
      this._rapide++;
      this._lent = 0;
    } else {
      this._lent = 0;
      this._rapide = 0;
    }

    if (this._lent > 90 && this.niveau > 0) {
      this.niveau--;
      this._lent = 0;
      this._baisses++;
      this._blocage = 1800 * this._baisses; // plus on a dû baisser, plus on attend avant de retenter
      this._ms = 0;
    } else if (this._rapide > 900 && this.niveau < 2 && this._blocage <= 0 && this._baisses < 3) {
      this.niveau++;
      this._rapide = 0;
      this._ms = 0;
    }
  }
};

// Génère et garde en cache l'image du décor (sol, plantes, mur du château et antre des monstres)
class Terrain {
  constructor(w, h, seed = 42) {
    // Dimensions du canvas et graine aléatoire reçues depuis sketch.js (seedTerrain)
    this.w = w;
    this.h = h;
    this.seed = seed;
    // Facteur de longueur du terrain par rapport à l'écran (1,5 : voir largeurTerrain() dans fonctions.js) :
    // sert à étirer les dégradés et à garder la même densité de décor sur toute la longueur
    this.etirement = this.w / (typeof width !== "undefined" && width > 0 ? width : this.w);
    // Buffer graphique hors écran pour ne pas redessiner tout le décor à chaque frame
    this.buffer = createGraphics(this.w, this.h);

    // Suivi de la génération par étapes (lu dans mettreAJourChargement() de sketch.js)
    this.etape = 0;
    this.estPret = false;
    this._reinitialiserAmbiance();
    this._initialiserAlea();

    // Fond noir initial et verrouillage de la seed pour obtenir toujours le même décor
    this.buffer.background("black");
    randomSeed(this.seed);
    noiseSeed(this.seed);
  }

  // Tire une nouvelle seed au hasard et relance le dessin progressif du décor (touche R dans sketch.js et commandes.js)
  regenerer() {
    this.seed = floor(random(10000));
    this.etape = 0;
    this.estPret = false;
    this._reinitialiserAmbiance();
    this._initialiserAlea();

    // Efface l'ancien décor du buffer et réinitialise le générateur aléatoire avec la nouvelle seed
    this.buffer.clear();
    this.buffer.background("black");
    randomSeed(this.seed);
    noiseSeed(this.seed);
  }

  // Dessine le terrain étape par étape (0 à 16) sur plusieurs frames pour éviter de figer le chargement
  // (sketch.js affiche la progression avec terrain.etape sur 16 : le nombre d'étapes ne doit pas changer)
  genererProgressivement() {
    if (this.estPret) return;

    // Raccourci vers le buffer graphique hors écran
    const g = this.buffer;

    if (this.etape === 0) {
      // Étape 0 : couche de base du sol (plaques de terre, terre morte côté antre, terre saine côté château)
      this._solBase(g);
    } else if (this.etape >= 1 && this.etape <= 6) {
      // Étapes 1 à 6 : grain de la terre étalé sur 6 passes pour fluidifier le chargement
      this._texturePartielle(g, 450);
      if (this.etape === 1) this._grainSol(g);
    } else if (this.etape === 7) {
      this._voies(g);
      this._prairie(g);
    } else if (this.etape === 8) {
      this._fissures(g);
    } else if (this.etape === 9) {
      this._flaquesEtCendres(g);
    } else if (this.etape === 10) {
      this._ossements(g);
    } else if (this.etape === 11) {
      this._taches(g);
    } else if (this.etape === 12) {
      this._cailloux(g);
    } else if (this.etape === 13) {
      this._plantes(g);
    } else if (this.etape === 14) {
      this._details(g);
    } else if (this.etape === 15) {
      this._foret(g);
      this._chateau(g);
    } else if (this.etape === 16) {
      // Dernière étape : dessine l'antre à gauche, l'ambiance générale, puis signale à sketch.js que la carte est prête
      this._antreMonstres(g);
      this._ambiance(g);
      this.estPret = true;
    }

    this.etape++;
  }

  // ---------- Outils ----------

  // Générateur de hasard propre aux finitions décoratives (mulberry32, lié à la seed du décor) :
  // il ne consomme pas la suite aléatoire de p5, donc ajouter une finition ne déplace jamais les autres éléments du décor
  _initialiserAlea() {
    let a = (this.seed * 2654435761 + 12345) >>> 0;
    this._alea = () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Vide les éléments du décor mémorisés pour l'animation (ils sont recréés pendant la génération)
  _reinitialiserAmbiance() {
    this._flaques = []; // flaques : [x, y, rayon]
    this._fissuresChaudes = []; // fissures rougeoyantes près de l'antre : { pts, lueur }
    this._yeux = []; // yeux de l'antre (dessinés en direct pour pouvoir cligner)
    this._torches = []; // torches du rempart : { x, y }
    this._braises = null; // braises qui s'échappent de l'antre (créées au premier affichage)
    this._lueurs = null; // textures de lueur
    this._temps = 0; // horloge de l'animation
    this._herbesHautes = []; // hautes herbes qui ondulent dans le vent : { x, y, couleur, brins }
    this._lucioles = null; // lucioles côté château
    this._ombres = null; // buffer basse résolution des ombres de nuages
    this._ombresCompteur = 0;
    this._feuilles = null; // feuilles qui tombent des arbres côté château
  }

  // Corruption du sol selon la position : 1 près de l'antre (terre morte), 0 près du château (terre saine)
  _corruption(x) {
    return 1 - lisser((x - 120) / (620 * this.etirement));
  }

  // Vrai si le point est sur une flaque (ou tout près)
  _surFlaque(x, y, marge = 0) {
    if (!this._flaques) return false;
    for (let f of this._flaques) {
      if ((x - f[0]) * (x - f[0]) + (y - f[1]) * (y - f[1]) < (f[2] + marge) * (f[2] + marge)) return true;
    }
    return false;
  }

  // Distance verticale entre y et le centre du couloir de jeu le plus proche
  _ecartVoie(y) {
    let m = 1e9;
    for (let v of TERRAIN_VOIES) m = Math.min(m, Math.abs(y - v));
    return m;
  }

  // Dessine une forme irrégulière (flaque, tache...) déformée au bruit de Perlin
  _blob(g, x, y, r, graine, aspect = 0.8, irregularite = 0.35) {
    g.push();
    g.beginShape();
    for (let a = 0; a < TWO_PI; a += 0.35) {
      let rr = r * (1 - irregularite + noise(graine + cos(a) * 0.9 + 5, graine + sin(a) * 0.9 + 5) * irregularite * 2);
      g.vertex(x + cos(a) * rr, y + sin(a) * rr * aspect);
    }
    g.endShape(CLOSE);
    g.pop();
  }

  // ---------- Sol ----------

  // Fond de terre : grandes plaques plus claires ou plus sombres, cendrées côté antre et plus vertes côté château
  // Calculé en basse résolution (1 pixel pour 4) puis étiré en douceur : rapide et sans bandes horizontales
  _solBase(g) {
    const ech = 4;
    const cw = Math.ceil(this.w / ech);
    const ch = Math.ceil(this.h / ech);
    const c = document.createElement("canvas");
    c.width = cw;
    c.height = ch;
    const cx = c.getContext("2d");
    const img = cx.createImageData(cw, ch);
    const d = img.data;

    for (let j = 0; j < ch; j++) {
      for (let i = 0; i < cw; i++) {
        let x = i * ech;
        let y = j * ech;
        // Deux échelles de bruit : plaques d'environ 200 px et irrégularités d'environ 60 px
        let n = noise(x * 0.0045, y * 0.0055) * 0.65 + noise(x * 0.016 + 40, y * 0.018 + 40) * 0.35;
        // Troisième échelle (grandes zones d'environ 350 px) : ocre sec d'un côté, humus sombre de l'autre
        let ton = (noise(x * 0.0028 + 300, y * 0.0032 + 300) - 0.5) * 2;
        let corr = this._corruption(x);

        // Terre saine (marron chaud) vers terre morte (plus sombre, grisée, légèrement violacée)
        let r = lerp(lerp(98, 138, n), lerp(80, 114, n), corr);
        let gr = lerp(lerp(68, 98, n), lerp(62, 88, n), corr);
        let b = lerp(lerp(40, 58, n), lerp(55, 74, n), corr);

        r += ton * 14;
        gr += ton * 7;
        b -= ton * 3;

        // Côté château : zones herbeuses qui verdissent la terre par plaques (le sol sous la prairie est déjà vert-brun)
        let herbe = (1 - corr) * lisser((x - 380) / (320 * this.etirement)) * (0.35 + 0.65 * noise(x * 0.01 + 99, y * 0.012 + 99));
        r = lerp(r, 62, herbe * 0.55);
        gr = lerp(gr, 96, herbe * 0.58);
        b = lerp(b, 42, herbe * 0.4);

        let k = (j * cw + i) * 4;
        d[k] = r;
        d[k + 1] = gr;
        d[k + 2] = b;
        d[k + 3] = 255;
      }
    }
    cx.putImageData(img, 0, 0);

    let ctx = g.drawingContext;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(c, 0, 0, this.w, this.h);
    ctx.restore();
  }

  // Ajoute du grain et des nuances de couleur sur la terre
  _texturePartielle(g, nbIterations) {
    nbIterations = Math.round(nbIterations * this.etirement);
    g.push();
    g.noStroke();
    // Place de petites ellipses semi-transparentes pour casser l'aspect lisse du fond
    for (let i = 0; i < nbIterations; i++) {
      let x = random(this.w),
        y = random(this.h);
      let n = noise(x * 0.02, y * 0.02);
      let corr = this._corruption(x);
      let r = lerp(60, 160, n);
      let gr = lerp(40, 110, n);
      let b = lerp(25, 70, n);
      // Côté antre, la terre perd sa chaleur : les teintes se rapprochent du gris
      let gris = (r + gr + b) / 3;
      r = lerp(r, gris, corr * 0.45);
      gr = lerp(gr, gris, corr * 0.35);
      b = lerp(b, gris, corr * 0.2);
      g.fill(r, gr, b, random(15, 50));
      g.ellipse(x, y, random(3, 12), random(3, 8));
    }

    // Mouchetures d'un ou deux pixels (grains de sable clairs, éclats de terre sombres)
    for (let i = 0; i < nbIterations * 0.6; i++) {
      let claire = random() < 0.5;
      g.fill(claire ? 255 : 0, claire ? 235 : 0, claire ? 200 : 0, random(10, 28));
      g.rect(random(this.w), random(this.h), random(1, 2.2), random(1, 2.2));
    }
    g.pop();
  }

  // Grain fin de la terre : une petite texture de grains clairs et sombres, répétée sur tout le sol
  _grainSol(g) {
    const T = 160;
    let c = document.createElement("canvas");
    c.width = T;
    c.height = T;
    let cx = c.getContext("2d");
    let img = cx.createImageData(T, T);
    let d = img.data;
    for (let i = 0; i < T * T; i++) {
      let v = random();
      let clair = v > 0.5;
      d[i * 4] = clair ? 255 : 0;
      d[i * 4 + 1] = clair ? 240 : 0;
      d[i * 4 + 2] = clair ? 215 : 0;
      d[i * 4 + 3] = Math.abs(v - 0.5) * 2 * 26;
    }
    cx.putImageData(img, 0, 0);

    let ctx = g.drawingContext;
    ctx.save();
    ctx.fillStyle = ctx.createPattern(c, "repeat");
    ctx.fillRect(0, 0, this.w, this.h);
    ctx.restore();
  }

  // Prairie : des milliers de brins d'herbe courts, sombres à la base et clairs à la pointe.
  // Dense et verte côté château, de plus en plus sèche et rare en approchant de l'antre, plus claire sur les sentiers
  _prairie(g) {
    const NB = 7; // nombre de teintes (0 = herbe morte, NB - 1 = herbe luxuriante)
    let sombres = [];
    let clairs = [];
    for (let i = 0; i < NB; i++) {
      sombres.push([]);
      clairs.push([]);
    }

    let nb = 0;
    for (let essais = 0; nb < 17000 * this.etirement && essais < 45000 * this.etirement; essais++) {
      let x = random(this.w - 55);
      let y = random(this.h);
      let fert = 1 - this._corruption(x);
      // Plaques d'herbe dense séparées de zones plus nues
      let touffe = noise(x * 0.035 + 12, y * 0.035 + 12);
      if (random() > Math.pow(fert, 1.2) * (0.3 + 1.0 * touffe)) continue;
      // Les couloirs de jeu restent dégagés : sentiers piétinés dans l'herbe, plus lisibles sous les ennemis et les tirs
      // La largeur du sentier ondule le long du couloir (de 6 à 16 px de chaque côté) : l'herbe empiète par endroits
      let ec = this._ecartVoie(y);
      let voie = constrain(Math.round((y - 150) / 50), 0, 7);
      let seuil = 6 + 10 * noise(x * 0.022 + voie * 17.3, 5.5);
      if (ec < seuil && random() < 0.9) continue;
      if (ec < seuil + 6 && random() < 0.35) continue;

      let h = random(3.5, 8.5) * (0.7 + 0.6 * touffe);
      let dx = random(-2.4, 2.4);
      let t = Math.min(NB - 1, Math.floor(constrain(fert * 0.75 + (touffe - 0.5) * 0.5 + random(-0.2, 0.2), 0, 0.999) * NB));
      sombres[t].push(x, y, x + dx * 0.4, y - h * 0.5);
      clairs[t].push(x + dx * 0.4, y - h * 0.5, x + dx, y - h);
      nb++;
    }

    let ctx = g.drawingContext;
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineWidth = 1.1;
    let tracer = (liste, couleur) => {
      ctx.strokeStyle = couleur;
      ctx.beginPath();
      for (let i = 0; i < liste.length; i += 4) {
        ctx.moveTo(liste[i], liste[i + 1]);
        ctx.lineTo(liste[i + 2], liste[i + 3]);
      }
      ctx.stroke();
    };
    for (let t = 0; t < NB; t++) {
      let k = t / (NB - 1);
      tracer(sombres[t], "rgba(" + Math.round(lerp(88, 26, k)) + "," + Math.round(lerp(76, 60, k)) + "," + Math.round(lerp(48, 28, k)) + ",0.82)");
      tracer(clairs[t], "rgba(" + Math.round(lerp(135, 100, k)) + "," + Math.round(lerp(118, 160, k)) + "," + Math.round(lerp(70, 62, k)) + ",0.8)");
    }
    ctx.restore();

    // Fleurs sauvages éparpillées en bancs de même couleur, là où la terre est saine
    const palette = ["rgb(246,246,238)", "rgb(250,214,84)", "rgb(240,160,190)", "rgb(182,152,232)", "rgb(150,186,240)"];
    let fleurs = palette.map(() => []);
    for (let essais = 0, n = 0; n < 150 * this.etirement && essais < 4000 * this.etirement; essais++) {
      let x = 330 + this._alea() * (this.w - 55 - 330);
      let y = this._alea() * this.h;
      if (this._alea() > Math.pow(1 - this._corruption(x), 1.6)) continue;
      if (noise(x * 0.03 + 55, y * 0.03 + 55) < 0.5) continue; // par bancs, pas uniformément
      if (this._ecartVoie(y) < 9) continue;
      let c = Math.floor(constrain((noise(x * 0.012 + 8, y * 0.012 + 8) - 0.25) / 0.5, 0, 0.999) * palette.length);
      fleurs[c].push(x, y);
      n++;
    }
    ctx.save();
    for (let c = 0; c < palette.length; c++) {
      ctx.fillStyle = palette[c];
      ctx.beginPath();
      for (let i = 0; i < fleurs[c].length; i += 2) {
        ctx.moveTo(fleurs[c][i] + 1.4, fleurs[c][i + 1]);
        ctx.arc(fleurs[c][i], fleurs[c][i + 1], 1.4, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.fillStyle = "rgb(255,226,120)"; // coeur de la fleur
      ctx.beginPath();
      for (let i = 0; i < fleurs[c].length; i += 2) {
        ctx.moveTo(fleurs[c][i] + 0.5, fleurs[c][i + 1]);
        ctx.arc(fleurs[c][i], fleurs[c][i + 1], 0.5, 0, Math.PI * 2);
      }
      ctx.fill();
    }
    ctx.restore();
  }

  // Sentiers de terre battue le long des 8 couloirs où marchent les ennemis
  _voies(g) {
    let ctx = g.drawingContext;
    let x0 = 85;
    let x1 = this.w - 55;

    g.push();
    for (let yc of TERRAIN_VOIES) {
      let graine = random(1000);

      // Trois couches de plus en plus étroites : les bords du sentier restent flous
      ctx.save();
      for (let [demi, alpha] of [[16, 0.03], [11.5, 0.03], [7, 0.028]]) {
        let grad = ctx.createLinearGradient(x0, 0, x1, 0);
        grad.addColorStop(0, "rgba(140,128,120," + alpha + ")"); // terre cendrée côté antre
        grad.addColorStop(1, "rgba(215,175,115," + alpha + ")"); // terre chaude côté château

        let haut = [];
        let bas = [];
        for (let x = x0; x <= x1; x += 8) {
          // Le sentier s'amincit à ses deux extrémités
          let effet = lisser((x - x0) / 70) * lisser((x1 - x) / 70);
          let h = demi * effet * (0.85 + 0.3 * noise(graine + x * 0.03));
          haut.push([x, yc - h + (noise(graine + x * 0.05 + 50) - 0.5) * 4]);
          bas.push([x, yc + h + (noise(graine + x * 0.05 + 90) - 0.5) * 4]);
        }

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(haut[0][0], haut[0][1]);
        for (let p of haut) ctx.lineTo(p[0], p[1]);
        for (let i = bas.length - 1; i >= 0; i--) ctx.lineTo(bas[i][0], bas[i][1]);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Ornières : deux traces discontinues laissées par les passages répétés
      g.stroke(60, 40, 25, 12);
      g.strokeWeight(1);
      for (let off of [-6, 6]) {
        for (let x = x0 + 40; x < x1 - 40; x += 6) {
          if (noise(graine + x * 0.04 + off * 7) > 0.47) {
            g.line(x, yc + off + noise(graine + x * 0.05) * 3, x + 6, yc + off + noise(graine + (x + 6) * 0.05) * 3);
          }
        }
      }
    }
    g.pop();
  }

  // Fissures ramifiées, plus nombreuses près de l'antre où elles rougeoient comme de la braise
  _fissures(g) {
    g.push();
    g.noFill();
    this._fissuresChaudes = [];
    for (let i = 0; i < Math.round(24 * this.etirement); i++) {
      let x = 95 + Math.pow(random(), 2.4) * (this.w - 300);
      let y = random(this.h);
      let loin = x > 420; // côté château la terre est saine : peu de fissures, courtes et discrètes
      let branches = [];
      this._brancheFissure(branches, x, y, random(TWO_PI), loin ? floor(random(3, 6)) : floor(random(5, 9)), loin ? 2 : 0);

      // Intensité de la lueur : maximale contre l'antre, nulle au-delà de x = 300
      let lueur = constrain(1 - (x - 95) / 205, 0, 1);

      for (let pts of branches) {
        if (lueur > 0.05) this._fissuresChaudes.push({ pts: pts, lueur: lueur });
        if (lueur > 0.05) {
          g.stroke(255, 70, 20, 20 * lueur);
          g.strokeWeight(6);
          this._tracer(g, pts);
          g.stroke(255, 120, 30, 42 * lueur);
          g.strokeWeight(3);
          this._tracer(g, pts);
        }
        // Liseré clair décalé d'un pixel : donne l'impression d'une arête de terre
        g.stroke(255, 235, 200, 22);
        g.strokeWeight(1);
        this._tracer(g, pts, 1, 1);
        // Noyau sombre de la fissure
        g.stroke(20, 12, 8, lueur > 0.05 ? 170 : loin ? 60 : 110);
        g.strokeWeight(1.3);
        this._tracer(g, pts);
      }
    }
    g.pop();
  }

  // Construit une fissure qui serpente et peut se diviser en deux (récursif, 2 niveaux)
  _brancheFissure(liste, x, y, angle, segments, profondeur) {
    let pts = [[x, y]];
    for (let s = 0; s < segments; s++) {
      angle += random(-0.7, 0.7);
      let l = random(5, 11);
      x += cos(angle) * l;
      y += sin(angle) * l;
      pts.push([x, y]);
      if (profondeur < 2 && random() < 0.16) {
        this._brancheFissure(liste, x, y, angle + random([-1, 1]) * random(0.5, 1.1), floor(segments * 0.6), profondeur + 1);
      }
    }
    liste.push(pts);
  }

  // Trace une ligne brisée (avec un éventuel décalage)
  _tracer(g, pts, dx = 0, dy = 0) {
    g.push();
    g.beginShape();
    for (let p of pts) g.vertex(p[0] + dx, p[1] + dy);
    g.endShape();
    g.pop();
  }

  // Cendres près de l'antre et quelques flaques d'eau sombre plus loin
  _flaquesEtCendres(g) {
    g.push();
    g.noStroke();
    this._flaques = []; // mémorisées pour que fleurs et buissons ne soient pas posés dessus

    // Amas de cendres grises, faits de plusieurs couches très transparentes
    for (let i = 0; i < 14; i++) {
      let x = random(95, 330);
      let y = random(this.h);
      let r = random(14, 40);
      for (let k = 0; k < 3; k++) {
        g.fill(70, 64, 64, 14);
        g.ellipse(x + random(-r * 0.3, r * 0.3), y + random(-r * 0.2, r * 0.2), r * random(1.2, 2), r * random(0.7, 1.2));
      }
    }

    // Flaques : bord de terre détrempée, eau sombre, reflet du ciel
    for (let i = 0; i < Math.round(6 * this.etirement); i++) {
      let x = random(350, this.w - 120);
      let y = random(60, this.h - 60);
      let r = random(12, 30);
      let graine = random(1000);
      this._flaques.push([x, y, r * 1.5]);

      g.fill(35, 25, 18, 60);
      this._blob(g, x, y, r * 1.35, graine);
      g.fill(64, 82, 100, 155);
      this._blob(g, x, y, r, graine);
      g.fill(88, 112, 128, 70); // eau un peu plus claire au centre : l'étendue paraît moins plate
      this._blob(g, x - r * 0.1, y - r * 0.08, r * 0.62, graine + 4);
      g.fill(170, 195, 220, 70);
      g.ellipse(x - r * 0.25, y - r * 0.25, r * 1.0, r * 0.4);
      g.fill(215, 230, 245, 55);
      g.ellipse(x - r * 0.35, y - r * 0.3, r * 0.45, r * 0.16);

      // Roseaux et quelques massettes sur le bord des flaques, côté château
      if (x > 480) {
        for (let k = 0; k < 11; k++) {
          let a = this._alea() * TWO_PI;
          let bx = x + cos(a) * r * 1.12;
          let by = y + sin(a) * r * 0.92;
          let h = 5 + this._alea() * 6;
          let penche = (this._alea() - 0.5) * 3;
          g.stroke(46 + this._alea() * 20, 88 + this._alea() * 26, 38, 220);
          g.strokeWeight(1);
          g.line(bx, by, bx + penche, by - h);
          if (this._alea() < 0.2) {
            g.stroke(92, 62, 36);
            g.strokeWeight(2.2);
            g.line(bx + penche, by - h, bx + penche * 1.05, by - h - 2.6);
          }
        }
        g.noStroke();
      }
    }
    g.pop();
  }

  // Ossements, crânes et branches mortes éparpillés près de l'antre
  _ossements(g) {
    g.push();
    // Branches mortes tordues
    g.noFill();
    for (let i = 0; i < 7; i++) {
      let x = random(110, 420);
      let y = random(40, this.h - 40);
      let a = random(TWO_PI);
      let l = random(16, 30);
      g.stroke(35, 25, 18, 200);
      g.strokeWeight(2.2);
      g.bezier(x, y, x + cos(a) * l * 0.4 + random(-6, 6), y + sin(a) * l * 0.4 + random(-6, 6), x + cos(a) * l * 0.7 + random(-6, 6), y + sin(a) * l * 0.7 + random(-6, 6), x + cos(a) * l, y + sin(a) * l);
      g.strokeWeight(1.2);
      for (let k = 0; k < 3; k++) {
        let t = random(0.3, 0.9);
        let bx = x + cos(a) * l * t;
        let by = y + sin(a) * l * t;
        let ba = a + random([-1, 1]) * random(0.6, 1.2);
        g.line(bx, by, bx + cos(ba) * random(4, 9), by + sin(ba) * random(4, 9));
      }
    }

    // Os longs avec leurs extrémités renflées
    for (let i = 0; i < 8; i++) {
      let x = random(75, 400);
      let y = random(this.h);
      let a = random(TWO_PI);
      let l = random(9, 16);
      let ex = cos(a) * l * 0.5;
      let ey = sin(a) * l * 0.5;

      g.stroke(0, 0, 0, 50);
      g.strokeWeight(3.5);
      g.line(x - ex + 1.5, y - ey + 2, x + ex + 1.5, y + ey + 2);

      g.stroke(205, 196, 170);
      g.strokeWeight(2.6);
      g.line(x - ex, y - ey, x + ex, y + ey);

      g.noStroke();
      g.fill(215, 206, 180);
      for (let s of [-1, 1]) {
        g.ellipse(x + ex * s - ey * 0.25, y + ey * s + ex * 0.25, 3.6, 3.6);
        g.ellipse(x + ex * s + ey * 0.25, y + ey * s - ex * 0.25, 3.6, 3.6);
      }
    }

    // Crânes
    g.noStroke();
    for (let i = 0; i < 4; i++) {
      let x = random(80, 330);
      let y = random(60, this.h - 60);
      let s = random(7, 10);
      g.fill(0, 0, 0, 55);
      g.ellipse(x + 1.5, y + 2.5, s * 1.1, s * 0.8);
      g.fill(210, 202, 178);
      g.ellipse(x, y, s, s * 0.9);
      g.rect(x - s * 0.28, y + s * 0.3, s * 0.56, s * 0.35, 1);
      g.fill(30, 22, 18);
      g.ellipse(x - s * 0.2, y - s * 0.02, s * 0.25, s * 0.28);
      g.ellipse(x + s * 0.2, y - s * 0.02, s * 0.25, s * 0.28);
      g.triangle(x, y + s * 0.1, x - s * 0.06, y + s * 0.26, x + s * 0.06, y + s * 0.26);
    }

    // Traces de batailles passées
    this._reliques(g);
    g.pop();
  }

  // Reliques d'anciens combats : lances brisées, boucliers fendus, casques cabossés et épées cassées, entre les couloirs
  _reliques(g) {
    g.push();
    // Essaie de placer n objets hors des couloirs et des flaques
    let ajouter = (n, dessiner) => {
      let ok = 0;
      for (let essais = 0; ok < Math.round(n * this.etirement) && essais < 80 * this.etirement; essais++) {
        let x = random(170, this.w - 280);
        let y = random(50, this.h - 50);
        if (this._ecartVoie(y) < 12 || this._surFlaque(x, y, 10)) continue;
        dessiner(x, y);
        ok++;
      }
    };

    // Lances brisées
    ajouter(3, (x, y) => {
      let a = random(TWO_PI);
      let l = random(26, 42);
      let ex = (cos(a) * l) / 2;
      let ey = (sin(a) * l) / 2;
      g.stroke(0, 0, 0, 50);
      g.strokeWeight(3);
      g.line(x - ex + 2, y - ey + 2.5, x + ex + 2, y + ey + 2.5);
      g.stroke(95, 65, 35);
      g.strokeWeight(2.2);
      g.line(x - ex, y - ey, x + ex, y + ey);
      g.stroke(140, 100, 60, 160);
      g.strokeWeight(0.8);
      g.line(x - ex, y - ey - 0.6, x + ex, y + ey - 0.6);
      // Éclats de bois au bout brisé
      g.stroke(70, 45, 25);
      g.strokeWeight(1);
      for (let i = 0; i < 3; i++) {
        let ba = a + random(-0.6, 0.6);
        g.line(x - ex, y - ey, x - ex - cos(ba) * random(2, 4), y - ey - sin(ba) * random(2, 4));
      }
      // Pointe de fer
      g.noStroke();
      g.fill(150, 152, 160);
      let tx = x + ex;
      let ty = y + ey;
      g.triangle(tx + cos(a) * 7, ty + sin(a) * 7, tx + cos(a + 1.9) * 2.6, ty + sin(a + 1.9) * 2.6, tx + cos(a - 1.9) * 2.6, ty + sin(a - 1.9) * 2.6);
    });

    // Boucliers ronds fendus
    ajouter(2, (x, y) => {
      let r = random(7, 9);
      g.noStroke();
      g.fill(0, 0, 0, 60);
      g.ellipse(x + 2, y + 2.5, r * 2.1, r * 1.9);
      g.fill(112, 76, 42);
      g.ellipse(x, y, r * 2, r * 1.9);
      g.stroke(70, 45, 25, 150);
      g.strokeWeight(0.8);
      for (let k = -1; k <= 1; k++) g.line(x + k * r * 0.5, y - r * 0.7, x + k * r * 0.5, y + r * 0.7);
      g.noFill();
      g.stroke(125, 125, 135);
      g.strokeWeight(1.6);
      g.ellipse(x, y, r * 2, r * 1.9);
      g.noStroke();
      g.fill(150, 150, 160);
      g.ellipse(x, y, r * 0.7, r * 0.7);
      g.fill(220, 220, 230, 120);
      g.ellipse(x - 0.6, y - 0.7, r * 0.25, r * 0.2);
      g.stroke(25, 15, 10, 200);
      g.strokeWeight(1);
      g.line(x - r * 0.5, y - r * 0.8, x + r * 0.2, y + r * 0.2);
      g.line(x + r * 0.2, y + r * 0.2, x + r * 0.6, y + r * 0.9);
    });

    // Casques cabossés
    ajouter(2, (x, y) => {
      let r = random(5, 6.5);
      g.noStroke();
      g.fill(0, 0, 0, 60);
      g.ellipse(x + 1.8, y + 2.2, r * 2.1, r * 1.8);
      let ctx = g.drawingContext;
      ctx.save();
      let grad = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, 0, x, y, r);
      grad.addColorStop(0, "rgb(195,197,205)");
      grad.addColorStop(1, "rgb(78,80,90)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * 0.92, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      g.stroke(60, 62, 70);
      g.strokeWeight(1);
      g.line(x, y - r * 0.9, x, y + r * 0.9);
      g.noStroke();
      g.fill(15, 12, 14, 200);
      g.ellipse(x, y + r * 0.5, r * 1.1, r * 0.4);
      g.fill(0, 0, 0, 40);
      g.ellipse(x + r * 0.3, y - r * 0.1, r * 0.5, r * 0.4);
    });

    // Épées brisées
    ajouter(2, (x, y) => {
      let a = random(TWO_PI);
      let l = random(12, 18);
      let ex = (cos(a) * l) / 2;
      let ey = (sin(a) * l) / 2;
      g.stroke(0, 0, 0, 50);
      g.strokeWeight(3);
      g.line(x - ex + 1.5, y - ey + 2, x + ex + 1.5, y + ey + 2);
      g.stroke(185, 188, 198);
      g.strokeWeight(2.4);
      g.line(x - ex, y - ey, x + ex, y + ey);
      g.stroke(255, 255, 255, 110);
      g.strokeWeight(0.8);
      g.line(x - ex, y - ey - 0.7, x + ex, y + ey - 0.7);
      // Garde et poignée du côté opposé à la cassure
      g.stroke(110, 95, 60);
      g.strokeWeight(2);
      g.line(x - ex - sin(a) * 3.5, y - ey + cos(a) * 3.5, x - ex + sin(a) * 3.5, y - ey - cos(a) * 3.5);
      g.stroke(70, 45, 28);
      g.strokeWeight(2.6);
      g.line(x - ex, y - ey, x - ex - cos(a) * 5, y - ey - sin(a) * 5);
    });
    g.pop();
  }

  // Grandes taches sur le sol : zones humides sombres et zones sèches plus claires
  // Faites de dégradés radiaux superposés : les bords sont parfaitement flous, sans arêtes visibles
  _taches(g) {
    let ctx = g.drawingContext;

    // Une tache = un lobe ovale et incliné dont l'opacité s'efface vers le bord
    let lobe = (x, y, r, aspect, rot, rgb, alpha) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.scale(1, aspect);
      let gr = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      gr.addColorStop(0, "rgba(" + rgb + "," + alpha + ")");
      gr.addColorStop(0.6, "rgba(" + rgb + "," + alpha * 0.45 + ")");
      gr.addColorStop(1, "rgba(" + rgb + ",0)");
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    // Zones humides sombres : 3 lobes qui se chevauchent pour une silhouette irrégulière
    for (let i = 0; i < Math.round(28 * this.etirement); i++) {
      let x = random(this.w),
        y = random(this.h),
        r = random(30, 100);
      for (let k = 0; k < 3; k++) {
        lobe(x + random(-r * 0.5, r * 0.5), y + random(-r * 0.4, r * 0.4), r * random(0.55, 0.95), random(0.55, 0.95), random(Math.PI), "50,35,20", 0.1);
      }
    }

    // Zones sèches et poussiéreuses plus claires
    for (let i = 0; i < Math.round(14 * this.etirement); i++) {
      let x = random(this.w),
        y = random(this.h),
        r = random(25, 70);
      for (let k = 0; k < 2; k++) {
        lobe(x + random(-r * 0.4, r * 0.4), y + random(-r * 0.3, r * 0.3), r * random(0.6, 1), random(0.6, 0.95), random(Math.PI), "185,150,100", 0.08);
      }
    }
  }

  // Cailloux avec ombre, volume et reflet : petits groupes, quelques gros blocs, jamais au milieu d'un couloir de jeu
  _cailloux(g) {
    // Petits groupes de 1 à 3 cailloux
    for (let i = 0; i < Math.round(42 * this.etirement); i++) {
      let cx = random(this.w - 60);
      let cy = random(this.h);
      let nb = floor(random(1, 4));
      for (let j = 0; j < nb; j++) {
        let x = cx + random(-18, 18);
        let y = cy + random(-12, 12);
        if (this._ecartVoie(y) < 9 || this._surFlaque(x, y, 3)) continue;
        this._caillou(g, x, y, random(3, 10), random(70, 140), random(1000));
      }
    }

    // Quelques gros blocs isolés
    for (let i = 0; i < Math.round(6 * this.etirement); i++) {
      let x = random(130, this.w - 90);
      let y = random(this.h);
      if (this._ecartVoie(y) < 12 || this._surFlaque(x, y, 6)) continue;
      this._caillou(g, x, y, random(11, 16), random(80, 120), random(1000));
    }
  }

  // Un caillou : ombre, corps dégradé (clair en haut, sombre en bas), contour, reflet et parfois de la mousse
  _caillou(g, x, y, size, grey, seed) {
    g.push();
    // Ombre sous le caillou
    g.noStroke();
    g.fill(25, 15, 10, 100);
    g.ellipse(x + size * 0.4, y + size * 0.5, size * 1.3, size * 0.7);

    // Forme irrégulière du corps
    let pts = [];
    for (let a = 0; a < TWO_PI; a += 0.8) {
      let rr = size * (0.7 + noise(seed + a) * 0.5);
      pts.push([x + cos(a) * rr, y + sin(a) * rr * 0.75]);
    }

    let ctx = g.drawingContext;
    ctx.save();
    let grad = ctx.createLinearGradient(x, y - size * 0.9, x, y + size * 0.8);
    let haut = Math.min(255, grey + 30);
    let bas = Math.max(0, grey - 32);
    grad.addColorStop(0, "rgb(" + haut + "," + haut * 0.98 + "," + haut * 0.94 + ")");
    grad.addColorStop(1, "rgb(" + bas + "," + bas * 0.97 + "," + bas * 0.93 + ")");
    ctx.fillStyle = grad;
    ctx.strokeStyle = "rgba(0,0,0,0.35)";
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let p of pts) ctx.lineTo(p[0], p[1]);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Petit reflet clair sur le dessus
    g.noStroke();
    g.fill(255, 255, 255, 60);
    g.ellipse(x - size * 0.25, y - size * 0.3, size * 0.5, size * 0.35);

    // Côté château, l'humidité fait pousser de la mousse sur certains cailloux
    if (x > 480 && random() < 0.45) {
      g.fill(70, 110, 45, 150);
      g.ellipse(x - size * 0.1, y - size * 0.35, size * 0.7, size * 0.3);
    }
    g.pop();
  }

  // Touffes d'herbe, fleurs en bouquets et buissons : vivants côté château, secs et clairsemés côté antre
  _plantes(g) {
    g.push();
    // Touffes d'herbe courbées (plus nombreuses là où la terre est saine)
    let touffes = 0;
    let essais = 0;
    while (touffes < 80 * this.etirement && essais < 600 * this.etirement) {
      essais++;
      let x = random(this.w - 55);
      let y = random(this.h);
      let corr = this._corruption(x);
      if (random() > 0.2 + 0.8 * (1 - corr)) continue;
      if (this._ecartVoie(y) < 7 && random() < 0.7) continue; // le sentier reste plutôt dégagé
      if (this._surFlaque(x, y, 4)) continue;
      touffes++;

      let nbFeuilles = floor(random(2, 6));
      let hauteur = random(6, 16);

      // Tige centrale de la touffe (verte côté château, sèche côté antre)
      g.stroke(lerp(40, 95, corr), lerp(70, 80, corr), lerp(30, 45, corr));
      g.strokeWeight(1);
      g.line(x, y, x + random(-2, 2), y - hauteur);

      // Brins latéraux courbés grâce à des courbes de Bézier
      for (let j = 0; j < nbFeuilles; j++) {
        let angle = -HALF_PI + random(-0.9, 0.9);
        let len = random(4, 10);
        let h = lerp(70, 130, random());
        g.stroke(lerp(30, 105, corr), lerp(h * 0.8, 92, corr), lerp(20, 52, corr), 200);
        g.strokeWeight(1.2);
        g.noFill();
        g.bezier(
          x,
          y - random(2, hauteur * 0.7),
          x + cos(angle) * len * 0.4,
          y + sin(angle) * len * 0.4,
          x + cos(angle) * len * 0.7,
          y + sin(angle) * len * 0.7,
          x + cos(angle) * len,
          y + sin(angle) * len - hauteur * 0.3
        );
      }
    }

    // Hautes herbes : mémorisées ici (de façon déterministe) mais dessinées en direct dans _animer pour onduler au vent
    this._herbesHautes = [];
    for (let essais = 0; this._herbesHautes.length < 70 * this.etirement && essais < 800 * this.etirement; essais++) {
      let x = random(330, this.w - 70);
      let y = random(20, this.h - 20);
      let corr = this._corruption(x);
      if (random() > 1 - corr * 1.3) continue; // plus denses là où la terre est saine
      if (this._ecartVoie(y) < 9 || this._surFlaque(x, y, 6)) continue;
      let brins = [];
      for (let k = 0; k < 5; k++) {
        brins.push({ dx: random(-3, 3), h: random(9, 17), cx: random(-3, 3), tx: random(-4, 4) });
      }
      let v = random();
      this._herbesHautes.push({
        x: x,
        y: y,
        couleur: "rgba(" + Math.round(lerp(50, 82, v)) + "," + Math.round(lerp(82, 112, v)) + "," + Math.round(lerp(32, 44, v)) + ",0.85)",
        brins: brins
      });
    }

    // Bouquets de petites fleurs, uniquement là où la terre est saine
    let couleursFleurs = [color(255, 180, 200), color(255, 220, 100), color(200, 150, 255), color(255, 160, 80), color(255, 255, 255)];
    for (let b = 0; b < Math.round(8 * this.etirement); b++) {
      let bx = random(450, this.w - 100);
      let by = random(60, this.h - 60);
      let c = random(couleursFleurs);
      for (let i = 0; i < floor(random(3, 7)); i++) {
        let x = bx + random(-22, 22);
        let y = by + random(-14, 14);
        if (this._surFlaque(x, y, 6)) continue;
        g.stroke(40, 70, 30);
        g.strokeWeight(1);
        g.line(x, y, x, y - 6);
        g.noStroke();
        // Cinq pétales autour d'un coeur jaune
        g.fill(c);
        for (let p = 0; p < 5; p++) {
          let a = (p / 5) * TWO_PI + x;
          g.ellipse(x + cos(a) * 1.9, y - 8 + sin(a) * 1.9, 2.6, 2.6);
        }
        g.fill(255, 255, 0);
        g.ellipse(x, y - 8, 1.6, 1.6);
      }
    }

    // Buissons posés entre deux couloirs pour ne jamais gêner la lecture des lignes de jeu
    for (let i = 0; i < Math.round(7 * this.etirement); i++) {
      let x = random(600, this.w - 100);
      let y = 125 + 50 * floor(random(0, 9)) + random(-3, 3);
      let r = random(6, 9);
      if (this._surFlaque(x, y, r + 4)) continue;

      g.noStroke();
      g.fill(15, 25, 10, 90);
      g.ellipse(x + 2, y + r * 0.7, r * 3, r * 1.1);
      for (let k = 0; k < 6; k++) {
        g.fill(35, 78, 35);
        g.ellipse(x + random(-r, r), y + random(-r * 0.5, r * 0.5), r * 1.3, r * 1.2);
      }
      for (let k = 0; k < 5; k++) {
        g.fill(70, 125, 50, 170);
        g.ellipse(x + random(-r, r * 0.6) - 1, y + random(-r * 0.6, 0) - 1, r * 0.8, r * 0.7);
      }
      if (random() < 0.5) {
        g.fill(200, 40, 50);
        for (let k = 0; k < 4; k++) g.ellipse(x + random(-r, r), y + random(-r * 0.5, r * 0.4), 1.8, 1.8);
      }
    }
    g.pop();
  }

  // Petits brins d'herbe, cailloux minuscules et traces sombres près de l'antre
  _details(g) {
    g.push();
    // Brins d'herbe courts dispersés (verts côté château, secs côté antre)
    let nb = 0;
    let essais = 0;
    while (nb < 200 * this.etirement && essais < 1000 * this.etirement) {
      essais++;
      let x = random(this.w - 55);
      let y = random(this.h);
      let corr = this._corruption(x);
      if (random() > 0.25 + 0.75 * (1 - corr)) continue;
      nb++;
      let h = random(2, 6);
      g.stroke(lerp(60, 120, corr), lerp(100, 100, corr), lerp(40, 55, corr), 180);
      g.strokeWeight(1);
      // Dessine 3 petits brins serrés par touffe
      for (let k = 0; k < 3; k++) {
        g.line(x + k - 1, y, x + k - 1 + random(-1, 1), y - h);
      }
    }

    // Graviers minuscules
    g.noStroke();
    for (let i = 0; i < Math.round(160 * this.etirement); i++) {
      let clair = random() < 0.5;
      g.fill(clair ? 190 : 40, clair ? 175 : 30, clair ? 150 : 22, random(70, 140));
      g.ellipse(random(this.w - 55), random(this.h), random(1, 2.4), random(1, 1.8));
    }

    // Souches et troncs couchés côté château
    this._troncs(g);

    // Traînées sombres, comme du sang séché ou de l'ichor, près de l'antre
    for (let i = 0; i < 9; i++) {
      let x = random(95, 300);
      let y = random(this.h);
      let graine = random(1000);
      g.fill(90, 15, 20, 30);
      this._blob(g, x, y, random(8, 18), graine, 0.6, 0.45);
      g.fill(60, 8, 12, 40);
      this._blob(g, x + 1, y, random(4, 9), graine + 3, 0.6, 0.45);
    }
    g.pop();
  }

  // Souches et troncs tombés, posés entre les couloirs, côté château
  _troncs(g) {
    let place = (xMin, xMax) => {
      for (let essais = 0; essais < 40; essais++) {
        let x = random(xMin, xMax);
        let y = random(50, this.h - 50);
        if (this._ecartVoie(y) >= 15 && !this._surFlaque(x, y, 12)) return [x, y];
      }
      return null;
    };

    g.push();
    // Souches avec leurs cernes
    for (let i = 0; i < Math.round(3 * this.etirement); i++) {
      let p = place(560, this.w - 100);
      if (!p) continue;
      let [x, y] = p;
      let r = random(7, 10);
      g.noStroke();
      g.fill(0, 0, 0, 70);
      g.ellipse(x + 2, y + 3, r * 2.2, r * 1.8);
      g.fill(70, 50, 32);
      g.ellipse(x, y, r * 2.1, r * 1.9);
      g.fill(150, 115, 72);
      g.ellipse(x, y - 0.5, r * 1.7, r * 1.5);
      g.noFill();
      g.stroke(110, 80, 48, 180);
      g.strokeWeight(0.8);
      g.ellipse(x, y - 0.5, r * 1.2, r * 1.05);
      g.ellipse(x, y - 0.5, r * 0.6, r * 0.5);
      g.stroke(60, 40, 25, 160);
      g.line(x, y - 0.5, x + r * 0.7, y - r * 0.3);
      g.noStroke();
      g.fill(70, 110, 45, 130);
      g.ellipse(x - r * 0.8, y + r * 0.25, r * 0.7, r * 0.5);
    }

    // Troncs couchés
    for (let i = 0; i < Math.round(2 * this.etirement); i++) {
      let p = place(480, this.w - 120);
      if (!p) continue;
      let [x, y] = p;
      let l = random(28, 42);
      let rr = random(4.5, 6);
      g.push();
      g.translate(x, y);
      g.rotate(random(-0.4, 0.4) + (random() < 0.5 ? 0 : PI));
      g.noStroke();
      g.fill(0, 0, 0, 65);
      g.rect(-l / 2 + 2, -rr + 3, l, rr * 2, rr * 0.5);
      g.fill(88, 62, 38);
      g.rect(-l / 2, -rr, l, rr * 2, rr * 0.5);
      g.fill(125, 92, 58);
      g.rect(-l / 2 + 2, -rr + 1.5, l - 4, 2.2, 1);
      g.stroke(55, 38, 24, 150);
      g.strokeWeight(0.8);
      for (let k = 0; k < 5; k++) {
        let bx = random(-l / 2 + 3, l / 2 - 3);
        g.line(bx, -rr + 2, bx + random(-1, 1), rr - 2);
      }
      g.noStroke();
      g.fill(70, 110, 45, 120);
      g.rect(-l * 0.2, rr * 0.2, l * 0.35, rr * 0.7, 2);
      g.fill(150, 115, 72);
      g.ellipse(l / 2, 0, rr * 0.9, rr * 1.9);
      g.noFill();
      g.stroke(110, 80, 48, 170);
      g.strokeWeight(0.7);
      g.ellipse(l / 2, 0, rr * 0.5, rr * 1.1);
      g.pop();
    }
    g.pop();
  }

  // ---------- Lisière de forêt ----------

  // Arbres le long du bord haut et du bord bas, en dehors des couloirs de jeu : feuillus côté château, arbres morts côté antre
  _foret(g) {
    let planter = (x, y, r) => {
      let mort = random() < lisser((this._corruption(x) - 0.3) / 0.5);
      if (mort) this._arbreMort(g, x, y, r * 0.95);
      else this._arbreVivant(g, x, y, r);
      return mort;
    };

    // Seconde rangée plus petite, dessinée en premier pour donner de la profondeur côté château
    for (let i = 0; i < Math.round(9 * this.etirement); i++) {
      let x = random(450, this.w - 80);
      let y = random(32, 70);
      this._arbreVivant(g, x, y, Math.min(random(16, 26), 108 - y));
      this._arbreVivant(g, random(450, this.w - 80), random(552, 572), random(14, 20));
    }

    // Rangée principale : serrée côté château, espacée côté antre
    for (let haut of [true, false]) {
      let x = random(105, 140);
      while (x < this.w - 75) {
        let r;
        let y;
        if (haut) {
          y = random(-4, 62);
          r = Math.min(random(24, 40), 108 - y); // le feuillage ne doit jamais déborder sur le couloir du haut
        } else {
          y = random(564, 606);
          r = random(22, 34);
        }
        let mort = planter(x, y, r);
        x += r * (mort ? random(2.0, 3.2) : random(1.0, 1.55));
      }
    }
  }

  // Un feuillu vu de dessus : ombre portée, puis trois couches de feuillage de plus en plus claires vers le haut-gauche (d'où vient la lumière)
  _arbreVivant(g, x, y, r) {
    let ctx = g.drawingContext;

    g.push();
    // Ombre portée sur le sol, décalée vers le bas-droite
    ctx.save();
    let sx = x + r * 0.38;
    let sy = y + r * 0.5;
    let ombre = ctx.createRadialGradient(sx, sy, r * 0.2, sx, sy, r * 1.15);
    ombre.addColorStop(0, "rgba(5,12,5,0.5)");
    ombre.addColorStop(1, "rgba(5,12,5,0)");
    ctx.fillStyle = ombre;
    ctx.beginPath();
    ctx.ellipse(sx, sy, r * 1.25, r * 0.98, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    let teinte = random(-12, 12);
    g.noStroke();
    // Un paquet de feuilles : n taches rondes réparties dans un disque
    let paquet = (n, cx, cy, rayon, tMin, tMax, couleur) => {
      for (let i = 0; i < n; i++) {
        let a = random(TWO_PI);
        let d = Math.sqrt(random()) * rayon;
        g.fill(couleur[0] + teinte, couleur[1] + teinte, couleur[2] + teinte * 0.5, couleur[3] ?? 255);
        let s = r * random(tMin, tMax);
        g.ellipse(cx + cos(a) * d, cy + sin(a) * d * 0.95, s, s * 0.92);
      }
    };
    paquet(24, x, y, r * 0.78, 0.55, 0.85, [22, 52, 26]); // masse sombre
    paquet(30, x - r * 0.1, y - r * 0.14, r * 0.68, 0.38, 0.62, [40, 90, 40]); // ton moyen

    // Dessous du feuillage : quelques masses plus sombres en bas à droite (à l'opposé de la lumière) pour donner du volume
    for (let i = 0; i < 9; i++) {
      let a = this._alea() * TWO_PI;
      let d = Math.sqrt(this._alea()) * r * 0.32;
      let sz = r * (0.2 + this._alea() * 0.16);
      g.fill(16 + teinte * 0.5, 38 + teinte * 0.5, 20, 170);
      g.ellipse(x + r * 0.42 + cos(a) * d, y + r * 0.44 + sin(a) * d, sz, sz * 0.92);
    }

    paquet(26, x - r * 0.26, y - r * 0.3, r * 0.5, 0.26, 0.46, [88, 142, 58]); // lumière
    paquet(12, x - r * 0.34, y - r * 0.38, r * 0.3, 0.13, 0.24, [165, 200, 98, 210]); // éclats de soleil
    g.pop();
  }

  // Un arbre mort vu de dessus : réseau de branches noueuses qui rayonnent depuis le tronc
  _arbreMort(g, x, y, r) {
    let segments = [];
    let nb = floor(random(5, 8));
    for (let i = 0; i < nb; i++) {
      this._brancheMorte(segments, x, y, (i / nb) * TWO_PI + random(-0.4, 0.4), r * random(0.7, 1.0), 0);
    }

    g.push();
    let echelle = r / 32;
    let epaisseurs = [3.6 * echelle + 0.8, 2.2 * echelle + 0.6, 1.2 * echelle + 0.4];
    let trace = (dx, dy, couleur, facteur, profondeurMax) => {
      g.noFill();
      g.stroke(couleur);
      for (let s of segments) {
        if (s.profondeur > profondeurMax) continue;
        g.strokeWeight(epaisseurs[s.profondeur] * facteur);
        g.beginShape();
        for (let p of s.pts) g.vertex(p[0] + dx, p[1] + dy);
        g.endShape();
      }
    };
    trace(3, 4, color(0, 0, 0, 50), 1.6, 2); // ombre portée
    trace(0, 0, color(30, 22, 16), 1, 2); // bois sombre
    trace(-0.8, -0.8, color(96, 76, 52, 160), 0.35, 1); // lumière sur le dessus des branches

    g.noStroke();
    g.fill(24, 17, 12);
    g.ellipse(x, y, r * 0.3, r * 0.28);
    g.fill(70, 55, 38, 160);
    g.ellipse(x - r * 0.04, y - r * 0.05, r * 0.15, r * 0.13);
    g.pop();
  }

  // Construit une branche qui serpente et se ramifie (récursif)
  _brancheMorte(liste, x, y, a, l, profondeur) {
    let pts = [[x, y]];
    let n = 3;
    for (let i = 1; i <= n; i++) {
      a += random(-0.35, 0.35);
      x += (cos(a) * l) / n;
      y += (sin(a) * l) / n;
      pts.push([x, y]);
    }
    liste.push({ pts: pts, profondeur: profondeur });

    if (profondeur < 2) {
      let nb = profondeur === 0 ? floor(random(2, 4)) : 2;
      for (let k = 0; k < nb; k++) {
        let p = pts[Math.min(n, Math.round(random(0.35, 0.9) * n))];
        this._brancheMorte(liste, p[0], p[1], a + random([-1, 1]) * random(0.5, 1.1), l * random(0.35, 0.55), profondeur + 1);
      }
    }
  }

  // ---------- Château ----------

  // Mur du château à droite (le canon du joueur est placé juste devant dans sketch.js, et les tourelles plus à gauche)
  _chateau(g) {
    // Position X du rempart (dans ennemi.js, les ennemis retirent de la vie à vieMur quand ils dépassent width - taille/2)
    let wallX = this.w - 50;
    let ctx = g.drawingContext;

    g.push();
    // Ombre portée du mur sur le sol (dégradé doux)
    ctx.save();
    let ombre = ctx.createLinearGradient(wallX - 60, 0, wallX, 0);
    ombre.addColorStop(0, "rgba(0,0,0,0)");
    ombre.addColorStop(1, "rgba(0,0,0,0.4)");
    ctx.fillStyle = ombre;
    ctx.fillRect(wallX - 60, 0, 60, this.h);
    ctx.restore();

    // Herbe contre le pied du mur
    g.strokeWeight(1);
    for (let i = 0; i < 90; i++) {
      let x = wallX - random(1, 14);
      let y = random(this.h);
      g.stroke(40, random(80, 125), 30, 190);
      g.line(x, y, x + random(-1.5, 1.5), y - random(3, 8));
    }

    // Joints de mortier : la base du mur est sombre et les briques se détachent dessus
    g.noStroke();
    g.fill(52, 52, 60);
    g.rect(wallX, 0, 50, this.h);

    // Briques du mur avec variations de teinte, mousse, éclats et fissures
    g.strokeWeight(1);
    let brickH = 20;
    let brickW = 25;

    // Les rangées décalées commencent par une demi-brique : on découpe tout ce qui dépasserait du mur
    ctx.save();
    ctx.beginPath();
    ctx.rect(wallX, 0, 50, this.h);
    ctx.clip();

    for (let y = 0; y < this.h; y += brickH) {
      // Décale d'une demi-brique une rangée sur deux pour poser les pierres en quinconce
      let offset = floor(y / brickH) % 2 === 0 ? 0 : brickW / 2;
      for (let x = wallX + offset - (offset ? brickW : 0); x < this.w; x += brickW) {
        let n = noise(x * 0.1, y * 0.1);
        let c = lerp(78, 112, n) + random(-5, 5);

        // Léger écart de teinte : certaines pierres tirent vers le chaud, d'autres vers le froid
        let chaud = random(-6, 6);
        g.noStroke();
        g.fill(c + chaud, c, c - chaud + 4);
        g.rect(x + 1, y + 1, brickW - 2, brickH - 2, 1);

        // Liseré clair en haut et sombre en bas pour donner du relief à chaque brique
        g.fill(255, 255, 255, 22);
        g.rect(x + 1, y + 1, brickW - 2, 2);

        g.fill(0, 0, 0, 42);
        g.rect(x + 1, y + brickH - 3, brickW - 2, 2);

        // Mousse sur les pierres les plus humides
        if (noise(x * 0.06 + 300, y * 0.05 + 300) > 0.64) {
          g.fill(62, 100, 48, 85);
          g.rect(x + 1, y + brickH * 0.45, brickW - 2, brickH * 0.5 - 1);
        }

        // Éclat sombre dans un coin
        if (random() < 0.12) {
          g.fill(0, 0, 0, 55);
          g.rect(x + (random() < 0.5 ? 1 : brickW - 6), y + 1, 5, 4);
        }

        // Fissure en diagonale
        if (random() < 0.06) {
          g.stroke(20, 20, 26, 140);
          g.line(x + random(4, 10), y + 2, x + random(12, 20), y + brickH - 3);
        }
      }
    }

    ctx.restore();

    // Lierre qui grimpe sur le mur : une tige et des feuilles sombres, à l'écart des torches
    for (let i = 0; i < 5; i++) {
      let ix = wallX + 16 + this._alea() * 28;
      let iy = 20 + this._alea() * (this.h - 120);
      let longueur = 40 + this._alea() * 60;
      g.stroke(36, 52, 30, 200);
      g.strokeWeight(1.1);
      g.line(ix, iy, ix + (this._alea() - 0.5) * 6, iy + longueur);
      g.noStroke();
      for (let k = 0; k < 18; k++) {
        g.push();
        g.translate(ix + (this._alea() - 0.5) * 9, iy + (k / 18) * longueur + (this._alea() - 0.5) * 4);
        g.rotate(this._alea() * PI);
        g.fill(36 + this._alea() * 24, 82 + this._alea() * 40, 36, 230);
        g.ellipse(0, 0, 4.6, 2.6);
        g.pop();
      }
    }

    // Éclairage du mur : bord clair côté champ de bataille, face intérieure plus sombre, assombrissement en haut et en bas
    ctx.save();
    let face = ctx.createLinearGradient(wallX, 0, this.w, 0);
    face.addColorStop(0, "rgba(255,255,255,0.08)");
    face.addColorStop(0.5, "rgba(255,255,255,0)");
    face.addColorStop(1, "rgba(0,0,0,0.16)");
    ctx.fillStyle = face;
    ctx.fillRect(wallX, 0, 50, this.h);
    ctx.restore();

    // Supports de torches sur la face du mur, dans l'intervalle entre deux créneaux (les flammes sont animées dans _animer)
    this._torches = [];
    for (let k = 1; k < 10; k += 2) {
      let ty = 45 + 60 * k;
      if (ty > this.h - 10) continue;
      let tx = wallX + 9;
      this._torches.push({ x: tx, y: ty - 8 });

      g.noStroke();
      g.fill(0, 0, 0, 30); // suie sur la pierre au-dessus de la flamme
      g.ellipse(tx, ty - 18, 9, 18);
      g.fill(0, 0, 0, 30);
      g.ellipse(tx, ty - 16, 6, 12);
      g.fill(30, 24, 20); // manche en bois et coupelle en fer
      g.rect(tx - 1.5, ty - 6, 3, 12);
      g.fill(60, 60, 66);
      g.rect(tx - 4, ty - 8, 8, 3, 1);
    }

    // Créneaux le long du rempart
    g.noStroke();
    for (let y = 0; y < this.h; y += 60) {
      // Ombre du créneau sur le sol (décalée vers la gauche, comme celle du mur)
      g.fill(0, 0, 0, 55);
      g.rect(wallX - 25, y + 6, 10, 30);

      // Ombre sous le créneau
      g.fill(0, 0, 0, 80);
      g.rect(wallX - 15, y + 5, 15, 30);

      // Bloc de pierre du créneau
      g.fill(100, 100, 110);
      g.rect(wallX - 15, y, 15, 30);

      // Joints entre les pierres du créneau
      g.stroke(60, 60, 70, 130);
      g.strokeWeight(1);
      g.line(wallX - 15, y + 10, wallX, y + 10);
      g.line(wallX - 15, y + 20, wallX, y + 20);
      g.line(wallX - 7, y, wallX - 7, y + 10);
      g.line(wallX - 11, y + 10, wallX - 11, y + 20);
      g.line(wallX - 4, y + 20, wallX - 4, y + 30);
      g.noStroke();

      // Reflets sur les bords haut et gauche
      g.fill(255, 255, 255, 30);
      g.rect(wallX - 15, y, 15, 3);
      g.rect(wallX - 15, y, 3, 30);
    }
    g.pop();
  }

  // ---------- Antre ----------

  // Zone sombre à gauche d'où arrivent les ennemis (avec roche déchiquetée, brume rouge, braises et yeux)
  _antreMonstres(g) {
    // Dégradé noir depuis le bord gauche (là où vagues.js fait apparaître les ennemis à x = 10)
    let ctx = g.drawingContext;
    ctx.save();
    let grad = ctx.createLinearGradient(0, 0, 100, 0);
    grad.addColorStop(0, "rgba(0, 0, 0, 1)");
    grad.addColorStop(0.3, "rgba(0, 0, 0, 1)");
    grad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 100, this.h);
    ctx.restore();

    // Stalactites et stalagmites : masses rocheuses irrégulières en haut et en bas de l'entrée
    for (let haut of [true, false]) {
      let graine = random(1000);
      let pts = [];
      for (let x = 0; x <= 96; x += 3) {
        // La roche s'efface en s'éloignant de l'antre ; deux échelles de bruit pour des dents inégales
        let fondu = 1 - lisser((x - 40) / 56);
        let dent = Math.pow(noise(graine + x * 0.09), 2.2) * 0.75 + Math.pow(noise(graine + 100 + x * 0.3), 3) * 0.35;
        let prof = (16 + 80 * dent) * fondu;
        pts.push([x, haut ? prof : this.h - prof]);
      }

      ctx.save();
      let rocher = ctx.createLinearGradient(0, haut ? 0 : this.h, 0, haut ? 100 : this.h - 100);
      rocher.addColorStop(0, "rgb(8,8,12)");
      rocher.addColorStop(1, "rgb(34,24,28)");
      ctx.fillStyle = rocher;
      ctx.strokeStyle = "rgba(150,55,45,0.4)"; // lueur rougeâtre sur l'arête des rochers
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, haut ? 0 : this.h);
      for (let p of pts) ctx.lineTo(p[0], p[1]);
      ctx.lineTo(96, haut ? 0 : this.h);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let p of pts) ctx.lineTo(p[0], p[1]);
      ctx.stroke();
      ctx.restore();
    }

    // Rochers de l'entrée posés entre deux couloirs : chaque ligne de jeu semble sortir de l'antre comme d'un tunnel
    for (let k = 0; k < 9; k++) {
      let y = 125 + 50 * k + random(-3, 3);
      this._rocherAntre(g, random(50, 90), y, random(10, 16));
      if (random() < 0.7) this._rocherAntre(g, random(35, 95), y + random(-9, 9), random(5, 9));
    }

    // Halos rougeâtres dans l'ombre
    g.push();
    g.noStroke();
    for (let i = 0; i < 50; i++) {
      g.fill(100, 20, 30, 20);
      let fogX = random(0, 100);
      g.ellipse(fogX, random(this.h), random(50, 150), random(50, 150));
    }
    g.pop();

    // Braises qui flottent à l'entrée de l'antre
    g.push();
    g.noStroke();
    g.drawingContext.shadowBlur = 8;
    g.drawingContext.shadowColor = "orange";
    for (let i = 0; i < 22; i++) {
      let s = random(1.2, 2.6);
      g.fill(255, random(120, 200), 40, random(120, 220));
      g.ellipse(random(8, 110), random(30, this.h - 30), s, s);
    }
    g.drawingContext.shadowBlur = 0;
    g.pop();

    // Paires d'yeux rouges luisants cachés dans le noir (dessinés en direct dans _animer pour pouvoir cligner)
    this._yeux = [];
    for (let i = 0; i < 6; i++) {
      this._yeux.push({ x: random(10, 50), y: random(60, this.h - 60), s: random(4, 8), prochain: Math.random() * 400, cligne: 0 });
    }
  }

  // Un rocher sombre de l'entrée de l'antre : forme irrégulière, dégradé, arête rougie par la lueur des fissures
  _rocherAntre(g, x, y, r) {
    let graine = random(1000);
    let pts = [];
    for (let a = 0; a < TWO_PI; a += 0.6) {
      let rr = r * (0.72 + noise(graine + cos(a) * 1.3 + 3, graine + sin(a) * 1.3 + 3) * 0.55);
      pts.push([x + cos(a) * rr, y + sin(a) * rr * 0.8]);
    }

    g.push();
    g.noStroke();
    g.fill(0, 0, 0, 90);
    g.ellipse(x + r * 0.2, y + r * 0.55, r * 1.9, r * 0.9);

    let ctx = g.drawingContext;
    ctx.save();
    let grad = ctx.createLinearGradient(x, y - r, x, y + r);
    grad.addColorStop(0, "rgb(66,52,58)");
    grad.addColorStop(1, "rgb(14,12,18)");
    ctx.fillStyle = grad;
    ctx.strokeStyle = "rgba(160,58,48,0.4)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let p of pts) ctx.lineTo(p[0], p[1]);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    g.fill(255, 120, 100, 40);
    g.ellipse(x - r * 0.3, y - r * 0.35, r * 0.7, r * 0.3);
    g.pop();
  }

  // Ambiance générale : bords du décor légèrement assombris pour concentrer le regard sur le champ de bataille
  _ambiance(g) {
    let ctx = g.drawingContext;
    ctx.save();

    // Étalonnage cinématographique : violet sombre du côté de l'antre, lumière dorée du côté des torches du château
    ctx.globalCompositeOperation = "overlay";
    let etalon = ctx.createLinearGradient(0, 0, this.w, 0);
    etalon.addColorStop(0, "rgba(110,60,140,0.22)");
    etalon.addColorStop(0.4, "rgba(128,128,150,0)");
    etalon.addColorStop(0.75, "rgba(255,200,120,0.18)");
    etalon.addColorStop(1, "rgba(255,170,90,0.32)");
    ctx.fillStyle = etalon;
    ctx.fillRect(0, 0, this.w, this.h);
    ctx.globalCompositeOperation = "source-over";

    // Haut et bas de l'écran
    let v = ctx.createLinearGradient(0, 0, 0, this.h);
    v.addColorStop(0, "rgba(0,0,0,0.3)");
    v.addColorStop(0.14, "rgba(0,0,0,0)");
    v.addColorStop(0.86, "rgba(0,0,0,0)");
    v.addColorStop(1, "rgba(0,0,0,0.3)");
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, this.w, this.h);

    // Coins
    let r = ctx.createRadialGradient(this.w / 2, this.h / 2, this.h * 0.35, this.w / 2, this.h / 2, this.w * 0.62);
    r.addColorStop(0, "rgba(0,0,0,0)");
    r.addColorStop(1, "rgba(0,0,0,0.22)");
    ctx.fillStyle = r;
    ctx.fillRect(0, 0, this.w, this.h);

    ctx.restore();
  }

  // Affiche le buffer du terrain dans scene() (sketch.js) et poursuit la génération si besoin (après régénération)
  afficher() {
    if (!this.estPret) {
      this.genererProgressivement();
    }

    // Surveille la fluidité du jeu et ajuste le niveau de qualité des effets (décor animé et brume)
    QUALITE_DECOR.mettreAJour();

    let sx = typeof scrollTerrain !== "undefined" ? scrollTerrain : 0;

    push();
    translate(sx, 0);
    imageMode(CORNER);
    image(this.buffer, 0, 0);

    if (this.estPret) this._animer();
    pop();
  }

  // ---------- Ambiance animée ----------
  // Quelques effets légers dessinés par-dessus le buffer à chaque frame (moins d'une milliseconde au total) :
  // lueur de l'antre qui pulse, fissures qui palpitent, braises, yeux qui clignent, reflets des flaques, torches du rempart.
  // Utilise Math.random() et non random() de p5 pour ne jamais perturber la seed du décor.

  // Petite texture de lueur (dégradé radial) pour dessiner des halos en un seul drawImage
  _creerLueur(r, g, b) {
    let c = document.createElement("canvas");
    c.width = 128;
    c.height = 128;
    let x = c.getContext("2d");
    let grad = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, "rgba(" + r + "," + g + "," + b + ",1)");
    grad.addColorStop(0.35, "rgba(" + r + "," + g + "," + b + ",0.35)");
    grad.addColorStop(1, "rgba(" + r + "," + g + "," + b + ",0)");
    x.fillStyle = grad;
    x.fillRect(0, 0, 128, 128);
    return c;
  }

  // Une braise qui s'échappe de l'antre. avance = true pour la placer déjà en vol au démarrage
  _nouvelleBraise(avance) {
    let vie = 140 + Math.random() * 220;
    let b = {
      x: 4 + Math.random() * 60,
      y: 30 + Math.random() * (this.h - 60),
      vx: 0.25 + Math.random() * 0.35,
      age: 0,
      vie: vie,
      taille: 1.1 + Math.random() * 1.5
    };
    if (avance) {
      b.age = Math.random() * vie;
      b.x += b.age * 0.5;
    }
    return b;
  }

  // Ombres de nuages : un petit buffer (1 pixel pour 8) recalculé toutes les 4 frames puis étiré en douceur sur l'écran
  _ombresDeNuages(ctx, t) {
    const ech = 8;
    if (!this._ombres) {
      let c = document.createElement("canvas");
      c.width = Math.ceil(this.w / ech);
      c.height = Math.ceil(this.h / ech);
      let cx = c.getContext("2d");
      this._ombres = { canvas: c, ctx: cx, img: cx.createImageData(c.width, c.height) };
    }

    this._ombresCompteur++;
    if (this._ombresCompteur % 4 === 1) {
      let o = this._ombres;
      let d = o.img.data;
      let w = o.canvas.width;
      let h = o.canvas.height;
      let derive = t * 0.22; // les nuages avancent lentement vers la droite, dans le sens du vent
      for (let j = 0; j < h; j++) {
        for (let i = 0; i < w; i++) {
          let x = i * ech - derive;
          let y = j * ech;
          let n = bruitBrume(x * 0.0035, y * 0.0055, 3.3) * 0.7 + bruitBrume(x * 0.011 + 7, y * 0.013 + 7, 8.1) * 0.3;
          let a = Math.max(0, (n - 0.5) * 2.4);
          let k = (j * w + i) * 4;
          d[k] = 8;
          d[k + 1] = 10;
          d[k + 2] = 22;
          d[k + 3] = Math.min(255, Math.pow(a, 1.3) * 0.2 * 255);
        }
      }
      o.ctx.putImageData(o.img, 0, 0);
    }

    ctx.globalAlpha = 1;
    ctx.drawImage(this._ombres.canvas, 0, 0, this.w, this.h);
  }

  // Une feuille : naît dans la lisière du haut (ou déjà en vol au démarrage), couleur verte ou ambrée
  _nouvelleFeuille(avance) {
    let couleurs = ["rgb(86,130,52)", "rgb(120,150,60)", "rgb(176,128,50)", "rgb(150,92,42)"];
    return {
      x: 480 + Math.random() * (this.w - 560),
      y: avance ? Math.random() * this.h : -6 - Math.random() * 20,
      rot: Math.random() * 6.28,
      vrot: (Math.random() - 0.5) * 0.12,
      chute: 0.18 + Math.random() * 0.2,
      couleur: couleurs[Math.floor(Math.random() * couleurs.length)]
    };
  }

  _animer() {
    let q = QUALITE_DECOR.niveau;
    let dt = typeof deltemps !== "undefined" ? Math.min(deltemps, 3) : 1;
    this._temps += dt;
    let t = this._temps;

    if (!this._lueurs) {
      this._lueurs = { rouge: this._creerLueur(255, 40, 20), orange: this._creerLueur(255, 150, 50), vert: this._creerLueur(210, 255, 120) };
    }
    if (!this._braises) {
      this._braises = [];
      for (let i = 0; i < 26; i++) this._braises.push(this._nouvelleBraise(true));
    }
    if (!this._lucioles) {
      this._lucioles = [];
      for (let i = 0; i < Math.round(14 * this.etirement); i++) {
        this._lucioles.push({ x: 480 + Math.random() * (this.w - 560), y: 30 + Math.random() * (this.h - 60), phase: Math.random() * 10, vx: 0, vy: 0 });
      }
    }

    // Intensité de la lueur de l'antre : varie doucement et de façon irrégulière, comme un feu lointain
    let pulse = 0.55 + 0.45 * bruitBrume(t * 0.015, 12.7, 1.1);

    let ctx = drawingContext;
    ctx.save();

    // 1. Ombres de nuages (niveau 2) : elles assombrissent le sol mais pas les sources de lumière dessinées ensuite
    if (q >= 2) this._ombresDeNuages(ctx, t);

    // 2. Hautes herbes qui ondulent dans le même vent que la brume (niveau 2)
    if (q >= 2) {
      ctx.lineCap = "round";
      ctx.lineWidth = 1.3;
      for (let i = 0; i < this._herbesHautes.length; i++) {
        let h = this._herbesHautes[i];
        ventBrume(h.x, h.y, t, _ventTmp);
        let ox = _ventTmp.x * 3.2 + (bruitBrume(h.x * 0.02 + t * 0.02, h.y * 0.02, 4.4) - 0.5) * 3; // déport de la pointe des brins
        let oy = _ventTmp.y * 1.2;
        ctx.strokeStyle = h.couleur;
        ctx.beginPath();
        for (let b of h.brins) {
          ctx.moveTo(h.x + b.dx, h.y);
          ctx.quadraticCurveTo(h.x + b.dx + b.cx + ox * 0.4, h.y - b.h * 0.55, h.x + b.dx + b.tx + ox, h.y - b.h + oy);
        }
        ctx.stroke();
      }
    }

    // Feuilles qui tombent des arbres et tournoient dans le vent (niveau 2)
    if (q >= 2) {
      if (!this._feuilles) {
        this._feuilles = [];
        for (let i = 0; i < Math.round(9 * this.etirement); i++) this._feuilles.push(this._nouvelleFeuille(true));
      }
      for (let i = 0; i < this._feuilles.length; i++) {
        let f = this._feuilles[i];
        ventBrume(f.x, f.y, t, _ventTmp);
        f.x += (_ventTmp.x * 0.4 + 0.1) * dt;
        f.y += (_ventTmp.y * 0.3 + f.chute) * dt;
        f.rot += f.vrot * dt;
        if (f.y > this.h + 8 || f.x > 935 || f.x < 380 || f.y < -30) {
          this._feuilles[i] = this._nouvelleFeuille(false);
          continue;
        }
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.rotate(f.rot);
        ctx.fillStyle = f.couleur;
        ctx.globalAlpha = 0.8;
        ctx.beginPath();
        ctx.ellipse(0, 0, 3.2, 1.6 * (0.5 + 0.5 * Math.abs(Math.cos(f.rot * 1.7))), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // 3. Effets lumineux (ajoutés à la couleur du sol) : niveaux 1 et 2
    if (q >= 1) {
      ctx.globalCompositeOperation = "lighter";

      // Lueur rouge de l'antre qui déborde sur le sol
      ctx.globalAlpha = 0.16 * pulse;
      ctx.drawImage(this._lueurs.rouge, -120, -80, 440, this.h + 160);

      // Fissures qui palpitent chacune à leur rythme
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.strokeStyle = "rgb(255,90,20)";
      ctx.lineWidth = 3.5;
      for (let i = 0; i < this._fissuresChaudes.length; i++) {
        let f = this._fissuresChaudes[i];
        let p = bruitBrume(t * 0.02 + i * 7.1, 5.5, 2.2);
        ctx.globalAlpha = f.lueur * (0.08 + 0.2 * p);
        ctx.beginPath();
        ctx.moveTo(f.pts[0][0], f.pts[0][1]);
        for (let k = 1; k < f.pts.length; k++) ctx.lineTo(f.pts[k][0], f.pts[k][1]);
        ctx.stroke();
      }

      // Braises : portées par le même vent tourbillonnant que la brume, elles rougeoient puis virent à la cendre
      let nbBraises = q >= 2 ? this._braises.length : 14;
      for (let i = 0; i < nbBraises; i++) {
        let b = this._braises[i];
        b.age += dt;
        if (b.age >= b.vie || b.x > 460) {
          this._braises[i] = this._nouvelleBraise(false);
          continue;
        }
        ventBrume(b.x, b.y, t, _ventTmp);
        b.x += (b.vx + _ventTmp.x * 0.35) * dt;
        b.y += _ventTmp.y * 0.35 * dt;
        b.vx *= Math.pow(0.995, dt);

        let p = b.age / b.vie;
        let vive = 1 - lisser(p * 1.6); // la braise s'éteint avant de disparaître
        ctx.globalAlpha = 0.9 * vive * lisser(p / 0.08) * (1 - lisser((p - 0.7) / 0.3));
        if (ctx.globalAlpha > 0.01) {
          ctx.drawImage(this._lueurs.orange, b.x - b.taille * 3, b.y - b.taille * 3, b.taille * 6, b.taille * 6);
        }
      }

      // Reflets qui glissent sur l'eau des flaques
      ctx.fillStyle = "rgb(220,235,250)";
      for (let i = 0; i < this._flaques.length; i++) {
        let f = this._flaques[i];
        let r = f[2] / 1.5;
        ctx.globalAlpha = 0.1 + 0.08 * Math.sin(t * 0.03 + i * 2);
        ctx.beginPath();
        ctx.ellipse(f[0] + Math.sin(t * 0.012 + i) * r * 0.35, f[1] - r * 0.15, r * 0.4, r * 0.07, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Lumière chaude des torches sur le sol, avec un scintillement rapide
      for (let i = 0; i < this._torches.length; i++) {
        let tr = this._torches[i];
        let scint = 0.7 + 0.3 * bruitBrume(t * 0.12 + i * 5.1, 1.7, 0.4);
        ctx.globalAlpha = 0.2 * scint;
        ctx.drawImage(this._lueurs.orange, tr.x - 85, tr.y - 70, 170, 140);
      }

      // Lucioles qui dérivent doucement côté château (niveau 2)
      if (q >= 2) {
        for (let l of this._lucioles) {
          ventBrume(l.x, l.y, t, _ventTmp);
          l.vx += (_ventTmp.x * 0.12 - l.vx) * 0.03 + (Math.random() - 0.5) * 0.02;
          l.vy += (_ventTmp.y * 0.12 - l.vy) * 0.03 + (Math.random() - 0.5) * 0.02;
          l.x += l.vx * dt;
          l.y += l.vy * dt;
          if (l.x < 440 || l.x > this.w - 70 || l.y < 15 || l.y > this.h - 15) {
            l.x = 480 + Math.random() * (this.w - 560);
            l.y = 30 + Math.random() * (this.h - 60);
          }
          let clignote = Math.max(0, Math.sin(t * 0.045 + l.phase));
          ctx.globalAlpha = 0.85 * clignote * clignote;
          if (ctx.globalAlpha > 0.02) ctx.drawImage(this._lueurs.vert, l.x - 7, l.y - 7, 14, 14);
        }
      }

      ctx.globalCompositeOperation = "source-over";
    }

    // 4. Yeux rouges de l'antre : halo lumineux puis yeux qui se ferment brièvement
    for (let e of this._yeux) {
      e.prochain -= dt;
      if (e.prochain <= 0) {
        e.cligne = 8;
        e.prochain = 150 + Math.random() * 450;
      }
      if (e.cligne > 0) e.cligne -= dt;
      e.ouverture = e.cligne > 0 ? Math.max(0.08, Math.abs(e.cligne - 4) / 4) : 1;

      if (q >= 1) {
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = 0.6 * e.ouverture;
        ctx.drawImage(this._lueurs.rouge, e.x + 6 - e.s * 4, e.y - e.s * 4, e.s * 8 + 12, e.s * 8);
        ctx.globalCompositeOperation = "source-over";
      }
    }
    ctx.fillStyle = "rgb(255,25,25)";
    ctx.globalAlpha = 1;
    for (let e of this._yeux) {
      for (let dx of [0, 12]) {
        ctx.beginPath();
        ctx.ellipse(e.x + dx, e.y, e.s / 2, e.s * 0.3 * e.ouverture, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 5. Flammes des torches
    for (let i = 0; i < this._torches.length; i++) {
      let tr = this._torches[i];
      let f = bruitBrume(t * 0.15 + i * 5.1, 1.7, 0.4); // 0..1, hauteur de la flamme
      let h = 5.5 + f * 4;
      let sway = (bruitBrume(t * 0.1 + i * 3.3, 8.8, 0.9) - 0.5) * 2.2; // la pointe oscille

      ctx.globalAlpha = 0.95;
      ctx.fillStyle = "rgb(235,95,20)";
      ctx.beginPath();
      ctx.moveTo(tr.x - 3, tr.y);
      ctx.quadraticCurveTo(tr.x - 3.4, tr.y - h * 0.5, tr.x + sway, tr.y - h - 1.5);
      ctx.quadraticCurveTo(tr.x + 3.4, tr.y - h * 0.5, tr.x + 3, tr.y);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "rgb(255,190,60)";
      ctx.beginPath();
      ctx.moveTo(tr.x - 1.8, tr.y);
      ctx.quadraticCurveTo(tr.x - 2, tr.y - h * 0.4, tr.x + sway * 0.6, tr.y - h * 0.75);
      ctx.quadraticCurveTo(tr.x + 2, tr.y - h * 0.4, tr.x + 1.8, tr.y);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "rgb(255,245,200)";
      ctx.beginPath();
      ctx.ellipse(tr.x, tr.y - 1.5, 1, 2, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}

// ============================================================
// Gestion de la brume animée sur le terrain (instance globale brume dans sketch.js)
// ------------------------------------------------------------
// Principe : chaque volute est un panache de fumée fait de dizaines de petites bouffées molles.
//   1. Une source se déplace en serpentant (trajectoire différente à chaque volute) et lâche des bouffées derrière elle
//   2. Chaque bouffée est ensuite emportée par un vent tourbillonnant, de plus en plus turbulent avec l'âge
//   3. Elle grossit, se déforme et s'estompe : la forme finale n'est jamais la même
// En plus : un voile de brume de fond très léger couvre le terrain, et la fumée réagit au jeu (tirs, explosions,
// lance-flammes, ennemis qui marchent dedans) : elle est repoussée, étirée, dilluée, puis le vent la reprend.
// Tout est lu directement dans l'état du jeu (tabProjectile, tabTourelles, v.tabEnnemi) : aucun autre fichier à modifier.
// Les fonctions de bruit et de hasard de cette partie n'utilisent PAS noise() / random() de p5,
// pour ne jamais perturber la seed du terrain (randomSeed / noiseSeed) pendant sa génération.
// ============================================================

// Courbe d'adoucissement (démarre et finit en douceur) : évite les apparitions / disparitions "mécaniques"
function lisser(t) {
  t = constrain(t, 0, 1);
  return t * t * (3 - 2 * t);
}

// ---------- Bruit maison (valeur 3D : x, y, temps) ----------

const BRUME_PERM = new Uint8Array(256);
const BRUME_VAL = new Float32Array(256);
(function () {
  for (let i = 0; i < 256; i++) {
    BRUME_PERM[i] = i;
    BRUME_VAL[i] = Math.random();
  }
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = BRUME_PERM[i];
    BRUME_PERM[i] = BRUME_PERM[j];
    BRUME_PERM[j] = tmp;
  }
})();

// Valeur pseudo-aléatoire fixe attachée à un coin de la grille de bruit
function _brumeCoin(i, j, k) {
  return BRUME_VAL[BRUME_PERM[(BRUME_PERM[(BRUME_PERM[i & 255] + j) & 255] + k) & 255]];
}

// Bruit lisse entre 0 et 1 (interpolation trilinéaire avec courbe douce)
function bruitBrume(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  let xf = x - xi, yf = y - yi, zf = z - zi;
  xf = xf * xf * xf * (xf * (xf * 6 - 15) + 10);
  yf = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
  zf = zf * zf * zf * (zf * (zf * 6 - 15) + 10);

  const c000 = _brumeCoin(xi, yi, zi), c100 = _brumeCoin(xi + 1, yi, zi);
  const c010 = _brumeCoin(xi, yi + 1, zi), c110 = _brumeCoin(xi + 1, yi + 1, zi);
  const c001 = _brumeCoin(xi, yi, zi + 1), c101 = _brumeCoin(xi + 1, yi, zi + 1);
  const c011 = _brumeCoin(xi, yi + 1, zi + 1), c111 = _brumeCoin(xi + 1, yi + 1, zi + 1);

  const x00 = c000 + (c100 - c000) * xf, x10 = c010 + (c110 - c010) * xf;
  const x01 = c001 + (c101 - c001) * xf, x11 = c011 + (c111 - c011) * xf;
  const y0 = x00 + (x10 - x00) * yf, y1 = x01 + (x11 - x01) * yf;
  return y0 + (y1 - y0) * zf;
}

// ---------- Vent tourbillonnant ----------

// Vitesse du vent sur les bouffées (en pixels par frame de référence à 60 FPS) : à diminuer pour une brume plus lente
const BRUME_VITESSE_VENT = 0.5;

// Visibilité globale de la brume : 1 = valeurs de base des styles, plus grand = fumée plus dense et plus visible
const BRUME_INTENSITE = 2.6;

// Réaction de la brume au jeu : 1 = normal, 0 = désactivé, 2 = très marqué
const BRUME_REACTION_TIRS = 1; // projectiles des tourelles et du canon
const BRUME_REACTION_ONDES = 1; // explosions du bombardier et jet du lance-flammes
const BRUME_REACTION_ENNEMIS = 0.3; // sillage des ennemis qui marchent dans la brume

// Voile de brume de fond : nombre de grandes nappes très diffuses (0 = aucune) et leur visibilité
const BRUME_NB_FOND = 10;
const BRUME_INTENSITE_FOND = 1;
const _ventTmp = { x: 0, y: 0 };

// Vent en (x, y) à l'instant t : rotationnel d'un bruit, donc fait de tourbillons et de méandres sans jamais d'accumulation
// Deux échelles superposées : grandes ondulations (~200 px) + petits remous (~80 px)
function ventBrume(x, y, t, sortie) {
  const pas = 5;
  let s = 0.0045;
  let z = t * 0.0035;
  let dx = (bruitBrume((x + pas) * s, y * s, z) - bruitBrume((x - pas) * s, y * s, z)) / (2 * pas * s);
  let dy = (bruitBrume(x * s, (y + pas) * s, z) - bruitBrume(x * s, (y - pas) * s, z)) / (2 * pas * s);
  let vx = dy;
  let vy = -dx;

  s = 0.013;
  z = t * 0.008 + 50.7;
  dx = (bruitBrume((x + pas) * s + 31.4, y * s + 17.9, z) - bruitBrume((x - pas) * s + 31.4, y * s + 17.9, z)) / (2 * pas * s);
  dy = (bruitBrume(x * s + 31.4, (y + pas) * s + 17.9, z) - bruitBrume(x * s + 31.4, (y - pas) * s + 17.9, z)) / (2 * pas * s);
  vx += dy * 0.55;
  vy -= dx * 0.55;

  sortie.x = vx;
  sortie.y = vy;
}

// ---------- Textures de bouffées (dessinées une seule fois) ----------

const BRUME_NB_VARIANTES = 6;

// Fabrique une petite texture de fumée : plusieurs lobes doux (certains étirés) superposés, bords parfaitement transparents
// Chaque lobe est un peu plus clair au cœur et plus froid / grisé sur les bords, ce qui donne du volume sans lumière directionnelle
// (les bouffées tournent, donc un éclairage fixe dans la texture serait incohérent)
function creerSpriteBrume(couleur, taille = 128) {
  const c = document.createElement("canvas");
  c.width = taille;
  c.height = taille;
  const g = c.getContext("2d");
  const m = taille / 2;
  const coeur = couleur.map((x) => Math.min(255, x + 18)).join(",");
  const base = couleur.join(",");
  const bord = Math.round(couleur[0] * 0.82) + "," + Math.round(couleur[1] * 0.85) + "," + Math.round(couleur[2] * 0.92);

  const nbLobes = 6 + Math.floor(Math.random() * 4);
  for (let i = 0; i < nbLobes; i++) {
    const a = Math.random() * Math.PI * 2;
    const d = Math.random() * m * 0.38;
    const rr = m * (0.32 + Math.random() * 0.3);
    const alpha = 0.22 + Math.random() * 0.25;

    g.save();
    g.translate(m + Math.cos(a) * d, m + Math.sin(a) * d);
    // Un lobe sur deux est étiré et orienté au hasard : donne un aspect filandreux plutôt qu'un disque
    if (Math.random() < 0.5) {
      g.rotate(Math.random() * Math.PI);
      g.scale(1, 0.4 + Math.random() * 0.3);
    }
    const grad = g.createRadialGradient(0, 0, 0, 0, 0, rr);
    grad.addColorStop(0, "rgba(" + coeur + "," + alpha + ")");
    grad.addColorStop(0.5, "rgba(" + base + "," + alpha * 0.5 + ")");
    grad.addColorStop(1, "rgba(" + bord + ",0)");
    g.fillStyle = grad;
    g.fillRect(-m * 2, -m * 2, m * 4, m * 4);
    g.restore();
  }

  // Masque radial final : garantit des bords totalement transparents
  g.globalCompositeOperation = "destination-in";
  const masque = g.createRadialGradient(m, m, 0, m, m, m);
  masque.addColorStop(0, "rgba(0,0,0,1)");
  masque.addColorStop(0.7, "rgba(0,0,0,0.8)");
  masque.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = masque;
  g.fillRect(0, 0, taille, taille);
  return c;
}

// Teinte de la fumée éclairée par la lueur rouge de l'antre
const BRUME_COULEUR_CHAUDE = [255, 105, 80];

// Deux séries de textures : fumée normale et fumée rougie (utilisée par les bouffées proches de l'antre)
function creerSpritesBrume(couleur) {
  let froids = [];
  let chauds = [];
  for (let i = 0; i < BRUME_NB_VARIANTES; i++) {
    froids.push(creerSpriteBrume(couleur));
    chauds.push(creerSpriteBrume(BRUME_COULEUR_CHAUDE));
  }
  return { froids: froids, chauds: chauds };
}

// ---------- Une bouffée de fumée ----------

class BouffeeBrume {
  constructor(x, y, opts) {
    this.x = x;
    this.y = y;
    this.vx = opts.vx ?? 0; // impulsion reçue à l'émission (s'éteint vite)
    this.vy = opts.vy ?? 0;
    this.age = 0;
    this.vie = opts.vie;
    this.rayon = opts.rayon;
    this.croissance = opts.croissance;
    this.alphaPic = opts.alphaPic;
    this.coefVent = opts.coefVent ?? 1; // le voile de fond suit le vent moins vite que la fumée
    this.doux = opts.doux ?? false; // enveloppe d'opacité plus lente (voile de fond)
    this.angle = Math.random() * Math.PI * 2;
    this.vitAngle = (Math.random() - 0.5) * 0.012;
    this.variante = Math.floor(Math.random() * BRUME_NB_VARIANTES);
    this.turbulence = 0.7 + Math.random() * 0.6; // sensibilité propre de la bouffée au vent

    // Réaction aux tirs et explosions
    this.dvx = 0; // vitesse de "souffle" reçue (s'éteint lentement)
    this.dvy = 0;
    this.dilution = 0; // la fumée soufflée s'étale : plus grosse, plus transparente, plus éphémère
    this.agitation = 0; // et devient plus turbulente un moment

    // Vitesse lissée : sert à étirer et orienter la bouffée dans le sens de l'écoulement
    this.ox = 0;
    this.oy = 0;
  }

  // Reçoit un coup de vent (tir, explosion...) : vitesse en plus, dilution et agitation
  recevoirImpulsion(ix, iy, dilution = 0, agitation = 0) {
    this.dvx += ix;
    this.dvy += iy;
    let v2 = this.dvx * this.dvx + this.dvy * this.dvy;
    if (v2 > 64) {
      let k = 8 / Math.sqrt(v2); // plafond à 8 px par frame
      this.dvx *= k;
      this.dvy *= k;
    }
    this.dilution = Math.min(2.2, this.dilution + dilution);
    this.agitation = Math.min(1, this.agitation + agitation);
  }

  update(dt, volute, temps) {
    // Une bouffée soufflée se dissipe plus vite
    this.age += dt * (1 + this.dilution * 0.5);
    ventBrume(this.x, this.y, temps, _ventTmp);

    // Au début la fumée est calme, puis le vent la déchire et l'enroule de plus en plus (encore plus après un souffle)
    let p = this.age / this.vie;
    let force = (0.25 + 0.75 * lisser(p * 2)) * this.turbulence * BRUME_VITESSE_VENT * this.coefVent * (1 + this.agitation * 1.5);

    let vx = _ventTmp.x * force + volute.ventX + this.vx + this.dvx;
    let vy = _ventTmp.y * force + volute.ventY + this.vy + this.dvy;
    this.x += vx * dt;
    this.y += vy * dt;

    this.vx *= Math.pow(0.96, dt);
    this.vy *= Math.pow(0.96, dt);
    this.dvx *= Math.pow(0.955, dt);
    this.dvy *= Math.pow(0.955, dt);
    this.agitation *= Math.pow(0.975, dt);
    this.angle += this.vitAngle * dt;

    let k = 1 - Math.pow(0.9, dt);
    this.ox += (vx - this.ox) * k;
    this.oy += (vy - this.oy) * k;
  }

  estMorte() {
    return this.age >= this.vie;
  }

  afficher(ctx, jeu, w) {
    let p = this.age / this.vie;

    // Grossit en ralentissant (la fumée se dilue), et encore plus si elle a été soufflée
    let rayon = this.rayon * (1 + this.croissance * (1 - (1 - p) * (1 - p))) * (1 + this.dilution * 0.5);

    // Apparition douce puis dissipation progressive (la matière se répartit sur une plus grande surface quand elle s'étale)
    let alpha = this.doux
      ? this.alphaPic * lisser(p / 0.25) * lisser((1 - p) / 0.35)
      : this.alphaPic * lisser(p / 0.15) * Math.pow(1 - p, 1.5);
    alpha /= 1 + this.dilution * 0.8;

    // Fondu près de l'antre (à gauche) et du rempart (à droite) pour que la brume ne "colle" pas sur la pierre
    alpha *= lisser((this.x - 15) / 90) * lisser((w - 55 - this.x) / 70);

    if (alpha < 0.004) return;

    // Étirement dans le sens du courant : la fumée cisaillée forme des traînées, surtout quand elle va vite
    let vit = Math.sqrt(this.ox * this.ox + this.oy * this.oy);
    let etir = 1 + Math.min(1.1, vit * 0.9) * lisser(p * 3);
    let angle = this.angle;
    if (etir > 1.03) {
      let poids = lisser((vit - 0.1) / 0.3);
      let flux = Math.atan2(this.oy, this.ox);
      angle = Math.atan2(
        Math.sin(this.angle) * (1 - poids) + Math.sin(flux) * poids,
        Math.cos(this.angle) * (1 - poids) + Math.cos(flux) * poids
      );
    }
    let largeur = rayon * 2 * etir;
    let hauteur = (rayon * 2) / Math.sqrt(etir);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(this.x, this.y);
    ctx.rotate(angle);
    ctx.drawImage(jeu.froids[this.variante], -largeur / 2, -hauteur / 2, largeur, hauteur);

    // Près de l'antre, la fumée est éclairée en rouge par la lueur des fissures
    let chaleur = this.x < 260 ? lisser((260 - this.x) / 200) : 0;
    if (chaleur > 0.04) {
      ctx.globalAlpha = alpha * chaleur * 0.72;
      ctx.drawImage(jeu.chauds[this.variante], -largeur / 2, -hauteur / 2, largeur, hauteur);
    }
    ctx.restore();
  }
}

// ---------- Une volute = un panache entier ----------

// Quatre "caractères" de fumée : les volutes piochent dedans puis varient chacune au hasard dans les fourchettes
// (taille = rayon des bouffées, vit = vitesse de la source, courbure = virage constant en radians par frame)
const STYLES_BRUME = [
  {
    // Traînée fine et longue, comme la fumée d'une cigarette ou d'une bougie
    nom: "filament", poids: 4,
    taille: [11, 20], vit: [1.4, 2.4], dureeEmission: [110, 190],
    sinuosite: [0.05, 0.11], courbure: [0, 0.008], croissance: [1.8, 2.8],
    alpha: [0.07, 0.11], vieBouffee: [170, 260]
  },
  {
    // Grosse bouffée molle qui s'épanouit sur place
    nom: "bouffee", poids: 3,
    taille: [24, 42], vit: [0.5, 1.0], dureeEmission: [45, 90],
    sinuosite: [0.02, 0.05], courbure: [0, 0.008], croissance: [1.2, 1.9],
    alpha: [0.05, 0.08], vieBouffee: [200, 300]
  },
  {
    // Panache qui s'enroule en crochet ou en spirale
    nom: "enroulee", poids: 3,
    taille: [14, 24], vit: [1.0, 1.7], dureeEmission: [100, 160],
    sinuosite: [0.02, 0.05], courbure: [0.025, 0.045], croissance: [1.5, 2.2],
    alpha: [0.07, 0.1], vieBouffee: [180, 260]
  },
  {
    // Nappe basse et large qui rampe au sol, lente et très diffuse
    nom: "nappe", poids: 2,
    taille: [30, 50], vit: [0.4, 0.8], dureeEmission: [120, 200],
    sinuosite: [0.01, 0.03], courbure: [0, 0.004], croissance: [0.6, 1.0],
    alpha: [0.035, 0.055], vieBouffee: [260, 380]
  }
];

// Fumée qui s'échappe de l'antre : naît à l'entrée et part vers le champ de bataille (tirée par BrumeManager._spawner, jamais au hasard)
const STYLE_ANTRE = {
  nom: "antre", poids: 0,
  taille: [22, 38], vit: [0.9, 1.5], dureeEmission: [70, 120],
  sinuosite: [0.02, 0.06], courbure: [0, 0.006], croissance: [1.4, 2.2],
  alpha: [0.07, 0.11], vieBouffee: [190, 280]
};

function choisirStyleBrume() {
  let total = 0;
  for (let s of STYLES_BRUME) total += s.poids;
  let tirage = Math.random() * total;
  for (let s of STYLES_BRUME) {
    tirage -= s.poids;
    if (tirage <= 0) return s;
  }
  return STYLES_BRUME[0];
}

function _entre(fourchette) {
  return fourchette[0] + Math.random() * (fourchette[1] - fourchette[0]);
}

// Un panache de fumée : une source qui serpente et laisse derrière elle des bouffées que le vent déforme
class VoluteBrume {
  constructor(x, y, opts = {}) {
    let st = opts.style ?? choisirStyleBrume();
    let w = opts.w ?? width;
    let h = opts.h ?? height;

    this.style = st.nom;
    this.age = 0;
    this.sx = x; // position de la source
    this.sy = y;

    this.taille = opts.taille ?? _entre(st.taille);
    this.vit = _entre(st.vit);
    this.dureeEmission = opts.dureeEmission ?? _entre(st.dureeEmission);
    this.sinuosite = _entre(st.sinuosite);
    this.courbure = (Math.random() < 0.5 ? 1 : -1) * _entre(st.courbure);
    this.croissance = _entre(st.croissance);
    this.alphaPic = (opts.intensite ?? BRUME_INTENSITE) * _entre(st.alpha);
    this.vieBouffee = _entre(st.vieBouffee);

    // Léger courant propre à la volute, en plus du vent commun
    this.ventX = (Math.random() - 0.5) * 0.3;
    this.ventY = (Math.random() - 0.5) * 0.2;

    this.graine = Math.random() * 1000;
    this.reste = 0;
    this.bouffees = [];

    // Direction de départ au hasard, mais ramenée vers le centre si le panache sortirait de la zone de jeu
    if (opts.cap !== undefined) {
      this.cap = opts.cap;
    } else {
      this.cap = Math.random() * Math.PI * 2;
      let portee = this.vit * this.dureeEmission * 0.8;
      let ex = x + Math.cos(this.cap) * portee;
      let ey = y + Math.sin(this.cap) * portee;
      if (ex < 130 || ex > w - 70 || ey < h * 0.1 || ey > h - 5) {
        this.cap = Math.atan2(h * 0.6 - y, w * 0.5 - x) + (Math.random() - 0.5) * 1.6;
      }
    }
  }

  update(dt, temps) {
    this.age += dt;

    // Phase d'émission : la source serpente et laisse des bouffées derrière elle
    if (this.age < this.dureeEmission) {
      let n = (bruitBrume(this.graine + this.age * 0.018, this.graine * 0.37, 7.3) - 0.5) * 2;
      this.cap += (n * this.sinuosite + this.courbure) * dt;

      let pas = this.vit * dt;
      this.sx += Math.cos(this.cap) * pas + this.ventX * dt;
      this.sy += Math.sin(this.cap) * pas + this.ventY * dt;
      this.reste += pas;

      // Enveloppe : l'émission démarre et finit en filet, avec un maximum au milieu
      let u = this.age / this.dureeEmission;
      let e = Math.pow(Math.sin(Math.PI * u), 0.7);
      let rayon = this.taille * (0.45 + 0.55 * e);
      let espacement = Math.max(2, rayon * 0.32);

      let garde = 0;
      while (this.reste >= espacement && garde++ < 6) {
        this.reste -= espacement;
        if (this.bouffees.length < 160) this._emettre(rayon, e);
      }
    }

    for (let i = this.bouffees.length - 1; i >= 0; i--) {
      this.bouffees[i].update(dt, this, temps);
      if (this.bouffees[i].estMorte()) this.bouffees.splice(i, 1);
    }
  }

  // Lâche une bouffée à la position de la source (légèrement décalée sur le côté)
  _emettre(rayon, e) {
    let perp = this.cap + Math.PI / 2;
    let d = (Math.random() - 0.5) * rayon * 0.5;
    let imp = this.vit * 0.6;

    this.bouffees.push(
      new BouffeeBrume(this.sx + Math.cos(perp) * d, this.sy + Math.sin(perp) * d, {
        vx: Math.cos(this.cap) * imp + (Math.random() - 0.5) * 0.2,
        vy: Math.sin(this.cap) * imp + (Math.random() - 0.5) * 0.2,
        vie: this.vieBouffee * (0.8 + Math.random() * 0.4),
        rayon: rayon * (0.8 + Math.random() * 0.4),
        croissance: this.croissance * (0.8 + Math.random() * 0.4),
        alphaPic: this.alphaPic * (0.35 + 0.65 * e) * (0.8 + Math.random() * 0.4)
      })
    );
  }

  // La volute est finie quand elle n'émet plus et que toutes ses bouffées se sont dissipées
  estMorte() {
    return this.age >= this.dureeEmission && this.bouffees.length === 0;
  }

  afficher(ctx, jeu, w) {
    for (let b of this.bouffees) b.afficher(ctx, jeu, w);
  }
}

// Gère la brume : volutes de fumée, voile de fond et réaction au jeu (3 volutes max en même temps, 2 au niveau de qualité 0, mis à jour dans scene() de sketch.js)
class BrumeManager {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.volutes = [];
    this.timer = 0;
    this.prochainSpawn = 0;
    this.maxVolutes = 3;
    this.couleur = [235, 240, 250];
    this.temps = 0; // horloge interne qui fait évoluer le vent

    // Voile de brume de fond : grandes nappes très diffuses, présentes dès le début de la partie
    this.fond = [];
    this.timerFond = 0;
    for (let i = 0; i < BRUME_NB_FOND; i++) this.fond.push(this._nouveauFond(true));

    // Suivi du jeu pour la réaction de la brume
    this._toutes = []; // toutes les bouffées vivantes (fond + volutes), reconstruit à chaque frame
    this._anciennePos = new WeakMap(); // dernière position connue d'un projectile / ennemi, pour en déduire sa vitesse
    this._ancienCooldown = new WeakMap(); // dernier cooldown connu d'une tourelle, pour savoir si le temps de jeu avance
    this._vit = { x: 0, y: 0 };
    this._ventFond = { ventX: 0, ventY: 0 };

    // Textures de fumée, créées au premier affichage (et refaites si la couleur change)
    this.sprites = null;
    this._cleCouleur = "";

    // Le voile de fond (très flou) est dessiné dans un petit buffer à 1/4 de résolution, rafraîchi une frame sur deux,
    // puis étiré sur l'écran : l'effet est identique mais coûte bien moins cher que de remplir d'énormes surfaces
    this._echelleFond = 0.25;
    this._fondCanvas = null;
    this._fondCtx = null;
    this._fondCompteur = 0;
  }

  // Met à jour la réaction au jeu, le vent, les apparitions et supprime ce qui est terminé
  update() {
    // Plafonné pour éviter un "saut" de la brume si le jeu a figé un instant (changement d'onglet...)
    let dt = Math.min(deltemps, 3);
    this.temps += dt;

    // 1. La brume réagit d'abord à ce qui s'est passé dans le jeu
    this._reunirBouffees();
    this._reagirAuJeu(dt);

    // 2. Apparition des volutes
    if (this.volutes.length === 0) {
      this._spawner();
    } else {
      this.timer += dt;
      if (this.timer > this.prochainSpawn) {
        if (this.volutes.length < (QUALITE_DECOR.niveau >= 1 ? this.maxVolutes : Math.min(2, this.maxVolutes))) {
          this._spawner();
        }
        this.timer = 0;
      }
    }

    for (let i = this.volutes.length - 1; i >= 0; i--) {
      this.volutes[i].update(dt, this.temps);
      if (this.volutes[i].estMorte()) this.volutes.splice(i, 1);
    }

    // 3. Voile de fond : on renouvelle les nappes qui disparaissent
    for (let i = this.fond.length - 1; i >= 0; i--) {
      this.fond[i].update(dt, this._ventFond, this.temps);
      if (this.fond[i].estMorte()) this.fond.splice(i, 1);
    }
    this.timerFond += dt;
    if (this.fond.length < BRUME_NB_FOND && this.timerFond > 40) {
      this.fond.push(this._nouveauFond(false));
      this.timerFond = 0;
    }
  }

  // Crée une nappe de fond : très grande, très diffuse, lente. avance = true pour la placer déjà en cours de vie
  _nouveauFond(avance) {
    let vie = 700 + Math.random() * 300;
    // Près d'une nappe sur deux s'accroche à l'entrée de l'antre : brume plus dense et plus immobile qui s'éclaircit vers le champ de bataille
    let pres = Math.random() < 0.45;
    let b = new BouffeeBrume(pres ? 95 + Math.random() * 200 : 100 + Math.random() * (this.w - 170), Math.random() * this.h, {
      vie: vie,
      rayon: 110 + Math.random() * 100,
      croissance: 0.25 + Math.random() * 0.3,
      alphaPic: BRUME_INTENSITE_FOND * (0.06 + Math.random() * 0.04) * (pres ? 1.3 : 1),
      coefVent: pres ? 0.25 : 0.4,
      doux: true
    });
    if (avance) b.age = Math.random() * vie * 0.85;
    return b;
  }

  // Crée une nouvelle volute à une position aléatoire entre l'antre (x = 100) et le rempart (w - 50)
  _spawner() {
    // Une volute sur trois environ s'échappe de l'antre (niveau de qualité 1 et plus) et file vers le château
    if (QUALITE_DECOR.niveau >= 1 && Math.random() < 0.3) {
      let x = 55 + Math.random() * 40;
      let y = this.h * 0.2 + Math.random() * this.h * 0.75;
      this.volutes.push(new VoluteBrume(x, y, { w: this.w, h: this.h, style: STYLE_ANTRE, cap: (Math.random() - 0.5) * 0.9, intensite: BRUME_INTENSITE * 1.15 }));
    } else {
      let x = 100 + Math.random() * (this.w - 150);
      let y = this.h * 0.25 + Math.random() * this.h * 0.73;
      this.volutes.push(new VoluteBrume(x, y, { w: this.w, h: this.h }));
    }

    this.timer = 0;
    this.prochainSpawn = 90 + Math.random() * 80;
  }

  // ---------- Réaction au jeu ----------

  // Liste à plat de toutes les bouffées vivantes (réutilise le même tableau pour ne rien allouer à chaque frame)
  _reunirBouffees() {
    let l = this._toutes;
    l.length = 0;
    for (let b of this.fond) l.push(b);
    for (let v of this.volutes) {
      for (let b of v.bouffees) l.push(b);
    }
  }

  // Vitesse (en px par frame de référence) d'un objet du jeu, déduite de son déplacement depuis la frame précédente
  // Renvoie null à la première observation ou si l'objet vient de "téléporter"
  _vitesseDe(obj, dt) {
    let prec = this._anciennePos.get(obj);
    if (!prec) {
      this._anciennePos.set(obj, { x: obj.x, y: obj.y });
      return null;
    }
    let vx = (obj.x - prec.x) / dt;
    let vy = (obj.y - prec.y) / dt;
    prec.x = obj.x;
    prec.y = obj.y;
    if (vx * vx + vy * vy > 900) return null;
    this._vit.x = vx;
    this._vit.y = vy;
    return this._vit;
  }

  // Observe tirs, ennemis et tourelles et souffle la brume en conséquence
  _reagirAuJeu(dt) {
    if (this._toutes.length === 0) return;

    // Projectiles : repoussent la fumée sur les côtés, l'entraînent derrière eux et y creusent un sillage
    if (BRUME_REACTION_TIRS > 0 && typeof tabProjectile !== "undefined" && tabProjectile) {
      for (let p of tabProjectile) {
        if (!p || p.vivant === false) continue;
        let vit = this._vitesseDe(p, dt);
        if (!vit) continue;
        // Le tir sniper (type 4) est un rectangle dessiné depuis son coin haut-gauche
        let cx = p.type == 4 ? p.x + p.taille / 2 : p.x;
        let cy = p.type == 4 ? p.y + 2.5 : p.y;
        this._corpsEnMouvement(cx, cy, vit.x, vit.y, 38 + (p.taille || 10) * 0.6, BRUME_REACTION_TIRS, dt);
      }
    }

    // Ennemis : en marchant dans la brume ils la brassent doucement
    if (BRUME_REACTION_ENNEMIS > 0 && typeof v !== "undefined" && v && v.tabEnnemi) {
      for (let e of v.tabEnnemi) {
        if (!e || e.vivant === false || e.tombe === true) continue;
        let vit = this._vitesseDe(e, dt);
        if (!vit) continue;
        this._corpsEnMouvement(e.x, e.y, vit.x, vit.y, 28 + (e.taille || 30) * 0.5, BRUME_REACTION_ENNEMIS, dt);
      }
    }

    // Tourelles : onde de choc du bombardier (type 7) et air brûlant du lance-flammes (type 8)
    if (BRUME_REACTION_ONDES > 0 && typeof tabTourelles !== "undefined" && tabTourelles) {
      let enPause = typeof v !== "undefined" && v && v.pause === true;
      for (let t of tabTourelles) {
        if (!t) continue;
        let posX = t.posXTourelle(); // même position que dans Tourelle.tirer() (tourelles.js)
        let posY = t.position * 50 + 100;

        if (t.type == 7) {
          // L'onde suit le cooldown de la tourelle (rayon max 150 px en 20 frames), exactement comme son dessin
          let precedent = this._ancienCooldown.get(t);
          this._ancienCooldown.set(t, t.cooldown);
          let ecoule = precedent === undefined ? 0 : precedent - t.cooldown; // temps de jeu écoulé depuis la dernière frame
          let ci = 60 - t.cooldown;
          if (ecoule > 0 && ecoule < 5 && ci >= 0 && ci <= 20) {
            this._ondeDeChoc(posX, posY, (150 * ci) / 20, ecoule * BRUME_REACTION_ONDES);
          }
        } else if (t.type == 8 && !enPause) {
          this._jetChaud(200, posX - 20, posY, dt * BRUME_REACTION_ONDES);
        }
      }
    }
  }

  // Un objet qui traverse la brume : repousse la fumée devant et sur les côtés, l'entraîne dans son sillage
  // et la fait légèrement tournoyer de chaque côté de son passage. k = intensité, R = rayon d'influence
  _corpsEnMouvement(bx, by, ux, uy, R, k, dt) {
    let vit = Math.sqrt(ux * ux + uy * uy);
    if (vit < 0.25) return;

    let dirx = ux / vit;
    let diry = uy / vit;
    let fv = Math.min(vit, 12) / 12; // un objet lent déplace peu d'air
    let R2 = R * R;
    let l = this._toutes;

    for (let i = 0; i < l.length; i++) {
      let b = l[i];
      let dx = b.x - bx;
      let dy = b.y - by;
      let d2 = dx * dx + dy * dy;
      if (d2 >= R2) continue;

      let d = Math.sqrt(d2) || 0.001;
      let f = 1 - d / R;
      f *= f;
      let nx = dx / d;
      let ny = dy / d;
      // Sens de rotation selon le côté du passage (comme les tourbillons alternés derrière un obstacle)
      let cote = dx * -diry + dy * dirx >= 0 ? 1 : -1;

      let rep = 0.9 * k * f * fv * dt;
      let ent = 0.25 * k * f * fv * dt;
      let tourb = 0.22 * k * f * fv * dt * cote;

      b.recevoirImpulsion(
        nx * rep + dirx * ent - ny * tourb,
        ny * rep + diry * ent + nx * tourb,
        0.05 * k * f * fv * dt,
        0.12 * k * f * fv * dt
      );
    }
  }

  // Onde de choc annulaire (bombardier) : chasse la fumée vers l'extérieur au passage du front de l'onde
  _ondeDeChoc(cx, cy, rayonOnde, temps) {
    let epaisseur = 38;
    let l = this._toutes;

    for (let i = 0; i < l.length; i++) {
      let b = l[i];
      let dx = b.x - cx;
      let dy = b.y - cy;
      let d = Math.sqrt(dx * dx + dy * dy) || 0.001;
      let ecart = Math.abs(d - rayonOnde);
      if (ecart >= epaisseur) continue;

      let f = 1 - ecart / epaisseur;
      f *= f;
      let nx = dx / d;
      let ny = dy / d;

      b.recevoirImpulsion(
        (nx * 1.35 - ny * 0.35) * f * temps,
        (ny * 1.35 + nx * 0.35) * f * temps,
        0.22 * f * temps,
        0.4 * f * temps
      );
    }
  }

  // Jet de flammes horizontal (lance-flammes) : l'air chaud écarte la brume de part et d'autre de la ligne et l'agite
  _jetChaud(xMin, xMax, y, dt) {
    let demiLargeur = 30;
    let l = this._toutes;

    for (let i = 0; i < l.length; i++) {
      let b = l[i];
      let dy = b.y - y;
      if (dy > demiLargeur || dy < -demiLargeur || b.x < xMin || b.x > xMax) continue;

      let f = 1 - Math.abs(dy) / demiLargeur;
      f *= f;
      b.recevoirImpulsion(-0.25 * f * dt, (dy >= 0 ? 0.45 : -0.45) * f * dt, 0.04 * f * dt, 0.1 * f * dt);
    }
  }

  // Reconstruit les textures si besoin (premier affichage ou changement de this.couleur)
  _verifierSprites() {
    let cle = this.couleur.join(",");
    if (cle !== this._cleCouleur || !this.sprites) {
      this.sprites = creerSpritesBrume(this.couleur);
      this._cleCouleur = cle;
    }
  }

  // Dessine le voile de fond dans son petit buffer (une frame sur deux) puis l'affiche à la taille de l'écran
  _afficherFond(ctx) {
    if (this.fond.length === 0) return;

    if (!this._fondCanvas) {
      this._fondCanvas = document.createElement("canvas");
      this._fondCanvas.width = Math.ceil(this.w * this._echelleFond);
      this._fondCanvas.height = Math.ceil(this.h * this._echelleFond);
      this._fondCtx = this._fondCanvas.getContext("2d");
    }

    this._fondCompteur++;
    // Rafraîchi une frame sur deux
    if (this._fondCompteur % 2 === 1) {
      let c = this._fondCtx;
      c.clearRect(0, 0, this._fondCanvas.width, this._fondCanvas.height);
      c.save();
      c.scale(this._echelleFond, this._echelleFond);
      for (let b of this.fond) {
        b.afficher(c, this.sprites, this.w);
      }
      c.restore();
    }

    ctx.globalAlpha = 1;
    ctx.drawImage(this._fondCanvas, 0, 0, this.w, this.h);
  }

  // Affiche le voile de fond puis les volutes (dessin direct sur le canvas : bien plus léger que des formes p5 avec beaucoup de bouffées)
  afficher() {
    this._verifierSprites();
    let sx = typeof scrollTerrain !== "undefined" ? scrollTerrain : 0;
    let ctx = drawingContext;
    ctx.save();
    ctx.translate(sx, 0);
    if (QUALITE_DECOR.niveau >= 2) this._afficherFond(ctx); // le voile de fond n'est dessiné qu'au niveau 2
    for (let v of this.volutes) {
      v.afficher(ctx, this.sprites, this.w);
    }
    ctx.restore();
  }
}