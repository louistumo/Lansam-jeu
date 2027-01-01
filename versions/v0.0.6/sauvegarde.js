// ============================================================
// SYSTÈME CENTRALISÉ DE SAUVEGARDE ET CHARGEMENT (FORMAT JSON - P5.JS V2)
// ============================================================

class Sauvegarde {
    constructor() {
        this.nomFichier = "lansam_sauvegarde";
        this.cleLocalStorage = "lansam_sauvegarde";
        this.versionFormat = "2.0.0";

        this.donnees = null;
        this.sauvegardeChargee = false;
        this._surveillancePopUpActive = false;

        // Dossier par défaut pour les sauvegardes MANUELLES (mémorisé dans IndexedDB)
        this.dossierHandle = null;
        this._promesseDossier = this._restaurerDossierParDefaut();
        this._selectionDossierEnCours = false;
        this._selectionFichierEnCours = false;

        this.ancChange = "";
        this.actChange;

        this.chargerDepuisDisque();
        this._initialiserHooksGlobaux();
    }

    // ============================================================
    // GESTION DU DOSSIER PAR DÉFAUT (SAUVEGARDES MANUELLES UNIQUEMENT)
    // ============================================================

    _ouvrirBaseConfig() {
        return new Promise((resolve, reject) => {
            if (typeof indexedDB === "undefined") {
                reject(new Error("IndexedDB non disponible"));
                return;
            }
            const req = indexedDB.open("LansamConfigDB", 1);
            req.onupgradeneeded = (e) => {
                const db = e.target.result;
                if (!db.objectStoreNames.contains("parametres")) {
                    db.createObjectStore("parametres");
                }
            };
            req.onsuccess = (e) => resolve(e.target.result);
            req.onerror = (e) => reject(e.target.error);
        });
    }

    async _memoriserDossierParDefaut(handle) {
        try {
            const db = await this._ouvrirBaseConfig();
            return new Promise((resolve, reject) => {
                const tx = db.transaction("parametres", "readwrite");
                tx.objectStore("parametres").put(handle, "dossierSauvegardeManuelle");
                tx.oncomplete = () => resolve(true);
                tx.onerror = (e) => reject(e.target.error);
            });
        } catch (err) {
            return false;
        }
    }

    async _restaurerDossierParDefaut() {
        try {
            const db = await this._ouvrirBaseConfig();
            const handle = await new Promise((resolve, reject) => {
                const tx = db.transaction("parametres", "readonly");
                const req = tx.objectStore("parametres").get("dossierSauvegardeManuelle");
                req.onsuccess = () => resolve(req.result || null);
                req.onerror = (e) => reject(e.target.error);
            });
            if (handle) {
                this.dossierHandle = handle;
            }
            return handle;
        } catch (err) {
            return null;
        }
    }

    async _effacerDossierParDefaut() {
        this.dossierHandle = null;
        try {
            const db = await this._ouvrirBaseConfig();
            return new Promise((resolve, reject) => {
                const tx = db.transaction("parametres", "readwrite");
                tx.objectStore("parametres").delete("dossierSauvegardeManuelle");
                tx.oncomplete = () => resolve(true);
                tx.onerror = (e) => reject(e.target.error);
            });
        } catch (err) {
            return false;
        }
    }

    async _ecrireFichierDansHandle(handle, contenuObj) {
        const fichierHandle = await handle.getFileHandle(this.nomFichier + ".json", {
            create: true
        });
        const writable = await fichierHandle.createWritable();
        await writable.write(JSON.stringify(contenuObj, null, 2));
        await writable.close();
    }

    // Secours uniquement si l'environnement (ex: iframe / aperçu intégré / Firefox) bloque showDirectoryPicker
    _telechargerFichierSecours(contenuObj) {
        const blob = new Blob([JSON.stringify(contenuObj, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const lien = document.createElement("a");
        lien.href = url;
        lien.download = this.nomFichier + ".json";
        document.body.appendChild(lien);
        lien.click();
        document.body.removeChild(lien);
        URL.revokeObjectURL(url);
    }

    // Utilisé uniquement lors d'une sauvegarde MANUELLE (bouton "Sauvegarder" du menu)
    async _sauvegarderDansDossierManuel(save) {
        if (this._selectionDossierEnCours) return null;

        try {
            // Attend la restauration initiale uniquement si elle n'est pas encore terminée
            if (!this.dossierHandle && this._promesseDossier) {
                await this._promesseDossier;
            }

            // Si l'API File System Access n'est pas disponible sur ce navigateur
            if (typeof window === "undefined" || typeof window.showDirectoryPicker !== "function") {
                this.donnees = save;
                this.ecrireSurDisque();
                this._telechargerFichierSecours(this.donnees);
                return this.donnees;
            }

            // 1. Si un dossier par défaut existe déjà, vérifie/demande uniquement l'autorisation d'écriture
            if (this.dossierHandle) {
                let perm = await this.dossierHandle.queryPermission({ mode: "readwrite" });
                if (perm !== "granted") {
                    perm = await this.dossierHandle.requestPermission({ mode: "readwrite" });
                }
                if (perm === "denied") {
                    await this._effacerDossierParDefaut();
                }
            }

            // 2. Si aucun dossier par défaut n'est enregistré, ouvre le sélecteur (1ère fois uniquement)
            if (!this.dossierHandle) {
                this._selectionDossierEnCours = true;
                try {
                    this.dossierHandle = await window.showDirectoryPicker({
                        id: "lansam-saves",
                        mode: "readwrite"
                    });
                    await this._memoriserDossierParDefaut(this.dossierHandle);
                } finally {
                    this._selectionDossierEnCours = false;
                }
            }

            // 3. Met à jour la sauvegarde auto (localStorage) ET écrit lansam_sauvegarde.json dans le dossier
            this.donnees = save;
            this.ecrireSurDisque();
            await this._ecrireFichierDansHandle(this.dossierHandle, this.donnees);

            console.log("Sauvegarde manuelle enregistrée dans le dossier :", this.dossierHandle.name);
            return this.donnees;
        } catch (err) {
            if (err.name === "AbortError") {
                // L'utilisateur a fermé la fenêtre ou cliqué sur "Annuler"
                return null;
            }
            if (err.name === "NotFoundError") {
                // Le dossier mémorisé a été supprimé ou déplacé sur l'ordinateur
                await this._effacerDossierParDefaut();
                console.warn("Le dossier de sauvegarde par défaut n'existe plus. Cliquez à nouveau pour en choisir un.");
                return null;
            }
            if (err.name === "SecurityError" || err.name === "NotAllowedError") {
                // Cas d'un aperçu intégré (iframe VS Code / éditeur en ligne) qui interdit l'accès direct aux dossiers
                console.warn(
                    "L'accès direct au dossier est bloqué par l'aperçu intégré (" + err.name + "). " +
                    "Ouvrez le jeu dans un onglet Chrome/Edge normal pour enregistrer directement dans un dossier. " +
                    "Téléchargement du fichier JSON effectué en secours."
                );
                this.donnees = save;
                this.ecrireSurDisque();
                this._telechargerFichierSecours(this.donnees);
                return this.donnees;
            }

            console.error("Erreur lors de la sauvegarde manuelle :", err);
            return null;
        }
    }

    // ============================================================
    // CHARGEMENT MANUEL D'UN FICHIER JSON (BOUTON "CHARGER LA SAUVEGARDE")
    // ============================================================

    _selectionnerFichierFallback() {
        return new Promise((resolve) => {
            const input = document.createElement("input");
            input.type = "file";
            input.accept = ".json,application/json";
            input.onchange = async () => {
                const fichier = input.files && input.files[0];
                if (!fichier) {
                    resolve(null);
                    return;
                }
                const texte = await fichier.text();
                resolve(texte);
            };
            input.oncancel = () => resolve(null);
            input.click();
        });
    }

    async chargerDepuisFichier() {
        if (this._selectionFichierEnCours) return null;
        this._selectionFichierEnCours = true;

        try {
            let texte = null;

            if (typeof window !== "undefined" && typeof window.showOpenFilePicker === "function") {
                try {
                    const [fichierHandle] = await window.showOpenFilePicker({
                        id: "lansam-saves",
                        multiple: false,
                        types: [
                            {
                                description: "Sauvegarde Lansam (JSON)",
                                accept: {
                                    "application/json": [".json"]
                                }
                            }
                        ]
                    });
                    const fichier = await fichierHandle.getFile();
                    texte = await fichier.text();
                } catch (errPicker) {
                    if (errPicker.name === "AbortError") return null;
                    // Fallback si showOpenFilePicker est bloqué dans un aperçu intégré (iframe)
                    texte = await this._selectionnerFichierFallback();
                }
            } else {
                texte = await this._selectionnerFichierFallback();
            }

            if (!texte) return null;

            const brut = JSON.parse(texte);
            if (!brut || typeof brut !== "object" || Array.isArray(brut) || !brut.progression) {
                console.error("Le fichier sélectionné n'est pas une sauvegarde Lansam valide.");
                return null;
            }

            // Applique la sauvegarde chargée et la synchronise dans le stockage configuré (localStorage)
            this.donnees = this._fusionnerAvecStructureVierge(brut);
            this.ecrireSurDisque();

            // Nettoie les entités temporaires de la partie en cours avant de restaurer l'état
            if (typeof tabProjectile !== "undefined" && Array.isArray(tabProjectile)) {
                tabProjectile = [];
            }
            if (typeof v !== "undefined" && v) {
                if (Array.isArray(v.tabEnnemi)) v.tabEnnemi = [];
                if (Array.isArray(v.tabEnnemiViv)) v.tabEnnemiViv = [];
                if (Array.isArray(v.tabTombes)) v.tabTombes = [];
            }
            if (typeof CONFIG_VAGUES_PRIORITAIRES !== "undefined") {
                CONFIG_VAGUES_PRIORITAIRES = [];
            }
            if (typeof nVagueApresPrioritaires !== "undefined") {
                nVagueApresPrioritaires = 0;
            }

            if (typeof chargerEtVerifierSauvegarde === "function" && typeof enJeu !== "undefined" && enJeu === true) {
                chargerEtVerifierSauvegarde();
            } else {
                this.chargerTout();
                if (typeof sauvegardeChargee !== "undefined") {
                    sauvegardeChargee = false;
                }
            }

            return this.donnees;
        } catch (err) {
            if (err.name !== "AbortError") {
                console.error("Erreur lors du chargement du fichier JSON :", err);
            }
            return null;
        } finally {
            this._selectionFichierEnCours = false;
        }
    }

    // ============================================================
    // DÉTECTION DES CHANGEMENTS ET STRUCTURE JSON
    // ============================================================

    verifierChangement() {
        this.actChange = JSON.stringify({
            vague: (typeof v !== "undefined" && v) ? v.nVague : 1,
            vagueDepart: (typeof vagueDepart === "number") ? vagueDepart : 1,
            modeVague: (typeof modeVague === "number") ? modeVague : 0,
            popupModeAffiche: (typeof popupModeAffiche === "boolean") ? popupModeAffiche : false,
            prio: (typeof CONFIG_VAGUES_PRIORITAIRES !== "undefined") ? CONFIG_VAGUES_PRIORITAIRES : [],
            nApresPrio: (typeof nVagueApresPrioritaires === "number") ? nVagueApresPrioritaires : 0,
            vInf: (typeof vInf !== "undefined" && vInf) ? {
                nVagueInf: vInf.nVagueInf,
                vType: vInf.vType,
                nbEnnemisDebloques: vInf.nbEnnemisDebloques,
                difficulteTOT: vInf.difficulteTOT,
                configVagueGEN: vInf.configVagueGEN,
                vObsolete: vInf.vObsolete,
                vInsertion: vInf.vInsertion
            } : null,
            coins: (typeof coins === "number") ? coins : 0,
            ameliorations: ameliorations,
            minerais: (typeof mineraisJoueur !== "undefined") ? mineraisJoueur : [0, 0],
            tourelles: this._exporterTourelles(false),
            progressCraftTourelles: (typeof progressCraftTourelles !== "undefined" && Array.isArray(progressCraftTourelles))
                ? [...progressCraftTourelles]
                : [],
            capaJoueur: (typeof capaciteJoueur !== "undefined" && capaciteJoueur) ? {
                types: capaciteJoueur.tabTypes,
                niveaux: capaciteJoueur.tabNiveaux
            } : null,
            achatsCapa: (typeof magasins !== "undefined" && magasins) ? magasins.achatsCapa : [0, 0],
            stockCapa: (typeof magasins !== "undefined" && magasins) ? magasins.stockCapa : [0, 0],
            fps: (typeof affichageFPS === "number") ? affichageFPS : 60,
            vitJeu: (typeof vitJeu === "number") ? vitJeu : 1,
            skipIntro: (typeof skipIntroSeule === "boolean") ? skipIntroSeule : false,
            finVictoire: Boolean(typeof victoireJeu !== "undefined" && victoireJeu && victoireJeu.actif),
            finDefaite: Boolean(typeof defaiteJeu !== "undefined" && defaiteJeu && defaiteJeu.actif)
        });

        if (this.ancChange != this.actChange) {
            this.ancChange = this.actChange;
            return true;
        }

        return false;
    }

    // Crée la structure vierge d'une sauvegarde (métadonnées + système de vagues)
    creerStructureVierge() {
        const maintenant = new Date().toISOString();
        return {
            meta: {
                versionFormat: this.versionFormat,
                versionJeu: window.LANSAM_VERSION || "1.0.0",
                horodatage: {
                    creation: maintenant,
                    derniereSauvegarde: maintenant
                },
                statistiquesFichier: {
                    nombreSauvegardes: 0
                }
            },
            progression: {
                vagues: {
                    numeroVagueActuelle: 1,
                    vagueDepart: 1,
                    modeVague: 0, // 0 = normal, 1 = victoire vague 8, 2 = vagues infinies
                    nbVaguesOfficiellesDev: (typeof CONFIG_VAGUES !== "undefined") ? CONFIG_VAGUES.length : 8,
                    filePrioritaire: {
                        vaguesEnAttente: [],
                        vagueRepriseApresPrioritaires: 0
                    }
                },
                choixFinCampagne: {
                    popupDejaAffiche: false,
                    aRepondu: false,
                    continuerEnVaguesInfinies: null, // true (mode 2), false (mode 1), ou null
                    modeVagueChoisi: null,           // 1, 2, ou null
                    dateReponse: null
                },
                vaguesInfinies: {
                    etat: {
                        actif: false,
                        numeroVagueInfinie: 0,
                        cycleTypeVague: 0,
                        nbEnnemisDebloques: 2
                    },
                    difficulte: {
                        difficulteTotaleCible: 0,
                        difficulteCalculee: 0,
                        difficulteDerniereVagueDev: 0
                    },
                    compositionVague: {
                        quantitesParEnnemi: [0, 0, 0, 0], // [Chauve-souris, Loup-garou, Zombie, Momie]
                        caracteristiquesCiblees: [],
                        indexMonstresSelectionnes: [],
                        quantitesParEmplacement: []
                    },
                    compatibilite: {
                        difficulteReference: 0,
                        nbVaguesDevLorsSauvegarde: (typeof CONFIG_VAGUES !== "undefined") ? CONFIG_VAGUES.length : 8,
                        estVagueInfinie: false,
                        vagueObsolete: 0,
                        indexInsertionDev: 0
                    }
                }
            },
            richesses: {
                pieces: {
                    nbPieces: (typeof coins === "number") ? coins : 0,
                },
                minerais: {
                    nbMinerais: (typeof mineraisJoueur !== "undefined" && Array.isArray(mineraisJoueur)) ? [...mineraisJoueur] : [0, 0]
                }
            },

            cycleJN: {
                heureCycle: (typeof cycle !== "undefined" && cycle && typeof cycle.heure === "number") ? cycle.heure : 14
            },

            reglages: {
                fpsPara: (typeof affichageFPS === "number") ? affichageFPS : 60,
                vitPara: (typeof vitJeu === "number") ? vitJeu : 1
            },

            tourelles: [],
            progressCraftTourelles: [],

            capacitesJoueur: {
                types: [],
                niveaux: [],
                achatsMagasin: [0, 0],
                stockMagasin: [0, 0]
            },

            siSkipIntro: (typeof skipIntroSeule === "boolean") ? skipIntroSeule : false,

            statsJoueur: {
                vaguesRep: (typeof v !== "undefined" && v) ? Math.max(1, v.nVague) : 0,
                tourErig: (typeof tabTourelles !== "undefined" && Array.isArray(tabTourelles)) ? tabTourelles.length : 0,
                pieces: (typeof coins === "number") ? coins : 0,
                minerais: (typeof mineraisJoueur !== "undefined" && Array.isArray(mineraisJoueur)) ? (mineraisJoueur[0] || 0) + (mineraisJoueur[1] || 0) : 0
            }
        };
    }

    // Lit la sauvegarde automatique depuis le stockage configuré du navigateur (localStorage)
    chargerDepuisDisque() {
        try {
            let brut = null;

            if (typeof localStorage !== "undefined") {
                const texte = localStorage.getItem(this.cleLocalStorage);
                if (texte) {
                    brut = JSON.parse(texte);
                }
            }

            if (brut && typeof brut === "object" && !Array.isArray(brut) && brut.progression) {
                this.donnees = this._fusionnerAvecStructureVierge(brut);
            } else {
                this.donnees = null;
            }
        } catch (err) {
            console.error("Erreur lors de la lecture de la sauvegarde JSON :", err);
            this.donnees = null;
        }
        return this.donnees;
    }

    // Écrit la sauvegarde automatique dans le stockage configuré du navigateur (localStorage)
    ecrireSurDisque() {
        if (!this.donnees) return false;

        try {
            const maintenant = new Date().toISOString();
            this.donnees.meta.horodatage.derniereSauvegarde = maintenant;
            this.donnees.meta.statistiquesFichier.nombreSauvegardes =
                (this.donnees.meta.statistiquesFichier.nombreSauvegardes || 0) + 1;

            if (typeof localStorage !== "undefined") {
                localStorage.setItem(this.cleLocalStorage, JSON.stringify(this.donnees));
            }
            return true;
        } catch (err) {
            console.error("Erreur lors de l'écriture de la sauvegarde JSON :", err);
            return false;
        }
    }

    // Complète d'éventuels champs manquants si le schéma JSON évolue
    _fusionnerAvecStructureVierge(source) {
        const base = this.creerStructureVierge();
        const fusion = (cible, ajout) => {
            if (!ajout || typeof ajout !== "object" || Array.isArray(ajout)) return cible;
            for (const cle of Object.keys(ajout)) {
                if (
                    ajout[cle] !== null &&
                    typeof ajout[cle] === "object" &&
                    !Array.isArray(ajout[cle]) &&
                    cible[cle] !== null &&
                    typeof cible[cle] === "object" &&
                    !Array.isArray(cible[cle])
                ) {
                    cible[cle] = fusion(cible[cle], ajout[cle]);
                } else {
                    cible[cle] = ajout[cle];
                }
            }
            return cible;
        };
        return fusion(base, source);
    }

    // Enregistre spécifiquement la réponse au pop-up "Souhaites-tu continuer en vagues infinies après la vague 8 ?"
    enregistrerChoixFinCampagne(modeChoisi) {
        if (modeChoisi !== 1 && modeChoisi !== 2) return;

        if (!this.donnees) {
            this.donnees = this.creerStructureVierge();
        }

        const choix = this.donnees.progression.choixFinCampagne;
        choix.popupDejaAffiche = true;
        choix.aRepondu = true;
        choix.modeVagueChoisi = modeChoisi;
        choix.continuerEnVaguesInfinies = (modeChoisi === 2);
        choix.dateReponse = new Date().toISOString();

        this.donnees.progression.vagues.modeVague = modeChoisi;
        if (typeof popupModeAffiche !== "undefined") {
            popupModeAffiche = true;
        }

        this.ecrireSurDisque();
    }

    // Convertit tabTourelles en données JSON simples (sans référence circulaire)
    _exporterTourelles(inclureChrono = true) {
        if (typeof tabTourelles === "undefined" || !Array.isArray(tabTourelles)) return [];
        return tabTourelles.map(t => {
            const data = {
                type: t.type,
                position: t.position,
                colonne: t.colonne || 0,
                craftTermine: (typeof t.craftTermine === "boolean") ? t.craftTermine : true,
                capacitesTypes: t.capacite ? [...t.capacite.tabTypes] : [],
                capacitesNiveaux: t.capacite ? [...t.capacite.tabNiveaux] : []
            };
            if (inclureChrono) {
                data.chronoCraft = (typeof t.chronoCraft === "number" && Number.isFinite(t.chronoCraft))
                    ? Math.max(0, t.chronoCraft)
                    : 0;
            }
            return data;
        });
    }

    // Recrée les instances Tourelle + Capacite, met à jour les cases disponibles et restaure progressCraftTourelles
    _importerTourelles(liste, fileCraft = null) {
        if (!Array.isArray(liste) || typeof Tourelle === "undefined" || typeof Capacite === "undefined") return;

        tabTourelles = [];
        tabCapacites = [];

        // Réinitialise les 40 slots libres (5 colonnes × 8 lignes) sans casser la référence avec magasins.tabSlotsDispo
        if (typeof tabSlotsDispo !== "undefined" && Array.isArray(tabSlotsDispo)) {
            reinitialiserSlotsDispo();
        }

        const clesEnCraft = new Set();

        for (const item of liste) {
            if (!item || typeof item.type !== "number" || typeof item.position !== "number") continue;

            // Les anciennes sauvegardes n'ont pas de colonne : la tourelle va dans la colonne 0 (l'ancienne colonne unique)
            const colonne = (typeof item.colonne === "number" && item.colonne >= 0 && item.colonne < NB_COLONNES_TOURELLES) ? item.colonne : 0;
            const cleCraft = String(item.position) + "_" + String(colonne);

            const tourelle = new Tourelle(item.type, item.position, colonne);
            const capacite = new Capacite(2, item.position, tourelle);

            // Compatibilité anciennes sauvegardes (sans craftTermine) : considérées comme terminées si absentes de fileCraft
            const estTermine = (typeof item.craftTermine === "boolean")
                ? item.craftTermine
                : !(Array.isArray(fileCraft) && fileCraft.includes(cleCraft));

            tourelle.craftTermine = estTermine;
            if (estTermine) {
                tourelle.chronoCraft = 0;
            } else {
                if (typeof item.chronoCraft === "number" && Number.isFinite(item.chronoCraft)) {
                    tourelle.chronoCraft = Math.max(0, item.chronoCraft);
                }
                clesEnCraft.add(cleCraft);
            }

            if (Array.isArray(item.capacitesTypes) && Array.isArray(item.capacitesNiveaux)) {
                capacite.tabTypes = [...item.capacitesTypes];
                capacite.tabNiveaux = [...item.capacitesNiveaux];
                capacite.mettreajour();
            }

            tabTourelles.push(tourelle);
            tabCapacites.push(capacite);

            if (typeof tabSlotsDispo !== "undefined" && Array.isArray(tabSlotsDispo)) {
                occuperSlot(colonne, item.position);
            }
        }

        // Reconstruit progressCraftTourelles dans l'ordre sauvegardé (écrase les ajouts automatiques faits par new Tourelle)
        if (typeof progressCraftTourelles !== "undefined" && Array.isArray(progressCraftTourelles)) {
            const nouvelleFile = [];
            if (Array.isArray(fileCraft)) {
                for (const cle of fileCraft) {
                    if (typeof cle === "string" && clesEnCraft.has(cle) && !nouvelleFile.includes(cle)) {
                        nouvelleFile.push(cle);
                    }
                }
            }
            for (const cle of clesEnCraft) {
                if (!nouvelleFile.includes(cle)) {
                    nouvelleFile.push(cle);
                }
            }
            progressCraftTourelles.length = 0;
            for (const cle of nouvelleFile) {
                progressCraftTourelles.push(cle);
            }
        }
    }

    // Sauvegarde l'état du système de vagues et de vagues infinies dans le JSON
    // manuelle = false (sauvegarde auto) -> uniquement dans le stockage configuré (localStorage)
    // manuelle = true (bouton "Sauvegarder") -> localStorage + dossier manuel par défaut
    sauvegarderTout(instanceVInf = null, manuelle = false) {
        console.log("sauvegarde");

        const inf = instanceVInf || ((typeof vInf !== "undefined") ? vInf : null);
        const dateCreationExistante = (this.donnees && this.donnees.meta && this.donnees.meta.horodatage)
            ? this.donnees.meta.horodatage.creation
            : new Date().toISOString();
        const nbSavesPrecedent = (this.donnees && this.donnees.meta && this.donnees.meta.statistiquesFichier)
            ? (this.donnees.meta.statistiquesFichier.nombreSauvegardes || 0)
            : 0;
        const choixExistant = (this.donnees && this.donnees.progression && this.donnees.progression.choixFinCampagne)
            ? { ...this.donnees.progression.choixFinCampagne }
            : null;

        const save = this.creerStructureVierge();
        save.meta.horodatage.creation = dateCreationExistante;
        save.meta.statistiquesFichier.nombreSauvegardes = nbSavesPrecedent;

        // 1. Progression générale & vagues
        const vagueActuelle = (typeof v !== "undefined" && v) ? Math.max(1, v.nVague) : 1;
        const prioSauvegardees = Array.isArray(CONFIG_VAGUES_PRIORITAIRES)
            ? CONFIG_VAGUES_PRIORITAIRES.map(vp => ({ ...vp, quantites: [...vp.quantites] }))
            : [];
        const nVagueApresSauvegarde = (typeof nVagueApresPrioritaires === "number") ? nVagueApresPrioritaires : 0;

        save.progression.vagues.numeroVagueActuelle = vagueActuelle;
        save.progression.vagues.vagueDepart = (typeof vagueDepart === "number") ? vagueDepart : 1;
        save.progression.vagues.modeVague = (typeof modeVague === "number") ? modeVague : 0;
        save.progression.vagues.nbVaguesOfficiellesDev = CONFIG_VAGUES.length;
        save.progression.vagues.filePrioritaire.vaguesEnAttente = prioSauvegardees;
        save.progression.vagues.filePrioritaire.vagueRepriseApresPrioritaires = nVagueApresSauvegarde;

        // 2. Choix du pop-up de fin de campagne (vague 8)
        if (choixExistant && choixExistant.aRepondu) {
            save.progression.choixFinCampagne = choixExistant;
        } else if (typeof modeVague === "number" && (modeVague === 1 || modeVague === 2)) {
            save.progression.choixFinCampagne = {
                popupDejaAffiche: true,
                aRepondu: true,
                continuerEnVaguesInfinies: (modeVague === 2),
                modeVagueChoisi: modeVague,
                dateReponse: new Date().toISOString()
            };
        }

        // 3. Sous-catégorie Vagues Infinies
        const subInf = save.progression.vaguesInfinies;
        if (prioSauvegardees.length > 0) {
            const prioActuelle = prioSauvegardees[0];
            const diffPrio = inf ? inf.calculerDifficulteVague(prioActuelle) : 0;
            const estInfinie = (prioActuelle.type === 2 || prioActuelle.type === 3);
            const nVagueInfPrio = estInfinie ? Math.max(1, prioActuelle.niveauAffiche - CONFIG_VAGUES.length) : 0;

            subInf.etat.actif = estInfinie;
            subInf.etat.numeroVagueInfinie = nVagueInfPrio;
            subInf.etat.cycleTypeVague = inf ? (inf.vType || 0) : 0;
            subInf.etat.nbEnnemisDebloques = inf ? (inf.nbEnnemisDebloques || 2) : 2;

            subInf.difficulte.difficulteTotaleCible = diffPrio;
            subInf.difficulte.difficulteCalculee = diffPrio;
            subInf.difficulte.difficulteDerniereVagueDev = inf ? (inf.difficulteVDEV || 0) : 0;

            subInf.compositionVague.quantitesParEnnemi = [...prioActuelle.quantites];
            subInf.compositionVague.caracteristiquesCiblees = inf ? [...(inf.tabCaracs || [])] : [];
            subInf.compositionVague.indexMonstresSelectionnes = inf ? [...(inf.iMonstres || [])] : [];
            subInf.compositionVague.quantitesParEmplacement = inf ? [...(inf.nbEnnemisGeneres || [])] : [];

            subInf.compatibilite.difficulteReference = diffPrio;
            subInf.compatibilite.nbVaguesDevLorsSauvegarde = CONFIG_VAGUES.length;
            subInf.compatibilite.estVagueInfinie = estInfinie;
            subInf.compatibilite.vagueObsolete = inf ? (inf.vObsolete || 0) : 0;
            subInf.compatibilite.indexInsertionDev = inf ? (inf.vInsertion || 0) : 0;
        } else if (vagueActuelle > CONFIG_VAGUES.length) {
            const diffTot = inf ? (inf.difficulteTOT || 0) : 0;
            const nInf = inf ? (inf.nVagueInf || (vagueActuelle - CONFIG_VAGUES.length)) : (vagueActuelle - CONFIG_VAGUES.length);
            const configGen = (inf && Array.isArray(inf.configVagueGEN)) ? [...inf.configVagueGEN] : [0, 0, 0, 0];

            subInf.etat.actif = true;
            subInf.etat.numeroVagueInfinie = nInf;
            subInf.etat.cycleTypeVague = inf ? (inf.vType || 0) : 0;
            subInf.etat.nbEnnemisDebloques = inf ? (inf.nbEnnemisDebloques || 2) : 2;

            subInf.difficulte.difficulteTotaleCible = diffTot;
            subInf.difficulte.difficulteCalculee = inf ? (inf.difficulteCALC || diffTot) : diffTot;
            subInf.difficulte.difficulteDerniereVagueDev = inf ? (inf.difficulteVDEV || 0) : 0;

            subInf.compositionVague.quantitesParEnnemi = configGen;
            subInf.compositionVague.caracteristiquesCiblees = inf ? [...(inf.tabCaracs || [])] : [];
            subInf.compositionVague.indexMonstresSelectionnes = inf ? [...(inf.iMonstres || [])] : [];
            subInf.compositionVague.quantitesParEmplacement = inf ? [...(inf.nbEnnemisGeneres || [])] : [];

            subInf.compatibilite.difficulteReference = diffTot;
            subInf.compatibilite.nbVaguesDevLorsSauvegarde = CONFIG_VAGUES.length;
            subInf.compatibilite.estVagueInfinie = true;
            subInf.compatibilite.vagueObsolete = inf ? (inf.vObsolete || 0) : 0;
            subInf.compatibilite.indexInsertionDev = inf ? (inf.vInsertion || 0) : 0;
        } else {
            const cfgOff = CONFIG_VAGUES[vagueActuelle - 1];
            const diffOff = inf ? inf.calculerDifficulteVague(cfgOff) : 0;

            subInf.etat.actif = false;
            subInf.etat.numeroVagueInfinie = 0;
            subInf.etat.cycleTypeVague = 0;
            subInf.etat.nbEnnemisDebloques = 2;

            subInf.difficulte.difficulteTotaleCible = diffOff;
            subInf.difficulte.difficulteCalculee = diffOff;
            subInf.difficulte.difficulteDerniereVagueDev = inf ? (inf.difficulteVDEV || 0) : 0;

            subInf.compositionVague.quantitesParEnnemi = cfgOff ? [...cfgOff.quantites] : [0, 0, 0, 0];
            subInf.compositionVague.caracteristiquesCiblees = [];
            subInf.compositionVague.indexMonstresSelectionnes = [];
            subInf.compositionVague.quantitesParEmplacement = [];

            subInf.compatibilite.difficulteReference = diffOff;
            subInf.compatibilite.nbVaguesDevLorsSauvegarde = CONFIG_VAGUES.length;
            subInf.compatibilite.estVagueInfinie = false;
            subInf.compatibilite.vagueObsolete = 0;
            subInf.compatibilite.indexInsertionDev = 0;
        }

        if (typeof coins === "number") {
            save.richesses.pieces.nbPieces = coins;
            save.ameliorations = ameliorations;
        }

        if (typeof mineraisJoueur !== "undefined" && Array.isArray(mineraisJoueur)) {
            save.richesses.minerais.nbMinerais = [...mineraisJoueur];
        }

        if (typeof cycle !== "undefined" && cycle && typeof cycle.heure === "number") {
            save.cycleJN.heureCycle = cycle.heure;
        }

        if (typeof affichageFPS === "number") {
            save.reglages.fpsPara = affichageFPS;
        }
        if (typeof vitJeu === "number") {
            save.reglages.vitPara = vitJeu;
        }

        if (typeof victoireJeu !== "undefined" && victoireJeu && victoireJeu.actif) {
            save.statsJoueur.vaguesRep = victoireJeu.stats.vaguesRepoussees;
            save.statsJoueur.tourErig = victoireJeu.stats.tourellesConstruites;
            save.statsJoueur.pieces = victoireJeu.stats.pieces;
            save.statsJoueur.minerais = (victoireJeu.stats.acier || 0) + (victoireJeu.stats.diamant || 0);
        } else if (typeof defaiteJeu !== "undefined" && defaiteJeu && defaiteJeu.actif) {
            save.statsJoueur.vaguesRep = defaiteJeu.stats.vagueAtteinte;
            save.statsJoueur.tourErig = defaiteJeu.stats.tourellesConstruites;
            save.statsJoueur.pieces = defaiteJeu.stats.pieces;
            save.statsJoueur.minerais = (defaiteJeu.stats.acier || 0) + (defaiteJeu.stats.diamant || 0);
        } else {
            save.statsJoueur.vaguesRep = (typeof v !== "undefined" && v) ? Math.max(1, v.nVague) : 0;
            save.statsJoueur.tourErig = (typeof tabTourelles !== "undefined" && Array.isArray(tabTourelles)) ? tabTourelles.length : 0;
            save.statsJoueur.pieces = (typeof coins === "number") ? coins : 0;
            save.statsJoueur.minerais = (typeof mineraisJoueur !== "undefined" && Array.isArray(mineraisJoueur))
                ? (mineraisJoueur[0] || 0) + (mineraisJoueur[1] || 0)
                : 0;
        }

        save.tourelles = this._exporterTourelles();
        save.progressCraftTourelles = (typeof progressCraftTourelles !== "undefined" && Array.isArray(progressCraftTourelles))
            ? [...progressCraftTourelles]
            : [];

        if (typeof capaciteJoueur !== "undefined" && capaciteJoueur) {
            save.capacitesJoueur.types = Array.isArray(capaciteJoueur.tabTypes) ? [...capaciteJoueur.tabTypes] : [];
            save.capacitesJoueur.niveaux = Array.isArray(capaciteJoueur.tabNiveaux) ? [...capaciteJoueur.tabNiveaux] : [];
        }
        if (typeof magasins !== "undefined" && magasins && Array.isArray(magasins.achatsCapa)) {
            save.capacitesJoueur.achatsMagasin = [...magasins.achatsCapa];
        }
        if (typeof magasins !== "undefined" && magasins && Array.isArray(magasins.stockCapa)) {
            save.capacitesJoueur.stockMagasin = [...magasins.stockCapa];
        }

        if (typeof skipIntroSeule === "boolean") {
            save.siSkipIntro = skipIntroSeule;
        }

        if (manuelle) {
            return this._sauvegarderDansDossierManuel(save);
        }

        this.donnees = save;
        this.ecrireSurDisque();
        return this.donnees;
    }

    // Restaure l'état des vagues (choix pop-up vague 8) et retourne les données JSON
    chargerTout() {
        if (!this.donnees) {
            this.chargerDepuisDisque();
        }
        this.sauvegardeChargee = true;

        if (!this.donnees) return null;

        const prog = this.donnees.progression;
        importerAmeliorations(this.donnees.ameliorations);

        // Restaure la réponse au pop-up "Souhaites-tu continuer en vagues infinies après la vague 8 ?"
        if (prog && prog.choixFinCampagne && prog.choixFinCampagne.aRepondu) {
            if (typeof popupModeAffiche !== "undefined") {
                popupModeAffiche = true;
            }
            if (typeof modeVague !== "undefined" && (prog.choixFinCampagne.modeVagueChoisi === 1 || prog.choixFinCampagne.modeVagueChoisi === 2)) {
                modeVague = prog.choixFinCampagne.modeVagueChoisi;
            }
        } else if (prog && prog.vagues && (prog.vagues.modeVague === 1 || prog.vagues.modeVague === 2)) {
            if (typeof popupModeAffiche !== "undefined") popupModeAffiche = true;
            if (typeof modeVague !== "undefined") modeVague = prog.vagues.modeVague;
        }

        const richesses = this.donnees.richesses;

        if (richesses) {
            // 1. Restauration du nombre
            if (typeof richesses.pieces.nbPieces === "number" && typeof coins !== "undefined") {
                coins = richesses.pieces.nbPieces;
            }

            // 2. Restauration du tableau (index par index pour ne pas casser la référence du tableau global)
            if (Array.isArray(richesses.minerais.nbMinerais) && typeof mineraisJoueur !== "undefined" && Array.isArray(mineraisJoueur)) {
                for (let i = 0; i < richesses.minerais.nbMinerais.length; i++) {
                    if (typeof richesses.minerais.nbMinerais[i] === "number") {
                        mineraisJoueur[i] = richesses.minerais.nbMinerais[i];
                    }
                }
            }
        }

        const cycleJN = this.donnees.cycleJN;

        if (cycleJN) {
            if (typeof cycleJN.heureCycle === "number" && typeof cycle !== "undefined" && cycle && typeof cycle.heure !== "undefined") {
                cycle.heure = cycleJN.heureCycle;
            }
        }

        const reglages = this.donnees.reglages;

        if (reglages) {
            if (typeof reglages.fpsPara === "number" && typeof affichageFPS !== "undefined") {
                affichageFPS = reglages.fpsPara;
            }
            if (typeof reglages.vitPara === "number" && typeof vitJeu !== "undefined") {
                vitJeu = reglages.vitPara;
            }
        }

        if (Array.isArray(this.donnees.tourelles)) {
            this._importerTourelles(this.donnees.tourelles, this.donnees.progressCraftTourelles);
        }

        const capJoueur = this.donnees.capacitesJoueur;

        if (capJoueur) {
            if (typeof capaciteJoueur !== "undefined" && capaciteJoueur && Array.isArray(capJoueur.types) && Array.isArray(capJoueur.niveaux)) {
                capaciteJoueur.tabTypes = [...capJoueur.types];
                capaciteJoueur.tabNiveaux = [...capJoueur.niveaux];
                capaciteJoueur.mettreajour();
            }

            if (Array.isArray(capJoueur.achatsMagasin) && typeof magasins !== "undefined" && magasins && Array.isArray(magasins.achatsCapa)) {
                for (let i = 0; i < capJoueur.achatsMagasin.length; i++) {
                    if (typeof capJoueur.achatsMagasin[i] === "number") {
                        magasins.achatsCapa[i] = capJoueur.achatsMagasin[i];
                    }
                }
            }

            if (Array.isArray(capJoueur.stockMagasin) && typeof magasins !== "undefined" && magasins && Array.isArray(magasins.stockCapa)) {
                for (let i = 0; i < capJoueur.stockMagasin.length; i++) {
                    if (typeof capJoueur.stockMagasin[i] === "number") {
                        magasins.stockCapa[i] = capJoueur.stockMagasin[i];
                    }
                }
            }
        }

        if (typeof this.donnees.siSkipIntro === "boolean" && typeof skipIntroSeule !== "undefined") {
            skipIntroSeule = this.donnees.siSkipIntro;
        }

        return this.donnees;
    }

    // Commande développeur : "delete/backup/are-you-sure/confirm/deletion"
    // Supprime la sauvegarde pour repartir comme un nouveau joueur au rechargement
    supprimerSauvegardeDev() {
        try {
            if (typeof localStorage !== "undefined") {
                localStorage.removeItem(this.cleLocalStorage);
            }
            this._effacerDossierParDefaut();
        } catch (err) {
            console.error("Erreur lors de la suppression de la sauvegarde :", err);
        }

        this.donnees = null;
        this.sauvegardeChargee = false;

        if (typeof popupModeAffiche !== "undefined") popupModeAffiche = false;
        if (typeof modeVague !== "undefined") modeVague = 0;
        if (typeof CONFIG_VAGUES_PRIORITAIRES !== "undefined") CONFIG_VAGUES_PRIORITAIRES = [];
        if (typeof nVagueApresPrioritaires !== "undefined") nVagueApresPrioritaires = 0;
        if (typeof v !== "undefined" && v) v.nVague = 1;
        if (typeof vInf !== "undefined" && vInf) {
            vInf.sauvegarde = null;
            vInf.sauvegardeChargee = true;
        }

        if (typeof coins !== "undefined") coins = 0;
        reinitialiserAmeliorations();
        if (typeof mineraisJoueur !== "undefined" && Array.isArray(mineraisJoueur)) {
            mineraisJoueur[0] = 0;
            mineraisJoueur[1] = 0;
        }

        if (typeof cycle !== "undefined" && cycle && typeof cycle.heure !== "undefined") {
            cycle.heure = 14;
        }

        if (typeof affichageFPS !== "undefined") {
            affichageFPS = 60;
        }
        if (typeof vitJeu !== "undefined") {
            vitJeu = 1;
        }

        if (typeof tabTourelles !== "undefined" && Array.isArray(tabTourelles)) {
            tabTourelles = [];
        }

        if (typeof progressCraftTourelles !== "undefined" && Array.isArray(progressCraftTourelles)) {
            progressCraftTourelles.length = 0;
        }

        if (typeof tabCapacites !== "undefined" && Array.isArray(tabCapacites)) {
            tabCapacites = [];
        }

        if (typeof tabSlotsDispo !== "undefined" && Array.isArray(tabSlotsDispo)) {
            reinitialiserSlotsDispo();
        }

        if (typeof capaciteJoueur !== "undefined" && capaciteJoueur) {
            capaciteJoueur.tabTypes = [];
            capaciteJoueur.tabNiveaux = [];
            capaciteJoueur.mettreajour();
        }

        if (typeof magasins !== "undefined" && magasins && Array.isArray(magasins.achatsCapa)) {
            magasins.achatsCapa[0] = 0;
            magasins.achatsCapa[1] = 0;
        }

        if (typeof magasins !== "undefined" && magasins && Array.isArray(magasins.stockCapa)) {
            magasins.stockCapa[0] = 0;
            magasins.stockCapa[1] = 0;
        }

        if (typeof skipIntroSeule !== "undefined") {
            skipIntroSeule = false;
        }

        console.warn("[DEV] Sauvegarde JSON supprimée. Rechargez le jeu pour démarrer comme un nouveau joueur.");
        return "Sauvegarde JSON supprimée avec succès. Rechargez le jeu pour repartir comme un nouveau joueur.";
    }

    // Surveille automatiquement la réponse au pop-up de vague 8 et branche la commande développeur
    _initialiserHooksGlobaux() {
        if (this._surveillancePopUpActive || typeof window === "undefined") return;
        this._surveillancePopUpActive = true;

        // Enregistre automatiquement le choix dès que le joueur clique sur le pop-up de la vague 8
        setInterval(() => {
            if (
                typeof popupModeAffiche !== "undefined" &&
                popupModeAffiche === true &&
                typeof modeVague !== "undefined" &&
                (modeVague === 1 || modeVague === 2)
            ) {
                const dejaEnregistre = this.donnees &&
                    this.donnees.progression &&
                    this.donnees.progression.choixFinCampagne &&
                    this.donnees.progression.choixFinCampagne.aRepondu === true;

                if (!dejaEnregistre) {
                    this.enregistrerChoixFinCampagne(modeVague);
                }
            }
        }, 250);

        // Branche la commande "delete/backup/are-you-sure/confirm/deletion" sur la console de commandes si présente
        if (typeof Commandes !== "undefined" && Commandes.prototype) {
            const nomsMethodes = Object.getOwnPropertyNames(Commandes.prototype);
            for (const nom of nomsMethodes) {
                if (nom === "constructor") continue;
                const fnOriginale = Commandes.prototype[nom];
                if (typeof fnOriginale === "function" && fnOriginale.length >= 1) {
                    Commandes.prototype[nom] = function (...args) {
                        if (typeof args[0] === "string" && args[0].trim() === "delete/backup/are-you-sure/confirm/deletion") {
                            const msg = gestionSauvegarde.supprimerSauvegardeDev();
                            if (Array.isArray(this.historique)) {
                                this.historique.push("> " + args[0].trim());
                                this.historique.push(msg);
                            }
                            return msg;
                        }
                        return fnOriginale.apply(this, args);
                    };
                }
            }
        }
    }
}

// Instance globale accessible depuis sketch.js, vaguesInfinies.js et commandes.js
let gestionSauvegarde = new Sauvegarde();