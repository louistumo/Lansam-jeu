// Gère à la fois l'apparition périodique des minerais sur la carte (mode gestion = true, instancié dans sketch.js)
// et chaque minerai ramassable individuel (mode gestion = false) qui alimente mineraisJoueur (sketch.js / magasin.js)
class Minerai {
	constructor(gestion, typeMinerai, divisionTaille, imgMinerai, X, Y) {
		// true = gestionnaire global (mineraiGestion dans sketch.js) | false = minerai individuel au sol
		this.gestion = gestion;

		// Identifiant du minerai : 0 = gestionnaire, 1 = Acier, 2 = Minerai de diamant
		this.typeMinerai = typeMinerai;
		this.nomMinerai = "";
		this.imgMinerai = imgMinerai;
		this.tempsResteInit = 60; // Durée de vie par défaut en secondes (écrasée selon le type ci-dessous)

		// Compteur de frames (base 60 FPS, pondéré par deltemps) pour l'apparition ou la disparition
		this.chrono = 0;

		// Coordonnées d'affichage sur le terrain
		this.x = X;
		this.y = Y;

		// Facteurs de réduction appliqués à imgMinerai.width (et imgMinerai.height lors du clic dans sketch.js)
		this.w = divisionTaille;
		this.h = divisionTaille;

		// États de ramassage (passé à true dans mouseClicked() de sketch.js) et d'expiration
		this.recupere = false;
		this.survolMinerai = false; // Propriété non utilisée (le survol est géré localement dans afficher())
		this.detruit = false;

		// Tableaux hérités non utilisés (le stock du joueur est géré par mineraisJoueur dans sketch.js)
		this.tabMineraisJoueur = [];
		this.mineraisCrees = [];
		this.mineraisX = [];
		this.mineraisY = [];

		// Messages "+ 1 ..." et leur durée d'affichage (lus dans ui.js en bas à gauche de l'écran)
		this.notificationMineraisRamasses = [];
		this.notificationTemps = [];

		// Configuration selon le rôle ou le type de minerai
		if (this.typeMinerai == 0) {
			// Récupère les tableaux de configuration définis dans sketch.js
			this.tabImagesMinerais = imgMinerais;
			this.tabRareteMinerais = rareteMinerais;
			this.tabTaillesMinerais = divisionTailleMinerais;

			// Liste des minerais actifs au sol (parcourue dans mouseClicked() de sketch.js pour le ramassage)
			this.minerais = [];
		} else if (this.typeMinerai == 1) {
			this.nomMinerai = "Acier"
			this.tempsResteInit = 20; // Disparaît après 20 secondes s'il n'est pas ramassé
		} else if (this.typeMinerai == 2) {
			this.nomMinerai = "Minerai de diamant"
			this.tempsResteInit = 30; // Disparaît après 30 secondes s'il n'est pas ramassé
		}
	}

	// Fait apparaître de nouveaux minerais toutes les 3 secondes, met à jour les notifications et gère les minerais au sol
	// Appelée à chaque frame dans jeu() de sketch.js via mineraiGestion
	gestionMinerais() {
		if (this.gestion == true && v.pause == false) {
			this.chrono += 1 * deltemps * vitJeu;

			// Synchronise les références avec les assets chargés dans chargerImages() de sketch.js
			this.tabImagesMinerais = imgMinerais;
			this.tabRareteMinerais = rareteMinerais;
			this.tabTaillesMinerais = divisionTailleMinerais;

			// Toutes les 180 frames (3 secondes à 60 FPS), tente de faire apparaître un minerai
			if (this.chrono >= delaiMinerai()) {
				this.chrono = 0;

				let mineraiSpawn = tirerMinerai();

				if (mineraiSpawn != false) {
					// Choisit une position aléatoire en évitant la zone des 5 colonnes de tourelles (de largeurTerrain() - 440 à largeurTerrain() - 160) :
					// tirage uniforme sur la zone à gauche des tourelles et sur la bande entre les tourelles et le bord droit
					let xGaucheMin = 20;
					let xGaucheMax = xSlotTourelle(NB_COLONNES_TOURELLES - 1) - 40;
					let xDroiteMin = largeurTerrain() - 160;
					let xDroiteMax = largeurTerrain() - 30;
					let largeurGauche = xGaucheMax - xGaucheMin;
					let tirage = random(0, largeurGauche + (xDroiteMax - xDroiteMin));
					let xr = tirage < largeurGauche ? xGaucheMin + tirage : xDroiteMin + (tirage - largeurGauche);

					this.minerais[this.minerais.length] = new Minerai(false, mineraiSpawn, this.tabTaillesMinerais[mineraiSpawn - 1], this.tabImagesMinerais[mineraiSpawn - 1], round(xr), round(random(80, height - 10)))
				}
			}

			// Décrémente la durée d'affichage des notifications de ramassage et supprime celles qui sont terminées
			for (let i = this.notificationMineraisRamasses.length - 1; i >= 0; i--) {
				if (this.notificationTemps[i] <= 0) {
					this.notificationTemps.splice(i, 1);
					this.notificationMineraisRamasses.splice(i, 1);
				} else {
					this.notificationTemps[i] -= 1 * deltemps * vitJeu
				}
			}

			// Affiche chaque minerai encore actif ou le retire du tableau (en créant une notification s'il a été ramassé)
			for (let i = this.minerais.length - 1; i >= 0; i--) {
				if (this.minerais[i].detruit == false && this.minerais[i].recupere == false) {
					this.minerais[i].afficher();
				} else {
					if (this.minerais[i].recupere == true) {
						this.notificationMineraisRamasses[this.notificationMineraisRamasses.length] = "+ " + multiplicateurRecolte() + " " + this.minerais[i].nomMinerai
						this.notificationTemps[this.notificationTemps.length] = 60
					}
					this.minerais.splice(i, 1);
				}
			}
		}
	}

	// Gère la durée de vie d'un minerai au sol, sa surbrillance au survol (via verifierClicFormePrecise() de sketch.js) et son rendu
	afficher() {
		if (this.gestion == false) {
			this.chrono += 1 * deltemps * vitJeu

			// Marque le minerai comme détruit une fois son temps d'affichage écoulé
			if (this.chrono > this.tempsResteInit * 60) {
				this.detruit = true;
			}

			push(); // Sauvegarde l'état du dessin

			imageMode(CENTER);

			// Vérifie si la souris survole précisément un pixel non transparent du minerai
			let survolRocher = verifierClicFormePrecise(this.imgMinerai, this.x + scrollTerrain, this.y, this.imgMinerai.width / this.w, this.imgMinerai.width / this.h);

			if (survolRocher) {
				// Active une lueur blanche autour du minerai au survol
				drawingContext.shadowBlur = 12;
				drawingContext.shadowColor = "white";
			}

			// Affiche l'image du minerai
			image(this.imgMinerai, this.x + scrollTerrain, this.y, this.imgMinerai.width / this.w, this.imgMinerai.width / this.h);

			pop(); // Restaure l'état du dessin (enlève l'ombre pour le reste du jeu)
		}
	}
}

// Tire au sort le type de minerai à faire apparaître (seuils codés en dur, reprenant rareteMinerais = [20, 12] de sketch.js) :
// 20 % de chances pour l'Acier (1), 12 % pour le Diamant (2), 68 % d'aucun spawn (false)
function tirerMinerai() {
	let chance = random(0, 100)
	let r = ratio("recolte", "chance");
	let diamant = 12 + 38 * r; // 12 % -> jusqu'à 50 %

	if (chance < diamant) {
		return 2;
	} else if (chance < diamant + 20) {
		return 1;
	} else {
		return false;
	}
}