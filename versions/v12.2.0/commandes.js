/*
FUTURES COMMANDES : 

newGame > Nouvelle partie

toWave/next > Passer la vague

toWave/before > Retourner à la vague précédente

toWave/[NUMERO] > Aller à la vague [NUMERO]

reload/map > Recharger la map

reload/all > Recharger tout le jeu

get/ability/all/[NOM_CAPACITE] > Mettre sur toutes les tourelles et le joueur une capacité

get/ability/one/[NOM_CAPACITE] > Obtenir sur une tourelle ou sur le joueur la capacité...

performanceMode/[MODE_DE_PERFORMANCE_ENTRE_LOW_MIDDLE_ET_HIGH] > Passer en mode de performance...

spawn/towers/onEmpy/[NOM_TOURELLE] > Mettre dans tous les slots vide des tourelles...

spawn/towers/replaceAll/[NOM_TOURELLE] > Remplacer toutes les tourelles des slots et mettre dans tous les slots des tourelles...

get/tower/[NOMBRE]/[NOM_TOURELLE] > Obtenir [NOMBRE] tourelle(s)...

losingStreak > Lancer la défaite

victoryStreak > Lancer la victoire
*/

/*
COMMANDES DISPONIBLES :

newGame > Nouvelle partie
toWave/next > Passer la vague
toWave/before > Retourner à la vague précédente
toWave/[NUMERO] > Aller à la vague [NUMERO]
reload/map > Recharger la map
reload/all > Recharger tout le jeu
get/ability/all/[NOM_CAPACITE] > Mettre au niveau max sur toutes les tourelles et le joueur la capacité [NOM_CAPACITE]
spawn/towers/onEmpy/[NOM_TOURELLE] (ou onEmpty) > Mettre dans tous les slots vides des tourelles [NOM_TOURELLE]
spawn/towers/replaceAll/[NOM_TOURELLE] > Remplacer toutes les tourelles des slots (5 colonnes × 8 lignes) par des tourelles [NOM_TOURELLE]
losingStreak > Lancer la cinématique et l'écran de défaite
victoryStreak > Lancer la cinématique et l'écran de victoire
delete/backup/are-you-sure/confirm/deletion > Supprimer définitivement le fichier de sauvegarde
*/

// Gère la console de commandes (ouverte avec '/' ou ':'), l'autocomplétion et l'exécution des commandes
// Instanciée dans setup() de sketch.js sous le nom commandes
class Commandes {
    constructor() {
        this.consle = null;
        this.consoleOuvert = false;

        // Liste principale des commandes affichées dans la console et utilisées pour l'autocomplétion
        this.listeCommandes = [
            {
                nom: "newGame",
                insertion: "newGame",
                description: "Nouvelle partie"
            },
            {
                nom: "toWave/next",
                insertion: "toWave/next",
                description: "Passer la vague"
            },
            {
                nom: "toWave/before",
                insertion: "toWave/before",
                description: "Retourner à la vague précédente"
            },
            {
                nom: "toWave/[NUMERO]",
                insertion: "toWave/",
                description: "Aller à la vague [NUMERO]"
            },
            {
                nom: "reload/map",
                insertion: "reload/map",
                description: "Recharger la map"
            },
            {
                nom: "reload/all",
                insertion: "reload/all",
                description: "Recharger tout le jeu"
            },
            {
                nom: "get/ability/all/[NOM_CAPACITE]",
                insertion: "get/ability/all/",
                description: "Mettre sur toutes les tourelles et le joueur la capacité [NOM_CAPACITE]..."
            },
            {
                nom: "spawn/towers/onEmpy/[NOM_TOURELLE]",
                insertion: "spawn/towers/onEmpy/",
                description: "Mettre dans tous les slots vide des tourelles [NOM_TOURELLE]..."
            },
            {
                nom: "spawn/towers/replaceAll/[NOM_TOURELLE]",
                insertion: "spawn/towers/replaceAll/",
                description: "Remplacer toutes les tourelles des slots et mettre dans tous les slots des tourelles [NOM_TOURELLE]..."
            },
            {
                nom: "losingStreak",
                insertion: "losingStreak",
                description: "Lancer la cinématique et l'écran de défaite"
            },
            {
                nom: "victoryStreak",
                insertion: "victoryStreak",
                description: "Lancer la cinématique et l'écran de victoire"
            },
            {
                nom: "delete/backup/are-you-sure/confirm/deletion",
                insertion: "delete/backup/are-you-sure/confirm/deletion",
                description: "Supprimer définitivement le fichier de sauvegarde"
            }
        ];

        this._injecterStylesTheme();
    }

    // Normalise une chaîne (minuscules + suppression des accents) pour faciliter la saisie des commandes
    _normaliserTexte(texte) {
        return String(texte || "")
            .trim()
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "");
    }

    // Injecte une seule fois les styles CSS de la console (scrollbar dorée, survol, focus)
    _injecterStylesTheme() {
        if (document.getElementById("lansam-console-styles")) return;

        let style = document.createElement("style");
        style.id = "lansam-console-styles";
        style.textContent = `
            #lansam-modal-input::placeholder {
                color: rgba(215, 200, 165, 0.42);
                font-style: italic;
            }
            #lansam-modal-input:focus {
                border-color: #ffd75a !important;
                box-shadow: 0 0 10px rgba(212, 175, 55, 0.35) !important;
            }
            #lansam-modal-suggestions {
                scrollbar-width: thin;
                scrollbar-color: #d4af37 #0c0f1a;
            }
            #lansam-modal-suggestions::-webkit-scrollbar {
                width: 8px;
            }
            #lansam-modal-suggestions::-webkit-scrollbar-track {
                background: #0c0f1a;
                border-radius: 4px;
            }
            #lansam-modal-suggestions::-webkit-scrollbar-thumb {
                background: linear-gradient(180deg, #d4af37 0%, #8c6d23 100%);
                border-radius: 4px;
                border: 1px solid #0c0f1a;
            }
            #lansam-modal-suggestions::-webkit-scrollbar-thumb:hover {
                background: #ffd75a;
            }
            .lansam-cmd-item {
                padding: 8px 12px;
                cursor: pointer;
                border-bottom: 1px solid rgba(212, 175, 55, 0.16);
                border-left: 3px solid transparent;
                display: flex;
                flex-direction: column;
                gap: 2px;
                transition: background-color 0.12s ease, border-left-color 0.12s ease;
                user-select: none;
            }
            .lansam-cmd-item:last-child {
                border-bottom: none;
            }
            .lansam-cmd-item.active {
                background: linear-gradient(90deg, rgba(212, 175, 55, 0.22) 0%, rgba(68, 42, 24, 0.28) 100%);
                border-left-color: #ffd75a;
            }
            #lansam-modal-ok:hover {
                background: linear-gradient(180deg, #5a3820 0%, #3a2315 100%) !important;
                border-color: #ffe680 !important;
                color: #fff3b0 !important;
                box-shadow: 0 0 12px rgba(255, 210, 80, 0.35);
            }
            #lansam-modal-cancel:hover {
                background: #26324d !important;
                border-color: #9bd0ff !important;
                color: #e1f2ff !important;
            }
        `;
        document.head.appendChild(style);
    }

    // Ouvre la console de commandes depuis keyTyped() de sketch.js
    ouvrirConsole() {
        this.ouvrirBoiteDeDialogue("Entrez une commande :", (reponse) => {
            if (reponse === null || reponse === undefined) return;
            this.consle = String(reponse).trim();
            if (this.consle !== "") {
                this.executerCommande(this.consle);
            }
        });
    }

    // Place directement le jeu sur le numéro de vague demandé (vagues normales de CONFIG_VAGUES et vagues infinies via vInf)
    _allerALaVague(numeroVague) {
        if (typeof v === "undefined" || typeof CONFIG_VAGUES === "undefined") return;

        if (typeof CONFIG_VAGUES_PRIORITAIRES !== "undefined") {
            CONFIG_VAGUES_PRIORITAIRES = [];
        }
        if (typeof nVagueApresPrioritaires !== "undefined") {
            nVagueApresPrioritaires = 0;
        }

        let maxVague = (typeof modeVague !== "undefined" && modeVague === 1)
            ? CONFIG_VAGUES.length
            : Infinity;
        let cible = constrain(numeroVague, 1, maxVague);

        if (typeof ui !== "undefined" && ui) {
            ui.fin = false;
        }
        if (typeof victoireJeu !== "undefined" && victoireJeu) {
            victoireJeu.reset();
        }
        jeuTermine = false;

        v.tabEnnemi = [];
        v.tabTombes = [];
        v.tabEnnemiViv = [];
        v.ennemisRestants = 0;

        v.pause = true;
        v.vagueTerminee = true;

        if (cible <= CONFIG_VAGUES.length) {
            // Si on revient d'une vague infinie vers les vagues de CONFIG_VAGUES, on repasse modeVague à 0 et on vide vInf
            if (typeof modeVague !== "undefined" && modeVague === 2) {
                modeVague = 0;
                vInf = null;
            }
            let cfg = CONFIG_VAGUES[cible - 1];
            initSpawn(cible, cfg.quantites, cfg.delaiMin, cfg.delaiMax);
        } else {
            // Recalcule la vague infinie cible (vInf.update() incrémente v.nVague, donc on part de cible - 1)
            if (typeof vInf === "undefined" || !vInf) {
                vInf = new VInfinie();
            }
            vInf.sauvegardeChargee = true;
            modeVague = 2;
            v.nVague = cible - 1;
            vInf.vagueInitie = false;
            vInf.update();
            initSpawn(v.nVague, vInf.configVagueGEN, vInf.dernVDEV.delaiMin, vInf.dernVDEV.delaiMax);
        }
    }

    // Retrouve l'ID d'une capacité (1 = Dégats supérieurs, 2 = Folie) depuis son nom ou son numéro
    _resoudreTypeCapacite(nomCapacite) {
        let brut = String(nomCapacite || "").trim();
        if (!brut) return null;

        let norm = this._normaliserTexte(brut);
        let nomsDisponibles = (typeof capaciteJoueur !== "undefined" && capaciteJoueur && Array.isArray(capaciteJoueur.tabNiveauxNoms))
            ? capaciteJoueur.tabNiveauxNoms
            : ["Dégats supérieurs", "Folie"];

        for (let i = 0; i < nomsDisponibles.length; i++) {
            let nomRef = this._normaliserTexte(nomsDisponibles[i]);
            if (norm === nomRef || norm === String(i + 1) || nomRef.includes(norm)) {
                return i + 1;
            }
        }
        return null;
    }

    // Applique une capacité directement au niveau maximum sur une instance de Capacite (capacites.js)
    _appliquerCapaciteSurObjet(capObj, typeCapacite) {
        if (!capObj) return;

        let valeurs = (capObj.valeursParType && capObj.valeursParType[typeCapacite]) || [];
        let niveauMax = valeurs.length > 0 ? valeurs.length : 1;

        let indexExistant = capObj.tabTypes.indexOf(typeCapacite);
        if (indexExistant !== -1) {
            capObj.tabNiveaux[indexExistant] = niveauMax;
        } else {
            capObj.tabTypes.push(typeCapacite);
            capObj.tabNiveaux.push(niveauMax);
        }

        capObj.mettreajour();
    }

    // Retrouve l'ID d'une tourelle (1 à 8) depuis son nom complet, sans préfixe "tourelle" ou numéro
    _resoudreTypeTourelle(nomTourelle) {
        let brut = String(nomTourelle || "").trim();
        if (!brut) return null;

        let norm = this._normaliserTexte(brut);
        let listeNoms = (typeof tabNoms !== "undefined" && Array.isArray(tabNoms))
            ? tabNoms
            : [
                "Tourelle classique",
                "Tourelle minigun",
                "Tourelle rotative",
                "Tourelle laser",
                "Tourelle sniper",
                "Générateur de pièges",
                "Tourelle bombardier",
                "Tourelle lance-flammes"
            ];

        for (let i = 0; i < listeNoms.length; i++) {
            let nomRef = this._normaliserTexte(listeNoms[i]);
            let nomSansPrefixe = nomRef.replace(/^tourelle\s+/, "");
            if (
                norm === nomRef ||
                norm === nomSansPrefixe ||
                norm === String(i + 1) ||
                nomRef.includes(norm)
            ) {
                return i + 1;
            }
        }
        return null;
    }

    // Exécute la commande saisie par le joueur
    executerCommande(commande) {
        let cmd = String(commande || "").trim();

        // 1. newGame > Réinitialise toute la partie via newGame() dans sketch.js
        if (cmd === "newGame") {
            if (typeof newGame === "function") {
                newGame();
            }
            return;
        }

        // 2. toWave/next > Vide les ennemis actuels et passe à la vague suivante (prioritaire, normale ou fin de mode 1)
        if (cmd === "toWave/next") {
            v.tabEnnemi = [];
            v.tabTombes = [];
            v.tabEnnemiViv = [];
            v.ennemisRestants = 0;

            v.pause = true;
            v.vagueTerminee = true;

            if (typeof CONFIG_VAGUES_PRIORITAIRES !== "undefined" && Array.isArray(CONFIG_VAGUES_PRIORITAIRES) && CONFIG_VAGUES_PRIORITAIRES.length > 0) {
                CONFIG_VAGUES_PRIORITAIRES.shift();

                if (CONFIG_VAGUES_PRIORITAIRES.length > 0) {
                    let cfgPrioSuivante = CONFIG_VAGUES_PRIORITAIRES[0];
                    initSpawn(v.nVague, cfgPrioSuivante.quantites, cfgPrioSuivante.delaiMin, cfgPrioSuivante.delaiMax);
                } else {
                    let vagueCible = (typeof nVagueApresPrioritaires !== "undefined" && nVagueApresPrioritaires > 0)
                        ? nVagueApresPrioritaires
                        : (v.nVague > 0 ? v.nVague : 1);
                    nVagueApresPrioritaires = 0;
                    this._allerALaVague(vagueCible);
                }
                return;
            }

            if (v.nVague >= 0 && v.nVague < CONFIG_VAGUES.length) {
                let cfgSuivante = CONFIG_VAGUES[v.nVague];
                initSpawn(v.nVague + 1, cfgSuivante.quantites, cfgSuivante.delaiMin, cfgSuivante.delaiMax);
            } else if (v.nVague >= CONFIG_VAGUES.length) {
                ui.verifFin = true;
                if (typeof modeVague !== "undefined" && modeVague == 1 && victoireJeu) {
                    victoireJeu.demarrer();
                }
            }
            return;
        }

        // 3. toWave/before > Retourner à la vague précédente
        if (cmd === "toWave/before") {
            let vaguePrecedente = v.nVague > 1 ? v.nVague - 1 : 1;
            this._allerALaVague(vaguePrecedente);
            return;
        }

        // 4. toWave/[NUMERO] > Aller à la vague [NUMERO]
        if (cmd.startsWith("toWave/")) {
            let arg = cmd.substring("toWave/".length).trim();
            let numero = parseInt(arg, 10);
            if (!isNaN(numero) && numero >= 1) {
                this._allerALaVague(numero);
            }
            return;
        }

        // 5. reload/map > Régénère le terrain et réinitialise la brume (terrain.js)
        if (cmd === "reload/map") {
            if (typeof terrain !== "undefined" && terrain) {
                terrain.regenerer();
            }
            if (typeof brume !== "undefined" && brume) {
                brume = new BrumeManager(largeurTerrain(), height);
            }
            return;
        }

        // 6. reload/all > Recharge complètement la page du navigateur
        if (cmd === "reload/all") {
            window.location.reload();
            return;
        }

        // 7. get/ability/all/[NOM_CAPACITE] > Applique la capacité au niveau max sur capaciteJoueur et toutes les tourelles
        if (cmd.startsWith("get/ability/all/")) {
            let nomCapacite = cmd.substring("get/ability/all/".length).trim();
            let typeCapacite = this._resoudreTypeCapacite(nomCapacite);
            if (typeCapacite !== null) {
                if (!capaciteJoueur) {
                    capaciteJoueur = new Capacite(1, 0, null);
                }
                this._appliquerCapaciteSurObjet(capaciteJoueur, typeCapacite);

                for (let i = 0; i < tabTourelles.length; i++) {
                    if (!tabCapacites[i]) {
                        tabCapacites[i] = new Capacite(2, tabTourelles[i].position, tabTourelles[i]);
                    }
                    this._appliquerCapaciteSurObjet(tabCapacites[i], typeCapacite);
                }
            }
            return;
        }

        // 8. spawn/towers/onEmpy/[NOM_TOURELLE] (ou onEmpty) > Remplit tous les emplacements libres (tabSlotsDispo) avec cette tourelle
        if (cmd.startsWith("spawn/towers/onEmpy/") || cmd.startsWith("spawn/towers/onEmpty/")) {
            let prefixe = cmd.startsWith("spawn/towers/onEmpy/") ? "spawn/towers/onEmpy/" : "spawn/towers/onEmpty/";
            let nomTourelle = cmd.substring(prefixe.length).trim();
            let typeTourelle = this._resoudreTypeTourelle(nomTourelle);

            if (typeTourelle !== null && Array.isArray(tabSlotsDispo)) {
                let slotsLibres = [...tabSlotsDispo];
                for (let cle of slotsLibres) {
                    let colonne = Math.floor(cle / 10);
                    let ligne = cle % 10;
                    let nouvelleTourelle = new Tourelle(typeTourelle, ligne, colonne);
                    tabTourelles.push(nouvelleTourelle);
                    tabCapacites.push(new Capacite(2, ligne, nouvelleTourelle));
                }
                tabSlotsDispo.length = 0;
            }
            return;
        }

        // 9. spawn/towers/replaceAll/[NOM_TOURELLE] > Vide les tourelles actuelles et remplit les 40 slots (5 colonnes × 8 lignes) avec cette tourelle
        if (cmd.startsWith("spawn/towers/replaceAll/")) {
            let nomTourelle = cmd.substring("spawn/towers/replaceAll/".length).trim();
            let typeTourelle = this._resoudreTypeTourelle(nomTourelle);

            if (typeTourelle !== null) {
                tabTourelles = [];
                tabCapacites = [];
                tabSlotsDispo.length = 0;

                for (let colonne = 0; colonne < NB_COLONNES_TOURELLES; colonne++) {
                    for (let slot = 1; slot <= NB_LIGNES_TOURELLES; slot++) {
                        let nouvelleTourelle = new Tourelle(typeTourelle, slot, colonne);
                        tabTourelles.push(nouvelleTourelle);
                        tabCapacites.push(new Capacite(2, slot, nouvelleTourelle));
                    }
                }
            }
            return;
        }

        // 10. losingStreak > Met vieMur à 0 et lance la cinématique et l'écran de défaite (defaite.js)
        if (cmd === "losingStreak") {
            if (typeof magasins !== "undefined" && magasins && typeof magasins.annulerPlacement === "function") {
                magasins.annulerPlacement();
            }
            if (typeof menu !== "undefined" && menu) {
                menu.feOuverte = 0;
            }
            if (typeof victoireJeu !== "undefined" && victoireJeu) {
                victoireJeu.reset();
            }
            if (typeof ui !== "undefined" && ui) {
                ui.fin = false;
            }
            vieMur = 0;
            if (typeof defaiteJeu !== "undefined" && defaiteJeu) {
                defaiteJeu.reset();
                defaiteJeu.demarrer();
            }
            return;
        }

        // 11. victoryStreak > Passe ui.fin à true et lance la cinématique et l'écran de victoire (victoire.js)
        if (cmd === "victoryStreak") {
            if (typeof magasins !== "undefined" && magasins && typeof magasins.annulerPlacement === "function") {
                magasins.annulerPlacement();
            }
            if (typeof menu !== "undefined" && menu) {
                menu.feOuverte = 0;
            }
            if (typeof defaiteJeu !== "undefined" && defaiteJeu) {
                defaiteJeu.reset();
            }
            if (typeof vieMur !== "undefined" && vieMur < 1) {
                vieMur = 1;
            }
            if (typeof ui !== "undefined" && ui) {
                ui.verifFin = false;
                ui.fin = true; // Active directement l'affichage de victoireJeu dans ui.js
            }
            if (typeof victoireJeu !== "undefined" && victoireJeu) {
                victoireJeu.reset();
                victoireJeu.demarrer();
            }
            return;
        }

        // 12. delete/backup/are-you-sure/confirm/deletion > Supprime définitivement le fichier JSON et localStorage de sauvegarde
        if (cmd === "delete/backup/are-you-sure/confirm/deletion") {
            if (typeof gestionSauvegarde !== "undefined" && gestionSauvegarde && typeof gestionSauvegarde.supprimerSauvegardeDev === "function") {
                gestionSauvegarde.supprimerSauvegardeDev();
            } else {
                try {
                    if (typeof window !== "undefined" && window.LansamSaves && typeof window.LansamSaves.supprimer === "function") {
                        window.LansamSaves.supprimer("lansam_sauvegarde");
                    }
                    if (typeof localStorage !== "undefined") {
                        localStorage.removeItem("lansam_sauvegarde");
                    }
                } catch (err) {
                    console.error("Erreur lors de la suppression de la sauvegarde :", err);
                }

                if (typeof popupModeAffiche !== "undefined") popupModeAffiche = false;
                if (typeof modeVague !== "undefined") modeVague = 0;
                if (typeof CONFIG_VAGUES_PRIORITAIRES !== "undefined") CONFIG_VAGUES_PRIORITAIRES = [];
                if (typeof nVagueApresPrioritaires !== "undefined") nVagueApresPrioritaires = 0;
                if (typeof v !== "undefined" && v) v.nVague = 1;
                if (typeof vInf !== "undefined" && vInf) {
                    vInf.sauvegarde = null;
                    vInf.sauvegardeChargee = true;
                }
            }

            if (typeof ui !== "undefined" && ui && typeof ui.afficherPopup === "function") {
                ui.afficherPopup({
                    titre: "Sauvegarde supprimée",
                    message: "La sauvegarde a bien été supprimée. Recharge le jeu pour repartir comme un nouveau joueur.",
                    texteAnnuler: "Fermer",
                    texteConfirmer: "Recharger",
                    onConfirmer: () => {
                        window.location.reload();
                    }
                });
            }
            return;
        }
    }

    // Construit dynamiquement la liste des suggestions selon ce que tape le joueur
    _obtenirSuggestions(saisieBrute) {
        let texte = String(saisieBrute || "").trim();
        let texteNorm = this._normaliserTexte(texte);

        // Sous-suggestions automatiques pour les paramètres des commandes
        if (texteNorm.startsWith("towave/")) {
            let fin = texte.substring("toWave/".length);
            let nbVagues = (typeof CONFIG_VAGUES !== "undefined") ? CONFIG_VAGUES.length : 8;
            let sousCmds = [
                { nom: "toWave/next", insertion: "toWave/next", description: "Passer la vague" },
                { nom: "toWave/before", insertion: "toWave/before", description: "Retourner à la vague précédente" }
            ];
            for (let n = 1; n <= nbVagues; n++) {
                sousCmds.push({
                    nom: `toWave/${n}`,
                    insertion: `toWave/${n}`,
                    description: `Aller à la vague ${n}`
                });
            }
            let finNorm = this._normaliserTexte(fin);
            return sousCmds.filter((c) => this._normaliserTexte(c.nom).includes(finNorm));
        }

        if (texteNorm.startsWith("get/ability/all/")) {
            let finNorm = this._normaliserTexte(texte.substring("get/ability/all/".length));
            let nomsCap = (typeof capaciteJoueur !== "undefined" && capaciteJoueur && Array.isArray(capaciteJoueur.tabNiveauxNoms))
                ? capaciteJoueur.tabNiveauxNoms
                : ["Dégats supérieurs", "Folie"];

            return nomsCap
                .map((cap) => ({
                    nom: `get/ability/all/${cap}`,
                    insertion: `get/ability/all/${cap}`,
                    description: `Appliquer "${cap}" sur toutes les tourelles et le joueur`
                }))
                .filter((c) => this._normaliserTexte(c.nom).includes(finNorm));
        }

        if (texteNorm.startsWith("spawn/towers/onempy/") || texteNorm.startsWith("spawn/towers/onempty/")) {
            let prefixeOrig = texteNorm.startsWith("spawn/towers/onempy/") ? "spawn/towers/onEmpy/" : "spawn/towers/onEmpty/";
            let finNorm = this._normaliserTexte(texte.substring(prefixeOrig.length));
            let nomsTourelles = (typeof tabNoms !== "undefined" && Array.isArray(tabNoms)) ? tabNoms : [];

            return nomsTourelles
                .map((tNom) => ({
                    nom: `${prefixeOrig}${tNom}`,
                    insertion: `${prefixeOrig}${tNom}`,
                    description: `Remplir les slots vides avec : ${tNom}`
                }))
                .filter((c) => this._normaliserTexte(c.nom).includes(finNorm));
        }

        if (texteNorm.startsWith("spawn/towers/replaceall/")) {
            let finNorm = this._normaliserTexte(texte.substring("spawn/towers/replaceAll/".length));
            let nomsTourelles = (typeof tabNoms !== "undefined" && Array.isArray(tabNoms)) ? tabNoms : [];

            return nomsTourelles
                .map((tNom) => ({
                    nom: `spawn/towers/replaceAll/${tNom}`,
                    insertion: `spawn/towers/replaceAll/${tNom}`,
                    description: `Remplacer toutes les tourelles par : ${tNom}`
                }))
                .filter((c) => this._normaliserTexte(c.nom).includes(finNorm));
        }

        if (!texteNorm) {
            return [...this.listeCommandes];
        }

        return this.listeCommandes.filter((cmd) => {
            let nomNorm = this._normaliserTexte(cmd.nom);
            let descNorm = this._normaliserTexte(cmd.description);
            return nomNorm.startsWith(texteNorm) || nomNorm.includes(texteNorm) || descNorm.includes(texteNorm);
        });
    }

    // Met le jeu en pause (noLoop) et affiche la fenêtre HTML de la console
    ouvrirBoiteDeDialogue(message, callback) {
        if (this.consoleOuvert == false) {
            noLoop();
            this.consoleOuvert = true;

            let indexSelection = 0;
            let suggestionsActuelles = [...this.listeCommandes];

            // 1. Conteneur sombre avec flou d'arrière-plan
            let overlay = document.createElement('div');
            overlay.style.position = 'fixed';
            overlay.style.top = '0';
            overlay.style.left = '0';
            overlay.style.width = '100vw';
            overlay.style.height = '100vh';
            overlay.style.backgroundColor = 'rgba(6, 8, 15, 0)';
            overlay.style.backdropFilter = 'blur(0px)';
            overlay.style.WebkitBackdropFilter = 'blur(0px)';
            overlay.style.display = 'flex';
            overlay.style.justifyContent = 'center';
            overlay.style.alignItems = 'center';
            overlay.style.zIndex = '99999';
            overlay.style.transition = 'all 0.12s ease-in-out';

            // 2. Fenêtre modale de la console
            let modal = document.createElement('div');
            modal.style.background = 'linear-gradient(180deg, #161a2b 0%, #0e111d 100%)';
            modal.style.color = '#f0e6cc';
            modal.style.padding = '20px 24px';
            modal.style.borderRadius = '10px';
            modal.style.border = '2px solid #d4af37';
            modal.style.boxShadow = '0 0 0 1px rgba(255, 220, 110, 0.25) inset, 0 14px 40px rgba(0, 0, 0, 0.85), 0 0 24px rgba(212, 175, 55, 0.18)';
            modal.style.width = '450px';
            modal.style.maxWidth = '92vw';
            modal.style.fontFamily = 'Georgia, serif';
            modal.style.transform = 'scale(0.95)';
            modal.style.opacity = '0';
            modal.style.transition = 'all 0.12s ease-in-out';

            modal.innerHTML = `
                <div style="text-align: center; margin-bottom: 12px;">
                    <div style="font-size: 16px; font-weight: bold; letter-spacing: 2px; color: #ffe073; text-shadow: 0 2px 6px rgba(0,0,0,0.8);">
                        Console
                    </div>
                    <div style="display: flex; align-items: center; justify-content: center; gap: 8px; margin-top: 6px;">
                        <span style="height: 1px; width: 70px; background: linear-gradient(90deg, transparent, #d4af37);"></span>
                        <span style="color: #ffd75a; font-size: 10px;">◆</span>
                        <span style="height: 1px; width: 70px; background: linear-gradient(90deg, #d4af37, transparent);"></span>
                    </div>
                </div>

                <p style="font-size: 13.5px; color: #d7ccb2; margin-top: 0; margin-bottom: 10px;">${message}</p>

                <input type="text" id="lansam-modal-input" autocomplete="off" placeholder="Tapez ou cliquez sur une commande..."
                    style="width: 100%; padding: 9px 11px; box-sizing: border-box; background: #090b13; color: #ffe699; font-family: Consolas, 'Courier New', monospace; font-size: 13.5px; border: 1.5px solid rgba(212, 175, 55, 0.55); border-radius: 6px; margin-bottom: 10px; outline: none;" />

                <div style="font-size: 11px; color: #b8ad94; margin-bottom: 6px; display: flex; justify-content: space-between; font-family: sans-serif;">
                    <span>Commandes disponibles :</span>
                    <span>Clic / Tab : saisir · ↑↓ : naviguer</span>
                </div>

                <div id="lansam-modal-suggestions"
                    style="max-height: 175px; overflow-y: auto; background: #0c0f1a; border: 1px solid rgba(212, 175, 55, 0.38); border-radius: 6px; margin-bottom: 16px;">
                </div>

                <div style="display: flex; justify-content: flex-end; gap: 10px;">
                    <button id="lansam-modal-cancel"
                        style="padding: 7px 15px; background: #1a2236; color: #b9d7f5; border: 1.5px solid rgba(115, 165, 215, 0.55); border-radius: 6px; cursor: pointer; font-family: Georgia, serif; font-size: 13.5px; transition: all 0.15s ease;">
                        Annuler
                    </button>
                    <button id="lansam-modal-ok"
                        style="padding: 7px 18px; background: linear-gradient(180deg, #442a18 0%, #2c1b12 100%); color: #ffde73; border: 1.5px solid #d4af37; border-radius: 6px; cursor: pointer; font-family: Georgia, serif; font-size: 13.5px; font-weight: bold; transition: all 0.15s ease;">
                        Exécuter
                    </button>
                </div>
            `;

            overlay.appendChild(modal);
            document.body.appendChild(overlay);

            // Empêche les événements clavier et souris de remonter jusqu'à p5.js (sketch.js)
            const evenementsBloques = [
                'keydown', 'keypress', 'keyup',
                'click', 'dblclick', 'mousedown', 'mouseup', 'mousemove', 'contextmenu',
                'touchstart', 'touchmove', 'touchend'
            ];
            evenementsBloques.forEach((typeEvt) => {
                overlay.addEventListener(typeEvt, (e) => {
                    e.stopPropagation();
                });
            });

            // Animation d'ouverture
            requestAnimationFrame(() => {
                overlay.style.backgroundColor = 'rgba(6, 8, 15, 0.55)';
                overlay.style.backdropFilter = 'blur(5px)';
                overlay.style.WebkitBackdropFilter = 'blur(5px)';
                modal.style.transform = 'scale(1)';
                modal.style.opacity = '1';
            });

            let input = document.getElementById('lansam-modal-input');
            let suggestionsBox = document.getElementById('lansam-modal-suggestions');

            // Permet le défilement à la molette dans la liste sans déclencher mouseWheel() dans sketch.js
            const gererMoletteSuggestions = (e) => {
                e.stopPropagation();
                let delta = e.deltaY;
                if (e.deltaMode === 1) delta *= 24;
                else if (e.deltaMode === 2) delta *= suggestionsBox.clientHeight;
                suggestionsBox.scrollTop += delta;
            };
            suggestionsBox.addEventListener('wheel', gererMoletteSuggestions, { passive: false });
            overlay.addEventListener('wheel', (e) => {
                if (suggestionsBox.contains(e.target)) {
                    gererMoletteSuggestions(e);
                }
            }, { passive: false });

            // Met à jour uniquement la surbrillance sans recréer les éléments DOM
            const majSurbrillance = (scrollerVersSelection = false) => {
                let items = suggestionsBox.querySelectorAll('.lansam-cmd-item');
                items.forEach((el, idx) => {
                    if (idx === indexSelection) {
                        el.classList.add('active');
                        if (scrollerVersSelection) {
                            el.scrollIntoView({ block: 'nearest' });
                        }
                    } else {
                        el.classList.remove('active');
                    }
                });
            };

            // Écrit la commande dans l'input et place le curseur à la fin
            const insererCommandeDansInput = (texteAInserer) => {
                input.value = texteAInserer;
                input.focus();
                input.setSelectionRange(texteAInserer.length, texteAInserer.length);
            };

            // Construit et filtre la liste des commandes sous le champ de saisie
            const majSuggestions = () => {
                suggestionsActuelles = this._obtenirSuggestions(input.value);

                if (indexSelection >= suggestionsActuelles.length) {
                    indexSelection = 0;
                }

                suggestionsBox.innerHTML = "";

                if (suggestionsActuelles.length === 0) {
                    let vide = document.createElement('div');
                    vide.style.padding = '10px 12px';
                    vide.style.fontSize = '12.5px';
                    vide.style.color = '#8b8370';
                    vide.style.fontStyle = 'italic';
                    vide.textContent = "Aucune commande correspondante";
                    suggestionsBox.appendChild(vide);
                    return;
                }

                suggestionsActuelles.forEach((cmd, idx) => {
                    let item = document.createElement('div');
                    item.className = 'lansam-cmd-item' + (idx === indexSelection ? ' active' : '');

                    item.innerHTML = `
                        <span style="font-family: Consolas, 'Courier New', monospace; font-size: 13px; color: #ffd75a; font-weight: bold;">${cmd.nom}</span>
                        <span style="font-family: sans-serif; font-size: 11.5px; color: #c7bfa8;">${cmd.description}</span>
                    `;

                    item.addEventListener('mouseenter', () => {
                        indexSelection = idx;
                        majSurbrillance(false);
                    });

                    // Au clic : écrit automatiquement la commande (ou son préfixe si elle attend un paramètre)
                    item.addEventListener('mousedown', (e) => {
                        e.preventDefault();
                        indexSelection = idx;
                        let texteCible = cmd.insertion || cmd.nom;
                        insererCommandeDansInput(texteCible);
                        majSuggestions();
                    });

                    // Double-clic : exécute directement si la commande est complète
                    item.addEventListener('dblclick', () => {
                        let texteCible = cmd.insertion || cmd.nom;
                        insererCommandeDansInput(texteCible);
                        if (!texteCible.endsWith("/")) {
                            document.getElementById('lansam-modal-ok').click();
                        }
                    });

                    suggestionsBox.appendChild(item);
                });
            };

            majSuggestions();

            // Focus direct sur le champ de texte et nettoyage du '/' ou ':' qui a ouvert la console
            input.focus();
            setTimeout(() => {
                input.value = "";
                majSuggestions();
            }, 10);

            input.oninput = () => {
                indexSelection = 0;
                majSuggestions();
            };

            // Fermeture animée et relance de la boucle p5.js (loop)
            const fermerDialogue = (valeurRetour) => {
                overlay.style.backgroundColor = 'rgba(6, 8, 15, 0)';
                overlay.style.backdropFilter = 'blur(0px)';
                overlay.style.WebkitBackdropFilter = 'blur(0px)';
                modal.style.transform = 'scale(0.95)';
                modal.style.opacity = '0';

                setTimeout(() => {
                    if (overlay.parentNode) {
                        document.body.removeChild(overlay);
                    }
                    loop();
                    this.consoleOuvert = false;
                    if (callback) callback(valeurRetour);
                }, 120);
            };

            document.getElementById('lansam-modal-ok').onclick = function () {
                fermerDialogue(input.value);
            };

            document.getElementById('lansam-modal-cancel').onclick = function () {
                fermerDialogue(null);
            };

            // Navigation clavier, autocomplétion avec Tab et validation avec Entrée / Échap
            input.onkeydown = function (e) {
                if (e.key === 'Tab') {
                    e.preventDefault();
                    if (suggestionsActuelles.length > 0) {
                        let cmdChoisie = suggestionsActuelles[indexSelection];
                        insererCommandeDansInput(cmdChoisie.insertion || cmdChoisie.nom);
                        majSuggestions();
                    }
                } else if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    if (suggestionsActuelles.length > 0) {
                        indexSelection = (indexSelection + 1) % suggestionsActuelles.length;
                        majSurbrillance(true);
                    }
                } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    if (suggestionsActuelles.length > 0) {
                        indexSelection = (indexSelection - 1 + suggestionsActuelles.length) % suggestionsActuelles.length;
                        majSurbrillance(true);
                    }
                } else if (e.key === 'Enter') {
                    document.getElementById('lansam-modal-ok').click();
                } else if (e.key === 'Escape') {
                    document.getElementById('lansam-modal-cancel').click();
                }
            };
        }
    }
}

// Fonction globale de compatibilité si appelée directement sans passer par l'instance commandes
function ouvrirBoiteDeDialogue(message, callback) {
    if (typeof commandes !== "undefined" && commandes) {
        commandes.ouvrirBoiteDeDialogue(message, callback);
    }
}