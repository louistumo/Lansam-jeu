// ============================================================
// victoire.js — Cinématique de victoire, Générique & Tableau d'Honneur
// Royaume de Lansam — Le Dernier Rempart
// Version corrigée : impact sur le terrain, transitions fluides (fondus à chaque changement de phase),
// caméra continue, citadelle entièrement visible, horde de zombies et tourelle cohérentes, crédits et bilan sans à-coups
// ============================================================

// ============================================================
// Gestionnaire de playlist de fin avec SoundTouchJS (AudioWorklet)
// Le playbackRate de la source et celui de SoundTouchNode sont
// synchronisés : SoundTouch corrige la hauteur pour la conserver.
// Aucun appel à p5.SoundFile.rate() n'est effectué.
// ============================================================
class GestionnairePlaylistFin {
  constructor(obtenirPistesFn, obtenirCheminsFn) {
    this.obtenirPistes = obtenirPistesFn;
    this.obtenirChemins = obtenirCheminsFn;

    // Les SoundFile p5 sont conservés comme sources de buffers éventuelles,
    // mais la lecture réelle est assurée par Web Audio + SoundTouchJS.
    this.pistes = [];
    this.chemins = [];
    this.buffers = [];
    this.buffersCharges = false;

    this.indexPiste = 0;
    this.actif = false;
    this.enFonduSortie = false;
    this.volumeActuel = 0;
    this.volumeCible = 0.85;
    this.tempsEcoulPiste = 0;
    // La dernière piste s'arrête à sa fin naturelle : elle ne repart plus au début.
    this.bouclerDernierePiste = false;
    this.chargementEnCours = false;
    this.pisteLancee = false;
    this.vitesseLecture = 1.0;
    this.tempsCibleEnAttente = null;

    // Graphe Web Audio actuellement utilisé.
    this.audioContext = null;
    this.gainNode = null;
    this.sourceActuelle = null;
    this.noeudSoundTouch = null;
    this.SoundTouchNode = null;

    this.dureeFonduEntree = 0.22;
    this.vitesseFonduSortie = 0;
    this._tokenLecture = 0;
    this._promesseChargement = null;
    this.erreurAudio = null;
    this.finLectureNaturelleEnCours = false;
    this.timerFinLectureNaturelle = null;
    this.delaiVidageSoundTouch = 1000;

    // Transition audio spécifique au bouton « Passer » :
    // fondu de sortie avant le recalage, puis fondu d'entrée sur la position
    // musicale exacte des crédits. Le volume est modifié, jamais la timeline.
    this.transitionSautAudio = null;
  }

  _obtenirAudioContext() {
    if (this.audioContext) return this.audioContext;

    try {
      if (typeof getAudioContext === "function") {
        this.audioContext = getAudioContext();
      }
    } catch (e) {
      console.warn("p5.sound n'a pas fourni son AudioContext :", e);
    }

    if (!this.audioContext) {
      const ConstructeurAudioContext =
        typeof AudioContext !== "undefined"
          ? AudioContext
          : (typeof webkitAudioContext !== "undefined" ? webkitAudioContext : null);

      if (ConstructeurAudioContext) {
        this.audioContext = new ConstructeurAudioContext();
      }
    }

    if (!this.audioContext) {
      throw new Error("AudioContext n'est pas disponible dans ce navigateur.");
    }

    return this.audioContext;
  }

  _creerGainSiNecessaire() {
    const contexte = this._obtenirAudioContext();

    if (!this.gainNode) {
      this.gainNode = contexte.createGain();
      this.gainNode.gain.value = 0;

      // Si p5.sound est présent, on passe par son bus principal :
      // masterVolume()/outputVolume() et le limiteur général restent actifs.
      // Sinon, le graphe Web Audio sort directement vers le périphérique.
      let sortieAudio = contexte.destination;
      try {
        if (
          typeof p5 !== "undefined" &&
          p5.soundOut &&
          p5.soundOut.input &&
          p5.soundOut.input.context === contexte
        ) {
          sortieAudio = p5.soundOut.input;
        }
      } catch (e) {
        // Le routage direct reste un repli sûr si p5.soundOut n'est pas accessible.
      }

      this.gainNode.connect(sortieAudio);
    }

    return this.gainNode;
  }

  async _initialiserSoundTouch() {
    const contexte = this._obtenirAudioContext();

    if (!contexte.audioWorklet || typeof AudioWorkletNode === "undefined") {
      throw new Error(
        "AudioWorklet n'est pas pris en charge. Lance le jeu depuis localhost ou une page HTTPS avec un navigateur récent."
      );
    }

    // Cache partagé entre les éventuelles instances du gestionnaire.
    const cache = globalThis.__LANSAM_SOUNDTOUCH_CACHE__ ||
      (globalThis.__LANSAM_SOUNDTOUCH_CACHE__ = {
        modulePromise: null,
        registrations: new WeakMap()
      });

    if (!cache.modulePromise) {
      // SoundTouchJS 2.1.1 : version AudioWorklet actuelle.
      cache.modulePromise = import(
        "https://esm.sh/@soundtouchjs/audio-worklet@2.1.1"
      ).then(module => {
        if (!module || typeof module.SoundTouchNode !== "function") {
          throw new Error("SoundTouchNode est absent du module SoundTouchJS chargé.");
        }
        return module.SoundTouchNode;
      });
    }

    this.SoundTouchNode = await cache.modulePromise;

    // Le processeur peut être rangé à la racine OU dans /js.
    // index.html indique normalement ./js/soundtouch-processor.js,
    // mais on essaie aussi la racine pour éviter une erreur de placement.
    const urlConfiguree =
      (typeof window !== "undefined" && window.SOUNDTOUCH_PROCESSOR_URL)
        ? window.SOUNDTOUCH_PROCESSOR_URL
        : "./soundtouch-processor.js";

    const urlsProcesseur = [...new Set([
      urlConfiguree,
      "./soundtouch-processor.js",
      "./js/soundtouch-processor.js"
    ].filter(url => typeof url === "string" && url.trim().length > 0))];

    let inscription = cache.registrations.get(contexte);
    if (!inscription) {
      inscription = (async () => {
        const erreurs = [];

        for (const url of urlsProcesseur) {
          try {
            await this.SoundTouchNode.register(contexte, url);
            console.info("[Audio victoire] Processeur SoundTouch chargé :", url);
            return url;
          } catch (erreur) {
            erreurs.push(url + " : " + (erreur && erreur.message ? erreur.message : erreur));
            console.warn("[Audio victoire] Processeur introuvable ou invalide :", url, erreur);
          }
        }

        throw new Error(
          "Impossible de charger soundtouch-processor.js. Chemins testés : " +
          erreurs.join(" | ")
        );
      })();
      cache.registrations.set(contexte, inscription);
    }

    try {
      this.urlProcesseurUtilisee = await inscription;
    } catch (e) {
      cache.registrations.delete(contexte);
      throw e;
    }

    this._creerGainSiNecessaire();

    // On réveille le contexte si le navigateur l'a suspendu.
    if (contexte.state === "suspended") {
      try {
        await contexte.resume();
      } catch (e) {
        // Le navigateur peut exiger une interaction utilisateur.
        // userStartAudio() est déjà appelé par Victoire au lancement.
      }
    }
  }

  _estAudioBuffer(valeur) {
    return !!valeur &&
      typeof valeur.getChannelData === "function" &&
      Number.isFinite(valeur.duration) &&
      valeur.duration > 0;
  }

  _extraireAudioBuffer(piste) {
    if (!piste) return null;

    // p5.SoundFile 1.x expose généralement son AudioBuffer dans .buffer.
    // Le second chemin couvre les variantes basées sur Tone.js.
    const candidats = [
      piste.buffer,
      piste.node && piste.node.buffer,
      piste._buffer
    ];

    for (const candidat of candidats) {
      if (this._estAudioBuffer(candidat)) return candidat;
    }

    return null;
  }

  _recupererPistesDisponibles() {
    const liste = typeof this.obtenirPistes === "function"
      ? this.obtenirPistes()
      : [];

    // Ne pas filtrer : les index doivent rester alignés avec cheminsMusiquesVictoire.
    return Array.isArray(liste) ? liste.slice() : [];
  }

  _recupererCheminsDisponibles() {
    const liste = typeof this.obtenirChemins === "function"
      ? this.obtenirChemins()
      : [];

    return Array.isArray(liste) ? liste.slice() : [];
  }

  async _chargerBufferDepuisChemin(chemin, contexte) {
    const chemins = Array.isArray(chemin) ? chemin : [chemin];
    let derniereErreur = null;

    for (const url of chemins) {
      if (typeof url !== "string" || !url.trim()) continue;

      try {
        const reponse = await fetch(url);
        if (!reponse.ok) {
          throw new Error("HTTP " + reponse.status + " pour " + url);
        }

        const donnees = await reponse.arrayBuffer();
        // slice(0) évite certains problèmes de détachement du buffer selon navigateur.
        const buffer = await contexte.decodeAudioData(donnees.slice(0));
        if (this._estAudioBuffer(buffer)) return buffer;
      } catch (e) {
        derniereErreur = e;
      }
    }

    if (derniereErreur) throw derniereErreur;
    return null;
  }

  _indexPisteValide(depart = 0) {
    for (let i = Math.max(0, Math.floor(depart)); i < this.buffers.length; i++) {
      if (this._estAudioBuffer(this.buffers[i])) return i;
    }
    return -1;
  }

  _chargerALaVoleeSiBesoin() {
    // Après un échec, ne pas relancer import/fetch à chaque frame.
    // Un nouvel appel à demarrer() remet erreurAudio à null et autorise une nouvelle tentative.
    if (this.erreurAudio) return;
    if (this.buffersCharges || this.chargementEnCours) return;

    this.pistes = this._recupererPistesDisponibles();
    this.chemins = this._recupererCheminsDisponibles();

    const nombrePistes = Math.max(this.pistes.length, this.chemins.length);
    if (nombrePistes === 0) {
      console.warn("Aucune piste de victoire ni aucun chemin audio n'a été fourni.");
      return;
    }

    this.chargementEnCours = true;
    this.erreurAudio = null;
    this.buffers = new Array(nombrePistes).fill(null);

    this._promesseChargement = (async () => {
      try {
        const contexte = this._obtenirAudioContext();
        await this._initialiserSoundTouch();

        const chargements = this.buffers.map(async (_vide, index) => {
          const bufferExistant = this._extraireAudioBuffer(this.pistes[index]);
          if (bufferExistant) return bufferExistant;

          const chemin = this.chemins[index];
          if (chemin) {
            try {
              return await this._chargerBufferDepuisChemin(chemin, contexte);
            } catch (e) {
              console.warn("Impossible de charger la piste audio " + index + " :", e);
            }
          }

          return null;
        });

        this.buffers = await Promise.all(chargements);
        this.buffersCharges = true;
        this.chargementEnCours = false;

        const premierePiste = this._indexPisteValide(0);
        if (premierePiste < 0) {
          this.tempsCibleEnAttente = null;
          this.buffersCharges = false;
          this.erreurAudio = new Error(
            "Aucun AudioBuffer n'a été chargé. Vérifie le chemin " +
            (this.chemins[0] || "de la musique de victoire") +
            " et l'accès au fichier depuis le navigateur."
          );
          console.error("[Audio victoire] Aucun AudioBuffer de musique n'a pu être chargé :", this.erreurAudio);
          return;
        }

        if (!this.actif) return;

        if (this.tempsCibleEnAttente !== null) {
          const cible = this.tempsCibleEnAttente;
          this.tempsCibleEnAttente = null;
          this.synchroniserTemps(cible);
        } else if (!this.pisteLancee) {
          this._lancerPiste(premierePiste, 0.22, 0);
        }
      } catch (e) {
        this.chargementEnCours = false;
        this.buffersCharges = false;
        this.erreurAudio = e;
        console.error(
          "[Audio victoire] Initialisation SoundTouchJS impossible. Vérifie le chargement du module, le chemin du processeur et le fichier assets/Musiques/musiqueVictoire.mp3 :",
          e
        );
      }
    })();
  }

  diagnostic() {
    return {
      actif: this.actif,
      chargementEnCours: this.chargementEnCours,
      buffersCharges: this.buffersCharges,
      nombreBuffers: this.buffers.filter(buffer => this._estAudioBuffer(buffer)).length,
      nombreChemins: this.chemins.length,
      indexPiste: this.indexPiste,
      pisteLancee: this.pisteLancee,
      contexteAudio: this.audioContext ? this.audioContext.state : "non créé",
      processeur: this.urlProcesseurUtilisee || null,
      erreur: this.erreurAudio ? String(this.erreurAudio.message || this.erreurAudio) : null
    };
  }

  _volumeMaxAutorise() {
    if (
      typeof reglages !== "undefined" &&
      reglages &&
      typeof reglages.volumeMusique === "number"
    ) {
      return this.volumeCible * constrain(reglages.volumeMusique, 0, 1);
    }
    return this.volumeCible;
  }

  _appliquerVolume(vol) {
    if (!this.gainNode) return;
    const valeur = constrain(Number(vol) || 0, 0, 1);
    // Le fondu est déjà interpolé dans mettreAJour : une écriture directe
    // évite d'empiler des rampes AudioParam à chaque frame.
    this.gainNode.gain.value = valeur;
  }

  // Appelé uniquement lorsqu'on saute de la cinématique vers les crédits.
  // Le son courant disparaît doucement pendant le fondu au noir. Une fois
  // recalé sur l'instant exact des crédits, le nouveau flux réapparaît doucement.
  commencerTransitionPassage(dureeSortie = 0.30, dureeEntree = 0.48) {
    if (!this.actif) return false;

    // Annule un éventuel fondu de sortie demandé précédemment (par exemple
    // lorsque le joueur avait passé les crédits), puis lance ce nouveau fondu.
    this.enFonduSortie = false;
    this.vitesseFonduSortie = 0;

    this.transitionSautAudio = {
      phase: "sortie",
      temps: 0,
      dureeSortie: Math.max(0.08, Number(dureeSortie) || 0.30),
      dureeEntree: Math.max(0.12, Number(dureeEntree) || 0.48),
      volumeDepart: Math.max(0, this.volumeActuel)
    };

    return true;
  }

  _arreterSourceActuelle() {
    // Une nouvelle lecture ou un arrêt manuel annule le nettoyage différé de fin naturelle.
    if (this.timerFinLectureNaturelle !== null) {
      clearTimeout(this.timerFinLectureNaturelle);
      this.timerFinLectureNaturelle = null;
    }
    this.finLectureNaturelleEnCours = false;

    // Invalide aussi un éventuel onended déjà placé dans la file d'événements.
    this._tokenLecture++;

    const ancienneSource = this.sourceActuelle;
    this.sourceActuelle = null;

    if (ancienneSource) {
      ancienneSource.onended = null;
      try { ancienneSource.stop(); } catch (e) { }
      try { ancienneSource.disconnect(); } catch (e) { }
    }

    const ancienNoeud = this.noeudSoundTouch;
    this.noeudSoundTouch = null;

    if (ancienNoeud) {
      try { ancienNoeud.disconnect(); } catch (e) { }
    }

    this.pisteLancee = false;
  }

  _appliquerVitesseLecture(vitesse = 1) {
    const nouvelleVitesse = constrain(Number(vitesse) || 1, 0.5, 2.0);

    if (Math.abs(nouvelleVitesse - this.vitesseLecture) < 0.001) return;

    this.vitesseLecture = nouvelleVitesse;

    const source = this.sourceActuelle;
    const noeud = this.noeudSoundTouch;
    const contexte = this.audioContext;

    if (!source || !noeud || !contexte || !this.pisteLancee) return;

    const instant = contexte.currentTime;

    try {
      // La transition temporelle est déjà lissée par Victoire._mettreAJourFacteurTemps().
      // On applique donc exactement cette valeur aux deux nœuds, sans ajouter
      // une seconde rampe indépendante qui ferait dériver l'audio par rapport à l'image.
      // Les deux valeurs doivent rester identiques pour que SoundTouch compense le pitch.
      source.playbackRate.setValueAtTime(nouvelleVitesse, instant);
      noeud.playbackRate.setValueAtTime(nouvelleVitesse, instant);
    } catch (e) {
      console.warn("Impossible d'appliquer la vitesse SoundTouch :", e);
    }
  }

  _lancerPiste(
    index,
    dureeFonduEntree = 0.8,
    positionInitiale = 0,
    conserverVolume = false
  ) {
    if (index < 0 || index >= this.buffers.length) return;

    const buffer = this.buffers[index];
    if (!this._estAudioBuffer(buffer) || !this.SoundTouchNode) return;

    const contexte = this._obtenirAudioContext();
    this._creerGainSiNecessaire();

    const ancienVolume = this.volumeActuel;
    this._arreterSourceActuelle();

    // Les anciens p5.SoundFile ne doivent jamais jouer en parallèle du nouveau moteur.
    for (const piste of this.pistes) {
      if (piste && typeof piste.stop === "function") {
        try { piste.stop(); } catch (e) { }
      }
    }

    this.indexPiste = index;
    this.tempsEcoulPiste = Math.max(0, Number(positionInitiale) || 0);
    this.tempsEcoulPiste = Math.min(this.tempsEcoulPiste, Math.max(0, buffer.duration - 0.03));

    // Après le saut, la source est redémarrée au bon instant musical, mais
    // son volume remonte progressivement au lieu de réapparaître brutalement.
    if (
      this.transitionSautAudio &&
      this.transitionSautAudio.phase === "attenteRecalage"
    ) {
      dureeFonduEntree = this.transitionSautAudio.dureeEntree;
      this.transitionSautAudio.phase = "entree";
      this.transitionSautAudio.temps = 0;
    }

    this.dureeFonduEntree = Math.max(0.05, Number(dureeFonduEntree) || 0.8);

    this.volumeActuel = conserverVolume
      ? Math.max(0, Math.min(ancienVolume, this._volumeMaxAutorise()))
      : 0.045;

    this.enFonduSortie = false;
    this._appliquerVolume(this.volumeActuel);

    let source = null;
    let noeud = null;

    try {
      noeud = new this.SoundTouchNode({ context: contexte });
      source = contexte.createBufferSource();
      source.buffer = buffer;

      const vitesse = this.vitesseLecture;
      source.playbackRate.setValueAtTime(vitesse, contexte.currentTime);
      noeud.playbackRate.setValueAtTime(vitesse, contexte.currentTime);
      noeud.pitch.value = 1.0;
      noeud.pitchSemitones.value = 0;

      source.connect(noeud);
      noeud.connect(this.gainNode);

      const token = this._tokenLecture;
      source.onended = () => {
        if (
          token !== this._tokenLecture ||
          !this.actif ||
          this.enFonduSortie
        ) {
          return;
        }
        this._pisteTerminee(token);
      };

      this.sourceActuelle = source;
      this.noeudSoundTouch = noeud;
      source.start(0, this.tempsEcoulPiste);
      this.pisteLancee = true;
      console.info(
        "[Audio victoire] Lecture démarrée : piste",
        index,
        "à",
        this.tempsEcoulPiste.toFixed(2),
        "s, vitesse",
        this.vitesseLecture + "x"
      );
    } catch (e) {
      if (source) {
        try { source.disconnect(); } catch (erreur) { }
      }
      if (noeud) {
        try { noeud.disconnect(); } catch (erreur) { }
      }

      this.sourceActuelle = null;
      this.noeudSoundTouch = null;
      this.pisteLancee = false;
      this.erreurAudio = e;
      console.error("[Audio victoire] Lecture de la piste avec SoundTouchJS impossible :", e);
    }
  }

  _pisteTerminee(token) {
    if (token !== this._tokenLecture || !this.actif || this.enFonduSortie) return;

    this.pisteLancee = false;
    this.tempsEcoulPiste = 0;

    const prochainePiste = this._indexPisteValide(this.indexPiste + 1);

    if (prochainePiste >= 0) {
      // Une piste suivante existe : l'enchaînement automatique reste inchangé.
      this._lancerPiste(prochainePiste, 0.6, 0, true);
    } else if (this.bouclerDernierePiste) {
      // Option conservée pour un éventuel choix explicite de bouclage.
      this._lancerPiste(this.indexPiste, 0.8, 0, true);
    } else {
      // L'entrée de la source est terminée. On laisse le processeur SoundTouch
      // vider sa courte file interne avant de déconnecter le graphe audio :
      // cela évite de couper les derniers instants audibles du MP3.
      this._terminerLectureNaturelle(token);
    }
  }

  _terminerLectureNaturelle(token) {
    if (
      token !== this._tokenLecture ||
      !this.actif ||
      this.finLectureNaturelleEnCours
    ) {
      return;
    }

    this.finLectureNaturelleEnCours = true;

    const delai = Math.max(250, Number(this.delaiVidageSoundTouch) || 1000);
    this.timerFinLectureNaturelle = setTimeout(() => {
      if (
        token !== this._tokenLecture ||
        !this.actif ||
        !this.finLectureNaturelleEnCours
      ) {
        return;
      }

      this.timerFinLectureNaturelle = null;
      this.finLectureNaturelleEnCours = false;
      this.actif = false;
      this.enFonduSortie = false;
      this.volumeActuel = 0;
      this.vitesseFonduSortie = 0;

      // Le délai a laissé le temps au traitement SoundTouch de restituer sa queue.
      this._arreterSourceActuelle();
      this._appliquerVolume(0);
      console.info("[Audio victoire] Fin naturelle de la dernière piste : lecture arrêtée sans bouclage.");
    }, delai);
  }

  synchroniserTemps(tempsDepuisDebut) {
    if (!this.actif) return;

    const cible = Math.max(0, Number(tempsDepuisDebut) || 0);
    this.tempsCibleEnAttente = cible;

    if (this.chargementEnCours) return;

    if (!this.buffersCharges) {
      this._chargerALaVoleeSiBesoin();
      return;
    }

    const indices = [];
    for (let i = 0; i < this.buffers.length; i++) {
      if (this._estAudioBuffer(this.buffers[i])) indices.push(i);
    }

    if (indices.length === 0) {
      this.tempsCibleEnAttente = null;
      return;
    }

    let tempsRestant = cible;
    let indexChoisi = indices[0];
    let positionChoisie = 0;

    for (let k = 0; k < indices.length; k++) {
      const index = indices[k];
      const duree = this.buffers[index].duration;
      const dernierePiste = k === indices.length - 1;

      if (tempsRestant < duree || dernierePiste) {
        indexChoisi = index;

        if (dernierePiste && this.bouclerDernierePiste) {
          positionChoisie = tempsRestant % duree;
        } else {
          positionChoisie = Math.min(
            Math.max(0, tempsRestant),
            Math.max(0, duree - 0.08)
          );
        }
        break;
      }

      tempsRestant -= duree;
    }

    this.tempsCibleEnAttente = null;
    this.enFonduSortie = false;

    // Si le fondu au noir se termine avant le fondu audio, on garde le son
    // coupé pendant le repositionnement. Le nouveau flux repart à l'offset exact.
    if (
      this.transitionSautAudio &&
      this.transitionSautAudio.phase === "sortie"
    ) {
      this.transitionSautAudio.phase = "attenteRecalage";
      this.transitionSautAudio.temps = 0;
      this.volumeActuel = 0;
      this._appliquerVolume(0);
    }

    // Un AudioBufferSourceNode est à usage unique : on recrée donc
    // source + SoundTouchNode à l'offset exact, même si c'est la même piste.
    this._lancerPiste(indexChoisi, 0.12, positionChoisie, true);
  }

  demarrer(vitesseInitiale = 1, tempsInitial = 0) {
    this.arreterTout();

    // Coupe la musique d'intro.
    if (typeof introJeu !== "undefined" && introJeu) {
      introJeu.fadeSonActive = false;
    }

    if (
      typeof musIntro !== "undefined" &&
      musIntro &&
      typeof musIntro.stop === "function"
    ) {
      try { musIntro.stop(); } catch (e) { }
    }

    this.pistes = this._recupererPistesDisponibles();
    this.chemins = this._recupererCheminsDisponibles();

    this.actif = true;
    this.enFonduSortie = false;
    this.indexPiste = 0;
    this.tempsEcoulPiste = 0;
    this.volumeActuel = 0;
    this.pisteLancee = false;
    this.vitesseLecture = constrain(Number(vitesseInitiale) || 1, 0.5, 2.0);
    // La lecture peut démarrer à un instant musical précis (ex. début des crédits).
    // Si les buffers sont encore en chargement, la cible sera conservée et avancera
    // avec la timeline comme auparavant.
    const cibleInitiale = Math.max(0, Number(tempsInitial) || 0);
    this.tempsCibleEnAttente = cibleInitiale;
    this.erreurAudio = null;

    if (this.buffersCharges) {
      this.tempsCibleEnAttente = null;
      this.synchroniserTemps(cibleInitiale);
    } else {
      this._chargerALaVoleeSiBesoin();
    }
  }

  arreterAvecFondu(dureeFondu = 1.8) {
    if (!this.actif || this.enFonduSortie) return;
    this.enFonduSortie = true;
    this.vitesseFonduSortie = Math.max(
      0.1,
      this.volumeActuel / Math.max(0.2, dureeFondu)
    );
  }

  arreterTout() {
    this.actif = false;
    this.enFonduSortie = false;
    this.volumeActuel = 0;
    this.vitesseFonduSortie = 0;
    this.tempsCibleEnAttente = null;
    this.transitionSautAudio = null;

    this._arreterSourceActuelle();
    this._appliquerVolume(0);

    // Arrête aussi d'éventuelles lectures p5.SoundFile déclenchées ailleurs.
    const toutesPistes = this.pistes.length > 0
      ? this.pistes
      : this._recupererPistesDisponibles();

    for (const piste of toutesPistes) {
      if (piste && typeof piste.stop === "function") {
        try { piste.stop(); } catch (e) { }
      }
    }
  }

  mettreAJour(dt, vitesseLecture = 1) {
    if (!this.actif || this.erreurAudio) return;

    dt = Math.max(0, Number(dt) || 0);
    this._appliquerVitesseLecture(vitesseLecture);

    if (this.chargementEnCours) {
      // La timeline musicale continue pendant le chargement asynchrone.
      // La cible peut aussi avoir été réinitialisée par synchroniserTemps().
      if (this.tempsCibleEnAttente === null) {
        this.tempsCibleEnAttente = 0;
      } else {
        this.tempsCibleEnAttente += dt * this.vitesseLecture;
      }
      return;
    }

    if (!this.buffersCharges) {
      this._chargerALaVoleeSiBesoin();
      return;
    }

    if (this.tempsCibleEnAttente !== null) {
      const cible = this.tempsCibleEnAttente;
      this.tempsCibleEnAttente = null;
      this.synchroniserTemps(cible);
      return;
    }

    // La source vient de finir naturellement : le processeur conserve encore
    // sa queue de sortie pendant un court instant. Surtout ne pas relancer piste 0.
    if (this.finLectureNaturelleEnCours) return;

    if (!this.pisteLancee) {
      const premierePiste = this._indexPisteValide(0);
      if (premierePiste >= 0) this._lancerPiste(premierePiste, 0.22, 0);
      return;
    }

    this.tempsEcoulPiste += dt * this.vitesseLecture;

    if (this.enFonduSortie) {
      this.volumeActuel = Math.max(
        0,
        this.volumeActuel - this.vitesseFonduSortie * dt
      );
      this._appliquerVolume(this.volumeActuel);

      if (this.volumeActuel <= 0.005) {
        this.arreterTout();
      }
      return;
    }

    const volumeMax = this._volumeMaxAutorise();
    const transition = this.transitionSautAudio;

    // 1) Fondu de sortie pendant le fondu visuel au noir.
    if (transition && transition.phase === "sortie") {
      transition.temps = Math.min(
        transition.dureeSortie,
        transition.temps + dt
      );

      const t = constrain(transition.temps / transition.dureeSortie, 0, 1);
      const doux = t * t * (3 - 2 * t); // smoothstep
      this.volumeActuel = transition.volumeDepart * (1 - doux);
      this._appliquerVolume(this.volumeActuel);

      if (t >= 1) {
        this.volumeActuel = 0;
        this._appliquerVolume(0);
        transition.phase = "attenteRecalage";
        transition.temps = 0;
      }
      return;
    }

    // 2) Entre le fondu audio et le repositionnement, ne pas laisser
    // l'ancienne position musicale redevenir audible.
    if (transition && transition.phase === "attenteRecalage") {
      this.volumeActuel = 0;
      this._appliquerVolume(0);
      return;
    }

    // 3) Fondu d'entrée après le recalage exact sur la musique des crédits.
    if (transition && transition.phase === "entree") {
      transition.temps = Math.min(
        transition.dureeEntree,
        transition.temps + dt
      );

      const t = constrain(transition.temps / transition.dureeEntree, 0, 1);
      const doux = t * t * (3 - 2 * t); // smoothstep
      this.volumeActuel = volumeMax * doux;
      this._appliquerVolume(this.volumeActuel);

      if (t >= 1) {
        this.volumeActuel = volumeMax;
        this._appliquerVolume(this.volumeActuel);
        this.transitionSautAudio = null;
      }
      return;
    }

    if (this.volumeActuel < volumeMax) {
      const pasMontee = (volumeMax / this.dureeFonduEntree) * dt;
      this.volumeActuel = Math.min(volumeMax, this.volumeActuel + pasMontee);
    } else if (this.volumeActuel > volumeMax) {
      this.volumeActuel = volumeMax;
    }

    this._appliquerVolume(this.volumeActuel);

    // La fin du buffer est détectée par AudioBufferSourceNode.onended.
    // Cela reste exact même si la vitesse passe de 1x à 2x en cours de piste.
  }
}
class Victoire {
  constructor() {
    this.musique = new GestionnairePlaylistFin(
      () => (typeof musiquesVictoire !== "undefined" ? musiquesVictoire : []),
      () => (typeof cheminsMusiquesVictoire !== "undefined" ? cheminsMusiquesVictoire : [])
    );
    this.reset();
  }

  reset(avecFonduMusique = false) {
    if (this.musique) {
      if (avecFonduMusique && this.musique.actif) {
        this.musique.arreterAvecFondu(1.5);
      } else {
        this.musique.arreterTout();
      }
    }

    this.actif = false;
    this.temps = 0;
    this.decalageCamera = 0; // Décalage de caméra utilisé pour calculer le parallaxe des plans.
    this.dernierDt = 1 / 60;

    // Vitesse commune à la cinématique, aux crédits et à la musique.
    // Une transition smoothstep évite les changements brusques entre 1x et 2x.
    this.facteurTempsActuel = 1.0;
    this.facteurTempsDepart = 1.0;
    this.facteurTempsCible = 1.0;
    this.tempsTransitionFacteur = 0;
    this.dureeTransitionFacteur = 0.38; // secondes, dans les deux sens

    // Phases : "impact" -> "cinematique" -> "credits" -> "bilan" (écran final dédié)
    this.phase = "impact";
    this.cinematiqueTerminee = false;
    this.premiereFrame = true;
    this.musiqueDemarree = false;
    // Instant musical exact correspondant au début des crédits (fin cinématique - 2,25 s).
    // Il est réutilisé lorsque le joueur clique sur « Crédits » depuis le tableau final.
    this.positionMusicaleDebutCredits = null;
    this.numeroDemarrageMusique = (this.numeroDemarrageMusique || 0) + 1;
    this.alphaEntreeCredits = 1;

    // Transitions (passage cinématique -> crédits et crédits -> bilan)
    this.skipEnCours = false;
    this.skipCible = "credits"; // "credits" ou "bilan"
    this.skipFadeAlpha = 0;

    // Paramètres et état du générique de fin déroulant (lent et 100 % autonome comme au cinéma)
    this.scrollCreditsY = 0;
    this.scrollMaxCredits = 1200;
    this.vitesseBaseCredits = 38; // Défilement posé, mais assez fluide pour ne pas étirer inutilement le générique (~1 min).
    this.tempsPauseFinalCredits = 0;
    this.alphaTransitionBilan = 0; // Progression (0 -> 1) du fondu vers le pop-up de stats

    // Éléments visuels animés
    this.etoiles = [];
    this.nuages = [];
    this.particulesOmbre = [];
    this.particulesLumiere = [];
    this.zombies = [];
    this._bufferTourelle3D = null;
    this._bufferTourelle3DLargeur = 0;
    this._bufferTourelle3DHauteur = 210;
    this.tempsTousZombiesElimines = null;
    this.feuxArtifice = [];
    this.etincellesFeux = [];
    this.colombes = [];
    this.defenseurs = [];
    this.timerFeuArtifice = 0;

    // Compteurs animés pour le bilan final
    this.animStatsProgression = 0;
    this.stats = {
      habitantsSauves: 200,
      habitantsMax: 200,
      vaguesRepoussees: 8,
      tourellesConstruites: 0,
      pieces: 0,
      acier: 0,
      diamant: 0
    };

    // Sous-titres resserrés sur la même durée de combat que l'ancienne séquence des yeux.
    this.sousTitres = [
      {
        debut: 2.75,
        fin: 8.05,
        chapitre: "LA CHUTE D'OMBRANE",
        ligne1: "La dernière créature s'effondre au pied du rempart...",
        ligne2: "Privées de leur sombre emprise, les ombres refluent vers la forêt maudite."
      },
      {
        debut: 8.35,
        fin: 13.95,
        chapitre: "LE SILENCE APRÈS LA TEMPÊTE",
        ligne1: "Un à un, les morts-vivants s'éteignent dans les ténèbres.",
        ligne2: "Pour la première fois, Lansam entend de nouveau le chant du vent."
      },
      {
        debut: 14.25,
        fin: 20.25,
        chapitre: "L'AUBE SUR LA CITADELLE",
        ligne1: "Une lueur d'or traverse les nuages et réveille les remparts.",
        ligne2: "La Dernière Muraille a tenu bon : le royaume est sauvé !"
      },
      {
        debut: 20.55,
        fin: 25.95,
        chapitre: "LE RÉVEIL DU ROYAUME",
        ligne1: "Les défenseurs lèvent leurs armes, tandis que les cloches résonnent.",
        ligne2: "Les portes s'ouvrent. La peur laisse enfin place à l'espoir."
      },
      {
        debut: 26.25,
        fin: 31.35,
        chapitre: "LE TRIOMPHE DU DERNIER REMPART",
        ligne1: "Ce jour restera gravé dans les Chroniques de Lansam.",
        ligne2: "Une légende vient de naître."
      }
    ];

    // Contenu du générique de fin
    this.contenuCredits = credits.texteCredits;

    this._initElementsVisuels();
    this._calculerMetriquesCredits();
  }

  _initElementsVisuels() {
    const W = width || 1000;
    const H = height || 600;
    const margeX = 260;

    this.etoiles = [];
    for (let i = 0; i < 140; i++) {
      this.etoiles.push({
        x: random(-margeX, W + margeX),
        y: random(-80, H * 0.56),
        taille: random(1.2, 3.2),
        phase: random(TWO_PI),
        vitesse: random(0.02, 0.06)
      });
    }

    this.nuages = [];
    const nombreNuagesInitiaux = 9;
    const largeurZoneNuages = W + margeX * 2;
    for (let i = 0; i < nombreNuagesInitiaux; i++) {
      // Les nuages de départ sont répartis à intervalles réguliers pour éviter
      // un amas aléatoire ou de longues zones de ciel complètement vides.
      this.nuages.push({
        x: -margeX + (i + 0.5) * largeurZoneNuages / nombreNuagesInitiaux + random(-35, 35),
        y: random(65, 220),
        largeur: random(180, 320),
        hauteur: random(26, 48),
        vitesse: random(0.18, 0.36),
        phase: random(TWO_PI),
        amplitude: random(1.2, 3.0)
      });
    }
    // Comme les colombes, les nouveaux nuages arrivent un par un selon un
    // compte à rebours légèrement variable, réglé sur environ 15 secondes
    // (840 à 960 images à 60 FPS) pour conserver un espacement naturel.
    this.timerProchainNuage = random(840, 960);

    this.particulesOmbre = [];
    for (let i = 0; i < 13; i++) {
      this.particulesOmbre.push({
        x: random(-180, W * 0.85),
        y: random(H * 0.28, H * 0.84),
        vx: random(-0.9, -0.28),
        vy: random(-0.35, 0.12),
        taille: random(1.7, 3.6),
        phase: random(TWO_PI)
      });
    }

    this.particulesLumiere = [];
    for (let i = 0; i < 105; i++) {
      this.particulesLumiere.push({
        x: random(-margeX, W + margeX),
        y: random(H),
        vx: random(-0.3, 0.35),
        vy: random(-1.0, -0.3),
        taille: random(2, 5.2),
        phase: random(TWO_PI),
        doree: random() > 0.25
      });
    }

    // Nouvelle horde de sept morts-vivants, répartis sur une zone prolongée vers la gauche.
    // Ils avancent très lentement vers le château et s'arrêtent à distance de la tourelle.
    this._initialiserZombies();

    // Les colombes apparaissent une par une, à cadence régulière mais légèrement variable.
    this.colombes = [];
    this.timerProchaineColombe = random(0, 24); // Premier départ : entre 0 et ~0,4 seconde.

    this.defenseurs = [];
    const positionsX = [455, 495, 540, 585, 630];
    for (let i = 0; i < positionsX.length; i++) {
      this.defenseurs.push({
        x: positionsX[i],
        phase: i * 1.1,
        avecLance: i % 2 === 0
      });
    }
  }

  _initialiserZombies() {
    const W = width || 1000;
    const H = height || 600;
    const echelleScene = min(W / 1000, H / 600);
    const centreTourelleX = W * 0.325;
    const centreTourelleY = H * 0.795;
    const projectionProfondeur = 0.32;
    // Décale toute la horde vers le bord gauche, sans déplacer la tourelle,
    // le château ni le cadrage : la distance de combat est donc visiblement augmentée.
    const decalageHordeGauche = 78 * echelleScene;

    // Les zombies sont dispersés de façon irrégulière devant la tourelle.
    // Ils occupent une zone large et profonde, sans rangée, sans arc et sans cercle.
    // dx reste négatif : la tourelle les voit bien dans son champ de tir, côté gauche.
    const dispersion = [
      { dx: -286, dy: -42 },
      { dx: -148, dy: 48 },
      { dx: -334, dy: 8 },
      { dx: -94, dy: -66 },
      { dx: -231, dy: 75 },
      { dx: -184, dy: -6 },
      { dx: -305, dy: 37 },
      { dx: -119, dy: -29 }
    ];

    // Calendrier inchangé : mêmes impacts que les huit anciens yeux.
    const instantsImpact = [3.4, 4.1, 4.8, 5.5, 6.2, 6.9, 7.6, 8.3];

    this.zombies = dispersion.map((place, i) => {
      // Léger décalage aléatoire : la horde paraît naturelle à chaque partie,
      // tout en conservant ses huit zones de placement et son calendrier de tirs.
      const xInitial = centreTourelleX + (place.dx + random(-13, 13)) * echelleScene - decalageHordeGauche;
      const y = centreTourelleY + (place.dy + random(-7, 7)) * echelleScene;
      const profondeur = (y - centreTourelleY) / projectionProfondeur;
      const facteurProfondeur = constrain(map(y - centreTourelleY, -82, 82, 0, 1), 0, 1);
      const particules = [];
      for (let j = 0; j < 24; j++) {
        particules.push({
          dx: random(-10, 10),
          dy: random(-58, -5),
          vx: random(-11, 11),
          vy: random(-22, -5),
          taille: random(1.2, 3.2),
          rotation: random(TWO_PI),
          rotationVitesse: random(-2.8, 2.8),
          teinte: random() > 0.5 ? 0 : 1
        });
      }

      const impactT = instantsImpact[i];
      return {
        id: i,
        xInitial,
        x: xInitial,
        y,
        profondeur,
        vitesse: (1.15 + (i % 3) * 0.08) * echelleScene, // déplacement discret, en pixels/seconde
        avanceMax: 9.5 * echelleScene,
        echelle: lerp(0.72, 1.18, facteurProfondeur),
        phaseMarche: i * 1.17 + random(-0.16, 0.16),
        debutTir: impactT - 0.66,
        finTir: impactT - 0.04,
        impactT,
        etat: "marche", // marche -> cible -> desintegration -> disparu
        tempsMort: null,
        dureeDesintegration: 0.72,
        particules
      };
    });
    this.tempsTousZombiesElimines = null;
  }

  _mettreAJourZombies(dtFrames) {
    if (!this.zombies || this.zombies.length === 0 || this.phase !== "cinematique") return;

    // Très lente avancée vers le château ; les huit positions dispersées restent distinctes.
    // Les instants de tir restent ceux de l'ancienne séquence des yeux : 0,7 s entre tirs.
    for (const z of this.zombies) {
      const tempsMarche = Math.max(0, Math.min(z.avanceMax / z.vitesse, this.temps - 2.25));
      z.x = z.xInitial + tempsMarche * z.vitesse;

      if (this.temps < z.debutTir) {
        z.etat = "marche";
        z.tempsMort = null;
      } else if (this.temps <= z.finTir) {
        z.etat = "cible";
        z.tempsMort = null;
      } else if (this.temps < z.impactT + z.dureeDesintegration) {
        z.etat = "desintegration";
        z.tempsMort = z.impactT;
      } else {
        z.etat = "disparu";
        z.tempsMort = z.impactT;
      }
    }

    // La révélation attend la fin de la dernière désintégration, pas un délai artificiel.
    if (this.tempsTousZombiesElimines === null &&
      this.zombies.every(z => z.etat === "disparu")) {
      this.tempsTousZombiesElimines = this.temps;
    }
  }

  _progressionRevelation() {
    if (this.tempsTousZombiesElimines === null) return 0;
    const debut = this.tempsTousZombiesElimines + 0.15;
    return this._easeInOutCubic(constrain((this.temps - debut) / 6.3, 0, 1));
  }

  _mesurerBlocCredit(bloc) {
    switch (bloc.type) {
      case "embleme":
        return 175;
      case "chapitre":
        return 74;
      case "duo": {
        let nbLignes = max(1, (bloc.noms ? bloc.noms.length : 1));
        return 22 + nbLignes * 26;
      }
      case "centre": {
        let nbLignes = max(1, (bloc.noms ? bloc.noms.length : 1));
        return 36 + nbLignes * 25;
      }
      case "colonnes": {
        let maxLignes = 1;
        if (Array.isArray(bloc.colonnes)) {
          for (let col of bloc.colonnes) {
            if (Array.isArray(col) && col.length > maxLignes) {
              maxLignes = col.length;
            }
          }
        }
        return 52 + maxLignes * 25;
      }
      case "citation":
        return 115;
      case "espace":
        return bloc.hauteur || 45;
      case "final":
        return 140;
      default:
        return 40;
    }
  }

  _calculerMetriquesCredits() {
    const H = height || 600;
    let cumul = 0;
    let centreFinal = 0;
    let finalTrouve = false;

    for (let bloc of this.contenuCredits) {
      let h = this._mesurerBlocCredit(bloc);
      if (bloc.type === "final") {
        centreFinal = cumul + h * 0.5;
        finalTrouve = true;
      }
      cumul += h;
    }

    if (!finalTrouve) {
      centreFinal = cumul;
    }

    // Point d'arrêt exact pour que le bloc final se stabilise au centre de l'écran
    // (en coordonnées de la couche mise à l'échelle, voir _afficherCredits).
    const ech = this._echelleCredits();
    this.scrollMaxCredits = max(200, this._departCredits() + centreFinal - (H * 0.5 - H * 0.02 / ech));
  }

  _echelleCredits() {
    return constrain(min(1, (width - 24) / 760, (height - 24) / 560), 0.42, 1);
  }

  // Ordonnée (dans la couche des crédits) où démarre le défilement : toujours sous le bord
  // inférieur réel de l'écran, même quand la couche est réduite sur un petit canvas.
  _departCredits() {
    const H = height || 600;
    return H * 0.5 + (H * 0.5) / this._echelleCredits() + 70;
  }

  demarrer() {
    if (this.actif) return;

    this.reset(false);
    this.actif = true;
    this.phase = "impact";
    if (typeof jeuTermine !== "undefined") jeuTermine = true;

    // Ferme toute fenêtre ou mode de placement ouvert pour éviter le blocage des clics
    if (typeof aide !== "undefined" && aide) aide.ouvert = false;
    if (typeof reglages !== "undefined" && reglages) reglages.ouvert = false;
    if (typeof commandes !== "undefined" && commandes) commandes.consoleOuvert = false;
    if (typeof menu !== "undefined" && menu) menu.feOuverte = 0;
    if (typeof ui !== "undefined" && ui && ui.popup) {
      ui.popup.actif = false;
      ui.popup.bloqueClicSuivant = false;
      ui.popup.onConfirmer = null;
      ui.popup.onAnnuler = null;
    }
    if (typeof popUpMigrationOuvert !== "undefined") popUpMigrationOuvert = false;
    if (typeof popUpMigrationConfig !== "undefined") popUpMigrationConfig = null;
    if (typeof bloqueClicMigration !== "undefined") bloqueClicMigration = false;
    if (typeof magasins !== "undefined" && magasins && typeof magasins.annulerPlacement === "function") {
      magasins.annulerPlacement();
    }

    this.stats.habitantsSauves = max(0, typeof vieMur !== "undefined" ? vieMur : 200);
    this.stats.habitantsMax = typeof vieMurMax !== "undefined" ? vieMurMax : 200;
    this.stats.vaguesRepoussees = typeof v !== "undefined" ? max(1, v.nVague) : 8;
    this.stats.tourellesConstruites = typeof tabTourelles !== "undefined" ? tabTourelles.length : 0;
    this.stats.pieces = typeof coins !== "undefined" ? coins : 0;
    this.stats.acier = (typeof mineraisJoueur !== "undefined" && mineraisJoueur.length > 0) ? mineraisJoueur[0] : 0;
    this.stats.diamant = (typeof mineraisJoueur !== "undefined" && mineraisJoueur.length > 1) ? mineraisJoueur[1] : 0;

    if (typeof v !== "undefined") {
      v.tabEnnemi = [];
      v.tabTombes = [];
      v.tabEnnemiViv = [];
      v.pause = true;
    }
    if (typeof tabProjectile !== "undefined") {
      tabProjectile = [];
    }

    // La musique sera lancée au passage impact -> cinématique, pas pendant l'impact sur le terrain.
    this.musiqueDemarree = false;
  }

  _demarrerMusiqueCinematique() {
    if (this.musiqueDemarree) return;

    this.musiqueDemarree = true;

    const numeroDemarrage = ++this.numeroDemarrageMusique;

    if (typeof introJeu !== "undefined" && introJeu) {
      introJeu.fadeSonActive = false;
    }

    if (
      typeof musIntro !== "undefined" &&
      musIntro &&
      typeof musIntro.stop === "function"
    ) {
      try {
        musIntro.stop();
      } catch (e) { }
    }

    const lancer = () => {
      if (
        !this.actif ||
        !this.musiqueDemarree ||
        numeroDemarrage !== this.numeroDemarrageMusique ||
        !this.musique ||
        this.phase === "bilan"
      ) {
        return;
      }

      // Démarre à la vitesse courante : utile si le chargement du module audio
      // se termine alors que la cinématique est déjà accélérée ou en décélération.
      this.musique.demarrer(this.facteurTempsActuel || 1);

      // Compense le temps écoulé pendant l'activation audio du navigateur.
      const tempsMusique = Math.max(0, this.temps - 2.25);

      if (tempsMusique > 0.05) {
        this.musique.synchroniserTemps(tempsMusique);
      }

      // Ne pas forcer ici la vitesse à 1x : afficher() fait évoluer
      // progressivement le facteur commun, y compris pendant l'entrée des crédits.
    };

    try {
      if (
        typeof getAudioContext === "function" &&
        typeof userStartAudio === "function"
      ) {
        const contexte = getAudioContext();

        if (contexte && contexte.state !== "running") {
          const reprise = userStartAudio();

          if (reprise && typeof reprise.then === "function") {
            reprise.then(lancer).catch(() => lancer());
            return;
          }
        }
      }
    } catch (e) {
      // Tentative normale si AudioContext n'est pas accessible.
    }

    lancer();
  }

  // Lance directement la phase des crédits
  demarrerCredits(relancerMusique = false) {
    this._calculerMetriquesCredits();

    this.phase = "credits";
    this.cinematiqueTerminee = false;

    this.tempsDebutCredits = this.temps;
    this.scrollCreditsY = 0;
    this.tempsPauseFinalCredits = 0;
    this.alphaTransitionBilan = 0;
    this.alphaEntreeCredits = 0;
    this.skipEnCours = false;

    if (relancerMusique && this.musique) {
      // Le bouton « Crédits » rejoue le générique visuel, mais la musique ne
      // repart PAS de zéro : elle retrouve le même repère que lors du premier
      // passage cinématique -> crédits.
      this.numeroDemarrageMusique++;

      const tempsMusique = Number.isFinite(this.positionMusicaleDebutCredits)
        ? this.positionMusicaleDebutCredits
        : Math.max(0, this._finCinematique() - 2.25);

      // Le facteur des crédits est normal. Si la musique joue encore sur le
      // tableau final, on la recale ; si elle a fini naturellement, on la recrée
      // directement à l'offset mémorisé.
      this.facteurTempsActuel = 1.0;
      this.facteurTempsDepart = 1.0;
      this.facteurTempsCible = 1.0;
      this.tempsTransitionFacteur = this.dureeTransitionFacteur || 0.38;

      if (this.musique.actif) {
        this.musique.synchroniserTemps(tempsMusique);
      } else {
        this.musique.demarrer(1, tempsMusique);
      }

      this.musiqueDemarree = true;
    } else if (this.musique) {
      // Enregistre le repère musical de départ des crédits. À la fin de la
      // cinématique de 35,6 s, il vaut 33,35 s (35,6 - 2,25).
      const tempsMusique = Math.max(0, this.temps - 2.25);
      this.positionMusicaleDebutCredits = tempsMusique;

      // Pendant le premier passage, la lecture continue normalement et se
      // recale sur la position correspondant exactement à la cinématique.
      if (this.musique.actif) {
        this.musique.synchroniserTemps(tempsMusique);
      }
    }
  }

  // Passe au Tableau d'Honneur final.
  // La musique continue pendant l'arrivée automatique au bilan.
  // Seul le bouton explicite « Passer les crédits » demande un fondu audio.
  terminerVersBilan() {
    this.phase = "bilan";
    this.cinematiqueTerminee = true;
    this.animStatsProgression = 0;
    this.skipEnCours = false;
  }

  // Relance la cinématique complète + les crédits + la musique depuis le début
  revoirHistoire() {
    this.temps = 2.25;
    this.decalageCamera = 0;
    this.phase = "cinematique";
    this.skipEnCours = false;
    this.facteurTempsActuel = 1.0;
    this.facteurTempsDepart = 1.0;
    this.facteurTempsCible = 1.0;
    this.tempsTransitionFacteur = 0;
    // Le fondu au noir est conservé (skipFadeAlpha) : la scène réapparaît en fondu depuis le noir.
    this.cinematiqueTerminee = false;
    this.animStatsProgression = 0;
    this.scrollCreditsY = 0;
    this.tempsPauseFinalCredits = 0;
    this.alphaTransitionBilan = 0;
    this.alphaEntreeCredits = 1;
    this.musiqueDemarree = false;
    this.positionMusicaleDebutCredits = null;
    this.feuxArtifice = [];
    this.etincellesFeux = [];
    this.timerFeuArtifice = 0;

    // Repart d'un flux neuf : aucune ancienne colombe ni aucun zombie ne reste dans la scène.
    this.colombes = [];
    this.timerProchaineColombe = random(0, 24);
    this.timerProchainNuage = random(840, 960);
    this._initialiserZombies();

    this._demarrerMusiqueCinematique();
  }

  // Transition progressive de vitesse partagée par l'image et le son.
  // La courbe smoothstep (3t² - 2t³) démarre et se termine sans à-coup.
  _mettreAJourFacteurTemps(dt, facteurCible) {
    const cible = constrain(Number(facteurCible) || 1, 1, 2);
    const duree = Math.max(0.05, this.dureeTransitionFacteur || 0.38);

    // Si la demande change pendant une transition (ex. relâcher puis réappuyer),
    // repartir de la vitesse réellement atteinte, sans saut.
    if (Math.abs(cible - this.facteurTempsCible) > 0.001) {
      this.facteurTempsDepart = this.facteurTempsActuel;
      this.facteurTempsCible = cible;
      this.tempsTransitionFacteur = 0;
    }

    if (Math.abs(cible - this.facteurTempsActuel) <= 0.001) {
      this.facteurTempsActuel = cible;
      this.tempsTransitionFacteur = duree;
      return this.facteurTempsActuel;
    }

    this.tempsTransitionFacteur = Math.min(
      duree,
      this.tempsTransitionFacteur + Math.max(0, Number(dt) || 0)
    );

    const t = constrain(this.tempsTransitionFacteur / duree, 0, 1);
    const progression = t * t * (3 - 2 * t);

    this.facteurTempsActuel = lerp(
      this.facteurTempsDepart,
      this.facteurTempsCible,
      progression
    );

    if (t >= 1) {
      this.facteurTempsActuel = this.facteurTempsCible;
    }

    return this.facteurTempsActuel;
  }

  // Courbes d'interpolation fluides
  _easeInOutCubic(t) {
    t = constrain(t, 0, 1);
    return t < 0.5 ? 4 * t * t * t : 1 - pow(-2 * t + 2, 3) / 2;
  }

  _easeOutCubic(t) {
    t = constrain(t, 0, 1);
    return 1 - pow(1 - t, 3);
  }

  _easeOutBack(t) {
    t = constrain(t, 0, 1);
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * pow(t - 1, 3) + c1 * pow(t - 1, 2);
  }

  // Calcule le rang honorifique selon les habitants sauvés
  _obtenirRang() {
    let ratio = this.stats.habitantsMax > 0
      ? this.stats.habitantsSauves / this.stats.habitantsMax
      : 1;

    if (ratio >= 1) {
      return {
        lettre: "S",
        titre: "",
        sousTitre: "",
        couleur: [255, 220, 85],
        halo: [255, 195, 45]
      };
    } else if (ratio >= 0.75) {
      return {
        lettre: "A",
        titre: "GRAND STRATÈGE",
        sousTitre: "Une défense magistrale qui restera dans les annales du royaume.",
        couleur: [120, 230, 255],
        halo: [70, 185, 255]
      };
    } else if (ratio >= 0.40) {
      return {
        lettre: "B",
        titre: "GARDIEN DU REMPART",
        sousTitre: "La bataille fut rude, mais votre courage a sauvé la citadelle.",
        couleur: [145, 240, 165],
        halo: [85, 205, 115]
      };
    } else {
      return {
        lettre: "C",
        titre: "SURVIVANT HÉROÏQUE",
        sousTitre: "La muraille a vacillé, mais Lansam demeure debout !",
        couleur: [255, 175, 115],
        halo: [240, 130, 70]
      };
    }
  }

  // Durée identique à l'ancienne cinématique avec les huit yeux : 35,6 secondes.
  // Le remplacement par les zombies ne prolonge donc pas la scène.
  _finCinematique() { return 35.6; }

  // Position horizontale du château : entièrement visible dans le plan général final
  // (l'ancienne valeur 0.585 coupait la dernière tour et ses défenseurs hors de l'écran).
  _xChateau() { return width * 0.52; }

  // Interpolation monotone C1 (PCHIP) : pas de dépassement, vitesse continue entre les clés.
  _interpolerCle(cles, t, idx) {
    const n = cles.length;
    if (t <= cles[0][0]) return cles[0][idx];
    if (t >= cles[n - 1][0]) return cles[n - 1][idx];
    let i = 0;
    while (i < n - 2 && t > cles[i + 1][0]) i++;
    const h = (k) => cles[k + 1][0] - cles[k][0];
    const d = (k) => (cles[k + 1][idx] - cles[k][idx]) / h(k);
    const tangente = (k) => {
      if (k === 0 || k === n - 1) return 0; // départ et arrivée en douceur
      const d0 = d(k - 1), d1 = d(k);
      if (d0 * d1 <= 0) return 0;
      const h0 = h(k - 1), h1 = h(k);
      return 3 * (h0 + h1) / ((2 * h1 + h0) / d0 + (h1 + 2 * h0) / d1);
    };
    const h0 = h(i);
    const u = (t - cles[i][0]) / h0;
    const u2 = u * u, u3 = u2 * u;
    const m0 = tangente(i) * h0, m1 = tangente(i + 1) * h0;
    return (2 * u3 - 3 * u2 + 1) * cles[i][idx] + (u3 - 2 * u2 + u) * m0 +
      (-2 * u3 + 3 * u2) * cles[i + 1][idx] + (u3 - u2) * m1;
  }

  // Travelling continu : forêt maudite -> remparts -> donjon -> plan général.
  // Une seule courbe (au lieu de 4 segments qui s'arrêtaient à chaque jonction).
  _calculerCamera(t) {
    const debutDezoom = this.tempsTousZombiesElimines === null
      ? 9.17
      : this.tempsTousZombiesElimines + 0.15;
    const finDezoom = debutDezoom + 6.3;
    const cles = [
      // Gros plan initial : les zombies dispersés et la tourelle remplissent l'écran ;
      // le château reste masqué pendant toute la séquence de tirs.
      [2.25, 1.72, -0.22, 0.78],
      [debutDezoom, 1.72, -0.22, 0.78],
      // Dézoom fluide vers le plan général une fois toutes les silhouettes dissipées.
      [finDezoom, 0.82, 0.71, 0.515],
      [this._finCinematique(), 0.82, 0.71, 0.515]
    ];
    return {
      zoom: this._interpolerCle(cles, t, 1),
      fx: this._interpolerCle(cles, t, 2) * width,
      fy: this._interpolerCle(cles, t, 3) * height
    };
  }

  // Lance un fondu au noir, puis l'action demandée (évite tout changement de scène brutal).
  _lancerTransition(cible) {
    if (this.skipEnCours) return;

    // Le bouton « Passer » (et son raccourci clavier équivalent) saute
    // visuellement jusqu'aux crédits. On fait disparaître l'ancienne position
    // musicale, puis on la reprend au bon instant avec un fondu d'entrée.
    // Cela évite le seek audible sans modifier la synchronisation finale.
    const demandeRecalageMusical =
      (cible === "credits" && this.phase === "cinematique") ||
      (cible === "creditsRelance" && this.phase === "bilan");

    if (
      demandeRecalageMusical &&
      this.musique &&
      typeof this.musique.commencerTransitionPassage === "function"
    ) {
      // Même fondu doux pour le premier passage aux crédits et leur relecture
      // depuis le tableau final. Le repositionnement reste celui mémorisé.
      this.musique.commencerTransitionPassage(0.30, 0.48);
    }

    this.skipEnCours = true;
    this.skipCible = cible;
  }

  // Dégradé vertical dessiné directement sur le contexte 2D (sans bandes ni coutures).
  _remplirDegrade(x, y, w, h, y0, y1, c0, c1) {
    const ctx = drawingContext;
    ctx.save();
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, "rgba(" + c0[0] + "," + c0[1] + "," + c0[2] + "," + (c0[3] === undefined ? 1 : c0[3]) + ")");
    g.addColorStop(1, "rgba(" + c1[0] + "," + c1[1] + "," + c1[2] + "," + (c1[3] === undefined ? 1 : c1[3]) + ")");
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    ctx.restore();
  }

  // Boucle principale d'affichage
  afficher() {
    if (!this.actif) {
      this.demarrer();
    }

    const finTransition = 2.25;
    const finCinematique = this._finCinematique();

    // Temps réel plafonné : évite les téléportations d'effets après un ralentissement.
    let dt = (typeof deltemps !== "undefined" && deltemps > 0)
      ? min(deltemps / vitesseRefFPS, 0.05)
      : (1 / 60);

    if (this.premiereFrame) {
      dt = 0;
      this.premiereFrame = false;
    }

    const dtFrames = dt * 60;

    if (typeof jeuTermine !== "undefined") jeuTermine = true;

    // Curseur par défaut : les boutons le passent en main uniquement quand ils sont survolés.
    cursor(ARROW);

    // ------------------------------------------------------------
    // DÉTECTION DE L'ACCÉLÉRATION
    // ------------------------------------------------------------

    let accelere = false;

    if (this.phase === "cinematique") {
      // Le clic sur le bouton « Passer » ne doit pas, en plus,
      // accélérer la scène.
      const boutonPasser = this._obtenirZoneBoutonPasser(155);

      const surBouton = this._estDansZone(
        mouseX,
        mouseY,
        boutonPasser.x,
        boutonPasser.y,
        boutonPasser.w,
        boutonPasser.h
      );

      accelere =
        !this.skipEnCours &&
        (keyIsDown(32) || (mouseIsPressed && !surBouton));
    }

    // Facteur commun lissé pour la progression temporelle, les animations
    // et SoundTouchJS. L'accélération comme le retour à 1x prennent 0,38 s.
    // Hors de la cinématique, la cible redevient 1x progressivement.
    const facteurCible = (this.phase === "cinematique" && accelere) ? 2.0 : 1.0;
    const facteurTemps = this._mettreAJourFacteurTemps(dt, facteurCible);
    const dtFramesAnime = dtFrames * facteurTemps;

    // ------------------------------------------------------------
    // MUSIQUE
    // ------------------------------------------------------------

    // Démarrage exactement sur la première image de la scène,
    // et non sur l'image d'impact précédente.
    if (
      this.phase === "cinematique" &&
      !this.musiqueDemarree
    ) {
      this._demarrerMusiqueCinematique();
    }

    // La musique reçoit exactement le facteur utilisé par les animations.
    // Si la cinématique se termine pendant qu'on est à 2x, le facteur poursuit
    // sa décélération en douceur au début des crédits : aucune avance musicale.
    if (this.musique) {
      this.musique.mettreAJour(dt, facteurTemps);
    }

    // Encapsule les styles p5 afin de ne pas contaminer les autres calques du jeu.
    push();
    strokeJoin(ROUND);

    // ------------------------------------------------------------
    // FOND OPAQUE
    // ------------------------------------------------------------

    // Le terrain du jeu ne doit jamais réapparaître sur les bords
    // lorsque le travelling dépasse les limites du décor.
    if (this.phase !== "impact") {
      rectMode(CORNER);
      noStroke();
      fill(5, 8, 20, 255);
      rect(0, 0, width, height);
    }

    // ------------------------------------------------------------
    // PHASE 0 — IMPACT
    // ------------------------------------------------------------

    if (this.phase === "impact") {
      this.temps += dt;

      const p = constrain(
        this.temps / finTransition,
        0,
        1
      );

      this._dessinerImpactBataille(p);

      if (this.temps >= finTransition) {
        this.temps = finTransition;
        this.phase = "cinematique";
      }

      pop();
      return;
    }

    // ------------------------------------------------------------
    // PROGRESSION TEMPORELLE DES PHASES
    // ------------------------------------------------------------

    if (this.phase === "cinematique") {

      // La cinématique avance à la même vitesse que la musique.
      this.temps += dt * facteurTemps;

      // Arrivée exacte à la fin de la cinématique.
      if (this.temps >= finCinematique) {
        this.temps = finCinematique;

        // La fonction demarrerCredits(false) doit contenir
        // la synchronisation musicale à la position correspondante.
        this.demarrerCredits(false);
      }

    } else if (this.phase === "credits") {

      // Pendant la courte décélération 2x -> 1x, le temps des crédits,
      // leur défilement et l'audio avancent au même facteur.
      const dtCreditsSynchronise = dt * facteurTemps;
      this.temps += dtCreditsSynchronise;

      // Entrée plus douce : le voile des crédits se pose progressivement.
      this.alphaEntreeCredits = min(
        1,
        this.alphaEntreeCredits + dt / 1.15
      );

      this._mettreAJourCredits(dtCreditsSynchronise);

    } else {

      // Phase bilan.
      this.temps += dt;
    }

    // ------------------------------------------------------------
    // ANIMATIONS DES ZOMBIES
    // ------------------------------------------------------------

    if (this.phase === "cinematique") {
      this._mettreAJourZombies(dtFramesAnime);
    }

    // ------------------------------------------------------------
    // RÉVÉLATION DE L'AUBE
    // ------------------------------------------------------------

    // Le jour ne se lève qu'après la destruction de toute la horde.
    const aube = (
      this.phase === "credits" ||
      this.phase === "bilan"
    )
      ? 1
      : this._progressionRevelation();

    // ------------------------------------------------------------
    // CAMÉRA
    // ------------------------------------------------------------

    push();

    this.decalageCamera = 0;

    if (this.phase === "cinematique") {

      const cam = this._calculerCamera(this.temps);

      // Valeur positive = travelling vers la droite.
      this.decalageCamera = cam.fx - width * 0.5;

      // La respiration s'éteint progressivement à l'approche du dernier plan.
      const calme = 1 - this._easeInOutCubic(
        constrain(
          (this.temps - (finCinematique - 3.5)) / 3.5,
          0,
          1
        )
      );

      const respirationCamera =
        sin(this.temps * 0.42) * 0.0035 * calme;

      const flottementVertical =
        sin(this.temps * 0.31) * 1.4 * calme;

      translate(width / 2, height / 2);

      scale(cam.zoom + respirationCamera);

      translate(
        -cam.fx,
        -cam.fy + flottementVertical
      );

    } else if (
      this.phase === "credits" ||
      this.phase === "bilan"
    ) {

      // On conserve le dernier cadrage de la cinématique pendant
      // les crédits et le tableau d'honneur.
      const camFinale = this._calculerCamera(finCinematique);

      this.decalageCamera = camFinale.fx - width * 0.5;

      translate(width / 2, height / 2);

      scale(camFinale.zoom);

      translate(
        -camFinale.fx,
        -camFinale.fy
      );
    }

    // ------------------------------------------------------------
    // PAYSAGE ÉVOLUTIF
    // ------------------------------------------------------------

    // Les éléments animés par dtFrames suivent eux aussi l'accélération :
    // nuages, colombes et autres éléments du décor concernés.
    this._dessinerPaysageEvolutif(
      aube,
      dtFramesAnime
    );

    // ------------------------------------------------------------
    // FEUX D'ARTIFICE
    // ------------------------------------------------------------

    if (
      (
        this.phase !== "cinematique" ||
        this._progressionRevelation() > 0.48
      ) &&
      (
        this.phase === "credits" ||
        this.phase === "bilan" ||
        this.temps >= 23.0
      )
    ) {

      const intervalleFeux = this.phase === "credits"
        ? 78
        : (
          this.phase === "bilan"
            ? 104
            : 54
        );

      this._mettreAJourFeuxArtifice(
        intervalleFeux,
        dtFramesAnime
      );

      // Les feux d'artifice appartiennent au ciel :
      // ils suivent le plan céleste quasi fixe.
      push();

      translate(
        this.decalageCamera * 0.985,
        0
      );

      this._dessinerFeuxArtifice();

      pop();
    }

    pop();

    // ------------------------------------------------------------
    // INTERFACES SELON LA PHASE
    // ------------------------------------------------------------

    if (this.phase === "cinematique") {

      this._dessinerVignetteCinema();

      this._dessinerInterfaceCinema(
        finTransition,
        accelere
      );

    } else if (this.phase === "credits") {

      this._afficherCredits();

    } else {

      this._afficherTableauHonneur(dtFrames);
    }

    // ------------------------------------------------------------
    // FONDU DES TRANSITIONS MANUELLES
    // ------------------------------------------------------------

    if (this.skipEnCours) {

      this.skipFadeAlpha = min(
        255,
        this.skipFadeAlpha + 14 * dtFrames
      );

      rectMode(CORNER);
      noStroke();

      fill(
        0,
        0,
        0,
        this.skipFadeAlpha
      );

      rect(
        0,
        0,
        width,
        height
      );

      if (this.skipFadeAlpha >= 255) {

        this.skipEnCours = false;

        if (this.skipCible === "credits") {

          this.temps = finCinematique;

          // Le repositionnement musical est effectué par demarrerCredits.
          this.demarrerCredits(false);

        } else if (this.skipCible === "creditsRelance") {

          this.demarrerCredits(true);

        } else if (this.skipCible === "revoir") {

          this.revoirHistoire();

        } else {

          this.terminerVersBilan();
        }

        // Le noir est conservé puis se dissipe dans la nouvelle scène.
        this.skipFadeAlpha = 255;
      }

    } else if (this.skipFadeAlpha > 0) {

      this.skipFadeAlpha = max(
        0,
        this.skipFadeAlpha - 14 * dtFrames
      );

      rectMode(CORNER);
      noStroke();

      fill(
        0,
        0,
        0,
        this.skipFadeAlpha
      );

      rect(
        0,
        0,
        width,
        height
      );
    }

    // ------------------------------------------------------------
    // OUVERTURE APRÈS L'IMPACT
    // ------------------------------------------------------------

    // Le premier plan se révèle progressivement après l'impact.
    if (
      this.phase === "cinematique" &&
      this.temps >= finTransition &&
      this.temps < finTransition + 1.05
    ) {

      const pOuverture = constrain(
        (this.temps - finTransition) / 1.05,
        0,
        1
      );

      const alphaOuverture =
        255 * (1 - this._easeOutCubic(pOuverture));

      rectMode(CORNER);
      noStroke();

      fill(
        2,
        5,
        15,
        alphaOuverture
      );

      rect(
        0,
        0,
        width,
        height
      );
    }

    pop();
  }


  _dessinerImpactBataille(progression) {
    const W = width;
    const H = height;
    const p = constrain(progression, 0, 1);
    const onde = this._easeOutCubic(p);
    const cx = W * 0.52;
    const cy = H * 0.57;
    const rayonMax = max(W, H) * 0.62;

    push();
    // Voile léger uniquement : le terrain reste parfaitement reconnaissable.
    rectMode(CORNER);
    noStroke();
    fill(4, 7, 15, 24 * p);
    rect(0, 0, W, H);

    // Flash de l'impact, concentré au cœur de la zone de bataille.
    const flash = constrain(1 - p / 0.24, 0, 1);
    fill(255, 236, 190, 96 * flash);
    circle(cx, cy, 36 + 76 * flash);
    fill(255, 198, 104, 35 * flash);
    circle(cx, cy, 150 + 90 * flash);

    // Trois ondes successives, avec une alternance or / ivoire.
    noFill();
    for (let i = 0; i < 3; i++) {
      const t = constrain(p * 1.22 - i * 0.16, 0, 1);
      if (t <= 0) continue;
      const r = 28 + t * rayonMax;
      const alpha = (1 - t) * 180 * (1 - i * 0.16);
      stroke(i === 1 ? 235 : 255, i === 1 ? 241 : 215, i === 1 ? 255 : 139, alpha);
      strokeWeight(max(1, (4.8 - i * 0.9) * (1 - t * 0.5)));
      circle(cx, cy, r * 2);
    }

    // Éclats courts au départ, qui s'éteignent rapidement pour ne pas encombrer le jeu.
    push();
    translate(cx, cy);
    for (let i = 0; i < 28; i++) {
      const a = TWO_PI * i / 28 + 0.13;
      const distance = onde * rayonMax * 0.48;
      const longueur = (1 - p) * 28 + 3;
      stroke(255, 224, 153, 165 * (1 - p));
      strokeWeight(i % 4 === 0 ? 2 : 1);
      line(cos(a) * distance, sin(a) * distance,
        cos(a) * (distance + longueur), sin(a) * (distance + longueur));
    }
    pop();

    // Le texte est intégré à l'impact sur le champ de bataille, pas à la scène illustrée.
    const entree = this._easeOutCubic(constrain((p - 0.12) / 0.22, 0, 1));
    const sortie = 1 - this._easeInOutCubic(constrain((p - 0.74) / 0.26, 0, 1));
    const alphaTexte = 255 * entree * sortie;
    if (alphaTexte > 1) {
      textAlign(CENTER, CENTER);
      textFont("Georgia");
      textStyle(BOLD);
      textSize(min(30, W * 0.038));
      stroke(4, 7, 15, alphaTexte);
      strokeWeight(max(3, W * 0.004));
      fill(255, 237, 191, alphaTexte);
      text("BATAILLE TERMINÉE", W / 2, H * 0.25);
      noStroke();
      textStyle(NORMAL);
    }

    // Fondu de sortie jusqu'au noir complet : la cinématique démarre sur ce même noir
    // (avant, l'image du jeu était coupée net). noStroke() évite aussi un liseré doré
    // qui bordait l'écran quand le texte n'était plus affiché.
    const assombrissement = this._easeInOutCubic(constrain((p - 0.6) / 0.4, 0, 1));
    if (assombrissement > 0) {
      noStroke();
      fill(2, 5, 15, 255 * assombrissement);
      rect(0, 0, W, H);
    }
    pop();
  }

  _dessinerVignetteCinema() {
    push();
    rectMode(CORNER);
    noStroke();
    // Assombrissement subtil des bords : le centre de l'image reste parfaitement lisible.
    for (let i = 0; i < 7; i++) {
      const alpha = 3 + i * 1.7;
      fill(0, 0, 0, alpha);
      rect(0, i * 5, width, 5);
      rect(0, height - (i + 1) * 5, width, 5);
      rect(i * 5, 0, 5, height);
      rect(width - (i + 1) * 5, 0, 5, height);
    }
    pop();
  }

  // Met à jour le défilement autonome du générique et déclenche le pop-up de stats à la fin
  _mettreAJourCredits(dt) {
    const distanceRestante = this.scrollMaxCredits - this.scrollCreditsY;

    if (distanceRestante > 0.5) {
      const facteurFreinage = constrain(map(distanceRestante, 0, 150, 0.18, 1.0), 0.18, 1.0);
      const pas = this.vitesseBaseCredits * facteurFreinage * dt;
      this.scrollCreditsY = min(this.scrollMaxCredits, this.scrollCreditsY + pas);
      return;
    }

    this.tempsPauseFinalCredits += dt;

    // Aucun fondu audio automatique ici : la musique reste audible
    // pendant le fondu visuel vers le Tableau d'Honneur.

    if (this.tempsPauseFinalCredits >= 2.8) {
      this.alphaTransitionBilan = min(1, this.alphaTransitionBilan + dt / 0.9);
      if (this.alphaTransitionBilan >= 1) {
        this.terminerVersBilan();
      }
    }
  }

  // Dessine le générique de fin déroulant automatiquement style cinéma
  _afficherCredits() {
    const W = width;
    const H = height;
    const entreeBrute = this.alphaEntreeCredits === undefined ? 1 : this.alphaEntreeCredits;
    const entree = this._easeInOutCubic(entreeBrute);
    const fadeOut = (1 - this.alphaTransitionBilan) * entree;

    // Le voile couvre toujours tout le canvas. Il reste à son niveau pendant la sortie du texte :
    // le tableau d'honneur prend le relais à la même opacité (l'ancien fondu faisait
    // réapparaître le décor en pleine lumière une fraction de seconde avant de le ré-assombrir).
    push();
    rectMode(CORNER);
    noStroke();
    fill(5, 8, 20, 190 * entree);
    rect(0, 0, W, H);
    pop();

    // Les éléments décoratifs et les crédits sont mis à l'échelle autour du centre.
    const echelle = this._echelleCredits();
    push();
    translate(W / 2, H / 2);
    scale(echelle);
    translate(-W / 2, -H / 2);
    rectMode(CORNER);
    noStroke();

    const marge = min(36, W * 0.07);
    stroke(212, 175, 55, 58 * fadeOut);
    strokeWeight(1);
    line(marge, 28, marge, H - 28);
    line(W - marge, 28, W - marge, H - 28);
    line(marge, 28, min(W - marge, marge + 26), 28);
    line(max(marge, W - marge - 26), 28, W - marge, 28);
    line(marge, H - 28, min(W - marge, marge + 26), H - 28);
    line(max(marge, W - marge - 26), H - 28, W - marge, H - 28);

    // Sceau royal en filigrane.
    push();
    translate(W / 2, H * 0.50);
    rotate(sin(this.temps * 0.16) * 0.035);
    noFill();
    stroke(224, 188, 106, 13 * fadeOut);
    strokeWeight(1.2);
    circle(0, 0, 270);
    circle(0, 0, 236);
    line(-105, 0, 105, 0);
    line(0, -105, 0, 105);
    noStroke();
    fill(224, 188, 106, 9 * fadeOut);
    triangle(0, -84, 58, 60, -58, 60);
    pop();
    noStroke();

    // Seuls les blocs réellement visibles (une fois la mise à l'échelle prise en compte) sont dessinés.
    const yMin = H * 0.5 - (H * 0.5) / echelle - 80;
    const yMax = H * 0.5 + (H * 0.5) / echelle + 80;
    let curseurY = this._departCredits() - this.scrollCreditsY;
    for (const bloc of this.contenuCredits) {
      const hBloc = this._mesurerBlocCredit(bloc);
      if (curseurY + hBloc >= yMin && curseurY <= yMax) {
        this._dessinerBlocCredit(bloc, curseurY, hBloc, fadeOut);
      }
      curseurY += hBloc;
    }
    pop();

    // Masques dégradés en haut et en bas, dans le repère de l'écran (et non de la couche réduite),
    // pour que le texte s'efface toujours exactement aux bords du canvas.
    const hauteurMasque = min(100, H * 0.18);
    this._remplirDegrade(0, 0, W, hauteurMasque, 0, hauteurMasque, [5, 8, 20, 0.96 * fadeOut], [5, 8, 20, 0]);
    this._remplirDegrade(0, H - hauteurMasque, W, hauteurMasque, H - hauteurMasque, H, [5, 8, 20, 0], [5, 8, 20, 0.96 * fadeOut]);

    // Progression du générique.
    push();
    rectMode(CORNER);
    noStroke();
    const progressionCredits = constrain(this.scrollCreditsY / max(1, this.scrollMaxCredits), 0, 1);
    fill(255, 255, 255, 42 * fadeOut);
    rect(marge, H - 8, W - marge * 2, 1.5);
    fill(225, 190, 110, 185 * fadeOut);
    rect(marge, H - 8, (W - marge * 2) * progressionCredits, 1.5);
    pop();

    // Le bouton reste à l'échelle réelle : sa zone de clic correspond exactement à son dessin.
    if (fadeOut > 0.2) this._dessinerBoutonPasser("Passer les crédits  »", 190);
  }

  // Dessine un titre avec un reflet doré qui traverse réellement les lettres.
  // Le texte de base est pré-rendu dans un tampon 2D ; le reflet est masqué par
  // l'alpha de ce texte, il ne déborde donc jamais dans le fond.
  _dessinerTitreAvecReflet(texte, x, y, options = {}) {
    const police = options.police || "Georgia";
    const style = options.style || BOLD;
    const taille = options.taille || 16;
    const couleurTexte = options.couleurTexte || [255, 218, 105];
    const couleurContour = options.couleurContour || null;
    const epaisseurContour = options.epaisseurContour || 0;
    const alpha = constrain(options.alpha === undefined ? 1 : options.alpha, 0, 1);

    textFont(police);
    textStyle(style);
    textSize(taille);
    const largeurTexte = max(24, textWidth(texte));
    const marge = max(14, epaisseurContour * 3 + 8);
    const largeur = ceil(largeurTexte + marge * 2);
    const hauteur = ceil(taille * 2.25 + marge * 1.4);

    if (!this._cacheRefletsTitresCredits) this._cacheRefletsTitresCredits = new Map();
    const cle = [texte, police, style, taille, couleurTexte.join(','),
      couleurContour ? couleurContour.join(',') : 'sans-contour', epaisseurContour,
      largeur, hauteur].join('|');

    let entree = this._cacheRefletsTitresCredits.get(cle);
    if (!entree) {
      const base = createGraphics(largeur, hauteur);
      const reflet = createGraphics(largeur, hauteur);
      base.pixelDensity(1);
      reflet.pixelDensity(1);
      base.clear();
      base.textFont(police);
      base.textStyle(style);
      base.textSize(taille);
      base.textAlign(CENTER, CENTER);
      if (couleurContour && epaisseurContour > 0) {
        base.stroke(...couleurContour, 255);
        base.strokeWeight(epaisseurContour);
      } else {
        base.noStroke();
      }
      base.fill(...couleurTexte, 255);
      base.text(texte, largeur * 0.5, hauteur * 0.5);
      entree = { base, reflet, largeur, hauteur };
      this._cacheRefletsTitresCredits.set(cle, entree);
    }

    // Le reflet traverse chaque titre en 0,5 seconde, puis revient toutes les
    // 7,2 secondes. La rotation du contexte lui donne une diagonale nette sans
    // déformer le texte ni modifier le défilement des crédits.
    const tempsCredits = max(0, this.temps - (this.tempsDebutCredits || 0));
    const periodeReflet = 7.2;
    const dureePassage = 0.5;
    const tempsDansCycle = tempsCredits % periodeReflet;
    const passageActif = tempsDansCycle <= dureePassage;
    const progression = passageActif ? constrain(tempsDansCycle / dureePassage, 0, 1) : 0;
    const bande = max(34, entree.largeur * 0.24);
    const angleDiagonale = -0.42;
    const margeDiagonale = bande + entree.hauteur * 0.5 * Math.abs(Math.tan(angleDiagonale));
    const centreReflet = lerp(-margeDiagonale, entree.largeur + margeDiagonale, progression);

    const reflet = entree.reflet;
    reflet.clear();
    if (passageActif) {
      const ctx = reflet.drawingContext;
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      // Le gradient reste vertical dans son repère local ; la rotation du
      // contexte incline la bande lumineuse sur les lettres.
      ctx.translate(centreReflet, entree.hauteur * 0.5);
      ctx.rotate(angleDiagonale);
      const gradient = ctx.createLinearGradient(-bande * 0.5, 0,
        bande * 0.5, 0);
      gradient.addColorStop(0.00, 'rgba(255,244,205,0)');
      gradient.addColorStop(0.28, 'rgba(255,239,184,0.04)');
      gradient.addColorStop(0.46, 'rgba(255,250,222,0.52)');
      gradient.addColorStop(0.52, 'rgba(255,255,244,0.88)');
      gradient.addColorStop(0.59, 'rgba(255,229,154,0.36)');
      gradient.addColorStop(1.00, 'rgba(255,220,130,0)');
      ctx.fillStyle = gradient;
      // Grand rectangle local : il couvre le tampon même après rotation.
      ctx.fillRect(-entree.largeur * 2, -entree.hauteur * 2,
        entree.largeur * 4, entree.hauteur * 4);
      ctx.restore();

      // Le reflet est découpé par les pixels du titre : aucune bande lumineuse
      // rectangulaire n'est visible autour des lettres.
      ctx.save();
      ctx.globalCompositeOperation = 'destination-in';
      const canvasBase = entree.base.elt || entree.base.canvas ||
        (entree.base.drawingContext && entree.base.drawingContext.canvas);
      if (canvasBase) ctx.drawImage(canvasBase, 0, 0, entree.largeur, entree.hauteur);
      ctx.restore();
    }

    push();
    imageMode(CENTER);
    tint(255, 255 * alpha);
    image(entree.base, x, y);
    image(reflet, x, y);
    noTint();
    pop();
  }

  // Dessine un bloc individuel du générique selon son type
  _dessinerBlocCredit(bloc, yHaut, hBloc, a = 1) {
    let cx = width / 2;

    push();

    textAlign(CENTER, CENTER);

    if (bloc.type === "embleme") {
      let yCentre = yHaut + hBloc * 0.5;

      noStroke();
      for (let r = 170; r > 30; r -= 35) {
        fill(255, 205, 75, map(r, 30, 170, 22, 2) * a);
        ellipse(cx, yCentre - 8, r * 2.6, r * 0.9);
      }

      textFont("sans-serif");
      textSize(11.5);
      fill(235, 205, 130, 210 * a);
      text(bloc.mention || "", cx, yCentre - 52);

      this._dessinerTitreAvecReflet(bloc.titre, cx, yCentre - 12, {
        police: "Georgia", style: BOLD, taille: 54,
        couleurTexte: [255, 231, 165], couleurContour: [4, 7, 17],
        epaisseurContour: 3, alpha: a
      });
      textStyle(NORMAL);

      textSize(18);
      fill(245, 238, 220, 240 * a);
      text(bloc.sousTitre, cx, yCentre + 32);

      stroke(212, 175, 55, 180 * a);
      strokeWeight(1.4);
      line(cx - 210, yCentre + 56, cx - 18, yCentre + 56);
      line(cx + 18, yCentre + 56, cx + 210, yCentre + 56);
      noStroke();
      fill(255, 215, 85, 230 * a);
      quad(cx, yCentre + 50, cx + 6, yCentre + 56, cx, yCentre + 62, cx - 6, yCentre + 56);
    } else if (bloc.type === "chapitre") {
      let yTitre = yHaut + 34;

      this._dessinerTitreAvecReflet(bloc.titre, cx, yTitre, {
        police: "Georgia", style: NORMAL, taille: 16,
        couleurTexte: [255, 218, 105], alpha: a
      });

      stroke(212, 175, 55, 145 * a);
      strokeWeight(1);
      line(cx - 175, yTitre + 18, cx - 10, yTitre + 18);
      line(cx + 10, yTitre + 18, cx + 175, yTitre + 18);
      noStroke();
      fill(212, 175, 55, 200 * a);
      quad(cx, yTitre + 14, cx + 4, yTitre + 18, cx, yTitre + 22, cx - 4, yTitre + 18);
    } else if (bloc.type === "duo") {
      let yDepart = yHaut + 18;
      let gouttiere = 22;

      textFont("sans-serif");
      textAlign(RIGHT, CENTER);
      textSize(13.5);
      fill(215, 195, 145, 215 * a);
      text(bloc.role, cx - gouttiere, yDepart);

      textFont("Georgia");
      textAlign(LEFT, CENTER);
      textSize(16.5);
      fill(250, 246, 236, 250 * a);
      let noms = bloc.noms || [];
      for (let i = 0; i < noms.length; i++) {
        text(noms[i], cx + gouttiere, yDepart + i * 26);
      }
    } else if (bloc.type === "centre") {
      let yDepart = yHaut + 16;

      textFont("sans-serif");
      textAlign(CENTER, CENTER);
      textSize(12.5);
      fill(215, 195, 145, 215 * a);
      text(bloc.role, cx, yDepart);

      textFont("Georgia");
      textSize(16.5);
      fill(250, 246, 236, 250 * a);
      let noms = bloc.noms || [];
      for (let i = 0; i < noms.length; i++) {
        text(noms[i], cx, yDepart + 24 + i * 25);
      }
    } else if (bloc.type === "colonnes") {
      let yTitre = yHaut + 16;

      this._dessinerTitreAvecReflet(bloc.titre || "", cx, yTitre, {
        police: "sans-serif", style: NORMAL, taille: 12.5,
        couleurTexte: [215, 195, 145], alpha: a
      });

      let cols = bloc.colonnes || [];
      let nbCols = cols.length;
      if (nbCols > 0) {
        let largeurTotale = min(640, nbCols * 240);
        let pasX = nbCols > 1 ? largeurTotale / (nbCols - 1) : 0;
        let startX = nbCols > 1 ? cx - largeurTotale / 2 : cx;

        textFont("Georgia");
        textSize(15);
        fill(242, 238, 228, 240 * a);
        for (let c = 0; c < nbCols; c++) {
          let colX = startX + c * pasX;
          let lignes = cols[c] || [];
          for (let l = 0; l < lignes.length; l++) {
            text(lignes[l], colX, yTitre + 28 + l * 25);
          }
        }
      }
    } else if (bloc.type === "citation") {
      let yCentre = yHaut + hBloc * 0.5;

      rectMode(CENTER);
      fill(18, 22, 40, 145 * a);
      stroke(212, 175, 55, 85 * a);
      strokeWeight(1);
      rect(cx, yCentre, 640, 86, 10);

      noStroke();
      textAlign(CENTER, CENTER);
      textFont("Georgia");
      textStyle(ITALIC);
      textSize(14.5);
      fill(245, 236, 212, 235 * a);
      text(bloc.texte, cx, yCentre - 12, 600, 52);

      textStyle(NORMAL);
      textFont("sans-serif");
      textSize(11.5);
      fill(225, 195, 115, 200 * a);
      text("—  " + (bloc.auteur || ""), cx, yCentre + 26);
    } else if (bloc.type === "final") {
      let yCentre = yHaut + hBloc * 0.5;

      noStroke();
      for (let r = 160; r > 30; r -= 35) {
        fill(255, 210, 85, map(r, 30, 160, 26, 2) * a);
        ellipse(cx, yCentre, r * 2.5, r * 0.9);
      }

      stroke(212, 175, 55, 175 * a);
      strokeWeight(1.2);
      line(cx - 180, yCentre - 42, cx + 180, yCentre - 42);
      line(cx - 180, yCentre + 42, cx + 180, yCentre + 42);

      noStroke();
      textAlign(CENTER, CENTER);
      this._dessinerTitreAvecReflet(bloc.titre, cx, yCentre - 12, {
        police: "Georgia", style: NORMAL, taille: 30,
        couleurTexte: [255, 226, 115], alpha: a
      });

      fill(235, 228, 210, 230 * a);
      textSize(15);
      text(bloc.sousTitre, cx, yCentre + 18);
    }

    pop();
  }

  _dessinerInterfaceCinema(finTransition, accelere) {
    const W = width;
    const H = height;
    const uiScale = constrain(min(W / 900, H / 560), 0.68, 1);
    const pEntree = this._easeOutCubic(constrain((this.temps - finTransition) / 1.15, 0, 1));
    // Toute l'interface s'efface dans la dernière seconde : plus de disparition brutale au passage aux crédits.
    const sortieUI = 1 - this._easeInOutCubic(constrain((this.temps - (this._finCinematique() - 1.0)) / 1.0, 0, 1));
    const pBandes = pEntree * sortieUI;
    // L'interface ne masque plus le décor : aucune plaque rectangulaire,
    // uniquement des textes avec un contour discret, posés sur un très léger dégradé de lisibilité.
    const haut = 45 * uiScale * pEntree;
    push();
    this._remplirDegrade(0, 0, W, H * 0.14, 0, H * 0.14, [0, 0, 0, 0.42 * pBandes], [0, 0, 0, 0]);
    this._remplirDegrade(0, H * 0.64, W, H * 0.36, H * 0.64, H, [0, 0, 0, 0], [3, 8, 17, 0.66 * pBandes]);
    noFill();
    textFont("Georgia");
    textAlign(CENTER, CENTER);

    // En-tête raccourci sur les fenêtres étroites pour ne jamais chevaucher le bouton.
    textFont("sans-serif");
    textStyle(BOLD);
    textAlign(CENTER, CENTER);
    textSize((W < 720 ? 9 : 10.5) * uiScale);
    stroke(0, 0, 0, 185 * pBandes);
    strokeWeight(3 * uiScale);
    fill(235, 214, 174, 218 * pBandes);
    const entete = W < 720
      ? "ROYAUME DE LANSAM"
      : "ROYAUME DE LANSAM     •     CHRONIQUES DU DERNIER REMPART";
    if (W < 720) {
      // Sur les fenêtres étroites, le titre occupe uniquement la zone libre
      // à gauche du bouton Passer : aucun chevauchement avec la commande.
      const margeBtn = max(14, min(24, W * 0.035));
      const largeurBtn = min(155, max(72, W - margeBtn * 2));
      const bordDroitLibre = W - margeBtn - largeurBtn - 10;
      const centreEntete = (12 + bordDroitLibre) * 0.5;
      const largeurEntete = max(48, bordDroitLibre - 12);
      text(entete, centreEntete, haut / 2 + 1, largeurEntete, 18 * uiScale);
    } else {
      text(entete, W * 0.43, haut / 2 + 1);
    }
    noStroke();
    textStyle(NORMAL);

    // Sous-titres centrés dans une zone de sécurité ; aucun bandeau opaque.
    for (const st of this.sousTitres) {
      if (this.temps < st.debut || this.temps > st.fin) continue;
      const duree = st.fin - st.debut;
      const localT = this.temps - st.debut;
      let alpha = 255;
      if (localT < 0.55) alpha = map(localT, 0, 0.55, 0, 255);
      else if (localT > duree - 0.65) alpha = map(localT, duree - 0.65, duree, 255, 0);
      const glissement = map(localT, 0, duree, 4 * uiScale, -2 * uiScale);
      const zoneW = W * 0.82;
      const centreX = W * 0.5;
      const yChapitre = H - 124 * uiScale + glissement;
      const yLigne1 = H - 88 * uiScale + glissement;
      const yLigne2 = H - 51 * uiScale + glissement;

      // Ajuste réellement la taille à la largeur disponible, sans boîte de texte
      // dont le comportement varie selon le moteur de rendu p5.
      const tailleAdaptee = (contenu, tailleMax, tailleMin) => {
        let taille = tailleMax;
        textFont("Georgia");
        textSize(taille);
        while (taille > tailleMin && textWidth(contenu) > zoneW) {
          taille -= 0.5;
          textSize(taille);
        }
        return taille;
      };

      textFont("Georgia");
      textAlign(CENTER, CENTER);
      textStyle(BOLD);
      textSize(tailleAdaptee("—  " + st.chapitre + "  —", 13.5 * uiScale, 9.5 * uiScale));
      stroke(0, 0, 0, alpha * 0.82);
      strokeWeight(3.2 * uiScale);
      fill(255, 220, 143, alpha);
      text("—  " + st.chapitre + "  —", centreX, yChapitre);

      // Découpe les sous-titres en lignes mesurées : textWidth() sert de garde
      // réelle, même si une phrase est plus longue que prévu ou si l'écran est étroit.
      const couperTexte = (contenu, taille, largeurMax) => {
        textSize(taille);
        const mots = String(contenu).split(/\s+/);
        const lignes = [];
        let ligne = "";
        for (const mot of mots) {
          const essai = ligne ? ligne + " " + mot : mot;
          if (ligne && textWidth(essai) > largeurMax) {
            lignes.push(ligne);
            ligne = mot;
          } else ligne = essai;
        }
        if (ligne) lignes.push(ligne);
        return lignes;
      };
      textStyle(NORMAL);
      let taille1 = tailleAdaptee(st.ligne1, (W < 680 ? 13.5 : 17) * uiScale, 9.5 * uiScale);
      let lignes1 = couperTexte(st.ligne1, taille1, zoneW);
      while (lignes1.length > 2 && taille1 > 8 * uiScale) {
        taille1 -= 0.5;
        lignes1 = couperTexte(st.ligne1, taille1, zoneW);
      }
      textSize(taille1);
      stroke(0, 0, 0, alpha * 0.88);
      strokeWeight(3.2 * uiScale);
      fill(255, 249, 235, alpha);
      const interligne1 = taille1 * 1.22;
      lignes1.forEach((ligne, i) => text(ligne, centreX, yLigne1 - (lignes1.length - 1) * interligne1 * 0.5 + i * interligne1));

      let taille2 = tailleAdaptee(st.ligne2, (W < 680 ? 11.5 : 14.5) * uiScale, 9 * uiScale);
      let lignes2 = couperTexte(st.ligne2, taille2, zoneW);
      while (lignes2.length > 2 && taille2 > 7.5 * uiScale) {
        taille2 -= 0.5;
        lignes2 = couperTexte(st.ligne2, taille2, zoneW);
      }
      textSize(taille2);
      stroke(0, 0, 0, alpha * 0.86);
      strokeWeight(2.8 * uiScale);
      fill(255, 226, 173, alpha * 0.98);
      const interligne2 = taille2 * 1.18;
      lignes2.forEach((ligne, i) => text(ligne, centreX, yLigne2 - (lignes2.length - 1) * interligne2 * 0.5 + i * interligne2));
      noStroke();
    }

    // Titre LANSAM déjà présent dans la cinématique : on renforce uniquement sa lisibilité.
    const pFinal = constrain((this.temps - 26.25) / 1.15, 0, 1);
    const alphaFinal = this._easeOutCubic(pFinal) * 238 * sortieUI;
    if (alphaFinal > 1) {
      // Placé dans le ciel dégagé, au-dessus du château (l'ancienne position frôlait les archers du donjon).
      const yTitre = H * 0.165;
      textAlign(CENTER, CENTER);
      textFont("Georgia");
      textStyle(BOLD);
      textSize(min(47 * uiScale, W * 0.052, H * 0.095));
      stroke(0, 0, 0, alphaFinal * 0.78);
      strokeWeight(max(2.2, W * 0.0032) * uiScale);
      fill(255, 236, 185, alphaFinal);
      text("LANSAM", W / 2, yTitre);
      noStroke();

      textStyle(NORMAL);
      textFont("sans-serif");
      textSize(10.5 * uiScale);
      fill(255, 245, 222, alphaFinal * 0.98);
      text("LE DERNIER REMPART", W / 2, yTitre + 42 * uiScale);
    }

    // Barre de progression discrète, protégée des bords.
    rectMode(CORNER);
    const progression = constrain((this.temps - finTransition) / (35.6 - finTransition), 0, 1);
    const margeProgression = max(16, W * 0.12);
    fill(255, 255, 255, 35 * pBandes);
    rect(margeProgression, H - 8 * uiScale, W - margeProgression * 2, 1.5 * uiScale);
    fill(239, 202, 115, 215 * pBandes);
    rect(margeProgression, H - 8 * uiScale,
      (W - margeProgression * 2) * progression, 1.5 * uiScale);

    if (this.temps > 3.1) {
      textAlign(LEFT, CENTER);
      textFont("sans-serif");
      textStyle(NORMAL);
      textSize(9.5 * uiScale);
      fill(accelere ? color(255, 222, 130, 215 * sortieUI) : color(220, 224, 235, 135 * sortieUI));
      // Sous la ligne de sous-titre (et non plus à son niveau) pour ne jamais la chevaucher.
      text(accelere ? "ACCÉLÉRATION ×2" : "ESPACE / CLIC : ACCÉLÉRER", 18 * uiScale, H - 18 * uiScale);
    }
    pop();

    if (this.temps > 2.8) this._dessinerBoutonPasser("Passer  »", 155);
  }

  _dessinerPaysageEvolutif(aube, dtFrames) {
    const W = width;
    const H = height;
    // Repère horizontal unique du sol : tous les éléments posés au terrain
    // (collines, tourelle, château et herbes) partagent exactement cette parallaxe.
    const parallaxeSol = 0.47;
    // Le décor déborde largement du canvas : le travelling (jusqu'à 1.15 W)
    // ne révèle plus les bords du terrain de jeu, même avec le zoom caméra.
    const marge = max(W * 0.65, H * 0.62, 420);
    const horizon = H * 0.69;
    noStroke();
    rectMode(CORNER);

    // Ciel peint en dégradé : bleu nuit, mauve d'orage, puis or de l'aube.
    const cielHaut = lerpColor(color(7, 12, 31), color(70, 139, 202), aube);
    const cielMilieu = lerpColor(color(30, 20, 52), color(145, 195, 226), aube);
    const cielBas = lerpColor(color(77, 31, 57), color(219, 231, 231), aube);
    // Dégradé natif du canvas : l'ancien empilement de bandes de 3 px laissait apparaître
    // de fines lignes horizontales dès que la caméra zoomait.
    {
      const ctx = drawingContext;
      ctx.save();
      const css = (c) => "rgb(" + round(red(c)) + "," + round(green(c)) + "," + round(blue(c)) + ")";
      const degrade = ctx.createLinearGradient(0, 0, 0, H);
      degrade.addColorStop(0, css(cielHaut));
      degrade.addColorStop(0.56, css(cielMilieu));
      degrade.addColorStop(1, css(cielBas));
      ctx.fillStyle = degrade;
      // Au-delà du canvas, le dégradé prolonge naturellement ses couleurs extrêmes.
      ctx.fillRect(-marge, -marge, W + marge * 2, H + marge * 2);
      ctx.restore();
    }

    // Astres et étoiles : plan céleste presque immobile, pour accentuer la profondeur.
    push();
    translate(this.decalageCamera * 0.985, 0);

    // Étoiles qui s'éteignent progressivement avec le retour du jour.
    const alphaEtoiles = (1 - aube) * 0.92;
    if (alphaEtoiles > 0.025) {
      for (const e of this.etoiles) {
        const scintillement = 0.66 + 0.34 * sin(this.temps * 60 * e.vitesse + e.phase);
        fill(242, 240, 255, 205 * alphaEtoiles * scintillement);
        circle(e.x, e.y, e.taille);
      }
    }

    // Lune, halo et disparition dans les premières lueurs.
    const alphaLune = (1 - aube) * 185;
    if (alphaLune > 4) {
      const luneX = W * 0.23;
      const luneY = H * 0.22 + aube * 62;
      fill(204, 218, 255, alphaLune * 0.075);
      circle(luneX, luneY, 112);
      fill(236, 238, 250, alphaLune);
      circle(luneX, luneY, 37);
      fill(151, 166, 205, alphaLune * 0.34);
      circle(luneX + 8, luneY - 5, 30);
    }

    // Soleil à l'horizon et rayons qui percent les nuages.
    const soleilVisible = constrain(map(aube, 0.12, 0.72, 0, 1), 0, 1);
    const soleilX = W * 0.36; // dans le creux des montagnes : jamais masqué par le donjon
    const soleilY = lerp(H * 0.79, H * 0.38, aube);
    if (soleilVisible > 0.01) {
      // Lueur diffuse sur l'horizon : elle colore les nuages sans blanchir le ciel.
      noStroke();
      fill(255, 177, 133, 34 * soleilVisible);
      ellipse(soleilX, H * 0.68, W * 0.78, H * 0.25);
      fill(255, 213, 166, 22 * soleilVisible);
      ellipse(soleilX, H * 0.65, W * 0.52, H * 0.17);

      // Rayons solaires obliques et très doux : ils partent du soleil vers
      // l'horizon où se trouve le château. Ce bloc est dessiné AVANT les nuages,
      // les montagnes, la forêt et le château : les éléments du décor les masquent
      // naturellement et donnent l'impression que la lumière passe derrière eux.
      push();
      const pulsationRayons = 0.82 + 0.18 * sin(this.temps * 0.24);
      for (let i = 0; i < 7; i++) {
        const t = i / 6;
        const cibleX = W * (0.10 + t * 0.82) + sin(this.temps * 0.035 + i * 0.8) * W * 0.008;
        const cibleY = H * (0.64 + 0.045 * sin(i * 1.35 + 0.4));
        const largeurFinale = W * (0.018 + 0.008 * (0.5 + 0.5 * sin(i * 1.7)));
        const alphaRayon = (5.5 + 2.0 * sin(this.temps * 0.19 + i * 1.1)) * soleilVisible * pulsationRayons;

        // Halo large, quasi transparent, pour adoucir les bords du faisceau.
        fill(255, 232, 190, alphaRayon * 0.42);
        beginShape();
        vertex(soleilX, soleilY + 3);
        vertex(cibleX - largeurFinale * 1.8, cibleY);
        vertex(cibleX + largeurFinale * 1.8, cibleY);
        endShape(CLOSE);

        // Cœur lumineux plus étroit, sans créer de bandes opaques.
        fill(255, 240, 211, alphaRayon * 0.72);
        beginShape();
        vertex(soleilX, soleilY + 3);
        vertex(cibleX - largeurFinale * 0.58, cibleY - H * 0.008);
        vertex(cibleX + largeurFinale * 0.58, cibleY - H * 0.008);
        endShape(CLOSE);
      }
      pop();

      for (let r = 210; r >= 52; r -= 26) {
        fill(255, 190 + (210 - r) * 0.12, 130, map(r, 52, 210, 26, 2) * soleilVisible);
        circle(soleilX, soleilY, r * 2);
      }
      fill(255, 190, 128, 45 * soleilVisible);
      circle(soleilX, soleilY, 94);
      fill(255, 222, 175, 240 * soleilVisible);
      circle(soleilX, soleilY, 58);
      fill(255, 249, 221, 175 * soleilVisible);
      circle(soleilX - 5, soleilY - 5, 35);
    }
    pop();

    // Nuages volumétriques : masses superposées, ombres froides et liserés éclairés.
    push();
    translate(this.decalageCamera * 0.91, 0);
    const ombreNuage = lerpColor(color(34, 34, 61, 150), color(151, 111, 119, 150), aube);
    const demiNuage = lerpColor(color(74, 68, 101, 125), color(226, 163, 151, 145), aube);
    const lumiereNuage = lerpColor(color(130, 117, 145, 45), color(255, 224, 195, 155), aube);

    // Arrivée régulière d'un nouveau nuage, sur le même principe que les colombes.
    this.timerProchainNuage -= dtFrames;
    if (this.timerProchainNuage <= 0) {
      this.nuages.push({
        x: -260,
        y: random(65, 220),
        largeur: random(180, 320),
        hauteur: random(26, 48),
        vitesse: random(0.18, 0.36),
        phase: random(TWO_PI),
        amplitude: random(1.2, 3.0)
      });
      this.timerProchainNuage = random(840, 960); // environ 15 secondes à 60 FPS
    }

    // Parcours inversé pour pouvoir retirer les nuages sortis du champ sans
    // interrompre le dessin des autres. Ils ne sont plus recyclés à leur sortie :
    // chaque nouvelle apparition est pilotée par le compte à rebours ci-dessus.
    for (let i = this.nuages.length - 1; i >= 0; i--) {
      const n = this.nuages[i];
      // Chaque nuage dérive lentement à sa propre vitesse. Le déplacement continue
      // pendant la cinématique, les crédits et le tableau final.
      const facteurDerive = (i % 2 === 0 ? 1 : 0.78);
      n.x += n.vitesse * dtFrames * facteurDerive;

      // Un nuage est simplement retiré lorsqu'il a entièrement quitté le cadre.
      if (n.x - n.largeur / 2 > W + marge) {
        this.nuages.splice(i, 1);
        continue;
      }

      const y = n.y * (H / 600) + sin(this.temps * 0.22 + (n.phase || i)) * (n.amplitude || 2.2);
      const w = n.largeur, h = n.hauteur;
      noStroke();
      fill(ombreNuage);
      ellipse(n.x, y + h * 0.16, w, h * 0.82);
      ellipse(n.x - w * 0.25, y + h * 0.02, w * 0.48, h * 0.9);
      ellipse(n.x + w * 0.20, y - h * 0.10, w * 0.43, h * 1.04);
      ellipse(n.x + w * 0.39, y + h * 0.12, w * 0.34, h * 0.72);
      fill(demiNuage);
      ellipse(n.x - w * 0.20, y - h * 0.15, w * 0.42, h * 0.68);
      ellipse(n.x + w * 0.12, y - h * 0.23, w * 0.42, h * 0.72);
      ellipse(n.x + w * 0.34, y - h * 0.04, w * 0.28, h * 0.58);
      fill(lumiereNuage);
      ellipse(n.x - w * 0.14, y - h * 0.28, w * 0.28, h * 0.19);
      ellipse(n.x + w * 0.17, y - h * 0.34, w * 0.25, h * 0.18);
      ellipse(n.x + w * 0.36, y - h * 0.20, w * 0.18, h * 0.15);
    }
    pop();

    // Chaîne de montagnes lointaines : silhouettes irrégulières, arêtes et sommets enneigés.
    push();
    translate(this.decalageCamera * 0.82, 0);
    const montagneLoin = lerpColor(color(20, 25, 48), color(76, 88, 121), aube);
    const creteLoin = lerpColor(color(87, 91, 128), color(190, 178, 183), aube);
    fill(montagneLoin);
    beginShape();
    vertex(-marge, H + marge); vertex(-marge, H * 0.59);
    vertex(W * 0.05, H * 0.54); vertex(W * 0.13, H * 0.39);
    vertex(W * 0.18, H * 0.48); vertex(W * 0.27, H * 0.34);
    vertex(W * 0.35, H * 0.49); vertex(W * 0.47, H * 0.37);
    vertex(W * 0.55, H * 0.51); vertex(W * 0.66, H * 0.33);
    vertex(W * 0.75, H * 0.48); vertex(W * 0.86, H * 0.36);
    vertex(W * 0.94, H * 0.50); vertex(W + marge, H * 0.45);
    vertex(W + marge, H + marge); endShape(CLOSE);
    noStroke();
    fill(creteLoin);
    triangle(W * 0.13, H * 0.39, W * 0.105, H * 0.445, W * 0.16, H * 0.43);
    triangle(W * 0.27, H * 0.34, W * 0.235, H * 0.405, W * 0.305, H * 0.40);
    triangle(W * 0.47, H * 0.37, W * 0.435, H * 0.43, W * 0.50, H * 0.43);
    triangle(W * 0.66, H * 0.33, W * 0.62, H * 0.405, W * 0.70, H * 0.405);
    triangle(W * 0.86, H * 0.36, W * 0.825, H * 0.425, W * 0.90, H * 0.43);
    pop();

    // Relief intermédiaire plus sombre, avec crêtes rocheuses et ombres de vallées.
    push();
    translate(this.decalageCamera * 0.68, 0);
    const montagneProche = lerpColor(color(13, 18, 34), color(58, 69, 91), aube);
    const faceOmbre = lerpColor(color(8, 13, 27), color(39, 49, 70), aube);
    fill(montagneProche);
    beginShape();
    vertex(-marge, H + marge); vertex(-marge, H * 0.69);
    vertex(W * 0.10, H * 0.61); vertex(W * 0.20, H * 0.51);
    vertex(W * 0.28, H * 0.64); vertex(W * 0.40, H * 0.53);
    vertex(W * 0.52, H * 0.67); vertex(W * 0.64, H * 0.52);
    vertex(W * 0.77, H * 0.65); vertex(W * 0.89, H * 0.55);
    vertex(W + marge, H * 0.66); vertex(W + marge, H + marge);
    endShape(CLOSE);
    fill(faceOmbre);
    triangle(W * 0.20, H * 0.51, W * 0.20, H * 0.63, W * 0.28, H * 0.64);
    triangle(W * 0.40, H * 0.53, W * 0.40, H * 0.65, W * 0.52, H * 0.67);
    triangle(W * 0.64, H * 0.52, W * 0.64, H * 0.64, W * 0.77, H * 0.65);
    pop();

    // Brume horizontale : elle dérive entre les montagnes et les collines.
    push();
    translate(this.decalageCamera * 0.59, 0);
    const alphaBrume = (1 - aube * 0.63) * 23;
    if (alphaBrume > 1) {
      const decalage = (this.temps * 17) % (W + 380);
      for (let i = -1; i < 3; i++) {
        const bx = i * (W + 380) + decalage - 170;
        fill(166, 177, 205, alphaBrume);
        ellipse(bx + 180, H * 0.70, W * 0.48, H * 0.13);
        ellipse(bx + 510, H * 0.72, W * 0.54, H * 0.15);
      }
    }
    pop();

    // Collines : le mouvement est plus visible que celui des montagnes.
    push();
    translate(this.decalageCamera * parallaxeSol, 0);
    fill(lerpColor(color(7, 11, 20), color(36, 54, 43), aube));
    beginShape();
    vertex(-marge, H + marge);
    for (let hx = -marge; hx <= W + marge; hx += 18) {
      const hy = horizon - sin(hx * 0.008) * 11 + cos(hx * 0.004) * 8;
      vertex(hx, hy);
    }
    vertex(W + marge, H + marge);
    endShape(CLOSE);
    pop();

    // La forêt partage maintenant exactement le même plan de sol que les collines,
    // les herbes, la tourelle et le château. L'ancien coefficient 0.20 faisait
    // défiler les troncs et leur lisière à une vitesse différente des constructions.
    push();
    translate(this.decalageCamera * parallaxeSol, 0);
    this._dessinerForetOmbrane(aube);
    pop();

    // RAYONS SOLAIRES DERRIÈRE LE CHÂTEAU.
    // Ils sont dessinés dans le même repère de parallaxe que le décor du sol,
    // après la forêt mais AVANT la tourelle et le château : ces silhouettes
    // masquent donc naturellement les faisceaux, comme dans une scène réelle.
    push();
    translate(this.decalageCamera * parallaxeSol, 0);
    {
      const xChateauRayons = this._xChateau();
      const ySourceRayons = H * 0.285;
      const pulsationChateau = 0.88 + 0.12 * sin(this.temps * 0.21);
      const deriveRayons = sin(this.temps * 0.055) * W * 0.006;
      const ciblesRayons = [
        { dx: -225, dy: H * 0.55, largeur: 30 },
        { dx: -155, dy: H * 0.52, largeur: 34 },
        { dx: -82, dy: H * 0.56, largeur: 38 },
        { dx: 0, dy: H * 0.52, largeur: 42 },
        { dx: 82, dy: H * 0.56, largeur: 38 },
        { dx: 155, dy: H * 0.52, largeur: 34 },
        { dx: 225, dy: H * 0.55, largeur: 30 }
      ];
      noStroke();
      for (let i = 0; i < ciblesRayons.length; i++) {
        const cible = ciblesRayons[i];
        const tx = xChateauRayons + cible.dx * min(W / 1000, H / 600) + deriveRayons;
        const ty = cible.dy;
        const ouverture = cible.largeur * min(W / 1000, H / 600);
        const modulation = 0.78 + 0.22 * sin(this.temps * 0.17 + i * 0.9);
        const alphaRayonChateau = (6.2 + (i % 2) * 1.4) * pulsationChateau * modulation;

        // Halo très diffus, large à proximité du château.
        fill(255, 224, 172, alphaRayonChateau * 0.55);
        beginShape();
        vertex(xChateauRayons - 95 * min(W / 1000, H / 600), ySourceRayons);
        vertex(tx - ouverture * 1.9, ty);
        vertex(tx + ouverture * 1.9, ty);
        endShape(CLOSE);

        // Filet intérieur à peine plus chaud, pour donner du volume sans bande opaque.
        fill(255, 240, 208, alphaRayonChateau * 0.42);
        beginShape();
        vertex(xChateauRayons - 95 * min(W / 1000, H / 600), ySourceRayons + H * 0.012);
        vertex(tx - ouverture * 0.48, ty - H * 0.006);
        vertex(tx + ouverture * 0.48, ty - H * 0.006);
        endShape(CLOSE);
      }
    }
    pop();

    // Le sol, la tourelle et la horde partagent un seul repère de terrain.
    // La valeur est aussi réutilisée pour le château et les détails de sol :
    // aucun de ces éléments ne glisse latéralement pendant le dézoom.
    push();
    translate(this.decalageCamera * parallaxeSol, 0);
    this._dessinerTourelleEtZombiesOmbrane(aube, dtFrames);
    pop();

    // Les colombes ne deviennent visibles qu'au moment où le jour revient.
    push();
    translate(this.decalageCamera * 0.30, 0);
    this._dessinerColombes(aube, dtFrames);
    pop();

    // Le château est toujours dessiné en pleine opacité et avec son éclairage final.
    // Au début, le gros plan le maintient simplement hors du champ de la caméra ;
    // il entre naturellement dans l'image pendant le dézoom, sans fondu ni apparition alpha.
    push();
    translate(this.decalageCamera * parallaxeSol, 0);
    this._dessinerChateauLansam(1);
    pop();

    // Les particules d'ombre quittent la scène ; les poussières dorées prennent leur place.
    if (aube < 0.78) {
      push();
      translate(this.decalageCamera * 0.64, 0);
      const alphaOmbre = (1 - aube / 0.78) * 42;
      for (const p of this.particulesOmbre) {
        p.x += p.vx * dtFrames;
        p.y += (p.vy + sin(this.temps * 2.4 + p.phase) * 0.42) * dtFrames;
        if (p.x < -marge) {
          p.x = random(W * 0.48, W * 0.90);
          p.y = random(H * 0.30, H * 0.82);
        }
        fill(91, 72, 104, alphaOmbre);
        circle(p.x, p.y, p.taille);
      }
      pop();
    }

    if (aube > 0.10) {
      push();
      translate(this.decalageCamera * 0.76, 0);
      const alphaLum = map(aube, 0.10, 1, 0, 215);
      for (const p of this.particulesLumiere) {
        p.x += (p.vx + sin(this.temps * 0.55 + p.phase) * 0.24) * dtFrames;
        p.y += p.vy * dtFrames;
        if (p.y < -8) {
          p.y = H + 8;
          p.x = random(-marge, W + marge);
        }
        const pulsation = 0.62 + 0.38 * sin(this.temps * 4.2 + p.phase);
        if (p.doree) fill(255, 222, 135, alphaLum * pulsation);
        else fill(255, 247, 222, alphaLum * 0.75 * pulsation);
        circle(p.x, p.y, p.taille);
      }
      pop();
    }

    // Herbes au premier plan : elles restent attachées au même sol que le château
    // et la tourelle. Leur ordre de dessin les garde devant, sans parallaxe parasite.
    push();
    translate(this.decalageCamera * parallaxeSol, 0);
    const alphaHerbe = 75 + aube * 90;
    const couleurHerbe = lerpColor(color(10, 18, 19), color(57, 78, 47), aube);
    // p5.js 2.x : fournir les composantes numériques si une alpha est séparée.
    stroke(red(couleurHerbe), green(couleurHerbe), blue(couleurHerbe), alphaHerbe);
    strokeWeight(1.1);
    const nbHerbes = 96;
    for (let i = 0; i < nbHerbes; i++) {
      const gx = -W * 0.3 + (i / (nbHerbes - 1)) * W * 1.6;
      const gy = H * 0.91 + sin(i * 2.1) * 5;
      const balancement = sin(this.temps * 1.5 + i) * 5;
      line(gx, gy, gx + balancement, gy - 8 - (i % 4) * 3);
    }
    noStroke();
    pop();

  }

  _dessinerChateauLansam(aube) {
    const W = width;
    const H = height;
    const x = this._xChateau();
    const baseY = H * 0.795;
    const s = min(W / 1000, H / 600);
    const pierre = lerpColor(color(17, 21, 34), color(80, 83, 91), aube);
    const pierreClaire = lerpColor(color(28, 32, 46), color(116, 113, 108), aube);
    const pierreOmbre = lerpColor(color(8, 12, 24), color(49, 55, 69), aube);
    const joint = lerpColor(color(10, 14, 26), color(57, 59, 66), aube);
    const torcheAlpha = 0.35 + aube * 0.65;

    push();
    rectMode(CORNER);
    noStroke();

    // Ombre générale de la forteresse et assise rocheuse.
    fill(5, 8, 17, 145);
    ellipse(x + 191 * s, baseY + 10 * s, 590 * s, 48 * s);
    // Socle rocheux compact, exactement contenu dans l'emprise horizontale
    // de la courtine (x - 122 à x + 504). L'ancien débord de 20 px de chaque
    // côté formait un triangle vert isolé visible pendant le gros plan, alors
    // que les murs du château étaient encore hors champ. Les deux extrémités
    // sont maintenant alignées sur les bords de la maçonnerie et restent en miroir.
    fill(lerpColor(color(7, 11, 20), color(36, 54, 43), aube));
    beginShape();
    vertex(x - 122 * s, baseY + 3 * s);
    vertex(x - 108 * s, baseY - 15 * s);
    vertex(x - 70 * s, baseY - 22 * s);
    vertex(x + 191 * s, baseY - 28 * s);
    vertex(x + 452 * s, baseY - 22 * s);
    vertex(x + 490 * s, baseY - 15 * s);
    vertex(x + 504 * s, baseY + 3 * s);
    vertex(x + 494 * s, baseY + 13 * s);
    vertex(x - 112 * s, baseY + 13 * s);
    endShape(CLOSE);

    // Les défenseurs sont dessinés avant les courtines : le parapet et les
    // créneaux passent ensuite devant leurs jambes et donnent une vraie profondeur.
    this._dessinerRempartEtDefenseurs(aube);

    // Grande enceinte : courtines continues entre les tours, avec chemin de ronde.
    fill(pierreOmbre);
    rect(x - 122 * s, baseY - 132 * s, 626 * s, 148 * s);
    fill(pierreClaire);
    rect(x - 126 * s, baseY - 138 * s, 634 * s, 13 * s);
    fill(pierre);
    rect(x - 122 * s, baseY - 125 * s, 626 * s, 14 * s);

    // Assises horizontales et joints verticaux pour donner une lecture de maçonnerie.
    stroke(red(joint), green(joint), blue(joint), 135);
    strokeWeight(max(0.7, 1.05 * s));
    for (let row = 0; row < 5; row++) {
      const yy = baseY - 105 * s + row * 25 * s;
      line(x - 118 * s, yy, x + 500 * s, yy);

      // Joints verticaux répétés en miroir de part et d'autre du centre.
      const decalageJoint = 18 + (row % 2) * 22;
      for (let d = decalageJoint; d <= 282; d += 44) {
        line(x + 191 * s - d * s, yy - 25 * s,
          x + 191 * s - d * s, yy);
        line(x + 191 * s + d * s, yy - 25 * s,
          x + 191 * s + d * s, yy);
      }
    }
    noStroke();

    // Reflets de pierre très discrets : petites arêtes captant la lumière de l'aube.
    // Les positions sont fixes pour éviter tout scintillement aléatoire d'une image à l'autre ;
    // seule leur intensité varie doucement avec la lumière et le temps.
    {
      const douceurAube = 0.22 + 0.78 * aube;
      const positionsRefletsMur = [-105, -28, 62, 294, 374, 465];
      strokeWeight(max(0.65, 0.85 * s));
      for (let row = 0; row < 5; row++) {
        const yPierre = baseY - 112 * s + row * 25 * s;
        for (let col = 0; col < positionsRefletsMur.length; col++) {
          // Un peu moins de traits par rangée pour conserver une maçonnerie naturelle.
          if ((row + col) % 2 !== 0) continue;
          const px = x + positionsRefletsMur[col] * s;
          const modulation = 0.78 + 0.22 * sin(this.temps * 0.38 + row * 1.7 + col * 2.1);
          const alphaReflet = (7 + 5 * modulation) * douceurAube;
          stroke(239, 225, 195, alphaReflet);
          const longueur = (13 + ((row + col) % 3) * 5) * s;
          line(px, yPierre, px + longueur, yPierre - 1.1 * s);
          // Micro-reflet secondaire, plus court, sur quelques pierres seulement.
          if ((row * 3 + col) % 4 === 0) {
            stroke(255, 239, 207, alphaReflet * 0.58);
            line(px + 3 * s, yPierre + 4 * s,
              px + (8 + (col % 3) * 2) * s, yPierre + 3.6 * s);
          }
        }
      }
      noStroke();
    }

    // Créneaux de la courtine : merlons, embrasures et parapet supérieur.
    fill(pierreClaire);
    rect(x - 126 * s, baseY - 157 * s, 634 * s, 19 * s);

    // Un merlon central, puis des paires strictement symétriques.
    rect(x + 191 * s - 7.5 * s, baseY - 174 * s, 15 * s, 20 * s, 1.5 * s);
    for (let d = 25; d <= 300; d += 25) {
      rect(x + 191 * s - d * s - 7.5 * s, baseY - 174 * s,
        15 * s, 20 * s, 1.5 * s);
      rect(x + 191 * s + d * s - 7.5 * s, baseY - 174 * s,
        15 * s, 20 * s, 1.5 * s);
    }

    fill(pierreOmbre);
    for (let d = 25; d <= 300; d += 25) {
      rect(x + 191 * s - d * s - 2.5 * s, baseY - 151 * s, 5 * s, 12 * s);
      rect(x + 191 * s + d * s - 2.5 * s, baseY - 151 * s, 5 * s, 12 * s);
    }
    rect(x + 191 * s - 2.5 * s, baseY - 151 * s, 5 * s, 12 * s);

    // Tours carrées de flanquement : elles renforcent l'enceinte à chaque angle.
    const dessinerTour = (tx, largeur, hauteur, variante, drapeau, miroir = false) => {
      const top = baseY - hauteur;
      // Corps de la tour, bande d'angle et corniche.
      fill(pierreOmbre);
      rect(tx, top + 12 * s, largeur, hauteur - 10 * s);
      fill(pierreClaire);
      rect(tx - 4 * s, top + 8 * s, largeur + 8 * s, 12 * s);
      fill(pierre);
      // Bande verticale côté extérieur : inversée sur les tours droites.
      rect(tx + (miroir ? largeur - 10 : 5) * s,
        top + 21 * s, 5 * s, hauteur - 30 * s);

      // Quelques arêtes éclairées sur les pierres des tours, sans effet brillant excessif.
      {
        const intensitePierre = 0.22 + 0.78 * aube;
        const bordExterieur = miroir ? tx + largeur - 3 * s : tx + 3 * s;
        const alphaBord = (9 + 3 * sin(this.temps * 0.34 + variante * 1.3)) * intensitePierre;
        stroke(239, 224, 194, alphaBord);
        strokeWeight(max(0.65, 0.9 * s));
        line(bordExterieur, top + 25 * s, bordExterieur, top + 49 * s);
        line(bordExterieur, top + 77 * s, bordExterieur, top + 94 * s);
        const xFace = miroir ? tx + 12 * s : tx + largeur - 23 * s;
        line(xFace, top + 36 * s, xFace + (miroir ? -1 : 1) * 13 * s, top + 35 * s);
        noStroke();
      }

      // Crénelage régulier autour du centre de chaque tour.
      fill(pierreClaire);
      rect(tx - 7 * s, top, largeur + 14 * s, 13 * s);
      const centreTour = tx + largeur * 0.5;
      rect(centreTour - 5.5 * s, top - 12 * s, 11 * s, 15 * s, 1.5 * s);
      for (let d = 17; d <= largeur * 0.5; d += 17) {
        rect(centreTour - d - 5.5 * s, top - 12 * s, 11 * s, 15 * s, 1.5 * s);
        rect(centreTour + d - 5.5 * s, top - 12 * s, 11 * s, 15 * s, 1.5 * s);
      }
      fill(pierreOmbre);
      rect(tx + largeur * 0.5 - 8 * s, top + 33 * s, 16 * s, 31 * s, 7 * s, 7 * s, 1, 1);
      rect(tx + largeur * 0.5 - 8 * s, top + hauteur * 0.52, 16 * s, 27 * s, 7 * s, 7 * s, 1, 1);

      // Petites fentes de tir verticales.
      fill(5, 9, 18, 210);
      rect(tx + largeur * 0.25, top + hauteur * 0.34, 5 * s, 19 * s, 2 * s);
      rect(tx + largeur * 0.75 - 5 * s, top + hauteur * 0.34, 5 * s, 19 * s, 2 * s);
      rect(tx + largeur * 0.25, top + hauteur * 0.68, 5 * s, 19 * s, 2 * s);
      rect(tx + largeur * 0.75 - 5 * s, top + hauteur * 0.68, 5 * s, 19 * s, 2 * s);

      // Assise basse commune : chaque pied de tour rejoint exactement le même
      // niveau, y compris celui de la tour la plus à droite.
      const piedCommunY = baseY + 2 * s;
      fill(pierreOmbre);
      rect(tx - 2 * s, piedCommunY - 5 * s, largeur + 4 * s, 7 * s, 1.5 * s);
      fill(pierreClaire);
      rect(tx - 2 * s, piedCommunY - 5 * s, largeur + 4 * s, 2 * s, 0.8 * s);
      fill(pierre);
      rect(tx + 2 * s, piedCommunY - 1 * s, largeur - 4 * s, 3 * s);

      // Option de drapeau désactivée pour les tours secondaires : le pavillon royal est sur le donjon.
      if (drapeau) {
        const vent = sin(this.temps * 2.0 + variante) * 7 * s;
        stroke(218, 194, 139, 235);
        strokeWeight(2 * s);
        line(tx + largeur * 0.5, top - 2 * s, tx + largeur * 0.5, top - 43 * s);
        noStroke();
        fill(variante % 2 === 0 ? color(179, 54, 60) : color(54, 105, 171));
        triangle(tx + largeur * 0.5, top - 42 * s,
          tx + largeur * 0.5, top - 15 * s,
          tx + largeur * 0.5 + 31 * s + vent, top - 29 * s + vent * 0.15);
      }
    };

    // Deux paires de tours en miroir autour de l'axe x + 191.
    dessinerTour(x - 116 * s, 62 * s, 184 * s, 0, false, false);
    dessinerTour(x + 12 * s, 70 * s, 204 * s, 1, false, false);
    dessinerTour(x + 300 * s, 70 * s, 204 * s, 1, false, true);
    dessinerTour(x + 436 * s, 62 * s, 184 * s, 0, false, true);

    // Donjon central, plus haut que les courtines, avec couronne fortifiée.
    fill(pierreOmbre);
    rect(x + 112 * s, baseY - 276 * s, 158 * s, 278 * s);
    fill(pierreClaire);
    rect(x + 104 * s, baseY - 285 * s, 174 * s, 17 * s);
    fill(pierre);
    rect(x + 122 * s, baseY - 267 * s, 12 * s, 252 * s);
    rect(x + 248 * s, baseY - 267 * s, 12 * s, 252 * s);

    // Les archers sont peints SUR le corps du donjon mais AVANT le parapet
    // et les merlons : ces derniers passent donc devant eux et les masquent.
    this._dessinerRempartEtDefenseurs(aube, true);

    fill(pierreClaire);
    rect(x + 101 * s, baseY - 305 * s, 180 * s, 22 * s);
    rect(x + 191 * s - 7.5 * s, baseY - 326 * s, 15 * s, 20 * s, 1.5 * s);
    for (let d = 25; d <= 75; d += 25) {
      rect(x + 191 * s - d * s - 7.5 * s, baseY - 326 * s,
        15 * s, 20 * s, 1.5 * s);
      rect(x + 191 * s + d * s - 7.5 * s, baseY - 326 * s,
        15 * s, 20 * s, 1.5 * s);
    }

    // Étendard royal placé au sommet du donjon central (et non sur une tour de flanquement).
    {
      const matX = x + 191 * s;
      const matBase = baseY - 326 * s;
      const vent = sin(this.temps * 2.15) * 7 * s;
      stroke(225, 205, 157, 245);
      strokeWeight(2.2 * s);
      line(matX, matBase, matX, matBase - 66 * s);
      noStroke();
      fill(151, 39, 48, 245);
      beginShape();
      vertex(matX + 2 * s, matBase - 64 * s);
      vertex(matX + 31 * s + vent, matBase - 57 * s);
      vertex(matX + 25 * s + vent * 0.72, matBase - 42 * s);
      vertex(matX + 2 * s, matBase - 46 * s);
      endShape(CLOSE);
      fill(232, 202, 139, 220);
      circle(matX + 13 * s + vent * 0.35, matBase - 54 * s, 4.5 * s);
    }

    // Porte fortifiée : arche en pierre, double vantail en chêne et ferrures.
    // Le centre de la porte reste exactement sur l'axe de symétrie du château.
    const porteCX = x + 191 * s;

    // Encadrement extérieur en pierre, avec une véritable arche en plein cintre.
    noStroke();
    fill(pierreOmbre);
    beginShape();
    vertex(porteCX - 51 * s, baseY + 2 * s);
    vertex(porteCX - 51 * s, baseY - 78 * s);
    // p5.js 2.x : chaque appel ajoute un point de contrôle ou d'ancrage.
    bezierVertex(porteCX - 51 * s, baseY - 106 * s);
    bezierVertex(porteCX - 28 * s, baseY - 124 * s);
    bezierVertex(porteCX, baseY - 124 * s);
    bezierVertex(porteCX + 28 * s, baseY - 124 * s);
    bezierVertex(porteCX + 51 * s, baseY - 106 * s);
    bezierVertex(porteCX + 51 * s, baseY - 78 * s);
    vertex(porteCX + 51 * s, baseY + 2 * s);
    endShape(CLOSE);

    // Liseré clair de l'arche et jambages en pierres taillées.
    noFill();
    stroke(red(pierreClaire), green(pierreClaire), blue(pierreClaire), 225);
    strokeWeight(3.2 * s);
    bezier(
      porteCX - 44 * s, baseY - 78 * s,
      porteCX - 44 * s, baseY - 103 * s,
      porteCX - 23 * s, baseY - 115 * s,
      porteCX, baseY - 115 * s
    );
    bezier(
      porteCX, baseY - 115 * s,
      porteCX + 23 * s, baseY - 115 * s,
      porteCX + 44 * s, baseY - 103 * s,
      porteCX + 44 * s, baseY - 78 * s
    );
    line(porteCX - 44 * s, baseY - 78 * s, porteCX - 44 * s, baseY - 2 * s);
    line(porteCX + 44 * s, baseY - 78 * s, porteCX + 44 * s, baseY - 2 * s);
    noStroke();

    // Pierres des montants : joints réguliers et symétriques.
    fill(pierreClaire);
    for (let j = 0; j < 5; j++) {
      const jy = baseY - 13 * s - j * 15 * s;
      rect(porteCX - 49 * s, jy, 8 * s, 12 * s, 1.2 * s);
      rect(porteCX + 41 * s, jy, 8 * s, 12 * s, 1.2 * s);
    }

    // Clé de voûte au sommet de l'arc.
    fill(pierreClaire);
    beginShape();
    vertex(porteCX - 7 * s, baseY - 116 * s);
    vertex(porteCX + 7 * s, baseY - 116 * s);
    vertex(porteCX + 5 * s, baseY - 105 * s);
    vertex(porteCX, baseY - 100 * s);
    vertex(porteCX - 5 * s, baseY - 105 * s);
    endShape(CLOSE);

    // Profondeur sombre derrière le vantail.
    fill(4, 6, 12, 245);
    beginShape();
    vertex(porteCX - 39 * s, baseY);
    vertex(porteCX - 39 * s, baseY - 75 * s);
    bezierVertex(porteCX - 39 * s, baseY - 98 * s);
    bezierVertex(porteCX - 19 * s, baseY - 108 * s);
    bezierVertex(porteCX, baseY - 108 * s);
    bezierVertex(porteCX + 19 * s, baseY - 108 * s);
    bezierVertex(porteCX + 39 * s, baseY - 98 * s);
    bezierVertex(porteCX + 39 * s, baseY - 75 * s);
    vertex(porteCX + 39 * s, baseY);
    endShape(CLOSE);

    // Double porte en chêne sombre, avec sommet cintré.
    fill(76, 48, 32, 255);
    beginShape();
    vertex(porteCX - 34 * s, baseY);
    vertex(porteCX - 34 * s, baseY - 72 * s);
    bezierVertex(porteCX - 34 * s, baseY - 91 * s);
    bezierVertex(porteCX - 16 * s, baseY - 101 * s);
    bezierVertex(porteCX, baseY - 101 * s);
    bezierVertex(porteCX + 16 * s, baseY - 101 * s);
    bezierVertex(porteCX + 34 * s, baseY - 91 * s);
    bezierVertex(porteCX + 34 * s, baseY - 72 * s);
    vertex(porteCX + 34 * s, baseY);
    endShape(CLOSE);

    // Lames verticales : leurs hauteurs suivent la courbe de l'arche.
    const lamesPorte = [
      [-26, -64], [-17, -83], [-8, -96],
      [8, -96], [17, -83], [26, -64]
    ];
    stroke(39, 25, 20, 220);
    strokeWeight(1.7 * s);
    for (const lame of lamesPorte) {
      line(porteCX + lame[0] * s, baseY - 2 * s,
        porteCX + lame[0] * s, baseY + lame[1] * s);
    }
    stroke(129, 83, 52, 120);
    strokeWeight(0.9 * s);
    for (const offset of [-29, -20, -11, 0, 11, 20, 29]) {
      line(porteCX + offset * s, baseY - 8 * s,
        porteCX + offset * s, baseY - 25 * s);
    }
    noStroke();

    // Renforts horizontaux en fer forgé et rivets réguliers.
    fill(47, 53, 61, 255);
    rect(porteCX - 35 * s, baseY - 73 * s, 70 * s, 5 * s, 1.2 * s);
    rect(porteCX - 35 * s, baseY - 34 * s, 70 * s, 5 * s, 1.2 * s);
    fill(151, 129, 94, 245);
    for (const yy of [-70.5, -31.5]) {
      for (const xx of [-29, -15, 15, 29]) {
        circle(porteCX + xx * s, baseY + yy * s, 2.4 * s);
      }
    }

    // Deux anneaux de tirage, en miroir de part et d'autre de la jointure.
    noFill();
    stroke(184, 151, 95, 245);
    strokeWeight(2.1 * s);
    circle(porteCX - 9 * s, baseY - 53 * s, 9 * s);
    circle(porteCX + 9 * s, baseY - 53 * s, 9 * s);
    noStroke();
    fill(190, 160, 105, 255);
    circle(porteCX - 9 * s, baseY - 58 * s, 3.2 * s);
    circle(porteCX + 9 * s, baseY - 58 * s, 3.2 * s);

    // Seuil de pierre et plaque de finition au pied de la porte.
    fill(pierreOmbre);
    rect(porteCX - 55 * s, baseY - 3 * s, 110 * s, 7 * s, 1.5 * s);
    fill(pierreClaire);
    rect(porteCX - 52 * s, baseY - 3 * s, 104 * s, 2 * s, 0.8 * s);

    // Fenêtres étroites et meurtrières du donjon.
    const fenetres = [
      [137, 244], [235, 244], [137, 205], [235, 205],
      [35, 112], [55, 112], [317, 112], [337, 112]
    ];
    for (let i = 0; i < fenetres.length; i++) {
      const fx = x + fenetres[i][0] * s;
      const fy = baseY - fenetres[i][1] * s;
      const pulse = 0.78 + 0.22 * sin(this.temps * 3.0 + i * 1.4);
      fill(255, 193, 106, (115 + 95 * aube) * pulse);
      rect(fx, fy, 10 * s, 21 * s, 4 * s);
      fill(255, 239, 195, (55 + 55 * aube) * pulse);
      rect(fx + 3 * s, fy + 2 * s, 3 * s, 15 * s, 2 * s);
    }

    // Torches sur la porte et les tours, avec halo chaud très léger.
    // Seules les deux torches extérieures sont conservées.
    // Les deux halos placés de part et d'autre de la porte ont été retirés.
    const positionsTorches = [
      [x - 85 * s, baseY - 112 * s, 1.5],
      [x + 467 * s, baseY - 112 * s, 1.5]
    ];
    for (let i = 0; i < positionsTorches.length; i++) {
      const tx = positionsTorches[i][0];
      const ty = positionsTorches[i][1];
      // Les torches de chaque paire miroir scintillent en synchronisation.
      const puls = 0.66 + 0.34 * sin(this.temps * 4.2 + positionsTorches[i][2]);
      noStroke();
      fill(255, 153, 58, (24 + 24 * puls) * torcheAlpha);
      circle(tx, ty, 30 * s);
      fill(255, 224, 142, (170 + 70 * puls) * torcheAlpha);
      circle(tx, ty, 6 * s);
    }

    // Deux bandes de pierre claire soulignent la silhouette sans la surcharger.
    stroke(194, 185, 163, 62 + aube * 45);
    strokeWeight(1.1 * s);
    line(x - 114 * s, baseY - 137 * s, x + 496 * s, baseY - 137 * s);
    line(x + 114 * s, baseY - 285 * s, x + 268 * s, baseY - 285 * s);
    noStroke();
    pop();
  }

  _dessinerRempartEtDefenseurs(aube, surDonjon = false) {
    const W = width;
    const H = height;
    const s = min(W / 1000, H / 600);
    const x = this._xChateau();
    const baseY = H * 0.795;
    // La célébration commence dès le début du dézoom, au même instant que la révélation.
    // La montée en intensité est courte pour que les sauts soient visibles immédiatement,
    // au lieu d'attendre l'ancien seuil de 19 secondes.
    const debutSauts = this.tempsTousZombiesElimines === null
      ? Infinity
      : this.tempsTousZombiesElimines + 0.15;
    const tempsDepuisDebutSauts = Math.max(0, this.temps - debutSauts);
    const joie = (this.phase === "credits" || this.phase === "bilan")
      ? 1
      : (this.phase === "cinematique"
        ? this._easeInOutCubic(constrain(tempsDepuisDebutSauts / 0.85, 0, 1))
        : 0);

    // Huit défenseurs : exactement deux par tour de flanquement.
    // Les décalages Y suivent la hauteur réelle de chaque tour.
    const positionsTours = [
      // Tour gauche (184 px).
      { x: -101, type: 0, yOffset: 24 },
      { x: -70, type: 1, yOffset: 24 },

      // Deuxième tour, la plus haute des tours latérales (204 px).
      { x: 28, type: 0, yOffset: 44 },
      { x: 61, type: 2, yOffset: 44 },

      // Troisième tour : miroir exact de la deuxième tour (204 px).
      { x: 321, type: 2, yOffset: 44 },
      { x: 354, type: 0, yOffset: 44 },

      // Quatrième tour : miroir exact de la tour gauche (184 px).
      { x: 452, type: 1, yOffset: 24 },
      { x: 483, type: 0, yOffset: 24 }
    ];

    // Trois archers sur le couronnement du donjon central.
    // Leurs pieds reposent au-dessus des créneaux (baseY - 346).
    const positionsDonjon = [
      { x: 133, type: 0, yOffset: 0 },
      { x: 191, type: 2, yOffset: 0 },
      { x: 249, type: 1, yOffset: 0 }
    ];
    const positions = surDonjon ? positionsDonjon : positionsTours;

    const armure = lerpColor(color(17, 23, 35), color(76, 83, 87), aube);
    const armureClaire = lerpColor(color(35, 43, 55), color(117, 116, 105), aube);
    const ombre = lerpColor(color(7, 10, 18), color(34, 39, 43), aube);
    const peau = lerpColor(color(31, 29, 30), color(111, 91, 72), aube);
    const or = lerpColor(color(112, 78, 37), color(218, 183, 112), aube);
    const yParapet = baseY - 157 * s;

    push();
    rectMode(CENTER);
    for (let i = 0; i < positions.length; i++) {
      const soldat = positions[i];
      const px = x + soldat.x * s;
      const phase = tempsDepuisDebutSauts * 4.15 + i * 1.37;
      const cycleSaut = abs(sin(phase));
      const saut = joie * cycleSaut * 13.5 * s;
      const balancement = sin(this.temps * 2.4 + i * 1.1) * 0.07;
      const lignePieds = surDonjon ? baseY - 305 * s : yParapet + 7 * s;
      const piedsY = lignePieds - saut - (soldat.yOffset || 0) * s;
      const largeur = (soldat.type === 1 ? 1.08 : 1) * s;
      // Intensité du brandissement : maximale lorsque le personnage est en haut de son saut.
      const brandissement = joie * cycleSaut;

      const angleBrasG = -0.58 + balancement + (i % 2 ? -0.22 : 0.20) * joie;

      // Le bras droit se lève progressivement dans le sens antihoraire.
      const angleBrasD = lerp(
        0.62 - balancement + (i % 2 ? 0.20 : -0.18) * joie,
        Math.PI / 2,
        brandissement
      );
      const teteY = piedsY - 40 * s;
      const epauleY = piedsY - 29 * s;
      const hancheY = piedsY - 10 * s;
      const jambeAnim = sin(phase + 0.8) * saut * 0.17;

      push();
      translate(px, 0);
      scale(largeur, 1);
      noStroke();

      // Cape courte derrière le corps, découpée en pans plutôt qu'en ellipse.
      fill(ombre);
      beginShape();
      vertex(-4 * s, epauleY + 1 * s);
      vertex(-10 * s, epauleY + 5 * s);
      vertex(-13 * s, piedsY - 5 * s);
      vertex(-7 * s, piedsY - 1 * s);
      vertex(1 * s, piedsY - 7 * s);
      vertex(5 * s, epauleY + 4 * s);
      endShape(CLOSE);

      // Carquois en cuir dans le dos des archers.
      if (surDonjon) {
        push();

        // Positionné derrière l'épaule gauche.
        translate(-8 * s, epauleY + 10 * s);
        rotate(-0.18);

        // Corps du carquois.
        noStroke();
        fill(75, 43, 27, 255);
        beginShape();
        vertex(-4 * s, -8 * s);
        vertex(4 * s, -8 * s);
        vertex(5 * s, 13 * s);
        vertex(2 * s, 19 * s);
        vertex(-3 * s, 19 * s);
        vertex(-5 * s, 13 * s);
        endShape(CLOSE);

        // Bord supérieur et bandes de cuir.
        fill(112, 75, 43, 255);
        rect(0, -7 * s, 9 * s, 3 * s, 1 * s);
        rect(0, 5 * s, 9 * s, 2 * s, 0.7 * s);

        // Trois flèches visibles au-dessus du carquois.
        for (let f = 0; f < 3; f++) {
          const fx = (f - 1) * 2.7 * s;
          const hauteur = (f === 1 ? 15 : 12) * s;

          stroke(190, 166, 124, 255);
          strokeWeight(1.1 * s);
          line(fx, -5 * s, fx, -hauteur);

          noStroke();
          fill(190, 193, 188, 255);
          triangle(
            fx - 1.5 * s, -hauteur + 2 * s,
            fx + 1.5 * s, -hauteur + 2 * s,
            fx, -hauteur - 2 * s
          );

          // Empennage de la flèche.
          fill(137, 54, 43, 255);
          triangle(
            fx - 2 * s, -6 * s,
            fx, -6 * s,
            fx - 1 * s, -10 * s
          );
          triangle(
            fx, -6 * s,
            fx + 2 * s, -6 * s,
            fx + 1 * s, -10 * s
          );
        }

        pop();
      }

      // Jambes articulées : elles restent en grande partie cachées derrière
      // la courtine, mais leurs mouvements sont visibles pendant le saut.
      stroke(red(ombre), green(ombre), blue(ombre), 255);
      strokeWeight(4.2 * s);
      line(-3 * s, hancheY, -5 * s - jambeAnim, piedsY + 3 * s);
      line(3 * s, hancheY, 6 * s + jambeAnim, piedsY + 3 * s);
      noStroke();
      fill(armureClaire);
      beginShape();
      vertex(-8 * s, piedsY - 2 * s);
      vertex(-3 * s, piedsY - 3 * s);
      vertex(-1 * s, piedsY + 2 * s);
      vertex(-9 * s, piedsY + 2 * s);
      endShape(CLOSE);
      beginShape();
      vertex(2 * s, piedsY - 3 * s);
      vertex(8 * s, piedsY - 2 * s);
      vertex(10 * s, piedsY + 2 * s);
      vertex(2 * s, piedsY + 2 * s);
      endShape(CLOSE);

      // Torse en armure avec épaules, plastron et ceinture.
      fill(armure);
      beginShape();
      vertex(-5 * s, epauleY);
      vertex(-9 * s, epauleY + 4 * s);
      vertex(-7 * s, hancheY + 2 * s);
      vertex(7 * s, hancheY + 2 * s);
      vertex(9 * s, epauleY + 4 * s);
      vertex(5 * s, epauleY);
      endShape(CLOSE);
      fill(armureClaire);
      beginShape();
      vertex(-4 * s, epauleY + 2 * s);
      vertex(0, epauleY + 4 * s);
      vertex(4 * s, epauleY + 2 * s);
      vertex(5 * s, hancheY - 1 * s);
      vertex(0, hancheY + 1 * s);
      vertex(-5 * s, hancheY - 1 * s);
      endShape(CLOSE);
      fill(or);
      rect(0, hancheY, 11 * s, 2.2 * s, 0.6 * s);
      rect(0, epauleY + 7 * s, 2 * s, 8 * s, 0.6 * s);

      // Bras indépendants, animés et terminés par des gantelets.
      const bras = [
        { cote: -1, angle: angleBrasG },
        { cote: 1, angle: angleBrasD }
      ];
      for (const b of bras) {
        const sx = b.cote * 7 * s;
        const sy = epauleY + 3 * s;
        const coudeX = sx + sin(b.angle) * 7 * s;
        const coudeY = sy + cos(b.angle) * 7 * s;
        const mainX = coudeX + sin(b.angle + b.cote * 0.18) * 6 * s;
        const mainY = coudeY + cos(b.angle + b.cote * 0.18) * 6 * s;
        stroke(red(armure), green(armure), blue(armure), 255);
        strokeWeight(4.4 * s);
        line(sx, sy, coudeX, coudeY);
        line(coudeX, coudeY, mainX, mainY);
        noStroke();
        fill(armureClaire);
        circle(sx, sy, 5.5 * s);
        circle(coudeX, coudeY, 4.5 * s);
        fill(peau);
        circle(mainX, mainY, 4.2 * s);
      }

      // Une seule lance par défenseur, tenue dans la main droite.
      if (!surDonjon) {
        const sx = 7 * s;
        const sy = epauleY + 3 * s;

        const coudeX = sx + sin(angleBrasD) * 7 * s;
        const coudeY = sy + cos(angleBrasD) * 7 * s;

        const mainX = coudeX + sin(angleBrasD + 0.18) * 6 * s;
        const mainY = coudeY + cos(angleBrasD + 0.18) * 6 * s;

        push();
        translate(mainX, mainY);

        // La lance reste orientée vers le haut pendant le brandissement.
        rotate(0);

        stroke(116, 83, 48, 255);
        strokeWeight(2 * s);
        line(0, 6 * s, 0, -37 * s);

        // Pointe métallique.
        noStroke();
        fill(194, 198, 194, 255);
        triangle(
          -3 * s, -34 * s,
          3 * s, -34 * s,
          0, -43 * s
        );

        // Petite garde sous la pointe.
        fill(112, 83, 49, 255);
        rect(0, -32 * s, 6 * s, 2 * s, 0.5 * s);

        pop();
      }

      // Arc des archers : il suit la main droite et se lève pendant le saut.
      if (surDonjon) {
        const sx = 7 * s;
        const sy = epauleY + 3 * s;

        const coudeX = sx + sin(angleBrasD) * 7 * s;
        const coudeY = sy + cos(angleBrasD) * 7 * s;

        const mainX = coudeX + sin(angleBrasD + 0.18) * 6 * s;
        const mainY = coudeY + cos(angleBrasD + 0.18) * 6 * s;

        push();
        translate(mainX, mainY);

        // L'arc est vertical et monte avec la main.
        rotate(0);

        const arcHaut = -19 * s;
        const arcBas = 19 * s;
        const arcLargeur = 11 * s;

        noFill();

        // Bois de l'arc.
        stroke(112, 76, 43, 255);
        strokeWeight(2.5 * s);
        bezier(
          0, arcHaut,
          arcLargeur, arcHaut + 7 * s,
          arcLargeur, arcBas - 7 * s,
          0, arcBas
        );

        // Corde.
        stroke(218, 211, 190, 235);
        strokeWeight(0.9 * s);
        line(0, arcHaut, 0, arcBas);

        pop();
      }

      // Cou et tête, avec casque à pans, visière et petite protection nasale.
      fill(peau);
      rect(0, teteY + 6 * s, 5 * s, 7 * s, 1 * s);
      fill(armure);
      beginShape();
      vertex(-7 * s, teteY + 2 * s);
      vertex(-6 * s, teteY - 5 * s);
      vertex(-3 * s, teteY - 9 * s);
      vertex(3 * s, teteY - 9 * s);
      vertex(7 * s, teteY - 4 * s);
      vertex(7 * s, teteY + 3 * s);
      vertex(4 * s, teteY + 7 * s);
      vertex(-4 * s, teteY + 7 * s);
      endShape(CLOSE);
      fill(armureClaire);
      beginShape();
      vertex(-8 * s, teteY - 4 * s);
      vertex(-5 * s, teteY - 11 * s);
      vertex(0, teteY - 14 * s);
      vertex(6 * s, teteY - 10 * s);
      vertex(8 * s, teteY - 4 * s);
      vertex(4 * s, teteY - 6 * s);
      vertex(0, teteY - 8 * s);
      vertex(-5 * s, teteY - 5 * s);
      endShape(CLOSE);
      fill(7, 10, 17, 235);
      beginShape();
      vertex(-5 * s, teteY - 1 * s);
      vertex(5 * s, teteY - 1 * s);
      vertex(4 * s, teteY + 2 * s);
      vertex(-4 * s, teteY + 2 * s);
      endShape(CLOSE);
      fill(or);
      rect(0, teteY + 3 * s, 1.2 * s, 5 * s, 0.4 * s);
      pop();
    }
    pop();
  }

  _dessinerTourelleOmbrane(x, y, angle, aube, tirActif = false, intensiteTir = 0, orientation3D = null, cibleLaser3D = null) {
    // Rendu 3D indépendant : tourelle ET rayon laser sont de vrais volumes WEBGL.
    // Le tampon couvre la largeur de la scène pour contenir le faisceau jusqu'aux zombies,
    // tout en gardant la tourelle au centre du même repère de projection.
    const BW = Math.max(280, Math.ceil(width));
    const BH = this._bufferTourelle3DHauteur || 210;
    if (!this._bufferTourelle3D || this._bufferTourelle3DLargeur !== BW || this._bufferTourelle3DHauteur !== BH) {
      if (this._bufferTourelle3D && typeof this._bufferTourelle3D.remove === "function") {
        this._bufferTourelle3D.remove();
      }
      this._bufferTourelle3D = createGraphics(BW, BH, WEBGL);
      this._bufferTourelle3D.pixelDensity(1);
      this._bufferTourelle3DLargeur = BW;
      this._bufferTourelle3DHauteur = BH;
    }

    const g = this._bufferTourelle3D;
    // Les p5.Graphics WEBGL conservent certains états entre les frames : reset()
    // remet caméra, transformations et éclairages avant le nouveau rendu.
    g.reset();
    g.clear();
    g.push();
    // Caméra perspective à focale longue : perspective 3D visible mais sans
    // déformation excessive ni changement de taille brutal lorsque la tête pivote.
    const distanceCamera3D = 500;
    const focaleCamera3D = (BH * 0.5) / Math.tan(Math.PI / 15); // 24 degrés

    // Compatibilité p5.js 2.x : les méthodes caméra peuvent ne pas être
    // reliées directement sur un p5.Graphics WEBGL secondaire.
    // On configure donc la caméra active stockée dans le renderer.
    const rendererWEBGL = g._renderer;
    const cameraWEBGL = rendererWEBGL && rendererWEBGL._curCamera;

    if (cameraWEBGL && typeof cameraWEBGL.perspective === "function") {
      cameraWEBGL.perspective(Math.PI / 7.5, BW / BH, 1, 2000);
    } else if (rendererWEBGL && typeof rendererWEBGL.perspective === "function") {
      rendererWEBGL.perspective(Math.PI / 7.5, BW / BH, 1, 2000);
    }

    if (cameraWEBGL && typeof cameraWEBGL.camera === "function") {
      cameraWEBGL.camera(0, 0, distanceCamera3D, 0, 0, 0, 0, 1, 0);
    } else if (rendererWEBGL && typeof rendererWEBGL.camera === "function") {
      rendererWEBGL.camera(0, 0, distanceCamera3D, 0, 0, 0, 0, 1, 0);
    }
    g.noStroke();
    // Éclairage neutre et légèrement chaud : il ne bleuit pas artificiellement
    // l'acier et laisse la palette de l'ancienne tourelle 2D rester fidèle.
    g.ambientLight(72, 72, 70);
    g.directionalLight(178, 178, 171, -0.45, -0.72, -0.95);
    g.directionalLight(82, 79, 72, 0.72, 0.22, 0.68);
    g.pointLight(221, 143, 77, -92, -92, 116);
    g.pointLight(122, 119, 111, 85, -35, 72);

    const s = min(width / 1000, height / 600);
    const facteurTailleTourelle = 0.80; // réduction totale de 20 %, ancrage au sol conservé
    const yaw = constrain(orientation3D ? (orientation3D.yaw || 0) : 0, -1.30, 1.30);
    const pitch = constrain(orientation3D ? (orientation3D.pitch || 0) : 0, -0.48, 0.48);
    const lueur = tirActif ? (0.55 + 0.45 * intensiteTir) : 0;

    // Palette reprise à l'identique de l'ancienne tourelle 2D :
    // acier, acier clair, acier sombre et laiton, avec la même évolution à l'aube.
    const metalBase = lerpColor(color(44, 56, 68), color(112, 119, 119), aube); // ancien acier
    const metalClair = lerpColor(color(91, 105, 115), color(166, 164, 151), aube); // ancien acierClair
    const metalSombre = lerpColor(color(17, 24, 34), color(52, 59, 65), aube); // ancien acierSombre
    const ombreMetal = lerpColor(color(8, 13, 23), color(31, 38, 45), aube); // ancienne ombreMetal
    const laiton = lerpColor(color(123, 80, 39), color(218, 180, 103), aube); // ancien laiton

    // Matériau 3D non éclairé : les couleurs RGB correspondent exactement
    // aux couleurs de l'ancienne tourelle 2D. En WEBGL, ambientMaterial()
    // et specularMaterial() modifient la couleur selon les lumières de la scène ;
    // cela assombrissait ou éclaircissait l'acier et le laiton.
    // On neutralise donc les composantes diffuse/ambiante/spéculaire et on
    // utilise uniquement emissiveMaterial(), qui conserve la valeur RGB fournie.
    // Le relief reste véritablement 3D grâce aux volumes, aux faces, aux bevels
    // et aux matériaux distincts (acier, acier clair, acier sombre, ombre, laiton).
    const mat = (c, spec = 95, shine = 20) => {
      const r = red(c);
      const v = green(c);
      const b = blue(c);
      g.fill(0, 0, 0, 255);
      g.ambientMaterial(0, 0, 0);
      g.specularMaterial(0, 0, 0);
      g.shininess(1);
      g.emissiveMaterial(r, v, b);
    };

    // Les coordonnées 3D de ce modèle sont exprimées autour du point de contact au sol.
    // Le décalage vertical place ce point exactement sur y, puis l'image est recomposée
    // dans le canvas 2D à cet ancrage. La caméra principale applique ensuite son zoom entier.
    g.translate(0, 70, 0);

    // Ombre de contact sur le sol, aplatie dans le plan XZ.
    g.push();
    g.translate(0, 4, 0);
    g.rotateX(Math.PI / 2);
    g.noStroke();
    g.fill(0, 0, 0, 105);
    g.ellipse(0, 0, 184, 96);
    g.pop();

    // SOCLE FIXE : semelle lourde, chanfreins, plaques latérales et ancrages.
    // Chaque épaisseur est positionnée explicitement : le bas de la semelle
    // correspond exactement au repère de sol (y = 0 dans ce modèle).
    g.push();
    mat(ombreMetal, 90, 18);
    g.push();
    g.translate(0, -7, 0);
    g.box(150, 14, 88);
    g.pop();
    mat(metalBase, 125, 25);
    g.push();
    g.translate(0, -16, 0);
    g.box(140, 8, 82);
    g.pop();
    mat(metalClair, 150, 30);
    g.push();
    g.translate(0, -23, 0);
    g.box(124, 6, 74);
    g.pop();

    // Flancs d'acier du socle, fixés au sol : ils ne tournent jamais avec la tête.
    mat(metalSombre, 100, 20);
    for (const zSide of [-43, 43]) {
      g.push();
      g.translate(0, -7, zSide);
      g.box(128, 9, 3);
      g.pop();
    }

    // Boulons d'ancrage visibles sur les deux longues faces.
    for (const bx of [-55, -28, 28, 55]) {
      for (const bz of [-39, 39]) {
        g.push();
        g.translate(bx, -6, bz);
        mat(laiton, 190, 45);
        g.sphere(2.8, 10, 8);
        g.pop();
      }
    }
    g.pop(); // socle fixe : retour à l'origine locale avant la couronne et la tête

    // Couronne de rotation horizontale : cylindre vertical et couronne annulaire réelle.
    g.push();
    g.translate(0, -25, 0);
    mat(metalSombre, 170, 35);
    g.cylinder(50, 12, 36, 1);
    mat(laiton, 190, 55);
    g.push();
    g.rotateX(Math.PI / 2);
    g.torus(46, 2.2, 36, 8);
    g.pop();
    mat(metalClair, 170, 38);
    g.push();
    g.translate(0, -6, 0);
    g.cylinder(43, 4, 32, 1);
    g.pop();
    g.pop();

    // TÊTE BLINDÉE : la rotation Y est physique dans l'espace WEBGL, autour de l'axe du pivot.
    // La plateforme inférieure reste fixe ; seul cet ensemble tourne et vise la profondeur.
    g.push();
    g.translate(0, -31, 0);
    g.rotateY(yaw);

    // Berceau inférieur et coque principale, avec plusieurs volumes superposés.
    mat(metalSombre, 150, 30);
    g.box(102, 18, 78);
    mat(metalBase, 155, 34);
    g.push();
    g.translate(0, -20, 0);
    g.box(88, 38, 70);
    g.pop();

    // Plaque supérieure en pente, capot et renforts avant/arrière.
    mat(metalBase, 180, 42);
    g.push();
    g.translate(7, -42, 0);
    g.box(65, 12, 58);
    g.pop();
    mat(metalClair, 170, 38);
    g.push();
    g.translate(-34, -22, 0);
    g.box(13, 30, 72);
    g.pop();
    mat(metalSombre, 125, 26);
    g.push();
    g.translate(43, -19, 0);
    g.box(13, 28, 62);
    g.pop();

    // Plaques latérales épaisses, nervures et panneaux de maintenance.
    mat(metalBase, 160, 34);
    g.push();
    g.translate(2, -25, 36);
    g.box(54, 17, 4);
    g.translate(0, 0, -72);
    g.box(54, 17, 4);
    g.pop();
    mat(metalSombre, 120, 25);
    for (const zSide of [-39, 39]) {
      g.push();
      g.translate(5, -12, zSide);
      for (let i = 0; i < 4; i++) {
        g.push();
        g.translate(-15 + i * 10, 0, 0);
        g.box(4, 8, 2);
        g.pop();
      }
      g.pop();
    }

    // Filets cuivre sur les flancs : ils soulignent le blindage sans surcharger la silhouette.
    mat(laiton, 145, 28);
    for (const zSide of [-40, 40]) {
      g.push();
      g.translate(2, -17, zSide);
      g.box(30, 2.8, 1.6);
      g.pop();
    }

    // Vis de blindage et rivets sur les joues latérales.
    for (const zSide of [-39, 39]) {
      for (const bx of [-25, 0, 25]) {
        g.push();
        g.translate(bx, -24, zSide);
        mat(laiton, 200, 55);
        g.sphere(2.25, 10, 8);
        g.pop();
      }
    }

    // Optique de visée et capot supérieur, intégrés à la tête mobile.
    mat(metalSombre, 150, 32);
    g.push();
    g.translate(22, -52, 4);
    g.box(17, 9, 15);
    mat(laiton, 190, 50);
    g.translate(0, -5, 0);
    g.sphere(4.4, 12, 10);
    g.pop();

    // CANON : véritable fût cylindrique en plusieurs sections, tournant avec la tête.
    // Son élévation est une rotation autour de son pivot, pas une déformation 2D.
    const pivotCanonX = -36;
    const pivotCanonY = -20;
    const longueurCanonProj = 94.5;
    g.push();
    g.translate(pivotCanonX, pivotCanonY, 0);
    g.rotateZ(pitch);

    // Berceau et vérins de recul derrière le fût.
    mat(metalSombre, 145, 30);
    g.push();
    g.translate(-8, 9, 0);
    g.box(42, 12, 27);
    g.pop();
    mat(laiton, 185, 48);
    g.push();
    g.translate(-17, 13, 0);
    g.box(26, 3, 11);
    g.pop();

    // Cylindre principal (axe X), gaine renforcée et collerettes.
    mat(metalSombre, 190, 48);
    g.push();
    g.translate(-42, 0, 0);
    g.rotateZ(Math.PI / 2);
    g.cylinder(9.2, 84, 20, 1);
    g.pop();
    mat(metalClair, 210, 58);
    g.push();
    g.translate(-40, -1, 0);
    g.rotateZ(Math.PI / 2);
    g.cylinder(6.6, 74, 20, 1);
    g.pop();
    mat(metalBase, 185, 48);
    for (const xx of [-12, -66]) {
      g.push();
      g.translate(xx, 0, 0);
      g.rotateZ(Math.PI / 2);
      g.cylinder(11.2, 5, 20, 1);
      g.pop();
    }

    // Frein de bouche massif, avec anneau clair et ouverture sombre.
    mat(metalSombre, 220, 65);
    g.push();
    g.translate(-87, 0, 0);
    g.rotateZ(Math.PI / 2);
    g.cylinder(13, 13, 24, 1);
    g.pop();
    mat(laiton, 190, 52);
    g.push();
    g.translate(-84, 0, 0);
    g.rotateZ(Math.PI / 2);
    g.cylinder(13.8, 2.5, 24, 1);
    g.pop();
    mat(metalSombre, 90, 18);
    g.push();
    g.translate(-93.5, 0, 0);
    g.rotateZ(Math.PI / 2);
    g.cylinder(8.4, 1.8, 20, 1);
    g.pop();

    // Lueur contenue à l'intérieur de la bouche au moment du tir.
    if (tirActif) {
      g.push();
      g.translate(-94.5, 0, 0);
      g.rotateZ(Math.PI / 2);
      g.noStroke();
      g.ambientMaterial(255, 132 + 70 * lueur, 65 + 40 * lueur);
      g.emissiveMaterial(255, 105, 45);
      g.cylinder(4.4 + 1.2 * lueur, 1.2, 16, 1);
      g.pop();
    }
    g.pop(); // canon

    // Axe de pivot latéral, rondelles et capuchons mécaniques.
    for (const zSide of [-40, 40]) {
      g.push();
      g.translate(-36, -20, zSide);
      g.rotateX(Math.PI / 2); // axe des capuchons latéraux orienté vers Z
      mat(metalSombre, 180, 40);
      g.cylinder(13, 5, 20, 1);
      mat(laiton, 205, 58);
      g.translate(0, 0, zSide > 0 ? 3 : -3);
      g.cylinder(7, 2, 16, 1);
      g.pop();
    }

    // Feux de position très discrets : ils sont solidaires de la tête, sans halo sur le château.
    mat(laiton, 190, 50);
    g.push();
    g.translate(30, -42, 34);
    g.sphere(3.2, 12, 10);
    g.pop();

    g.pop(); // tête blindée

    // RAYON LASER 3D : il est construit dans CE MÊME tampon WEBGL que la tourelle.
    // Ses extrémités sont exprimées dans le repère local 3D partagé ; yaw et pitch
    // sont donc déjà intégrés dans la position réelle de la bouche du canon.
    const cosYaw = Math.cos(yaw);
    const sinYaw = Math.sin(yaw);
    const cosPitch = Math.cos(pitch);
    const sinPitch = Math.sin(pitch);
    const longueurHorizontaleBouche = 36 + longueurCanonProj * cosPitch;
    const boucheLaser3D = {
      x: -cosYaw * longueurHorizontaleBouche,
      y: 70 - 51 - longueurCanonProj * sinPitch,
      z: sinYaw * longueurHorizontaleBouche
    };

    if (tirActif && cibleLaser3D && Number.isFinite(cibleLaser3D.x) &&
      Number.isFinite(cibleLaser3D.y) && Number.isFinite(cibleLaser3D.z)) {
      // Annule le translate vertical du modèle : le rayon utilise les coordonnées
      // absolues du même repère que les valeurs transmises par la scène.
      g.push();
      g.translate(0, -70, 0);
      const dessinerTubeLaser3D = (debut, fin, rayonDebut, rayonFin, couleur, alpha) => {
        const dx = fin.x - debut.x;
        const dy = fin.y - debut.y;
        const dz = fin.z - debut.z;
        const longueur = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (!Number.isFinite(longueur) || longueur < 0.001) return;

        const ax = dx / longueur;
        const ay = dy / longueur;
        const az = dz / longueur;
        // Base orthonormée autour de l'axe du faisceau pour construire un tube fermé.
        let rx = 0, ry = 1, rz = 0;
        if (Math.abs(ay) > 0.90) { rx = 0; ry = 0; rz = 1; }
        let ux = ay * rz - az * ry;
        let uy = az * rx - ax * rz;
        let uz = ax * ry - ay * rx;
        const normeU = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1;
        ux /= normeU; uy /= normeU; uz /= normeU;
        const vx = ay * uz - az * uy;
        const vy = az * ux - ax * uz;
        const vz = ax * uy - ay * ux;

        const faces = 10;
        g.noStroke();
        g.fill(red(couleur), green(couleur), blue(couleur), alpha);
        g.emissiveMaterial(red(couleur), green(couleur), blue(couleur));
        g.beginShape(TRIANGLE_STRIP);
        for (let i = 0; i <= faces; i++) {
          const a = (i / faces) * TWO_PI;
          const ca = Math.cos(a);
          const sa = Math.sin(a);
          const ox = ux * ca + vx * sa;
          const oy = uy * ca + vy * sa;
          const oz = uz * ca + vz * sa;
          const t = i / faces;
          const rayon = lerp(rayonDebut, rayonFin, t);
          g.vertex(debut.x + ox * rayon, debut.y + oy * rayon, debut.z + oz * rayon);
          g.vertex(fin.x + ox * rayon, fin.y + oy * rayon, fin.z + oz * rayon);
        }
        g.endShape();
      };

      const pulsationLaser = 0.88 + 0.12 * Math.sin(this.temps * 48);
      // Halo volumétrique discret, puis cœur blanc-chaud très fin.
      dessinerTubeLaser3D(boucheLaser3D, cibleLaser3D,
        4.2 * pulsationLaser, 2.0 * pulsationLaser,
        color(255, 132, 61), 72 + 28 * intensiteTir);
      dessinerTubeLaser3D(boucheLaser3D, cibleLaser3D,
        1.55 * pulsationLaser, 0.72 * pulsationLaser,
        color(255, 226, 180), 225);
      g.pop();
    }

    g.pop(); // tampon WEBGL

    // Recomposition dans le canvas 2D. Le point de contact de la semelle est
    // reprojeté avec la même focale que le modèle WEBGL. La caméra principale
    // (zoom/dézoom) agit ensuite sur l'image comme sur le château et le sol.
    const facteurSol = focaleCamera3D / distanceCamera3D;
    const ancrageSolY = BH * 0.5 + 70 * facteurSol;
    push();
    imageMode(CORNER);
    image(
      g,
      x - BW * 0.5 * s * facteurTailleTourelle,
      y - ancrageSolY * s * facteurTailleTourelle,
      BW * s * facteurTailleTourelle,
      BH * s * facteurTailleTourelle
    );
    pop();

    // Projection perspective de la bouche, calculée depuis le même pivot 3D.
    // Le laser démarre donc au point projeté de la bouche réelle, même pendant le lacet.
    const longueurHorizontale = longueurHorizontaleBouche;
    const profondeurBouche = Math.sin(yaw) * longueurHorizontale;
    const perspectiveBouche = focaleCamera3D / (distanceCamera3D - profondeurBouche);
    const xBouche3D = -cosYaw * longueurHorizontale;
    const yBouche3D = 70 - 51 - longueurCanonProj * sinPitch;
    return {
      // Coordonnées projetées pour le canvas 2D, plus coordonnées spatiales
      // réelles dans le repère WEBGL pour construire le rayon laser en 3D.
      x: x + xBouche3D * perspectiveBouche * s * facteurTailleTourelle,
      y: y - ancrageSolY * s * facteurTailleTourelle +
        BH * 0.5 * s * facteurTailleTourelle +
        yBouche3D * perspectiveBouche * s * facteurTailleTourelle,
      x3D: xBouche3D,
      y3D: yBouche3D,
      z3D: profondeurBouche
    };
  }

  _dessinerForetOmbrane(aube) {
    const W = width;
    const H = height;
    const couleurArbres = lerpColor(color(5, 8, 17), color(22, 39, 30), aube);
    // Les ronds sombres représentent les zones de racines au sol.
    // On garde leur hauteur, mais on remonte légèrement les arbres pour
    // que les pieds des troncs restent à l'intérieur de ces zones.
    const baseY = H * 0.765;
    const baseYArbres = baseY - 16 * min(W / 1000, H / 600);
    // Les arbres débordent à gauche et à droite : les pans extrêmes restent
    // habités pendant tout le travelling au lieu de laisser voir le terrain.
    const positions = [-0.62, -0.53, -0.44, -0.35, -0.28, -0.21, -0.14, -0.075, -0.015, 0.035, 0.085, 0.14, 0.195, 0.25, 0.88, 0.95, 1.02, 1.09, 1.16, 1.23];
    const hauteurs = [0.32, 0.38, 0.30, 0.36, 0.29, 0.34, 0.31, 0.38, 0.28, 0.33, 0.30, 0.39, 0.31, 0.25, 0.28, 0.36, 0.31, 0.40, 0.32, 0.27];

    push();
    rectMode(CORNER);
    fill(couleurArbres);
    for (let i = 0; i < positions.length; i++) {
      const ax = positions[i] * W;
      const ah = hauteurs[i] * H;
      const sway = sin(this.temps * 1.15 + i * 1.8) * 3;
      rect(ax - 6, baseYArbres - ah, 12, ah + 35);
      triangle(ax - 37, baseYArbres - ah + 50, ax + sway, baseYArbres - ah - 22, ax + 37, baseYArbres - ah + 50);
      triangle(ax - 29, baseYArbres - ah + 18, ax + sway, baseYArbres - ah - 48, ax + 29, baseYArbres - ah + 18);
      triangle(ax - 21, baseYArbres - ah - 8, ax + sway, baseYArbres - ah - 66, ax + 21, baseYArbres - ah - 8);
    }
    ellipse(W * 0.02, baseY + 10, W * 0.24, 55);
    ellipse(W * 0.17, baseY + 8, W * 0.22, 48);
    ellipse(W * 0.94, baseY + 10, W * 0.24, 55);
    ellipse(W * 1.13, baseY + 8, W * 0.23, 50);
    pop();
  }

  _dessinerZombieOmbrane(z, aube, opacite = 255, reduction = 0) {
    const echelleBase = min(width / 1000, height / 600);
    const s = z.echelle * echelleBase * (1 - 0.16 * reduction);
    const marche = sin(this.temps * 4.2 + z.phaseMarche);
    const balancementBras = sin(this.temps * 2.1 + z.phaseMarche) * 1.4;

    push();
    translate(z.x, z.y);
    scale(s);
    rectMode(CENTER);
    noStroke();
    fill(4, 7, 10, opacite); // silhouette entièrement sombre : aucun visage ni vêtement visible

    // Ombre de contact au sol, comprimée par la perspective.
    ellipse(-1, 2, 27, 6);

    // Jambes cubiques, séparées et animées comme celles d'un personnage voxel.
    push();
    translate(-4.2, -18);
    rotate(-0.16 * marche);
    rect(0, 8, 7.2, 18);
    rect(1.2, 17, 9.5, 5);
    pop();

    push();
    translate(4.2, -18);
    rotate(0.16 * marche);
    rect(0, 8, 7.2, 18);
    rect(1.2, 17, 9.5, 5);
    pop();

    // Torse droit et carré, avec épaules anguleuses.
    rect(0, -31, 17, 23);
    rect(0, -41, 21, 7);

    // Bras tendus vers l'avant : posture immédiatement reconnaissable du zombie Minecraft.
    push();
    translate(7, -41);
    rotate(-0.035 + balancementBras * 0.012);
    rect(7, 0, 16, 6.5);
    rect(16, 0, 6, 7);
    pop();

    push();
    translate(6, -34);
    rotate(0.025 - balancementBras * 0.012);
    rect(7, 0, 15, 6);
    rect(15, 0, 6, 6.5);
    pop();

    // Cou et tête carrée, avec quelques marches pixelisées dans la silhouette.
    rect(2, -45, 7, 7);
    rect(2, -56, 18, 18);
    rect(-4, -62, 7, 4);
    rect(6, -64, 8, 3);
    rect(11, -59, 4, 5);

    // Petite irrégularité cubique au bas du torse : tunique déchirée, mais toujours en ombre.
    rect(-6, -20, 5, 5);
    rect(5, -19, 4, 4);

    pop();
  }

  _dessinerDissolutionZombie(z) {
    const age = Math.max(0, this.temps - z.tempsMort);
    const p = constrain(age / z.dureeDesintegration, 0, 1);
    const disparition = this._easeInOutCubic(p);
    const alphaCorps = 255 * (1 - disparition);

    // Le corps s'efface doucement, sans flash ni explosion.
    if (alphaCorps > 2) this._dessinerZombieOmbrane(z, 0, alphaCorps, p * 0.72);

    push();
    translate(z.x, z.y);
    const s = z.echelle * min(width / 1000, height / 600);

    // Quelques volutes fines de poussière froide, proches du corps.
    noStroke();
    const fumeeAlpha = 34 * (1 - p);
    for (let i = 0; i < 4; i++) {
      const phase = z.phaseMarche + i * 1.9;
      const driftX = sin(age * 2.4 + phase) * (3 + age * 2.0);
      const driftY = -age * (8 + i * 1.7) - i * 5;
      fill(34 + i * 3, 40 + i * 3, 43 + i * 3, fumeeAlpha);
      ellipse(driftX, -27 + driftY, (11 + i * 2) * (1 + p * 0.22) * s,
        (6 + i) * (1 + p * 0.18) * s);
    }

    // Fragments discrets de tissu, de poussière et de matière sombre.
    for (const part of z.particules) {
      const px = part.dx + part.vx * age + sin(age * 3.1 + part.rotation) * 1.7;
      const py = part.dy + part.vy * age + 5.8 * age * age;
      const alpha = 205 * (1 - p) * constrain(1 - age / (z.dureeDesintegration * 1.05), 0, 1);
      if (alpha <= 1) continue;
      push();
      translate(px * s, py * s);
      rotate(part.rotation + part.rotationVitesse * age);
      if (part.teinte === 0) fill(13, 18, 21, alpha);
      else fill(43, 50, 51, alpha * 0.72);
      rect(0, 0, part.taille * s, (part.taille * 0.72) * s, 0.7 * s);
      pop();
    }
    pop();
  }

  _dessinerTourelleEtZombiesOmbrane(aube, dtFrames) {
    const W = width;
    const H = height;
    const echelle = min(W / 1000, H / 600);
    const baseTourelleX = W * 0.325;
    const baseTourelleY = H * 0.795;
    const facteurTailleTourelle = 0.80; // même échelle que le rendu WEBGL
    const pivotX = baseTourelleX;
    const pivotY = baseTourelleY - 47 * echelle * facteurTailleTourelle;
    const dernierImpact = 8.3;

    // La séquence reprend exactement le rythme des yeux : un tir toutes les 0,7 s,
    // faisceau actif pendant 0,62 s, puis impact et désintégration pendant 0,72 s.
    const vivants = this.zombies
      .filter(z => z.etat === "marche" || z.etat === "cible")
      .sort((a, b) => a.debutTir - b.debutTir);
    const cible = vivants.find(z => z.etat === "cible") || vivants[0] || this.zombies[this.zombies.length - 1];

    // Le sens gauche/droite reste indépendant du lacet 3D.
    let angleCanon = PI;
    let orientation3D = { yaw: 0, pitch: 0 };
    let flash = 0;
    let progressionTir = 0;
    let tirActif = false;
    let cibleX = baseTourelleX - 100 * echelle;
    let cibleY = baseTourelleY - 55 * echelle;

    if (cible) {
      const cibleEchelle = cible.echelle * echelle;
      cibleX = cible.x + 2.5 * cibleEchelle;
      cibleY = cible.y - 56 * cibleEchelle;

      const deltaX = cibleX - pivotX;
      const profondeurMonde = Number.isFinite(cible.profondeur)
        ? cible.profondeur
        : (cible.y - baseTourelleY) / 0.32;
      const distanceHorizontale3D = Math.hypot(deltaX, profondeurMonde);
      // La hauteur du crâne est calculée séparément de la profondeur du sol.
      const hauteurRelative = (56 * cible.echelle - 47 * facteurTailleTourelle) * echelle;

      angleCanon = deltaX < 0 ? PI : 0;
      orientation3D = {
        yaw: atan2(profondeurMonde, Math.max(1, Math.abs(deltaX))),
        pitch: atan2(hauteurRelative, Math.max(1, distanceHorizontale3D))
      };
      tirActif = cible.etat === "cible";

      if (tirActif) {
        progressionTir = constrain(
          (this.temps - cible.debutTir) / max(0.001, cible.finTir - cible.debutTir),
          0, 1
        );
        flash = 0.68 + 0.32 * sin(this.temps * 52);
      }

      // Après le dernier tir, la tête revient en douceur vers l'axe de repos.
      const repos = this._easeInOutCubic(constrain((this.temps - (dernierImpact + 0.35)) / 1.6, 0, 1));
      if (repos > 0) {
        orientation3D.yaw = lerp(orientation3D.yaw, 0, repos);
        orientation3D.pitch = lerp(orientation3D.pitch, 0, repos);
      }
    }

    // Les zombies sont dessinés par profondeur : leur dispersion irrégulière reste lisible,
    // les plus éloignés passent derrière la tourelle et les plus proches devant.
    const visibles = this.zombies
      .filter(z => z.etat !== "disparu")
      .sort((a, b) => a.y - b.y);

    const dessinerZombie = (z) => {
      if (z.etat === "marche" || z.etat === "cible") {
        this._dessinerZombieOmbrane(z, aube, 255, 0);
      } else if (z.etat === "desintegration") {
        this._dessinerDissolutionZombie(z);
      }
    };

    for (const z of visibles) {
      if (z.y < baseTourelleY - 4 * echelle) dessinerZombie(z);
    }

    // Convertit la tête du zombie dans le même repère 3D WEBGL que la tourelle.
    // Le rayon est ensuite un tube 3D rendu dans le tampon de la tourelle, et non une ligne 2D.
    let cibleLaser3D = null;
    let projectionCibleLaser = null;
    if (cible && tirActif) {
      const distanceCamera3D = 500;
      const hauteurTampon3D = this._bufferTourelle3DHauteur || 210;
      const focaleCamera3D = (hauteurTampon3D * 0.5) / Math.tan(Math.PI / 15);
      const facteurEcran3D = echelle * facteurTailleTourelle;
      const perspectiveSol = focaleCamera3D / distanceCamera3D;
      const profondeurCible = Number.isFinite(cible.profondeur) ? cible.profondeur : 0;
      const perspectiveCible = focaleCamera3D /
        Math.max(1, distanceCamera3D - profondeurCible);

      cibleLaser3D = {
        x: (cibleX - baseTourelleX) / (facteurEcran3D * perspectiveCible),
        y: 70 * perspectiveSol / perspectiveCible +
          (cibleY - baseTourelleY) / (facteurEcran3D * perspectiveCible),
        z: profondeurCible
      };
      projectionCibleLaser = { distanceCamera3D, focaleCamera3D, facteurEcran3D, perspectiveSol };
    }

    const sortieCanon = this._dessinerTourelleOmbrane(
      baseTourelleX, baseTourelleY, angleCanon, aube, tirActif, flash, orientation3D, cibleLaser3D
    );

    // Seuls les effets d'impact restent dessinés en 2D ; le faisceau lui-même
    // est déjà un tube 3D dans le même tampon WEBGL que le canon.
    if (cible && tirActif && sortieCanon && cibleLaser3D && projectionCibleLaser) {
      const { distanceCamera3D, focaleCamera3D, facteurEcran3D, perspectiveSol } = projectionCibleLaser;
      const projeterPointLaser3D = (point) => {
        const perspective = focaleCamera3D /
          Math.max(1, distanceCamera3D - point.z);
        return {
          x: baseTourelleX + point.x * perspective * facteurEcran3D,
          y: baseTourelleY +
            (point.y * perspective - 70 * perspectiveSol) * facteurEcran3D
        };
      };

      const bouche3D = { x: sortieCanon.x3D, y: sortieCanon.y3D, z: sortieCanon.z3D };
      const positionImpact3D = {
        x: lerp(bouche3D.x, cibleLaser3D.x, progressionTir),
        y: lerp(bouche3D.y, cibleLaser3D.y, progressionTir),
        z: lerp(bouche3D.z, cibleLaser3D.z, progressionTir)
      };
      const positionImpact = projeterPointLaser3D(positionImpact3D);
      const positionCibleProjetee = projeterPointLaser3D(cibleLaser3D);
      noStroke();
      fill(255, 218, 154, 210 * flash);
      circle(positionImpact.x, positionImpact.y, 5.5 + flash * 2.3);
      fill(255, 179, 105, 55 * flash);
      circle(positionCibleProjetee.x, positionCibleProjetee.y, 8 + flash * 2.5);
    }

    for (const z of visibles) {
      if (z.y >= baseTourelleY - 4 * echelle) dessinerZombie(z);
    }
  }


  _dessinerColombes(aube, dtFrames) {
    const alphaColombe = constrain(aube * 255, 0, 240);
    if (alphaColombe < 1) return;

    const echelleBase = min(width / 1000, height / 600);

    // Génération continue avec un espacement très important.
    // Une nouvelle colombe arrive environ toutes les 100 à 140 frames.

    this.timerProchaineColombe -= dtFrames;
    if (this.timerProchaineColombe <= 0) {
      this.colombes.push({
        x: -260,
        y: random(125, 190),
        vitesse: random(1.4, 1.95),
        phaseAile: random(TWO_PI),
        echelle: random(0.85, 1.2)
      });
      this.timerProchaineColombe = random(100, 140);
    }

    // Perspective fixe : compression horizontale pour simuler
    // une orientation 3D autour de l'axe Y, sans pivotement progressif.
    const perspectiveY = 0.68;

    push();

    // Parcours inversé pour pouvoir retirer chaque colombe sortie du champ.
    for (let i = this.colombes.length - 1; i >= 0; i--) {
      const c = this.colombes[i];
      c.x += c.vitesse * dtFrames;
      if (c.x > width + 260) {
        this.colombes.splice(i, 1);
        continue;
      }

      const s = c.echelle * echelleBase;
      const battement = sin(this.temps * 60 * 0.14 + c.phaseAile) * 7 * s;
      const cy = c.y * (height / 600) +
        sin(this.temps * 60 * 0.03 + c.phaseAile) * 6 * echelleBase;

      push();
      translate(c.x, cy);
      scale(s * perspectiveY, s);

      // Ailes derrière le corps.
      stroke(255, 250, 240, alphaColombe);
      strokeWeight(2.2 * echelleBase / max(s, 0.001));
      noFill();

      // Aile gauche.
      bezier(
        -10, -battement / max(s, 0.001),
        -6, -battement / max(s, 0.001) * 0.67 - 1.33,
        -2.67, -2.67,
        0, 0
      );

      // Aile droite.
      bezier(
        0, 0,
        2.67, -2.67,
        6, -battement / max(s, 0.001) * 0.67 - 1.33,
        10, -battement / max(s, 0.001)
      );

      // Corps et tête.
      noStroke();
      fill(255, 250, 241, alphaColombe);
      ellipse(0, 0, 13, 5.4);
      ellipse(6.5, -2.0, 5.2, 5.0);

      // Bec placé sur la tête, entre les deux ailes.
      fill(12, 13, 18, alphaColombe);
      triangle(
        8.5, -2.8,
        12.2, -2.0,
        8.7, -1.2
      );

      pop();
    }

    pop();
  }

  _mettreAJourFeuxArtifice(intervalleFrames, dtFrames) {
    this.timerFeuArtifice += dtFrames;

    // Les lancements sont espacés et légèrement irréguliers pour garder de l'ampleur
    // sans transformer le ciel en pluie permanente d'effets.
    if (this.timerFeuArtifice >= intervalleFrames) {
      this.timerFeuArtifice = 0;
      const palettes = [
        [255, 213, 105], // or royal
        [255, 116, 102], // corail
        [112, 205, 255], // bleu clair
        [160, 238, 174], // vert doux
        [224, 158, 255], // lavande
        [255, 237, 190]  // ivoire
      ];
      const xDepart = random(width * 0.13, width * 0.87);
      const type = floor(random(0, 4)); // 0 chrysanthème, 1 saule, 2 anneau, 3 pivoine
      this.feuxArtifice.push({
        x: xDepart,
        y: height * random(0.72, 0.82),
        vx: random(-0.48, 0.48),
        vy: random(-7.9, -6.4),
        yCible: random(height * 0.19, height * 0.37),
        couleur: random(palettes),
        type,
        trainee: [],
        scintille: random(0, TWO_PI)
      });
    }

    // Fusées : traînée lumineuse en plusieurs points, mouvement légèrement courbe.
    for (let i = this.feuxArtifice.length - 1; i >= 0; i--) {
      const f = this.feuxArtifice[i];
      f.trainee.push({ x: f.x, y: f.y });
      if (f.trainee.length > 12) f.trainee.shift();

      f.x += f.vx * dtFrames;
      f.y += f.vy * dtFrames;
      f.vx += sin(this.temps * 2.1 + f.scintille) * 0.006 * dtFrames;
      f.vy += 0.075 * dtFrames;

      if (f.y <= f.yCible || f.vy >= -1.0) {
        const nbEtincelles = f.type === 2 ? 58 : (f.type === 1 ? 66 : 74);
        const rotation = random(0, TWO_PI);

        for (let k = 0; k < nbEtincelles; k++) {
          const angle = rotation + TWO_PI * k / nbEtincelles + random(-0.035, 0.035);
          let vitesse = random(2.0, 5.2);
          if (f.type === 1) vitesse = random(1.7, 3.5); // Saule : chute plus lente
          if (f.type === 2) vitesse = random(3.1, 3.45); // Anneau : rayon presque constant
          if (f.type === 3 && k % 5 === 0) vitesse *= 1.22;

          this.etincellesFeux.push({
            x: f.x,
            y: f.y,
            vx: cos(angle) * vitesse,
            vy: sin(angle) * vitesse,
            alpha: 255,
            decay: f.type === 1 ? random(1.7, 2.8) : random(2.7, 4.1),
            taille: random(1.6, 3.1),
            couleur: f.couleur,
            gravite: f.type === 1 ? 0.052 : 0.082,
            friction: f.type === 1 ? 0.986 : 0.978,
            scintille: random(0, TWO_PI),
            croix: random() > 0.83,
            trainee: []
          });
        }

        // Quelques éclats ivoire au cœur de l'explosion donnent un flash net,
        // sans ajouter une deuxième explosion ni saturer l'écran.
        for (let k = 0; k < 10; k++) {
          const angle = random(TWO_PI);
          const vitesse = random(0.7, 2.1);
          this.etincellesFeux.push({
            x: f.x, y: f.y,
            vx: cos(angle) * vitesse,
            vy: sin(angle) * vitesse,
            alpha: 225,
            decay: random(5.2, 7.0),
            taille: random(1.2, 2.0),
            couleur: [255, 247, 220],
            gravite: 0.06,
            friction: 0.96,
            scintille: random(0, TWO_PI),
            croix: true,
            trainee: []
          });
        }
        this.feuxArtifice.splice(i, 1);
      }
    }

    // Étincelles : inertie, gravité et scintillement indépendant.
    for (let i = this.etincellesFeux.length - 1; i >= 0; i--) {
      const e = this.etincellesFeux[i];
      e.trainee.push({ x: e.x, y: e.y });
      if (e.trainee.length > 4) e.trainee.shift();

      e.x += e.vx * dtFrames;
      e.y += e.vy * dtFrames;
      const friction = pow(e.friction || 0.978, dtFrames);
      e.vx *= friction;
      e.vy = e.vy * friction + (e.gravite || 0.08) * dtFrames;
      e.alpha -= e.decay * dtFrames;

      if (e.alpha <= 0) this.etincellesFeux.splice(i, 1);
    }
  }

  _dessinerFeuxArtifice() {
    push();
    noFill();

    // Traînées des fusées : halo doux, noyau lumineux et petites étincelles arrière.
    for (const f of this.feuxArtifice) {
      for (let j = 1; j < f.trainee.length; j++) {
        const a = map(j, 0, f.trainee.length - 1, 18, 115);
        stroke(f.couleur[0], f.couleur[1], f.couleur[2], a * 0.55);
        strokeWeight(map(j, 1, f.trainee.length - 1, 1, 3.2));
        line(f.trainee[j - 1].x, f.trainee[j - 1].y, f.trainee[j].x, f.trainee[j].y);
      }
      noStroke();
      fill(f.couleur[0], f.couleur[1], f.couleur[2], 48);
      circle(f.x, f.y, 13);
      fill(255, 249, 225, 245);
      circle(f.x, f.y, 4.5);
    }

    // Courtes traînées derrière les particules : elles donnent du volume aux explosions.
    for (const e of this.etincellesFeux) {
      const scintillement = 0.72 + 0.28 * sin(this.temps * 18 + e.scintille);
      if (e.trainee && e.trainee.length > 1 && e.alpha > 35) {
        stroke(e.couleur[0], e.couleur[1], e.couleur[2], e.alpha * 0.34);
        strokeWeight(max(0.7, e.taille * 0.55));
        line(e.trainee[0].x, e.trainee[0].y, e.x, e.y);
      }
      noStroke();
      fill(e.couleur[0], e.couleur[1], e.couleur[2], e.alpha * 0.12);
      circle(e.x, e.y, e.taille * 4.2);
      fill(e.couleur[0], e.couleur[1], e.couleur[2], e.alpha * scintillement);
      circle(e.x, e.y, e.taille * (0.78 + scintillement * 0.22));

      if (e.croix && e.alpha > 70) {
        stroke(255, 246, 220, e.alpha * 0.62);
        strokeWeight(0.8);
        line(e.x - e.taille * 1.5, e.y, e.x + e.taille * 1.5, e.y);
        line(e.x, e.y - e.taille * 1.5, e.x, e.y + e.taille * 1.5);
      }
    }
    pop();
  }

  _estDansZone(mx, my, cx, cy, w, h) {
    if (typeof verifContact === "function") {
      return verifContact(mx, my, 0, 0, cx, cy, w, h);
    }
    return mx > cx - w / 2 && mx < cx + w / 2 && my > cy - h / 2 && my < cy + h / 2;
  }

  _obtenirZoneBoutonPasser(btnW = 155) {
    const marge = max(14, min(24, width * 0.035));
    const largeur = min(btnW, max(72, width - marge * 2));
    const hauteur = 32;
    const y = this.phase === "cinematique"
      ? max(20, min(24, height * 0.045))
      : height - max(23, min(26, height * 0.045));
    return { x: width - marge - largeur / 2, y, w: largeur, h: hauteur };
  }

  _dessinerBoutonPasser(libelle = "Passer  »", btnW = 155) {
    const btn = this._obtenirZoneBoutonPasser(btnW);
    const survol = this._estDansZone(mouseX, mouseY, btn.x, btn.y, btn.w, btn.h);
    cursor(survol ? HAND : ARROW);

    push();
    rectMode(CENTER);
    textAlign(CENTER, CENTER);
    textFont("sans-serif");
    fill(survol ? color(65, 50, 29, 248) : color(16, 21, 34, 232));
    if (survol) stroke(255, 230, 150, 245);
    else stroke(218, 183, 105, 195);
    strokeWeight(survol ? 2 : 1.2);
    rect(btn.x, btn.y, btn.w, btn.h, 7);
    noStroke();
    fill(survol ? color(255, 244, 194) : color(241, 229, 198));
    textSize(min(13, btn.w * 0.085));
    text(libelle, btn.x, btn.y);
    pop();
  }

  _echelleTableauHonneur() {
    return constrain(min(1, (width - 24) / 740, (height - 24) / 470), 0.38, 1);
  }

  _convertirSourisTableau(mx, my) {
    const echelle = this._echelleTableauHonneur();
    const animation = this._easeOutBack(constrain(this.animStatsProgression, 0, 1));
    const echellePop = lerp(0.92, 1, animation);
    const echelleTotale = max(0.001, echelle * echellePop);
    return {
      x: width / 2 + (mx - width / 2) / echelleTotale,
      y: height / 2 + (my - height / 2) / echelleTotale
    };
  }

  _formaterNombreCourt(valeur) {
    const n = Math.max(0, Number(valeur) || 0);
    if (n >= 1000000000) return (n / 1000000000).toFixed(1).replace('.', ',') + " Md";
    if (n >= 1000000) return (n / 1000000).toFixed(1).replace('.', ',') + " M";
    if (n >= 10000) return (n / 1000).toFixed(1).replace('.', ',') + " k";
    return Math.round(n).toLocaleString("fr-FR");
  }

  // Composition plein écran dédiée à la clôture, révélée après la dernière inscription des crédits.
  // Le tableau d'honneur et ses commandes restent au premier plan.
  _dessinerCompositionEcranFinal(ease) {
    const W = width;
    const H = height;
    const progression = this._easeOutCubic(constrain(ease, 0, 1));
    const s = constrain(min(W / 1100, H / 700), 0.52, 1.08);
    const petitCote = min(W, H);
    const pulsation = 0.5 + 0.5 * sin(this.temps * 0.62);

    push();
    rectMode(CORNER);
    noStroke();
    // Le décor de la cinématique s'efface progressivement au profit d'un fond nocturne royal.
    fill(4, 7, 18, 248 * progression);
    rect(0, 0, W, H);

    // Halo central et rayons radiaux, visibles autour du tableau sans gêner son contenu.
    push();
    translate(W / 2, H / 2);
    noFill();
    for (let r = 0; r < 5; r++) {
      stroke(224, 184, 96, (8 + r * 2.2 + pulsation * 2) * progression);
      strokeWeight((1.2 - r * 0.12) * s);
      circle(0, 0, petitCote * (0.54 + r * 0.105));
    }

    const nombreRayons = 36;
    for (let i = 0; i < nombreRayons; i++) {
      const angle = TWO_PI * i / nombreRayons + this.temps * 0.006;
      const rInterne = petitCote * (0.22 + (i % 3) * 0.018);
      const rExterne = petitCote * (0.66 + 0.035 * sin(i * 2.31 + this.temps * 0.12));
      const intensite = (8 + (i % 4) * 2.2 + pulsation * 2.5) * progression;
      stroke(226, 190, 112, intensite);
      strokeWeight((i % 3 === 0 ? 1.15 : 0.65) * s);
      line(cos(angle) * rInterne, sin(angle) * rInterne,
        cos(angle) * rExterne, sin(angle) * rExterne);
    }

    // Médaillon monumental en filigrane : anneaux, repères et petits diamants.
    const rayonMed = petitCote * 0.39;
    noFill();
    stroke(225, 190, 112, 31 * progression);
    strokeWeight(1.35 * s);
    circle(0, 0, rayonMed * 2);
    stroke(225, 190, 112, 17 * progression);
    circle(0, 0, (rayonMed - 9 * s) * 2);
    noStroke();
    fill(244, 211, 142, 52 * progression);
    for (let i = 0; i < 16; i++) {
      const a = TWO_PI * i / 16;
      const x = cos(a) * rayonMed;
      const y = sin(a) * rayonMed;
      push();
      translate(x, y);
      rotate(QUARTER_PI);
      rectMode(CENTER);
      rect(0, 0, 4.5 * s, 4.5 * s, 0.8 * s);
      pop();
    }
    pop();

    // Étoiles fixes et douces : leur scintillement dépend du temps, sans génération aléatoire par frame.
    noStroke();
    for (let i = 0; i < 42; i++) {
      const x = (i * 193.7 + 37) % W;
      const y = (i * 109.3 + 23) % H;
      const scintillement = 0.5 + 0.5 * sin(this.temps * (0.55 + (i % 5) * 0.09) + i * 1.73);
      fill(239, 218, 172, (7 + scintillement * 17) * progression);
      circle(x, y, (0.8 + scintillement * 1.5) * s);
    }

    // Cadre fin et ornements de coins, dans l'esprit d'un manuscrit royal.
    const marge = 15 * s;
    noFill();
    stroke(212, 175, 88, 85 * progression);
    strokeWeight(1.15 * s);
    rect(marge, marge, W - marge * 2, H - marge * 2, 8 * s);
    stroke(238, 207, 135, 36 * progression);
    strokeWeight(0.7 * s);
    rect(marge + 5 * s, marge + 5 * s, W - (marge + 5 * s) * 2, H - (marge + 5 * s) * 2, 6 * s);

    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        push();
        translate(sx < 0 ? marge : W - marge, sy < 0 ? marge : H - marge);
        scale(sx, sy);
        stroke(235, 202, 125, 125 * progression);
        strokeWeight(1.35 * s);
        line(0, 0, 31 * s, 0);
        line(0, 0, 0, 31 * s);
        line(5 * s, 5 * s, 20 * s, 20 * s);
        noStroke();
        fill(245, 215, 145, 105 * progression);
        beginShape();
        vertex(0, 0);
        vertex(5 * s, 8 * s);
        vertex(0, 16 * s);
        vertex(-5 * s, 8 * s);
        endShape(CLOSE);
        pop();
      }
    }

    // Inscription discrète en haut et en bas : elle encadre le tableau sans le concurrencer.
    textAlign(CENTER, CENTER);
    textFont('Georgia');
    textStyle(BOLD);
    fill(226, 198, 139, 150 * progression);
    textSize(10.5 * s);
    text('CHRONIQUES DU ROYAUME', W / 2, 31 * s);
    textStyle(NORMAL);
    fill(201, 188, 157, 125 * progression);
    textSize(9.5 * s);
    text('FIN DU CHAPITRE I   •   LE DERNIER REMPART', W / 2, H - 29 * s);

    // Petit motif couronné au-dessus du sceau central.
    push();
    translate(W / 2, 51 * s);
    noStroke();
    fill(226, 190, 108, 108 * progression);
    beginShape();
    vertex(-13 * s, 5 * s);
    vertex(-10 * s, -5 * s);
    vertex(-4 * s, 1 * s);
    vertex(0, -9 * s);
    vertex(4 * s, 1 * s);
    vertex(10 * s, -5 * s);
    vertex(13 * s, 5 * s);
    endShape(CLOSE);
    rectMode(CENTER);
    rect(0, 7 * s, 27 * s, 2 * s, 1 * s);
    pop();
    pop();
  }

  // Pop-up récapitulatif des statistiques (affiché après le défilement des crédits)
  _afficherTableauHonneur(dtFrames) {
    this.animStatsProgression = min(1, this.animStatsProgression + 0.022 * dtFrames);
    const ease = this._easeInOutCubic(this.animStatsProgression);
    const popScale = lerp(0.92, 1, this._easeOutBack(this.animStatsProgression));
    const rang = this._obtenirRang();
    const rangSansMedaille = rang.lettre === "S";
    const decalageCompactRang = rangSansMedaille ? -24 : 0;

    const echelleUI = this._echelleTableauHonneur();
    const sourisUI = this._convertirSourisTableau(mouseX, mouseY);

    // Écran final dédié : le générique s'efface derrière une composition royale plein écran.
    // Le tableau d'honneur, le sceau et les boutons restent dessinés au premier plan.
    this._dessinerCompositionEcranFinal(ease);

    push();
    translate(width / 2, height / 2);
    scale(echelleUI * popScale);
    translate(-width / 2, -height / 2);
    rectMode(CENTER);
    textAlign(CENTER, CENTER);

    const panX = width / 2;
    const panY = height / 2;
    const panW = 740;
    // Le rang S n'a plus de médaillon ni de sous-titre : le panneau est donc
    // moins haut et son contenu inférieur remonte légèrement pour éviter le vide.
    const panH = rangSansMedaille ? 440 : 470;

    noStroke();
    fill(0, 0, 0, 145 * ease);
    rect(panX + 6, panY + 8, panW, panH, 16);

    fill(14, 16, 28, 232 * ease);
    rect(panX, panY, panW, panH, 16);

    noFill();
    stroke(212, 175, 55, 230 * ease);
    strokeWeight(2.5);
    rect(panX, panY, panW, panH, 16);

    stroke(255, 230, 140, 95 * ease);
    strokeWeight(1);
    rect(panX, panY, panW - 14, panH - 14, 11);

    // Emblème royal de Lansam : il apparaît progressivement au centre du tableau final.
    // Le dessin reste volontairement en filigrane pour ne pas gêner les statistiques.
    push();
    const apparitionSceau = this._easeOutBack(constrain(this.animStatsProgression / 0.82, 0, 1));
    translate(panX, panY + 2);
    scale(0.72 + 0.28 * apparitionSceau);
    rotate(sin(this.temps * 0.42) * 0.012);
    const alphaSceau = ease * (0.72 + 0.28 * apparitionSceau);
    noFill();
    stroke(224, 188, 106, 34 * alphaSceau);
    strokeWeight(2);
    circle(0, 0, 184);
    stroke(224, 188, 106, 22 * alphaSceau);
    strokeWeight(1);
    circle(0, 0, 166);

    // Branches de laurier stylisées.
    for (let cote of [-1, 1]) {
      push();
      scale(cote, 1);
      noFill();
      stroke(224, 188, 106, 34 * alphaSceau);
      strokeWeight(1.5);
      beginShape();
      vertex(48, 62);
      vertex(62, 42);
      vertex(68, 18);
      vertex(66, -8);
      vertex(54, -34);
      endShape();
      noStroke();
      fill(224, 188, 106, 31 * alphaSceau);
      for (let j = 0; j < 5; j++) {
        const yy = 43 - j * 17;
        push();
        translate(55 + (j % 2) * 8, yy);
        rotate(-0.58);
        ellipse(0, 0, 10, 20);
        pop();
      }
      pop();
    }

    // Écu central.
    stroke(235, 202, 125, 62 * alphaSceau);
    strokeWeight(2);
    fill(18, 22, 36, 16 * alphaSceau);
    beginShape();
    vertex(0, -55);
    vertex(39, -42);
    vertex(34, 20);
    vertex(0, 53);
    vertex(-34, 20);
    vertex(-39, -42);
    endShape(CLOSE);

    // Couronne au-dessus de l'écu.
    noStroke();
    fill(235, 202, 125, 66 * alphaSceau);
    beginShape();
    vertex(-34, -62);
    vertex(-29, -91);
    vertex(-11, -75);
    vertex(0, -98);
    vertex(12, -75);
    vertex(29, -91);
    vertex(34, -62);
    endShape(CLOSE);
    fill(255, 224, 151, 72 * alphaSceau);
    rectMode(CENTER);
    rect(0, -59, 70, 7, 2);

    // Initiale royale et petite étoile.
    textAlign(CENTER, CENTER);
    textFont("Georgia");
    textStyle(BOLD);
    fill(238, 204, 128, 62 * alphaSceau);
    textSize(43);
    text("L", 0, 4);
    noStroke();
    fill(255, 224, 151, 72 * alphaSceau);
    circle(0, -39, 5);
    pop();

    fill(255, 215, 85, 220 * ease);
    noStroke();
    const coinsX = [panX - panW / 2 + 18, panX + panW / 2 - 18];
    const coinsY = [panY - panH / 2 + 18, panY + panH / 2 - 18];
    for (const cx of coinsX) {
      for (const cy of coinsY) {
        quad(cx, cy - 6, cx + 6, cy, cx, cy + 6, cx - 6, cy);
      }
    }

    textFont("Georgia");
    fill(255, 200, 65, 55 * ease);
    textSize(46);
    text("VICTOIRE !", panX, panY - 186);

    fill(255, 228, 115, 255 * ease);
    textSize(44);
    text("VICTOIRE !", panX, panY - 188);

    fill(225, 212, 180, 225 * ease);
    textSize(15);
    text("LE ROYAUME DE LANSAM EST LIBÉRÉ DES TÉNÈBRES D'OMBRANE", panX, panY - 148);

    stroke(212, 175, 55, 160 * ease);
    strokeWeight(1.2);
    line(panX - 260, panY - 128, panX + 260, panY - 128);

    noStroke();
    textAlign(CENTER, CENTER);
    textFont("Georgia");

    fill(255, 200, 65, 55 * ease);
    textSize(40);
    text("LANSAM", panX, panY - 86);

    fill(0, 0, 0, 160 * ease);
    textSize(38);
    text("LANSAM", panX + 2, panY - 85);

    fill(255, 220, 85, 255 * ease);
    textSize(38);
    text("LANSAM", panX, panY - 87);

    // Les rangs A, B et C conservent leur médaillon et leur intitulé.
    // Pour le rang S, on retire entièrement le badge et l’intitulé associé.
    if (!rangSansMedaille) {
      textFont("Georgia");
      textStyle(BOLD);
      textSize(14);
      const largeurTitreRang = textWidth(rang.titre);
      const largeurGroupe = 34 + 14 + largeurTitreRang;
      const medailleX = panX - largeurGroupe / 2 + 17;
      const medailleY = panY - 50;
      noStroke();
      fill(rang.halo[0], rang.halo[1], rang.halo[2], 55 * ease);
      circle(medailleX, medailleY, 46);
      fill(20, 22, 38, 245 * ease);
      stroke(rang.couleur[0], rang.couleur[1], rang.couleur[2], 235 * ease);
      strokeWeight(2);
      circle(medailleX, medailleY, 32);
      noStroke();
      fill(rang.couleur[0], rang.couleur[1], rang.couleur[2], 255 * ease);
      textSize(19);
      text(rang.lettre, medailleX, medailleY + 1);
      textAlign(LEFT, CENTER);
      textSize(14);
      fill(rang.couleur[0], rang.couleur[1], rang.couleur[2], 245 * ease);
      text(rang.titre, medailleX + 17 + 14, medailleY + 1);
      textStyle(NORMAL);
    }

    // Les sous-titres restent affichés pour les rangs A, B et C uniquement.
    // Le rang S n'affiche ni médaillon, ni intitulé, ni sous-titre.
    if (!rangSansMedaille && rang.sousTitre) {
      textAlign(CENTER, CENTER);
      textStyle(ITALIC);
      textSize(12.5);
      fill(205, 196, 172, 215 * ease);
      text(rang.sousTitre, panX, panY - 21);
      textStyle(NORMAL);
    }

    const totalVagues = typeof CONFIG_VAGUES !== "undefined" ? CONFIG_VAGUES.length : 8;
    const habAnim = round(this.stats.habitantsSauves * ease);
    const vaguesAnim = round(this.stats.vaguesRepoussees * ease);
    const tourellesAnim = round(this.stats.tourellesConstruites * ease);
    const piecesAnim = round(this.stats.pieces * ease);
    const mineraisAnim = round((this.stats.acier + this.stats.diamant) * ease);

    const cartes = [
      {
        label: "HABITANTS SAUVÉS",
        valeur: [habAnim + " / " + this.stats.habitantsMax],
        couleur: [110, 195, 255]
      },
      {
        label: "VAGUES REPOUSSÉES",
        valeur: [this.stats.vaguesRepoussees > totalVagues ? ("" + vaguesAnim) : (vaguesAnim + " / " + totalVagues)],
        couleur: [255, 135, 115]
      },
      {
        label: "TOURELLES ÉRIGÉES",
        valeur: ["" + tourellesAnim],
        couleur: [145, 235, 155]
      },
      {
        // Deux lignes lisibles au lieu d'une seule ligne dense avec des symboles (⛁ ◆)
        // absents de nombreuses polices, et qui débordait de la carte pour les grands nombres.
        label: "TRÉSOR & MINERAIS",
        valeur: [
          this._formaterNombreCourt(piecesAnim) + (piecesAnim > 1 ? " pièces" : " pièce"),
          this._formaterNombreCourt(mineraisAnim) + (mineraisAnim > 1 ? " minerais" : " minerai")
        ],
        tailleValeur: 15.5,
        couleur: [255, 215, 85]
      }
    ];

    const cardW = 152;
    const cardH = 88;
    const startCardX = panX - 252;
    const cardY = panY + 46 + decalageCompactRang;

    for (let i = 0; i < cartes.length; i++) {
      const cx = startCardX + i * 168;
      const c = cartes[i];
      const entreeCarte = this._easeOutCubic(constrain((this.animStatsProgression - i * 0.09) / 0.72, 0, 1));
      const alphaCarte = ease * entreeCarte;
      const decalageY = (1 - entreeCarte) * 13;

      rectMode(CENTER);
      fill(24, 28, 46, 225 * alphaCarte);
      stroke(212, 175, 55, 110 * alphaCarte);
      strokeWeight(1.2);
      rect(cx, cardY + decalageY, cardW, cardH, 8);

      noStroke();
      textAlign(CENTER, CENTER);
      textFont("sans-serif");
      fill(185, 192, 215, 215 * alphaCarte);
      textSize(10.5);
      text(c.label, cx, cardY - 27 + decalageY);

      textFont("Georgia");
      fill(c.couleur[0], c.couleur[1], c.couleur[2], 255 * alphaCarte);
      const taille = c.tailleValeur || 20;
      textSize(taille);
      if (c.valeur.length === 1) {
        text(c.valeur[0], cx, cardY + 7 + decalageY);
      } else {
        text(c.valeur[0], cx, cardY + decalageY);
        text(c.valeur[1], cx, cardY + 22 + decalageY);
      }
    }

    textAlign(CENTER, CENTER);
    textFont("Georgia");
    fill(190, 180, 155, 190 * ease);
    textSize(13);
    text("Une création de Azorio  •  Batniplayer  •  Livolant", panX, panY + 118 + decalageCompactRang);

    const btnRevoirX = panX - 215;
    const btnCreditsX = panX;
    const btnRejouerX = panX + 215;
    const btnY = panY + 174 + decalageCompactRang;
    const btnSideW = 195;
    const btnMidW = 175;
    const btnH = 48;

    const actifBoutons = this.animStatsProgression > 0.6 && !this.skipEnCours;
    const survolRevoir = actifBoutons && this._estDansZone(sourisUI.x, sourisUI.y, btnRevoirX, btnY, btnSideW, btnH);
    const survolCredits = actifBoutons && this._estDansZone(sourisUI.x, sourisUI.y, btnCreditsX, btnY, btnMidW, btnH);
    const survolRejouer = actifBoutons && this._estDansZone(sourisUI.x, sourisUI.y, btnRejouerX, btnY, btnSideW, btnH);

    cursor((survolRevoir || survolCredits || survolRejouer) ? HAND : ARROW);

    // Les boutons suivent désormais l'opacité du panneau : avant, ils apparaissaient seuls,
    // en pleine opacité, sur le décor pendant la première moitié de seconde.
    const dessinerBouton = (bx, by, w, h, libelle, survol, st) => {
      rectMode(CENTER);
      if (survol) {
        noStroke();
        fill(st.halo[0], st.halo[1], st.halo[2], st.halo[3] * ease);
        rect(bx, by, w + st.margeHalo, h + st.margeHalo, 10);
      }
      const f = survol ? st.fondSurvol : st.fond;
      const bd = survol ? st.bordSurvol : st.bord;
      fill(f[0], f[1], f[2], f[3] * ease);
      stroke(bd[0], bd[1], bd[2], (bd[3] === undefined ? 255 : bd[3]) * ease);
      strokeWeight(survol ? st.epaisseurSurvol : st.epaisseur);
      rect(bx, by, w, h, 8);
      noStroke();
      textFont("Georgia");
      textSize(st.taille);
      const t = survol ? st.texteSurvol : st.texte;
      fill(t[0], t[1], t[2], 255 * ease);
      text(libelle, bx, by);
    };

    dessinerBouton(btnRevoirX, btnY, btnSideW, btnH, "Revoir l'histoire", survolRevoir, {
      halo: [130, 195, 255, 40], margeHalo: 12,
      fond: [26, 34, 54, 235], fondSurvol: [42, 56, 84, 245],
      bord: [115, 165, 215, 190], bordSurvol: [155, 215, 255, 255],
      epaisseur: 1.6, epaisseurSurvol: 2.5, taille: 16,
      texte: [185, 215, 245], texteSurvol: [225, 245, 255]
    });
    dessinerBouton(btnCreditsX, btnY, btnMidW, btnH, "Crédits", survolCredits, {
      halo: [212, 175, 55, 40], margeHalo: 12,
      fond: [32, 30, 48, 235], fondSurvol: [52, 46, 72, 245],
      bord: [185, 155, 75, 190], bordSurvol: [245, 215, 115, 255],
      epaisseur: 1.6, epaisseurSurvol: 2.5, taille: 16,
      texte: [225, 200, 125], texteSurvol: [255, 238, 165]
    });
    dessinerBouton(btnRejouerX, btnY, btnSideW, btnH, "Nouvelle Partie", survolRejouer, {
      halo: [255, 210, 75, 55], margeHalo: 14,
      fond: [54, 36, 22, 240], fondSurvol: [88, 56, 26, 250],
      bord: [212, 175, 55, 255], bordSurvol: [255, 235, 130, 255],
      epaisseur: 2, epaisseurSurvol: 3, taille: 17,
      texte: [255, 222, 115], texteSurvol: [255, 245, 185]
    });

    textAlign(CENTER, CENTER);
    textFont("sans-serif");
    textSize(10);
    fill(170, 176, 200, 140 * ease);
    text("ENTRÉE : NOUVELLE PARTIE", panX, panY + 214 + decalageCompactRang);

    pop();
  }

  // Les crédits défilent de manière 100 % autonome : on ignore la molette
  gererMolette(event) {
    return this.actif && this.phase === "credits";
  }

  // Gestion des clics souris
  gererClic(mx, my) {
    if (!this.actif) return false;

    // Pendant un fondu de transition, les clics sont absorbés (évite les doubles déclenchements).
    if (this.skipEnCours) return true;

    if (this.phase === "cinematique") {
      if (this.temps > 2.8) {
        const bouton = this._obtenirZoneBoutonPasser(155);
        if (this._estDansZone(mx, my, bouton.x, bouton.y, bouton.w, bouton.h)) {
          jouerSonClic();
          this._lancerTransition("credits");
          return true;
        }
      }
      return true;
    } else if (this.phase === "credits") {
      const bouton = this._obtenirZoneBoutonPasser(190);
      if (this.alphaTransitionBilan < 0.8 && this._estDansZone(mx, my, bouton.x, bouton.y, bouton.w, bouton.h)) {
        jouerSonClic();
        this._lancerTransition("bilan");
        if (this.musique) {
          this.musique.arreterAvecFondu(1.0);
        }
        return true;
      }
      return true;
    } else if (this.phase === "bilan") {
      if (this.animStatsProgression <= 0.6) return true;

      const sourisUI = this._convertirSourisTableau(mx, my);
      const mxUI = sourisUI.x;
      const myUI = sourisUI.y;
      const panX = width / 2;
      const panY = height / 2;
      const rangSansMedaille = this._obtenirRang().lettre === "S";
      const decalageCompactRang = rangSansMedaille ? -24 : 0;
      const btnRevoirX = panX - 215;
      const btnCreditsX = panX;
      const btnRejouerX = panX + 215;
      const btnY = panY + 174 + decalageCompactRang;
      const btnSideW = 195;
      const btnMidW = 175;
      const btnH = 48;

      if (this._estDansZone(mxUI, myUI, btnRevoirX, btnY, btnSideW, btnH)) {
        jouerSonClic();
        cursor(ARROW);
        this._lancerTransition("revoir"); // fondu au noir, puis la cinématique repart
        return true;
      }

      if (this._estDansZone(mxUI, myUI, btnCreditsX, btnY, btnMidW, btnH)) {
        jouerSonClic();
        cursor(ARROW);
        this._lancerTransition("creditsRelance"); // fondu au noir, puis les crédits (avec la musique)
        return true;
      }

      if (this._estDansZone(mxUI, myUI, btnRejouerX, btnY, btnSideW, btnH)) {
        jouerSonClic();
        cursor(ARROW);
        if (typeof newGame === "function") {
          newGame();
        }
        return true;
      }
      return true;
    }
    return true;
  }

  // Gestion des raccourcis clavier ('S' / 'Échap' pour passer, 'Entrée' pour rejouer à la fin)
  gererTouche(kCode) {
    if (!this.actif) return false;

    // Les flèches pilotaient encore le zoom et le défilement du terrain, caché derrière la cinématique.
    if (kCode >= 37 && kCode <= 40) return true;

    if (this.skipEnCours) return false;

    if (this.phase === "cinematique" && this.temps > 2.8) {
      if (kCode === 83 || kCode === 115 || kCode === 27) {
        this._lancerTransition("credits");
        return true;
      }
    } else if (this.phase === "credits") {
      if (kCode === 83 || kCode === 115 || kCode === 27) {
        this._lancerTransition("bilan");
        if (this.musique) {
          this.musique.arreterAvecFondu(1.0);
        }
        return true;
      }
    } else if (this.phase === "bilan" && this.animStatsProgression > 0.6 && (kCode === 13 || kCode === ENTER || kCode === RETURN)) {
      cursor(ARROW);
      if (typeof newGame === "function") {
        newGame();
      }
      return true;
    }
    return false;
  }
}

// Alias de compatibilité au cas où sketch.js utilise VictoireJeu.
const VictoireJeu = Victoire;

// Compatibilité : les méthodes afficher(), demarrer(), reset(), gererClic(),
// gererTouche() et gererMolette() restent identiques côté sketch.js.