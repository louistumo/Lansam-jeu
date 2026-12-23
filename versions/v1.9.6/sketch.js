// Canvas blanc en plein écran : c'est ici que tu dessines ton jeu.
function setup() {
  createCanvas(windowWidth, windowHeight);
  const journal = new Journal();
  new SystemeMaj(journal).demarrer();
}

function draw() {
  background(255);

  console.log("mamamamammamamamamammamamamamam")
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}
