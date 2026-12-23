# LIS-MOI
# > Pour compiler, ouvrir le dossier "Code (pour Louis et Batniplayer)" avec le terminal, et entrer la commande " .\creer_exe.ps1 " (sans les guillemets), puis attendre (c'est très long).

# ============================================================
# Compilation, protection et création de l'installateur Lansam
# (Obfuscation + Bytecode V8 .jsc + Archive app.asar + Setup.exe)
# ============================================================

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

# Fonction capable de supprimer les dossiers dépassant la limite Windows de 260 caractères
function Supprimer-DossierLong {
  param([string]$Chemin)
  if (-not (Test-Path -LiteralPath $Chemin)) { return }
  try { Remove-Item -LiteralPath $Chemin -Recurse -Force -ErrorAction SilentlyContinue } catch { }
  if (Test-Path -LiteralPath $Chemin) {
    # Chemins trop longs : on "synchronise" un dossier vide par-dessus avec robocopy, puis on supprime
    $Vide = Join-Path $env:TEMP ("LansamVide_" + [guid]::NewGuid().ToString("N"))
    New-Item -ItemType Directory -Path $Vide | Out-Null
    robocopy.exe $Vide $Chemin /MIR /NFL /NDL /NJH /NJS /NP /R:1 /W:1 | Out-Null
    Remove-Item -LiteralPath $Chemin -Recurse -Force -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $Vide -Recurse -Force -ErrorAction SilentlyContinue
  }
}

# Arrete la compilation des qu'un outil externe echoue (au lieu de continuer avec des fichiers incomplets)
function Verifier-Outil {
  param([string]$Etape)
  if ($LASTEXITCODE -ne 0) { throw "Echec de l'etape '$Etape' (code $LASTEXITCODE)." }
}

$Chrono = [System.Diagnostics.Stopwatch]::StartNew()
$DossierSource = (Get-Location).Path
$NomJeu = "Lansam"
$VersionJeu = "1.0.0"
$EditeurJeu = "Azorio - Batniplayer - Litvolant"

# Versions des outils npm FIGEES (versions exactes, sans ^ ni ~).
# Pour mettre un outil a jour volontairement : changer la version ici,
# puis supprimer le dossier "outils-npm" (il contient le fichier de verrouillage package-lock.json).
$VersionBytenode = "1.5.7"
$VersionElectron = "31.7.7"
$VersionPackager = "18.4.4"
$VersionObfuscator = "5.4.3"
$DossierVerrouNpm = Join-Path $DossierSource "outils-npm"
$DossierBuild = Join-Path $env:TEMP "LansamBuild"
$DossierRelease = Join-Path $DossierSource "Release_Windows"
$CheminLogoPng = Join-Path $DossierSource "assets\logoJeu\Logo.png"
$Utf8SansBom = New-Object System.Text.UTF8Encoding($false)
$Utf8AvecBom = New-Object System.Text.UTF8Encoding($true)

# Configuration de la signature numérique Authenticode :
# - Pour la distribution publique : indiquez le chemin vers votre certificat .pfx (Trusted Signing / DigiCert / Sectigo)
# - Laissez vide pour utiliser automatiquement un certificat de signature local pour vos tests sur ce PC
$CheminCertificatPfx = ""
$MotDePasseCertificat = ""
$ServeurHorodatage = "http://timestamp.digicert.com"

# Ordre exact de chargement de tes 21 scripts
$OrdreScripts = @(
  "fonctions.js", "vagues.js", "ui.js", "ennemi.js", "projectile.js",
  "tourelles.js", "capacites.js", "minerai.js", "terrain.js", "cycleJN.js",
  "magasin.js", "hub.js", "aide.js", "reglages.js", "commandes.js",
  "intro.js", "victoire.js", "defaite.js", "vaguesInfinies.js", "menuPrincipal.js", "sketch.js",
  # sauvegarde.js en dernier : il lit des variables declarees dans sketch.js des son chargement
  "sauvegarde.js"
)

# 1. Vérification des fichiers sources, des assets et du logo
if (-not (Test-Path (Join-Path $DossierSource "sketch.js"))) {
  Write-Error "Impossible de trouver 'sketch.js'. Place 'creer_exe.ps1' dans le dossier principal du jeu."
  exit 1
}
if (-not (Test-Path (Join-Path $DossierSource "assets"))) {
  Write-Error "Le dossier 'assets' est introuvable à côté de 'sketch.js'."
  exit 1
}
if (-not (Test-Path $CheminLogoPng)) {
  Write-Error "Le logo est introuvable à l'emplacement : $CheminLogoPng"
  exit 1
}

foreach ($Outil in @("node", "npm", "npx")) {
  if (-not (Get-Command $Outil -ErrorAction SilentlyContinue)) {
    Write-Error "'$Outil' est introuvable. Installe Node.js (https://nodejs.org) puis rouvre le terminal."
    exit 1
  }
}

Write-Host "1. Preparation et fusion des scripts du jeu..." -ForegroundColor Cyan
Supprimer-DossierLong (Join-Path $DossierSource "build_electron")
Supprimer-DossierLong $DossierBuild
Supprimer-DossierLong $DossierRelease

New-Item -ItemType Directory -Path "$DossierBuild\lib" | Out-Null
New-Item -ItemType Directory -Path $DossierRelease | Out-Null

Copy-Item (Join-Path $DossierSource "assets") -Destination "$DossierBuild\assets" -Recurse

# Assemblage des scripts dans une portée isolée (empêche l'accès via la console DevTools)
# Scripts du jeu : la liste $OrdreScripts donne l'ordre (adapte a la fusion en un seul fichier),
# index.html sert a detecter les scripts ajoutes ou retires. Sans index.html, la liste est utilisee telle quelle.
$IndexSource = Join-Path $DossierSource "index.html"
if (Test-Path $IndexSource) {
  $HtmlSource = [System.IO.File]::ReadAllText($IndexSource, $Utf8SansBom)
  $OrdreIndex = New-Object System.Collections.Generic.List[string]
  foreach ($M in [regex]::Matches($HtmlSource, '<script\b[^>]*?\bsrc\s*=\s*["'']([^"'']+)["'']', 'IgnoreCase')) {
    $Src = $M.Groups[1].Value.Split('?')[0].Split('#')[0].Trim()
    if ($Src -match '^(https?:)?//' -or $Src -match '^[a-zA-Z]+:') { continue }
    if ($Src -notmatch '\.js$') { continue }
    $Nom = ($Src -replace '/', '\').TrimStart('.', '\')
    if ($Nom -match '(^|\\)p5(\.sound)?(\.min)?\.js$') { continue }
    if (-not $OrdreIndex.Contains($Nom)) { $OrdreIndex.Add($Nom) }
  }
  if ($OrdreIndex.Count -gt 0) {
    # L'ordre du navigateur ne convient pas tel quel (voir ci-dessous) : on garde l'ordre de la liste ci-dessus
    # pour les scripts connus, et on insere les nouveaux scripts de index.html avant le script suivant deja place.
    $OrdreFinal = New-Object System.Collections.Generic.List[string]
    foreach ($F in $OrdreScripts) {
      if ($OrdreIndex -contains $F) { $OrdreFinal.Add($F) }
      else { Write-Warning "$F est dans la liste du script mais pas dans index.html : ignore." }
    }
    for ($i = 0; $i -lt $OrdreIndex.Count; $i++) {
      $F = $OrdreIndex[$i]
      if ($OrdreFinal.Contains($F)) { continue }
      $Pos = $OrdreFinal.Count
      for ($j = $i + 1; $j -lt $OrdreIndex.Count; $j++) {
        $Idx = $OrdreFinal.IndexOf($OrdreIndex[$j])
        if ($Idx -ge 0) { $Pos = $Idx; break }
      }
      $OrdreFinal.Insert($Pos, $F)
      Write-Warning "Nouveau script detecte dans index.html : $F (insere en position $($Pos + 1)). Si le jeu affiche 'before initialization', ajoute-le a la liste `$OrdreScripts au bon endroit."
    }
    $OrdreScripts = $OrdreFinal.ToArray()
    Write-Host ("   Scripts verifies avec index.html (" + $OrdreScripts.Count + " fichiers)") -ForegroundColor Yellow
    $Orphelins = @(Get-ChildItem -LiteralPath $DossierSource -Filter *.js -File | Where-Object { $OrdreScripts -notcontains $_.Name } | ForEach-Object { $_.Name })
    if ($Orphelins.Count -gt 0) {
      Write-Warning ("Scripts presents dans le dossier mais absents de index.html (ignores) : " + ($Orphelins -join ", "))
    }
  }
}

$SbBundle = New-Object System.Text.StringBuilder
[void]$SbBundle.AppendLine("(function () {")

foreach ($Fichier in $OrdreScripts) {
  $CheminScript = Join-Path $DossierSource $Fichier
  if (Test-Path $CheminScript) {
    $Code = [System.IO.File]::ReadAllText($CheminScript, $Utf8SansBom)
    [void]$SbBundle.AppendLine($Code)
    [void]$SbBundle.AppendLine(";")
  } else {
    Write-Warning "Script optionnel absent : $Fichier"
  }
}

# Expose uniquement les fonctions de cycle de vie attendues par p5.js
$HooksP5 = @"
  const g = typeof window !== 'undefined' ? window : globalThis;
  if (typeof setup === 'function') g.setup = setup;
  if (typeof draw === 'function') {
    let pretSignale = false;
    g.draw = function (...args) {
      if (g.__lansamReprise) { g.__lansamReprise = false; try { if (g.deltaTime > 50) g.deltaTime = 16.7; } catch (err) { } }
      const resultat = draw.apply(this, args);
      if (!pretSignale) { pretSignale = true; g.dispatchEvent(new Event('lansam-pret')); }
      return resultat;
    };
  }
  if (typeof mouseWheel === 'function') g.mouseWheel = mouseWheel;
  if (typeof mouseClicked === 'function') g.mouseClicked = mouseClicked;
  if (typeof mousePressed === 'function') g.mousePressed = mousePressed;
  if (typeof mouseReleased === 'function') g.mouseReleased = mouseReleased;
  if (typeof mouseDragged === 'function') g.mouseDragged = mouseDragged;
  if (typeof keyPressed === 'function') g.keyPressed = keyPressed;
  if (typeof keyTyped === 'function') g.keyTyped = keyTyped;
})();
"@
[void]$SbBundle.AppendLine($HooksP5)

$BundleBrutPath = Join-Path $DossierBuild "bundle.js"
[System.IO.File]::WriteAllText($BundleBrutPath, $SbBundle.ToString(), $Utf8SansBom)

# 2. Conversion automatique de Logo.png en Logo.ico multi-résolutions
Write-Host "2. Conversion du logo en icone Windows (.ico)..." -ForegroundColor Cyan
$LogoSrcFull = (Resolve-Path $CheminLogoPng).Path
$LogoIcoFull = Join-Path $DossierBuild "Logo.ico"

function Convertir-PngEnIco {
  param([string]$Source, [string]$Destination)
  Add-Type -AssemblyName System.Drawing
  $src = [System.Drawing.Image]::FromFile($Source)
  $sizes = @(16, 32, 48, 64, 256)
  $pngList = New-Object System.Collections.Generic.List[byte[]]

  foreach ($s in $sizes) {
      $bmp = New-Object System.Drawing.Bitmap($s, $s, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
      $g = [System.Drawing.Graphics]::FromImage($bmp)
      $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
      $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
      $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
      $g.Clear([System.Drawing.Color]::Transparent)
      $g.DrawImage($src, 0, 0, $s, $s)
      $g.Dispose()

      $ms = New-Object System.IO.MemoryStream
      $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
      $pngList.Add($ms.ToArray())
      $ms.Dispose()
      $bmp.Dispose()
  }
  $src.Dispose()

  $fs = [System.IO.File]::Create($Destination)
  $bw = New-Object System.IO.BinaryWriter($fs)
  $bw.Write([uint16]0)
  $bw.Write([uint16]1)
  $bw.Write([uint16]$sizes.Count)

  $offset = 6 + (16 * $sizes.Count)
  for ($i = 0; $i -lt $sizes.Count; $i++) {
      $dim = if ($sizes[$i] -ge 256) { [byte]0 } else { [byte]$sizes[$i] }
      $data = $pngList[$i]
      $bw.Write($dim)
      $bw.Write($dim)
      $bw.Write([byte]0)
      $bw.Write([byte]0)
      $bw.Write([uint16]1)
      $bw.Write([uint16]32)
      $bw.Write([uint32]$data.Length)
      $bw.Write([uint32]$offset)
      $offset += $data.Length
  }
  foreach ($data in $pngList) {
      $bw.Write($data)
  }
  $bw.Flush()
  $bw.Dispose()
  $fs.Dispose()
}
Convertir-PngEnIco -Source $LogoSrcFull -Destination $LogoIcoFull

# 3. Récupération de p5.js 2.x
Write-Host "3. Configuration de p5.js 2.x..." -ForegroundColor Cyan
if (Test-Path (Join-Path $DossierSource "p5.min.js")) {
  Copy-Item (Join-Path $DossierSource "p5.min.js") -Destination "$DossierBuild\lib\p5.min.js"
} elseif (Test-Path (Join-Path $DossierSource "p5.js")) {
  Copy-Item (Join-Path $DossierSource "p5.js") -Destination "$DossierBuild\lib\p5.min.js"
} else {
  Invoke-WebRequest -Uri "https://cdn.jsdelivr.net/npm/p5@2.4.0/lib/p5.min.js" -OutFile "$DossierBuild\lib\p5.min.js"
}

$ScriptP5Sound = ""
if (Test-Path (Join-Path $DossierSource "p5.sound.min.js")) {
  Copy-Item (Join-Path $DossierSource "p5.sound.min.js") -Destination "$DossierBuild\lib\p5.sound.min.js"
  $ScriptP5Sound = '<script src="lib/p5.sound.min.js"></script>'
} elseif (Test-Path (Join-Path $DossierSource "p5.sound.js")) {
  Copy-Item (Join-Path $DossierSource "p5.sound.js") -Destination "$DossierBuild\lib\p5.sound.min.js"
  $ScriptP5Sound = '<script src="lib/p5.sound.min.js"></script>'
}

# 4. Génération de index.html (charge game.jsc + initialise le dossier des sauvegardes JSON)
Write-Host "4. Generation de index.html..." -ForegroundColor Cyan
$IndexHtml = @"
<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <title>$NomJeu</title>
  <style>
    html, body {
      margin: 0;
      padding: 0;
      background: #000;
      overflow: hidden;
      display: flex;
      justify-content: center;
      align-items: center;
      width: 100vw;
      height: 100vh;
    }
    canvas {
      display: block;
      box-shadow: 0 0 24px rgba(0, 0, 0, 0.85);
    }
    #version-jeu {
      position: fixed;
      right: 10px;
      bottom: 6px;
      color: rgba(255, 255, 255, 0.45);
      font-family: 'Segoe UI', sans-serif;
      font-size: 11px;
      pointer-events: none;
      user-select: none;
      z-index: 99990;
    }
    #pause-overlay {
      display: none;
      position: fixed;
      inset: 0;
      align-items: center;
      justify-content: center;
      background: rgba(0, 0, 0, 0.55);
      color: #ffe073;
      font-family: 'Segoe UI', sans-serif;
      font-size: 44px;
      font-weight: 700;
      letter-spacing: 8px;
      pointer-events: none;
      user-select: none;
      z-index: 99998;
    }
    #toast {
      position: fixed;
      left: 50%;
      bottom: 48px;
      transform: translateX(-50%);
      background: rgba(0, 0, 0, 0.78);
      color: #ffe073;
      padding: 10px 18px;
      border-radius: 8px;
      font: 14px 'Segoe UI', sans-serif;
      max-width: 80vw;
      text-align: center;
      opacity: 0;
      transition: opacity 0.25s;
      pointer-events: none;
      z-index: 99997;
    }
    #err-box:has(#err-text:not(:empty)) { display: block; }
    #err-text { margin: 0; white-space: pre-wrap; font: inherit; padding-right: 150px; }
    #err-copy {
      position: absolute;
      top: 12px;
      right: 12px;
      background: #442a18;
      color: #ffe073;
      border: 1px solid #d4af37;
      border-radius: 6px;
      padding: 8px 14px;
      font: 13px 'Segoe UI', sans-serif;
      cursor: pointer;
    }
    #err-box {
      display: none;
      position: fixed;
      inset: 20px;
      background: rgba(20, 0, 0, 0.92);
      color: #ff8080;
      font-family: monospace;
      font-size: 14px;
      padding: 16px;
      border: 2px solid #ff4444;
      white-space: pre-wrap;
      z-index: 999999;
    }
  </style>
  <script>
    // Compatibilite : p5.js 2.x sous Electron (methode bytes(), lecture des fichiers locaux)
    (function initCompatibilite() {
      // Response.bytes() / Blob.bytes() sont utilisees par p5.js mais absentes de ce moteur Chromium
      [window.Response, window.Blob].forEach(function (Type) {
        if (Type && !Type.prototype.bytes) {
          Type.prototype.bytes = function () { return this.arrayBuffer().then(function (b) { return new Uint8Array(b); }); };
        }
      });

      // fetch() des fichiers du jeu : lecture directe sur le disque, sans tenir compte des majuscules
      // (Windows les ignore, Linux non), avec le nom du fichier manquant dans le message d'erreur
      const fetchOrigine = window.fetch.bind(window);
      let fs, chemins, url;
      try { fs = require('fs'); chemins = require('path'); url = require('url'); } catch (e) { return; }
      const types = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml',
        json: 'application/json', txt: 'text/plain', csv: 'text/csv', mp3: 'audio/mpeg', ogg: 'audio/ogg', wav: 'audio/wav',
        ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff', woff2: 'font/woff2' };
      const cle = function (nom) { return nom.normalize('NFC').toLowerCase(); };
      function retrouver(fichier) {
        if (fs.existsSync(fichier)) return fichier;
        const parent = chemins.dirname(fichier);
        if (parent === fichier) return null;
        const dossier = retrouver(parent);
        if (!dossier) return null;
        let noms;
        try { noms = fs.readdirSync(dossier); } catch (e) { return null; }
        const voulu = cle(chemins.basename(fichier));
        const trouve = noms.find(function (n) { return cle(n) === voulu; });
        return trouve === undefined ? null : chemins.join(dossier, trouve);
      }
      window.fetch = function (entree, options) {
        let adresse;
        try { adresse = new URL(typeof entree === 'string' || entree instanceof URL ? entree : entree.url, document.baseURI); }
        catch (e) { return fetchOrigine(entree, options); }
        // Traductions des messages d'aide de p5.js : inutiles dans le jeu et indisponibles hors ligne
        if (/cdn\.jsdelivr\.net\/npm\/p5[^/]*\/translations\//.test(adresse.href)) {
          return Promise.resolve(new Response('{}', { headers: { 'Content-Type': 'application/json' } }));
        }
        if (adresse.protocol !== 'file:') return fetchOrigine(entree, options);
        return new Promise(function (resolve, reject) {
          let demande = null;
          try {
            demande = url.fileURLToPath(adresse.href.split('?')[0].split('#')[0]);
            const reel = retrouver(demande);
            if (!reel || fs.statSync(reel).isDirectory()) throw new Error('absent');
            const methode = String((options && options.method) || (entree && entree.method) || 'GET').toUpperCase();
            const type = types[chemins.extname(reel).slice(1).toLowerCase()] || 'application/octet-stream';
            const contenu = fs.readFileSync(reel);
            resolve(new Response(methode === 'HEAD' ? null : contenu, { status: 200, headers: { 'Content-Type': type, 'Content-Length': String(contenu.length) } }));
          } catch (e) {
            const nom = demande ? chemins.relative(chemins.dirname(url.fileURLToPath(document.baseURI.split('?')[0])), demande) : adresse.href;
            reject(new TypeError('Fichier introuvable : ' + nom));
          }
        });
      };
    })();
  </script>
  <script src="lib/p5.min.js"></script>
  $ScriptP5Sound
  <script>
    // Previent le processus principal que le jeu est affiche (ferme l'ecran de chargement)
    (function initSignalPret() {
      const { ipcRenderer } = require('electron');
      let envoye = false;
      function signalerPret() {
        if (envoye) return;
        envoye = true;
        requestAnimationFrame(() => ipcRenderer.send('jeu-pret'));
      }
      window.addEventListener('lansam-pret', signalerPret);
      window.addEventListener('error', signalerPret);
      window.addEventListener('unhandledrejection', signalerPret);
    })();

    window.addEventListener('error', (e) => {
      const box = document.getElementById('err-text');
      if (box) { box.style.display = 'block'; box.textContent += 'ERREUR : ' + e.message + '\n'; }
    });
    window.addEventListener('unhandledrejection', (e) => {
      const box = document.getElementById('err-text');
      if (box) { box.style.display = 'block'; box.textContent += 'ERREUR ASYNC : ' + (e.reason && e.reason.message ? e.reason.message : e.reason) + '\n'; }
    });

    // Prépare et expose le dossier persistant des sauvegardes JSON (%AppData%\$NomJeu\saves)
    (function initSauvegardes() {
      try {
        const fs = require('fs');
        const path = require('path');
        const os = require('os');
        const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
        const dossierAppData = path.join(appData, '$NomJeu');
        let dossierSaves = path.join(dossierAppData, 'saves');
        try {
          const cfg = JSON.parse(fs.readFileSync(path.join(dossierAppData, 'config.json'), 'utf8'));
          if (cfg && typeof cfg.savesDir === 'string' && cfg.savesDir.trim()) dossierSaves = cfg.savesDir.trim();
        } catch (err) { }
        try { fs.mkdirSync(dossierSaves, { recursive: true }); }
        catch (err) {
          dossierSaves = path.join(dossierAppData, 'saves');
          fs.mkdirSync(dossierSaves, { recursive: true });
        }

        window.DOSSIER_SAUVEGARDES = dossierSaves;
        window.LansamSaves = {
          dossier: dossierSaves,
          chemin: function (nomFichier) {
            const propre = String(nomFichier || 'sauvegarde').replace(/[^a-zA-Z0-9_\-]/g, '_');
            return path.join(dossierSaves, propre.endsWith('.json') ? propre : propre + '.json');
          },
          sauvegarder: function (nomFichier, donnees) {
            const fichier = this.chemin(nomFichier);
            const temporaire = fichier + '.tmp';
            fs.writeFileSync(temporaire, JSON.stringify(donnees, null, 2), 'utf8');
            try {
              // La version precedente n'est gardee en secours que si elle est lisible
              JSON.parse(fs.readFileSync(fichier, 'utf8'));
              fs.copyFileSync(fichier, fichier + '.bak');
            } catch (err) { }
            try {
              fs.renameSync(temporaire, fichier);
            } catch (err) {
              fs.copyFileSync(temporaire, fichier);
              fs.unlinkSync(temporaire);
            }
            return fichier;
          },
          charger: function (nomFichier, valeurParDefaut = null) {
            const fichier = this.chemin(nomFichier);
            if (!fs.existsSync(fichier)) return valeurParDefaut;
            try {
              return JSON.parse(fs.readFileSync(fichier, 'utf8'));
            } catch (err) {
              if (!fs.existsSync(fichier + '.bak')) throw err;
              return JSON.parse(fs.readFileSync(fichier + '.bak', 'utf8'));
            }
          },
          supprimer: function (nomFichier) {
            const fichier = this.chemin(nomFichier);
            for (const cible of [fichier, fichier + '.bak', fichier + '.tmp']) {
              if (fs.existsSync(cible)) fs.unlinkSync(cible);
            }
          },
          lister: function () {
            if (!fs.existsSync(dossierSaves)) return [];
            return fs.readdirSync(dossierSaves).filter((f) => f.endsWith('.json'));
          }
        };
      } catch (err) {
        console.error('Erreur initialisation dossier sauvegardes :', err);
      }
    })();

    // La sauvegarde automatique (localStorage) est recopiee dans le dossier des sauvegardes :
    // les installateurs et desinstallateurs la voient, la conservent et la restaurent
    (function initMiroirSauvegardeAuto() {
      try {
        if (!window.DOSSIER_SAUVEGARDES) return;
        const fs = require('fs');
        const path = require('path');
        const CLE = 'lansam_sauvegarde';
        const fichier = path.join(window.DOSSIER_SAUVEGARDES, 'lansam_sauvegarde_auto.json');
        const dateDe = function (texte) {
          try { return Date.parse(JSON.parse(texte).meta.horodatage.derniereSauvegarde) || 0; } catch (e) { return -1; }
        };
        const ecrire = function (texte) {
          try {
            fs.writeFileSync(fichier + '.tmp', texte, 'utf8');
            try { fs.renameSync(fichier + '.tmp', fichier); }
            catch (e) { fs.copyFileSync(fichier + '.tmp', fichier); fs.unlinkSync(fichier + '.tmp'); }
          } catch (e) { console.error('Copie de la sauvegarde auto impossible :', e); }
        };
        const locale = window.localStorage.getItem(CLE);
        let disque = null;
        try { disque = fs.readFileSync(fichier, 'utf8'); } catch (e) { }
        if (disque !== null && dateDe(disque) >= 0 && (locale === null || dateDe(disque) > dateDe(locale))) window.localStorage.setItem(CLE, disque);
        else if (locale !== null && locale !== disque) ecrire(locale);

        const poser = Storage.prototype.setItem;
        const retirer = Storage.prototype.removeItem;
        Storage.prototype.setItem = function (cle, valeur) {
          poser.apply(this, arguments);
          if (this === window.localStorage && cle === CLE) ecrire(String(valeur));
        };
        Storage.prototype.removeItem = function (cle) {
          retirer.apply(this, arguments);
          if (this === window.localStorage && cle === CLE) { try { fs.unlinkSync(fichier); } catch (e) { } }
        };
      } catch (err) {
        console.error('Erreur miroir de la sauvegarde auto :', err);
      }
    })();

    if (typeof window.loadSound !== 'function') {
      window.loadSound = function(chemin) {
        return new Promise((resolve) => {
          const audio = new Audio(chemin);
          audio.preload = 'auto';
          const wrapper = {
            elt: audio,
            play: () => { audio.currentTime = 0; audio.play().catch(() => {}); },
            stop: () => { audio.pause(); audio.currentTime = 0; },
            setVolume: (v) => { audio.volume = Math.max(0, Math.min(1, v)); }
          };
          audio.addEventListener('canplaythrough', () => resolve(wrapper), { once: true });
          audio.addEventListener('error', () => resolve(wrapper), { once: true });
          setTimeout(() => resolve(wrapper), 1500);
        });
      };
    }

    function ajusterTailleCanvas() {
      const canvas = document.querySelector('canvas');
      if (!canvas) return;
      const ratio = 1000 / 600;
      const winW = window.innerWidth;
      const winH = window.innerHeight;
      let newW = winW;
      let newH = winW / ratio;
      if (newH > winH) {
        newH = winH;
        newW = winH * ratio;
      }
      canvas.style.width = Math.floor(newW) + 'px';
      canvas.style.height = Math.floor(newH) + 'px';
    }

    window.addEventListener('resize', ajusterTailleCanvas);
    const observateurCanvas = new MutationObserver(() => {
      if (document.querySelector('canvas')) {
        ajusterTailleCanvas();
      }
    });
    window.addEventListener('DOMContentLoaded', () => {
      observateurCanvas.observe(document.body, { childList: true, subtree: true });
      ajusterTailleCanvas();
    });
  </script>
</head>
<body>
  <div id="err-box"><pre id="err-text"></pre><button id="err-copy" type="button"></button></div>
  <div id="toast"></div>
  <div id="version-jeu">v$VersionJeu</div>
  <div id="pause-overlay"></div>
  <script>
    // Version du jeu + pause automatique quand la fenetre perd le focus
    window.LANSAM_VERSION = '$VersionJeu';
    (function initToastEtCopie() {
      const langue = String(navigator.language || 'en').slice(0, 2).toLowerCase();
      const libelles = { fr: ['Copier les d\u00e9tails', 'Copi\u00e9 !'], en: ['Copy details', 'Copied!'], zh: ['\u590d\u5236\u8be6\u7ec6\u4fe1\u606f', '\u5df2\u590d\u5236\uff01'], es: ['Copiar detalles', '\u00a1Copiado!'], ar: ['\u0646\u0633\u062e \u0627\u0644\u062a\u0641\u0627\u0635\u064a\u0644', '\u062a\u0645 \u0627\u0644\u0646\u0633\u062e!'], ru: ['\u041a\u043e\u043f\u0438\u0440\u043e\u0432\u0430\u0442\u044c \u0441\u0432\u0435\u0434\u0435\u043d\u0438\u044f', '\u0421\u043a\u043e\u043f\u0438\u0440\u043e\u0432\u0430\u043d\u043e!'], de: ['Details kopieren', 'Kopiert!'], ja: ['\u8a73\u7d30\u3092\u30b3\u30d4\u30fc', '\u30b3\u30d4\u30fc\u3057\u307e\u3057\u305f\uff01'], pt: ['Copiar detalhes', 'Copiado!'], hi: ['\u0935\u093f\u0935\u0930\u0923 \u0915\u0949\u092a\u0940 \u0915\u0930\u0947\u0902', '\u0915\u0949\u092a\u0940 \u0939\u094b \u0917\u092f\u093e!'] };
      const l = libelles[langue] || libelles.en;
      let minuteur = null;
      window.__lansamToast = function (texte) {
        const t = document.getElementById('toast');
        if (!t) return;
        t.textContent = texte;
        t.style.opacity = '1';
        clearTimeout(minuteur);
        minuteur = setTimeout(function () { t.style.opacity = '0'; }, 3500);
      };
      const btn = document.getElementById('err-copy');
      if (btn) {
        btn.textContent = l[0];
        btn.onclick = function () {
          const brut = document.getElementById('err-text').textContent;
          const details = 'Version ' + window.LANSAM_VERSION + '\r\n' + navigator.userAgent + '\r\n\r\n' + brut;
          try { require('electron').clipboard.writeText(details); btn.textContent = l[1]; } catch (e) { }
        };
      }
    })();
    (function initPauseFocus() {
      const textes = {
        fr: 'PAUSE', en: 'PAUSED', zh: '\u5df2\u6682\u505c', es: 'PAUSA',
        ar: '\u0645\u062a\u0648\u0642\u0641 \u0645\u0624\u0642\u062a\u064b\u0627',
        ru: '\u041f\u0410\u0423\u0417\u0410', de: 'PAUSE', ja: '\u4e00\u6642\u505c\u6b62', pt: 'PAUSA',
        hi: '\u0935\u093f\u0930\u093e\u092e'
      };
      const langue = String(navigator.language || 'en').slice(0, 2).toLowerCase();
      const libelle = textes[langue] || textes.en;
      let enPause = false;
      let bouclait = true;
      let debutPause = 0;
      let dureeCumulee = 0;
      let compensation = false;
      const medias = new Set();
      const mediasPauses = [];

      const playOrig = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () {
        medias.add(this);
        return playOrig.apply(this, arguments);
      };

      // Le temps passe en pause n'est pas compte par millis() : pas de saut au retour
      function installerCompensation() {
        if (compensation || typeof window.millis !== 'function') return;
        compensation = true;
        const millisOrig = window.millis;
        window.millis = function () {
          const v = millisOrig.apply(window, arguments);
          return v - dureeCumulee - (enPause ? (performance.now() - debutPause) : 0);
        };
      }
      window.addEventListener('lansam-pret', installerCompensation);

      function pauseJeu() {
        if (enPause) return;
        enPause = true;
        debutPause = performance.now();
        try {
          bouclait = (typeof window.isLooping === 'function') ? window.isLooping() : true;
          if (bouclait && typeof window.noLoop === 'function') window.noLoop();
        } catch (e) { }
        mediasPauses.length = 0;
        medias.forEach(function (m) {
          try { if (!m.paused && !m.ended) { m.pause(); mediasPauses.push(m); } } catch (e) { }
        });
        try { if (typeof window.getAudioContext === 'function') window.getAudioContext().suspend(); } catch (e) { }
        const o = document.getElementById('pause-overlay');
        if (o) { o.textContent = libelle; o.style.display = 'flex'; }
      }

      function reprendreJeu() {
        if (!enPause) return;
        enPause = false;
        dureeCumulee += performance.now() - debutPause;
        window.__lansamReprise = true;
        mediasPauses.forEach(function (m) { try { m.play(); } catch (e) { } });
        mediasPauses.length = 0;
        try { if (typeof window.getAudioContext === 'function') window.getAudioContext().resume(); } catch (e) { }
        try { if (bouclait && typeof window.loop === 'function') window.loop(); } catch (e) { }
        const o = document.getElementById('pause-overlay');
        if (o) o.style.display = 'none';
      }

      window.addEventListener('blur', pauseJeu);
      window.addEventListener('focus', reprendreJeu);
    })();
  </script>
  <script>
    require('bytenode');
    require('./game.jsc');
  </script>
</body>
</html>
"@
[System.IO.File]::WriteAllText((Join-Path $DossierBuild "index.html"), $IndexHtml, $Utf8SansBom)

# 5. Préparation du processus principal Electron (compilé en main.jsc)
Write-Host "5. Configuration d'Electron..." -ForegroundColor Cyan
$MainSource = @"
const { app, BrowserWindow, Menu, dialog, ipcMain, screen } = require('electron');
const os = require('os');
const path = require('path');
const fs = require('fs');

app.setName('$NomJeu');
app.setAppUserModelId('com.lansam.game');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

// Garantit que le dossier des sauvegardes JSON existe dès le lancement
const dossierAppData = path.join(app.getPath('appData'), '$NomJeu');
let dossierSauvegardes = path.join(dossierAppData, 'saves');
try {
  const cfg = JSON.parse(fs.readFileSync(path.join(dossierAppData, 'config.json'), 'utf8'));
  if (cfg && typeof cfg.savesDir === 'string' && cfg.savesDir.trim()) dossierSauvegardes = cfg.savesDir.trim();
} catch (err) { }
try { fs.mkdirSync(dossierSauvegardes, { recursive: true }); }
catch (err) {
  dossierSauvegardes = path.join(dossierAppData, 'saves');
  fs.mkdirSync(dossierSauvegardes, { recursive: true });
}

// Signal envoye a l'installateur quand le jeu est affiche (animation de lancement du setup)
const argPret = process.argv.find(function (a) { return a.indexOf('--lansam-ready-file=') === 0; });
const fichierPret = argPret ? argPret.substring('--lansam-ready-file='.length).replace(/^"|"$/g, '') : null;
function signalerAuSetup() {
  if (!fichierPret) return;
  try { fs.writeFileSync(fichierPret, 'ok'); } catch (err) { }
}

// Taille, position et plein ecran de la fenetre memorises entre deux lancements
const fichierEtatFenetre = path.join(dossierAppData, 'window-state.json');
let etatFenetre = { largeur: 1000, hauteur: 600, x: null, y: null, pleinEcran: false, maximise: false, ecranId: null, sansBordure: false };
try {
  const lu = JSON.parse(fs.readFileSync(fichierEtatFenetre, 'utf8'));
  if (lu && typeof lu === 'object') etatFenetre = Object.assign(etatFenetre, lu);
} catch (err) { }
if (!(Number.isFinite(etatFenetre.largeur) && Number.isFinite(etatFenetre.hauteur) &&
      etatFenetre.largeur >= 600 && etatFenetre.hauteur >= 360 && etatFenetre.largeur <= 10000 && etatFenetre.hauteur <= 10000)) {
  etatFenetre.largeur = 1000;
  etatFenetre.hauteur = 600;
  etatFenetre.x = null;
  etatFenetre.y = null;
}
function positionVisible(x, y, l) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  return screen.getAllDisplays().some(function (d) {
    const w = d.workArea;
    return x + 80 < w.x + w.width && x + l - 80 > w.x && y + 20 < w.y + w.height && y + 40 > w.y;
  });
}
let minuteurEtat = null;
function memoriserEtatFenetre(win, immediat) {
  if (!win || win.isDestroyed() || !jeuAffiche) return;
  const ecrire = function () {
    if (win.isDestroyed()) return;
    etatFenetre.pleinEcran = win.isFullScreen();
    etatFenetre.maximise = win.isMaximized();
    try { etatFenetre.ecranId = screen.getDisplayMatching(win.getBounds()).id; } catch (err) { }
    if (!etatFenetre.pleinEcran && !etatFenetre.maximise && !etatFenetre.sansBordure && !win.isMinimized()) {
      const taille = win.getContentSize();
      const b = win.getBounds();
      etatFenetre.largeur = taille[0];
      etatFenetre.hauteur = taille[1];
      etatFenetre.x = b.x;
      etatFenetre.y = b.y;
    }
    try { fs.writeFileSync(fichierEtatFenetre, JSON.stringify(etatFenetre)); } catch (err) { }
  };
  if (minuteurEtat) clearTimeout(minuteurEtat);
  if (immediat) { ecrire(); return; }
  minuteurEtat = setTimeout(ecrire, 400);
}

// ---------- Textes (10 langues) pour les messages du jeu ----------
const TXT = {
  fr: { ecran: '\u00c9cran {0}/{1}', un_ecran: 'Un seul \u00e9cran d\u00e9tect\u00e9', f10_confirm: 'Appuyez \u00e0 nouveau sur F10 pour red\u00e9marrer le jeu et changer de mode (fen\u00eatre / sans bordure). Pensez \u00e0 enregistrer votre partie.', crash_title: 'Le jeu a rencontr\u00e9 un probl\u00e8me', crash_desc: 'Copiez les d\u00e9tails ci-dessous et envoyez-les au d\u00e9veloppeur pour qu\u0027il puisse corriger le probl\u00e8me.', crash_copy: 'Copier les d\u00e9tails', crash_copied: 'Copi\u00e9 !', crash_restart: 'Relancer', crash_quit: 'Quitter' },
  en: { ecran: 'Screen {0}/{1}', un_ecran: 'Only one screen detected', f10_confirm: 'Press F10 again to restart the game and switch mode (window / borderless). Remember to save your game.', crash_title: 'The game ran into a problem', crash_desc: 'Copy the details below and send them to the developer so the problem can be fixed.', crash_copy: 'Copy details', crash_copied: 'Copied!', crash_restart: 'Restart', crash_quit: 'Quit' },
  zh: { ecran: '\u5c4f\u5e55 {0}/{1}', un_ecran: '\u4ec5\u68c0\u6d4b\u5230\u4e00\u4e2a\u5c4f\u5e55', f10_confirm: '\u518d\u6b21\u6309 F10 \u91cd\u542f\u6e38\u620f\u5e76\u5207\u6362\u6a21\u5f0f\uff08\u7a97\u53e3 / \u65e0\u8fb9\u6846\uff09\u3002\u8bf7\u5148\u4fdd\u5b58\u6e38\u620f\u3002', crash_title: '\u6e38\u620f\u9047\u5230\u4e86\u95ee\u9898', crash_desc: '\u8bf7\u590d\u5236\u4e0b\u9762\u7684\u8be6\u7ec6\u4fe1\u606f\u5e76\u53d1\u9001\u7ed9\u5f00\u53d1\u8005\uff0c\u4ee5\u4fbf\u4fee\u590d\u95ee\u9898\u3002', crash_copy: '\u590d\u5236\u8be6\u7ec6\u4fe1\u606f', crash_copied: '\u5df2\u590d\u5236\uff01', crash_restart: '\u91cd\u65b0\u542f\u52a8', crash_quit: '\u9000\u51fa' },
  es: { ecran: 'Pantalla {0}/{1}', un_ecran: 'Solo se detect\u00f3 una pantalla', f10_confirm: 'Pulse F10 de nuevo para reiniciar el juego y cambiar de modo (ventana / sin bordes). Guarde su partida antes.', crash_title: 'El juego ha encontrado un problema', crash_desc: 'Copie los detalles de abajo y env\u00edelos al desarrollador para que pueda corregir el problema.', crash_copy: 'Copiar detalles', crash_copied: '\u00a1Copiado!', crash_restart: 'Reiniciar', crash_quit: 'Salir' },
  ar: { ecran: '\u0627\u0644\u0634\u0627\u0634\u0629 {0}/{1}', un_ecran: '\u062a\u0645 \u0627\u0643\u062a\u0634\u0627\u0641 \u0634\u0627\u0634\u0629 \u0648\u0627\u062d\u062f\u0629 \u0641\u0642\u0637', f10_confirm: '\u0627\u0636\u063a\u0637 F10 \u0645\u0631\u0629 \u0623\u062e\u0631\u0649 \u0644\u0625\u0639\u0627\u062f\u0629 \u062a\u0634\u063a\u064a\u0644 \u0627\u0644\u0644\u0639\u0628\u0629 \u0648\u062a\u0628\u062f\u064a\u0644 \u0627\u0644\u0648\u0636\u0639 (\u0646\u0627\u0641\u0630\u0629 / \u0628\u0644\u0627 \u062d\u062f\u0648\u062f). \u062a\u0630\u0643\u0651\u0631 \u062d\u0641\u0638 \u0644\u0639\u0628\u062a\u0643.', crash_title: '\u0648\u0627\u062c\u0647\u062a \u0627\u0644\u0644\u0639\u0628\u0629 \u0645\u0634\u0643\u0644\u0629', crash_desc: '\u0627\u0646\u0633\u062e \u0627\u0644\u062a\u0641\u0627\u0635\u064a\u0644 \u0623\u062f\u0646\u0627\u0647 \u0648\u0623\u0631\u0633\u0644\u0647\u0627 \u0625\u0644\u0649 \u0627\u0644\u0645\u0637\u0648\u0651\u0631 \u0644\u064a\u062a\u0645\u0643\u0646 \u0645\u0646 \u0625\u0635\u0644\u0627\u062d \u0627\u0644\u0645\u0634\u0643\u0644\u0629.', crash_copy: '\u0646\u0633\u062e \u0627\u0644\u062a\u0641\u0627\u0635\u064a\u0644', crash_copied: '\u062a\u0645 \u0627\u0644\u0646\u0633\u062e!', crash_restart: '\u0625\u0639\u0627\u062f\u0629 \u0627\u0644\u062a\u0634\u063a\u064a\u0644', crash_quit: '\u062e\u0631\u0648\u062c' },
  ru: { ecran: '\u042d\u043a\u0440\u0430\u043d {0}/{1}', un_ecran: '\u041e\u0431\u043d\u0430\u0440\u0443\u0436\u0435\u043d \u0442\u043e\u043b\u044c\u043a\u043e \u043e\u0434\u0438\u043d \u044d\u043a\u0440\u0430\u043d', f10_confirm: '\u041d\u0430\u0436\u043c\u0438\u0442\u0435 F10 \u0435\u0449\u0451 \u0440\u0430\u0437, \u0447\u0442\u043e\u0431\u044b \u043f\u0435\u0440\u0435\u0437\u0430\u043f\u0443\u0441\u0442\u0438\u0442\u044c \u0438\u0433\u0440\u0443 \u0438 \u0441\u043c\u0435\u043d\u0438\u0442\u044c \u0440\u0435\u0436\u0438\u043c (\u043e\u043a\u043d\u043e / \u0431\u0435\u0437 \u0440\u0430\u043c\u043a\u0438). \u0421\u043e\u0445\u0440\u0430\u043d\u0438\u0442\u0435 \u0438\u0433\u0440\u0443 \u0437\u0430\u0440\u0430\u043d\u0435\u0435.', crash_title: '\u0412 \u0438\u0433\u0440\u0435 \u0432\u043e\u0437\u043d\u0438\u043a\u043b\u0430 \u043f\u0440\u043e\u0431\u043b\u0435\u043c\u0430', crash_desc: '\u0421\u043a\u043e\u043f\u0438\u0440\u0443\u0439\u0442\u0435 \u0441\u0432\u0435\u0434\u0435\u043d\u0438\u044f \u043d\u0438\u0436\u0435 \u0438 \u043e\u0442\u043f\u0440\u0430\u0432\u044c\u0442\u0435 \u0438\u0445 \u0440\u0430\u0437\u0440\u0430\u0431\u043e\u0442\u0447\u0438\u043a\u0443, \u0447\u0442\u043e\u0431\u044b \u043e\u043d \u043c\u043e\u0433 \u0438\u0441\u043f\u0440\u0430\u0432\u0438\u0442\u044c \u043f\u0440\u043e\u0431\u043b\u0435\u043c\u0443.', crash_copy: '\u041a\u043e\u043f\u0438\u0440\u043e\u0432\u0430\u0442\u044c \u0441\u0432\u0435\u0434\u0435\u043d\u0438\u044f', crash_copied: '\u0421\u043a\u043e\u043f\u0438\u0440\u043e\u0432\u0430\u043d\u043e!', crash_restart: '\u041f\u0435\u0440\u0435\u0437\u0430\u043f\u0443\u0441\u0442\u0438\u0442\u044c', crash_quit: '\u0412\u044b\u0439\u0442\u0438' },
  de: { ecran: 'Bildschirm {0}/{1}', un_ecran: 'Nur ein Bildschirm erkannt', f10_confirm: 'Dr\u00fccken Sie erneut F10, um das Spiel neu zu starten und den Modus zu wechseln (Fenster / randlos). Speichern Sie vorher Ihren Spielstand.', crash_title: 'Das Spiel ist auf ein Problem gesto\u00dfen', crash_desc: 'Kopieren Sie die Details unten und senden Sie sie an den Entwickler, damit das Problem behoben werden kann.', crash_copy: 'Details kopieren', crash_copied: 'Kopiert!', crash_restart: 'Neu starten', crash_quit: 'Beenden' },
  ja: { ecran: '\u30c7\u30a3\u30b9\u30d7\u30ec\u30a4 {0}/{1}', un_ecran: '\u30c7\u30a3\u30b9\u30d7\u30ec\u30a4\u304c 1 \u53f0\u3057\u304b\u691c\u51fa\u3055\u308c\u307e\u305b\u3093\u3067\u3057\u305f', f10_confirm: '\u3082\u3046\u4e00\u5ea6 F10 \u3092\u62bc\u3059\u3068\u30b2\u30fc\u30e0\u3092\u518d\u8d77\u52d5\u3057\u3066\u30e2\u30fc\u30c9\uff08\u30a6\u30a3\u30f3\u30c9\u30a6 / \u30dc\u30fc\u30c0\u30fc\u30ec\u30b9\uff09\u3092\u5207\u308a\u66ff\u3048\u307e\u3059\u3002\u5148\u306b\u30bb\u30fc\u30d6\u3057\u3066\u304f\u3060\u3055\u3044\u3002', crash_title: '\u30b2\u30fc\u30e0\u3067\u554f\u984c\u304c\u767a\u751f\u3057\u307e\u3057\u305f', crash_desc: '\u4ee5\u4e0b\u306e\u8a73\u7d30\u3092\u30b3\u30d4\u30fc\u3057\u3066\u958b\u767a\u8005\u306b\u9001\u3063\u3066\u304f\u3060\u3055\u3044\u3002\u554f\u984c\u306e\u4fee\u6b63\u306b\u5f79\u7acb\u3061\u307e\u3059\u3002', crash_copy: '\u8a73\u7d30\u3092\u30b3\u30d4\u30fc', crash_copied: '\u30b3\u30d4\u30fc\u3057\u307e\u3057\u305f\uff01', crash_restart: '\u518d\u8d77\u52d5', crash_quit: '\u7d42\u4e86' },
  pt: { ecran: 'Ecr\u00e3 {0}/{1}', un_ecran: 'Apenas um ecr\u00e3 detetado', f10_confirm: 'Prima F10 novamente para reiniciar o jogo e mudar de modo (janela / sem margens). Guarde o seu jogo antes.', crash_title: 'O jogo encontrou um problema', crash_desc: 'Copie os detalhes abaixo e envie-os ao programador para que o problema possa ser corrigido.', crash_copy: 'Copiar detalhes', crash_copied: 'Copiado!', crash_restart: 'Reiniciar', crash_quit: 'Sair' },
  hi: { ecran: '\u0938\u094d\u0915\u094d\u0930\u0940\u0928 {0}/{1}', un_ecran: '\u0915\u0947\u0935\u0932 \u090f\u0915 \u0938\u094d\u0915\u094d\u0930\u0940\u0928 \u092e\u093f\u0932\u0940', f10_confirm: '\u0917\u0947\u092e \u0915\u094b \u0930\u0940\u0938\u094d\u091f\u093e\u0930\u094d\u091f \u0915\u0930\u0915\u0947 \u092e\u094b\u0921 (\u0935\u093f\u0902\u0921\u094b / \u092c\u0949\u0930\u094d\u0921\u0930\u0932\u0947\u0938) \u092c\u0926\u0932\u0928\u0947 \u0915\u0947 \u0932\u093f\u090f F10 \u092b\u093f\u0930 \u0926\u092c\u093e\u090f\u0901\u0964 \u092a\u0939\u0932\u0947 \u0905\u092a\u0928\u093e \u0917\u0947\u092e \u0938\u0947\u0935 \u0915\u0930\u0947\u0902\u0964', crash_title: '\u0917\u0947\u092e \u092e\u0947\u0902 \u090f\u0915 \u0938\u092e\u0938\u094d\u092f\u093e \u0906\u0908', crash_desc: '\u0928\u0940\u091a\u0947 \u0926\u093f\u092f\u093e \u0935\u093f\u0935\u0930\u0923 \u0915\u0949\u092a\u0940 \u0915\u0930\u0915\u0947 \u0921\u0947\u0935\u0932\u092a\u0930 \u0915\u094b \u092d\u0947\u091c\u0947\u0902 \u0924\u093e\u0915\u093f \u0938\u092e\u0938\u094d\u092f\u093e \u0920\u0940\u0915 \u0915\u0940 \u091c\u093e \u0938\u0915\u0947\u0964', crash_copy: '\u0935\u093f\u0935\u0930\u0923 \u0915\u0949\u092a\u0940 \u0915\u0930\u0947\u0902', crash_copied: '\u0915\u0949\u092a\u0940 \u0939\u094b \u0917\u092f\u093e!', crash_restart: '\u0930\u0940\u0938\u094d\u091f\u093e\u0930\u094d\u091f', crash_quit: '\u092c\u093e\u0939\u0930 \u0928\u093f\u0915\u0932\u0947\u0902' }
};
function tr(cle, a, b) {
  const langue = String(app.getLocale() || 'en').slice(0, 2).toLowerCase();
  const dico = TXT[langue] || TXT.en;
  let t = String(dico[cle] || TXT.en[cle] || cle);
  t = t.replace('{0}', a === undefined ? '' : a);
  t = t.replace('{1}', b === undefined ? '' : b);
  return t;
}

function toast(texte) {
  try {
    if (fenetreJeu && !fenetreJeu.isDestroyed()) {
      fenetreJeu.webContents.executeJavaScript('window.__lansamToast && window.__lansamToast(' + JSON.stringify(texte) + ')').catch(function () { });
    }
  } catch (err) { }
}

// F9 : passe le jeu sur l'ecran suivant (fenetre, sans bordure ou plein ecran)
function changerEcran(win) {
  const ecrans = screen.getAllDisplays();
  if (ecrans.length < 2) { toast(tr('un_ecran')); return; }
  const actuel = screen.getDisplayMatching(win.getBounds());
  const idx = ecrans.findIndex(function (d) { return d.id === actuel.id; });
  const cible = ecrans[(idx + 1) % ecrans.length];
  const plein = win.isFullScreen();
  const maxi = win.isMaximized();
  if (plein) win.setFullScreen(false);
  if (maxi) win.unmaximize();
  setTimeout(function () {
    if (win.isDestroyed()) return;
    if (etatFenetre.sansBordure) {
      win.setBounds(cible.bounds);
    } else {
      const b = win.getBounds();
      const wa = cible.workArea;
      const l = Math.min(b.width, wa.width);
      const h = Math.min(b.height, wa.height);
      win.setBounds({ x: wa.x + Math.round((wa.width - l) / 2), y: wa.y + Math.round((wa.height - h) / 2), width: l, height: h });
      if (maxi) win.maximize();
    }
    if (plein) setTimeout(function () { if (!win.isDestroyed()) win.setFullScreen(true); }, 200);
    etatFenetre.ecranId = cible.id;
    memoriserEtatFenetre(win, false);
    toast(tr('ecran', String(((idx + 1) % ecrans.length) + 1), String(ecrans.length)));
  }, plein ? 250 : 0);
}

// F10 : bascule entre fenetre normale et fenetre sans bordure (redemarre le jeu, double appui)
let derniereDemandeF10 = 0;
function basculerSansBordure(win) {
  const maintenant = Date.now();
  if (maintenant - derniereDemandeF10 > 4000) {
    derniereDemandeF10 = maintenant;
    toast(tr('f10_confirm'));
    return;
  }
  memoriserEtatFenetre(win, true);
  etatFenetre.sansBordure = !etatFenetre.sansBordure;
  etatFenetre.pleinEcran = false;
  etatFenetre.maximise = false;
  try { fs.writeFileSync(fichierEtatFenetre, JSON.stringify(etatFenetre)); } catch (err) { }
  jeuAffiche = false;
  app.relaunch();
  app.exit(0);
}

// ---------- Rapport de plantage avec bouton "Copier les details" ----------
let rapportOuvert = false;
function echapperHtml(t) {
  return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function afficherRapportPlantage(raison, erreur) {
  if (rapportOuvert) return;
  rapportOuvert = true;
  const texte = [
    'Jeu : $NomJeu ' + VERSION_JEU,
    'Date : ' + new Date().toISOString(),
    'Systeme : ' + os.type() + ' ' + os.release() + ' (' + process.arch + ')',
    'Electron : ' + process.versions.electron + ' / Chrome ' + process.versions.chrome,
    'Raison : ' + raison,
    '',
    String(erreur || '')
  ].join('\r\n');

  let fichierRapport = null;
  try {
    const dossier = path.join(dossierAppData, 'crash-reports');
    fs.mkdirSync(dossier, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    fs.writeFileSync(path.join(dossier, 'crash_' + stamp + '.txt'), texte);
    fichierRapport = path.join(dossier, 'rapport.html');
  } catch (err) { }

  if (!app.isReady() || !fichierRapport) {
    try { dialog.showErrorBox(tr('crash_title'), texte); } catch (err) { }
    app.exit(1);
    return;
  }

  try { if (fenetreChargement && !fenetreChargement.isDestroyed()) fenetreChargement.destroy(); } catch (err) { }
  try { if (fenetreJeu && !fenetreJeu.isDestroyed()) fenetreJeu.hide(); } catch (err) { }

  const html = [
    '<!DOCTYPE html><html><head><meta charset="UTF-8"><title>$NomJeu</title><style>',
    'body{margin:0;background:#0e111d;color:#e5e7eb;font-family:Segoe UI,sans-serif;display:flex;flex-direction:column;height:100vh;padding:18px;box-sizing:border-box}',
    'h1{font-size:18px;color:#ffe073;margin:0 0 6px}',
    'p{margin:0 0 12px;color:#9ca3af;font-size:13px}',
    'textarea{flex:1;background:#080a12;color:#ff9c9c;border:1px solid #3a3f55;border-radius:6px;padding:10px;font-family:Consolas,monospace;font-size:12px;resize:none}',
    '.btns{display:flex;gap:10px;justify-content:flex-end;margin-top:12px}',
    'button{background:#1a2236;color:#cde0f8;border:1px solid #526c9e;border-radius:6px;padding:9px 16px;font-size:13px;cursor:pointer}',
    'button.p{background:#442a18;border-color:#d4af37;color:#ffe073}',
    'button:hover{filter:brightness(1.25)}',
    '</style></head><body>',
    '<h1>' + echapperHtml(tr('crash_title')) + '</h1>',
    '<p>' + echapperHtml(tr('crash_desc')) + '</p>',
    '<textarea id="d" readonly></textarea>',
    '<div class="btns"><button id="c" class="p">' + echapperHtml(tr('crash_copy')) + '</button>',
    '<button id="r">' + echapperHtml(tr('crash_restart')) + '</button>',
    '<button id="q">' + echapperHtml(tr('crash_quit')) + '</button></div>',
    '<script>',
    'const electron = require("electron");',
    'const DETAILS = ' + JSON.stringify(texte).replace(/</g, '\\u003c') + ';',
    'const COPIE = ' + JSON.stringify(tr('crash_copied')).replace(/</g, '\\u003c') + ';',
    'document.getElementById("d").value = DETAILS;',
    'document.getElementById("c").onclick = function () { electron.clipboard.writeText(DETAILS); this.textContent = COPIE; };',
    'document.getElementById("r").onclick = function () { electron.ipcRenderer.send("rapport-action", "restart"); };',
    'document.getElementById("q").onclick = function () { electron.ipcRenderer.send("rapport-action", "quit"); };',
    '</script></body></html>'
  ].join('\n');

  try {
    fs.writeFileSync(fichierRapport, html);
    const w = new BrowserWindow({
      width: 640,
      height: 480,
      resizable: false,
      minimizable: false,
      maximizable: false,
      autoHideMenuBar: true,
      backgroundColor: '#0e111d',
      title: '$NomJeu',
      icon: iconPath,
      webPreferences: { nodeIntegration: true, contextIsolation: false, devTools: false }
    });
    w.setMenu(null);
    ipcMain.once('rapport-action', function (ev, action) {
      if (action === 'restart') app.relaunch();
      app.exit(0);
    });
    w.on('closed', function () { app.exit(0); });
    w.loadFile(fichierRapport);
  } catch (err) {
    try { dialog.showErrorBox(tr('crash_title'), texte); } catch (e2) { }
    app.exit(1);
  }
}

process.on('uncaughtException', function (err) {
  afficherRapportPlantage('uncaughtException', err && err.stack ? err.stack : String(err));
});

let fenetreJeu = null;
let fenetreChargement = null;
let jeuAffiche = false;
const iconPath = path.join(__dirname, 'assets', 'logoJeu', 'Logo.png');

function creerEcranChargement() {
  fenetreChargement = new BrowserWindow({
    width: 420,
    height: 300,
    frame: false,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    center: true,
    title: '$NomJeu',
    icon: iconPath,
    backgroundColor: '#0e111d',
    webPreferences: { devTools: false }
  });
  // Fermer l'ecran de chargement avant la fin (Alt+F4) quitte le jeu
  fenetreChargement.on('close', () => { if (!jeuAffiche) app.quit(); });
  fenetreChargement.on('closed', () => { fenetreChargement = null; });
  fenetreChargement.loadFile('loading.html');
}

function afficherJeu() {
  if (jeuAffiche || !fenetreJeu || fenetreJeu.isDestroyed()) return;
  jeuAffiche = true;
  const ecranSauve = screen.getAllDisplays().find(function (d) { return d.id === etatFenetre.ecranId; });
  if (etatFenetre.sansBordure) {
    fenetreJeu.setBounds((ecranSauve || screen.getPrimaryDisplay()).bounds);
  } else {
    if (ecranSauve && (etatFenetre.pleinEcran || etatFenetre.maximise)) fenetreJeu.setPosition(ecranSauve.workArea.x + 40, ecranSauve.workArea.y + 40);
    if (etatFenetre.pleinEcran) fenetreJeu.setFullScreen(true);
    else if (etatFenetre.maximise) fenetreJeu.maximize();
  }
  fenetreJeu.show();
  fenetreJeu.focus();
  signalerAuSetup();
  fenetreJeu.webContents.setBackgroundThrottling(true);
  if (fenetreChargement && !fenetreChargement.isDestroyed()) fenetreChargement.close();
}

function createWindow() {
  Menu.setApplicationMenu(null);
  creerEcranChargement();

  const win = new BrowserWindow({
    show: false,
    frame: !etatFenetre.sansBordure,
    width: etatFenetre.largeur,
    height: etatFenetre.hauteur,
    minWidth: 600,
    minHeight: 360,
    useContentSize: true,
    resizable: true,
    title: '$NomJeu',
    icon: iconPath,
    backgroundColor: '#000000',
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
      devTools: false
    }
  });
  fenetreJeu = win;
  if (positionVisible(etatFenetre.x, etatFenetre.y, etatFenetre.largeur)) {
    win.setPosition(Math.round(etatFenetre.x), Math.round(etatFenetre.y));
  }
  ['resize', 'move', 'maximize', 'unmaximize', 'enter-full-screen', 'leave-full-screen'].forEach(function (ev) {
    win.on(ev, function () { memoriserEtatFenetre(win, false); });
  });
  win.on('close', function () { memoriserEtatFenetre(win, true); });

  // Le jeu doit pouvoir dessiner sa premiere image pendant qu'il est encore masque
  win.webContents.setBackgroundThrottling(false);
  ipcMain.once('jeu-pret', afficherJeu);
  // Securite : la fenetre s'affiche quoi qu'il arrive au bout de 30 secondes
  setTimeout(afficherJeu, 30000);

  // F11 : plein ecran. Bloque les raccourcis d'inspection (F12, Ctrl+Shift+I/J/C)
  win.webContents.on('before-input-event', (event, input) => {
    if (input.key === 'F9' || input.key === 'F10') {
      event.preventDefault();
      if (input.type === 'keyDown' && !input.isAutoRepeat) {
        if (input.key === 'F9') changerEcran(win); else basculerSansBordure(win);
      }
      return;
    }
    if (input.key === 'F11') {
      event.preventDefault();
      if (input.type === 'keyDown' && !input.isAutoRepeat) win.setFullScreen(!win.isFullScreen());
      return;
    }
    if (
      input.key === 'F12' ||
      (input.control && input.shift && (input.key.toLowerCase() === 'i' || input.key.toLowerCase() === 'j' || input.key.toLowerCase() === 'c'))
    ) {
      event.preventDefault();
    }
  });

  // Si le moteur du jeu plante, proposer de relancer au lieu de laisser un ecran noir
  win.webContents.on('render-process-gone', (event, details) => {
    if (details.reason === 'clean-exit') return;
    afficherRapportPlantage('render-process-gone : ' + details.reason + ' (exitCode ' + details.exitCode + ')', '');
  });

  win.on('closed', () => {
    fenetreJeu = null;
    if (!jeuAffiche) app.quit();
  });

  win.loadFile('index.html');
}

// Une seule instance du jeu a la fois (evite les conflits de sauvegarde)
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const cible = jeuAffiche ? fenetreJeu : fenetreChargement;
    if (!cible || cible.isDestroyed()) return;
    if (cible.isMinimized()) cible.restore();
    cible.show();
    cible.focus();
  });

  app.whenReady().then(createWindow);
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
"@
[System.IO.File]::WriteAllText((Join-Path $DossierBuild "main_src.js"), $MainSource, $Utf8SansBom)

# Ecran de chargement (boucle animee affichee tant que le jeu n'est pas pret)
$LoadingHtml = @"
<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <title>$NomJeu</title>
  <style>
    html, body { margin: 0; height: 100%; overflow: hidden; background: #0e111d; user-select: none; }
    body {
      display: flex; flex-direction: column; justify-content: center; align-items: center;
      box-sizing: border-box; border: 1px solid rgba(212, 175, 55, 0.4);
      font-family: 'Segoe UI', sans-serif; -webkit-app-region: drag;
    }
    img { width: 96px; height: 96px; object-fit: contain; }
    .boucle {
      width: 42px; height: 42px; margin: 26px 0 14px; border-radius: 50%;
      border: 4px solid rgba(212, 175, 55, 0.18); border-top-color: #ffe073;
      animation: tourner 0.9s linear infinite;
    }
    .texte { color: #9ca3af; font-size: 14px; letter-spacing: 1px; }
    .version { position: absolute; right: 14px; bottom: 10px; color: #6b7280; font-size: 11px; }
    @keyframes tourner { to { transform: rotate(360deg); } }
  </style>
</head>
<body>
  <img src="assets/logoJeu/Logo.png" alt="$NomJeu" />
  <div class="boucle"></div>
  <div class="texte" id="txt">Chargement...</div>
  <div class="version">v$VersionJeu</div>
  <script>
    (function () {
      const t = {
        fr: 'Chargement...', en: 'Loading...', zh: '\u52a0\u8f7d\u4e2d...', es: 'Cargando...',
        ar: '\u062c\u0627\u0631\u064d \u0627\u0644\u062a\u062d\u0645\u064a\u0644...',
        ru: '\u0417\u0430\u0433\u0440\u0443\u0437\u043a\u0430...', de: 'Wird geladen...',
        ja: '\u8aad\u307f\u8fbc\u307f\u4e2d...', pt: 'A carregar...',
        hi: '\u0932\u094b\u0921 \u0939\u094b \u0930\u0939\u093e \u0939\u0948...'
      };
      const l = String(navigator.language || 'en').slice(0, 2).toLowerCase();
      document.getElementById('txt').textContent = t[l] || t.en;
    })();
  </script>
</body>
</html>
"@
[System.IO.File]::WriteAllText((Join-Path $DossierBuild "loading.html"), $LoadingHtml, $Utf8SansBom)

# Lanceur minimaliste qui charge uniquement le bytecode main.jsc
$MainLoader = @"
'use strict';
require('bytenode');
require('./main.jsc');
"@
[System.IO.File]::WriteAllText((Join-Path $DossierBuild "main.js"), $MainLoader, $Utf8SansBom)

$PackageJson = @"
{
  "name": "$NomJeu",
  "version": "$VersionJeu",
  "main": "main.js",
  "dependencies": {
    "bytenode": "$VersionBytenode"
  },
  "devDependencies": {
    "electron": "$VersionElectron",
    "@electron/packager": "$VersionPackager",
    "javascript-obfuscator": "$VersionObfuscator"
  },
  "overrides": {
    "extract-zip": { "yauzl": "3.4.0" }
  },
  "allowScripts": {
    "electron@$VersionElectron": true
  }
}
"@
[System.IO.File]::WriteAllText((Join-Path $DossierBuild "package.json"), $PackageJson, $Utf8SansBom)
[System.IO.File]::WriteAllText((Join-Path $DossierBuild ".npmrc"), "save-exact=true`nfund=false`naudit=false`nallow-scripts=true`n", $Utf8SansBom)

# 6. Installation des outils, obfuscation et compilation en bytecode binaire V8
Write-Host "6. Installation des outils et obfuscation des scripts..." -ForegroundColor Cyan
Push-Location $DossierBuild
try {
  # Installation a partir des versions exactes du package.json.
  # Le fichier package-lock.json (versions de TOUTES les dependances) est conserve dans "outils-npm".
  $LockSource = Join-Path $DossierVerrouNpm "package-lock.json"
  # Node 26 : l'ancien decompresseur (yauzl 2) s'arrete en route et Electron reste incomplet.
  # Un verrouillage cree avant ce correctif est donc reconstruit.
  if ((Test-Path $LockSource) -and -not (Select-String -Path $LockSource -Pattern "yauzl-3\.4\.0\.tgz" -Quiet)) {
    Remove-Item $LockSource -Force
  }
  if (Test-Path $LockSource) {
    Copy-Item $LockSource -Destination (Join-Path $DossierBuild "package-lock.json") -Force
    npm ci --ignore-scripts=false --no-audit --no-fund
    Verifier-Outil "installation des outils npm (npm ci)"
  } else {
    npm install --save-exact --ignore-scripts=false --no-audit --no-fund
    Verifier-Outil "installation des outils npm"
    New-Item -ItemType Directory -Force -Path $DossierVerrouNpm | Out-Null
    Copy-Item (Join-Path $DossierBuild "package-lock.json") -Destination $LockSource -Force
    Write-Host "   Fichier de verrouillage cree : $LockSource" -ForegroundColor Yellow
  }

  npx --no-install javascript-obfuscator bundle.js --output game.obf.js `
    --compact true `
    --identifier-names-generator hexadecimal `
    --rename-globals false `
    --self-defending false `
    --string-array true `
    --string-array-threshold 0.75 `
    --transform-object-keys true
  Verifier-Outil "obfuscation du jeu"

  npx --no-install javascript-obfuscator main_src.js --output main.obf.js `
    --compact true `
    --identifier-names-generator hexadecimal `
    --rename-globals false `
    --self-defending false `
    --string-array true `
    --string-array-threshold 0.75
  Verifier-Outil "obfuscation du processus principal"

  Write-Host "7. Compilation du code obfusque en bytecode binaire (.jsc)..." -ForegroundColor Cyan
  $CompileRendererHtml = Join-Path $DossierBuild "compile_renderer.html"
  [System.IO.File]::WriteAllText($CompileRendererHtml, "<!DOCTYPE html><html><body></body></html>", $Utf8SansBom)

  $CompileScriptPath = Join-Path $DossierBuild "compile_bytecode.js"
  $CompileScript = @"
const { app, BrowserWindow } = require('electron');
const bytenode = require('bytenode');
const path = require('path');
const fs = require('fs');

app.whenReady().then(async () => {
  try {
    await bytenode.compileFile({
      filename: path.join(__dirname, 'main.obf.js'),
      output: path.join(__dirname, 'main.jsc'),
      compileAsModule: true
    });

    const win = new BrowserWindow({
      show: false,
      webPreferences: {
        nodeIntegration: true,
        contextIsolation: false
      }
    });

    await win.loadFile(path.join(__dirname, 'compile_renderer.html'));
    const bytenodePath = JSON.stringify(require.resolve('bytenode'));
    const gameObfPath = JSON.stringify(path.join(__dirname, 'game.obf.js'));
    const gameJscPath = JSON.stringify(path.join(__dirname, 'game.jsc'));

    await win.webContents.executeJavaScript(
      '(async () => {' +
      '  const bytenode = require(' + bytenodePath + ');' +
      '  await bytenode.compileFile({ filename: ' + gameObfPath + ', output: ' + gameJscPath + ', compileAsModule: true });' +
      '})()'
    );

    app.exit(0);
  } catch (err) {
    fs.writeFileSync(path.join(__dirname, 'compile_error.txt'), String(err && err.stack ? err.stack : err));
    app.exit(1);
  }
});
"@
  [System.IO.File]::WriteAllText($CompileScriptPath, $CompileScript, $Utf8SansBom)

  # Localise electron et force install.js si dist\electron.exe manque
  $env:ELECTRON_RUN_AS_NODE = "1"
  try {
    $ElectronPkgJson = (& node -e "console.log(require.resolve('electron/package.json'))").Trim()
    $ElectronDir = Split-Path -Parent $ElectronPkgJson
    $ElectronExeAttendu = Join-Path $ElectronDir "dist\electron.exe"

    $ElectronPathTxt = Join-Path $ElectronDir "path.txt"
    if (-not (Test-Path $ElectronExeAttendu) -or -not (Test-Path $ElectronPathTxt)) {
      Write-Host "   Extraction du binaire Electron..." -ForegroundColor Yellow
      $DossierDist = Join-Path $ElectronDir "dist"
      if (Test-Path $DossierDist) { Remove-Item $DossierDist -Recurse -Force }
      & node (Join-Path $ElectronDir "install.js")
    }

    if (-not (Test-Path $ElectronExeAttendu) -or -not (Test-Path $ElectronPathTxt)) {
      throw "Electron n'a pas pu etre installe (Node $(& node -v)). Verifiez la connexion Internet, ou installez Node.js 24 LTS puis relancez le script."
    }
    $ElectronExe = $ElectronExeAttendu
  } finally {
    Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
  }

  # Exécution synchrone (-Wait) avec le moteur V8 exact d'Electron (Main + Renderer)
  $ProcElectron = Start-Process -FilePath $ElectronExe -ArgumentList "`"$CompileScriptPath`"" -WorkingDirectory $DossierBuild -Wait -PassThru
  if ($ProcElectron.ExitCode -ne 0) {
    $ErrLogPath = Join-Path $DossierBuild "compile_error.txt"
    $DetailsErreur = if (Test-Path $ErrLogPath) { [System.IO.File]::ReadAllText($ErrLogPath, $Utf8SansBom) } else { "Code de sortie : $($ProcElectron.ExitCode)" }
    throw "La compilation en bytecode V8 a echoue :`n$DetailsErreur"
  }

  # Suppression définitive de tous les fichiers sources JS avant empaquetage
  Remove-Item "bundle.js", "game.obf.js", "main_src.js", "main.obf.js", "compile_bytecode.js", "compile_renderer.html" -Force -ErrorAction SilentlyContinue

  if (-not (Test-Path "game.jsc") -or -not (Test-Path "main.jsc")) {
    throw "Les fichiers bytecode .jsc sont introuvables."
  }

  # 8. Empaquetage dans app.asar avec l'icône et les métadonnées PE légitimes du jeu
  Write-Host "8. Empaquetage dans app.asar avec metadonnees Windows..." -ForegroundColor Cyan
  npx --no-install electron-packager . "$NomJeu" --platform=win32 --arch=x64 --icon="Logo.ico" `
    --app-version="$VersionJeu" `
    --win32metadata.CompanyName="$EditeurJeu" `
    --win32metadata.FileDescription="$NomJeu" `
    --win32metadata.ProductName="$NomJeu" `
    --win32metadata.OriginalFilename="${NomJeu}.exe" `
    --app-copyright="Copyright $EditeurJeu" `
    --asar.unpack="{*.mp3,*.wav,*.ogg}" --out="dist" --overwrite
  Verifier-Outil "empaquetage Electron"
} finally {
  Pop-Location
}

$DossierUnpacked = "$DossierBuild\dist\$NomJeu-win32-x64"
$CscPath = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"

# Fonction utilitaire pour signer numériquement les exécutables générés (Authenticode)
function Signer-Executable {
  param([string]$CheminExe)
  if (-not (Test-Path $CheminExe)) { return }

  $Certificat = $null
  $UtiliseCertLocal = $false

  if (-not [string]::IsNullOrWhiteSpace($CheminCertificatPfx) -and (Test-Path $CheminCertificatPfx)) {
    if ([string]::IsNullOrWhiteSpace($MotDePasseCertificat)) {
      $Certificat = Get-PfxCertificate -FilePath $CheminCertificatPfx
    } else {
      $SecPwd = ConvertTo-SecureString -String $MotDePasseCertificat -Force -AsPlainText
      $Certificat = New-Object System.Security.Cryptography.X509Certificates.X509Certificate2($CheminCertificatPfx, $SecPwd)
    }
  } else {
    $UtiliseCertLocal = $true
    $Sujet = "CN=$NomJeu Dev Local ($EditeurJeu)"
    $Certificat = Get-ChildItem -Path "Cert:\CurrentUser\My" -CodeSigningCert |
      Where-Object { $_.Subject -eq $Sujet -and $_.NotAfter -gt (Get-Date) } |
      Select-Object -First 1

    if (-not $Certificat) {
      $Certificat = New-SelfSignedCertificate -Subject $Sujet -Type CodeSigningCert -CertStoreLocation "Cert:\CurrentUser\My" -NotAfter (Get-Date).AddYears(3)
    }
  }

  if ($Certificat) {
    if ($UtiliseCertLocal) {
      Set-AuthenticodeSignature -FilePath $CheminExe -Certificate $Certificat -HashAlgorithm SHA256 | Out-Null
    } else {
      Set-AuthenticodeSignature -FilePath $CheminExe -Certificate $Certificat -HashAlgorithm SHA256 -TimestampServer $ServeurHorodatage | Out-Null
    }
  }
}

Signer-Executable (Join-Path $DossierUnpacked "${NomJeu}.exe")

# Manifeste Windows standard
$ManifestXml = @"
<?xml version="1.0" encoding="utf-8"?>
<assembly manifestVersion="1.0" xmlns="urn:schemas-microsoft-com:asm.v1">
  <assemblyIdentity version="${VersionJeu}.0" name="${NomJeu}.Installer"/>
  <trustInfo xmlns="urn:schemas-microsoft-com:asm.v2">
    <security>
      <requestedPrivileges xmlns="urn:schemas-microsoft-com:asm.v3">
        <requestedExecutionLevel level="asInvoker" uiAccess="false" />
      </requestedPrivileges>
    </security>
  </trustInfo>
  <compatibility xmlns="urn:schemas-microsoft-com:compatibility.v1">
    <application>
      <supportedOS Id="{8e0f7a12-bfb3-4fe8-b9a5-48fd50a15a9a}" />
      <supportedOS Id="{1f676c76-80e1-4239-95bb-83d0f6d0da78}" />
      <supportedOS Id="{4a2f28e3-53b9-4441-ba9c-d69d4a4a6e38}" />
      <supportedOS Id="{35138b9a-5d96-4fbd-8e2d-a2440225f93a}" />
    </application>
  </compatibility>
  <application xmlns="urn:schemas-microsoft-com:asm.v3">
    <windowsSettings>
      <dpiAware xmlns="http://schemas.microsoft.com/SMI/2005/WindowsSettings">true</dpiAware>
      <dpiAwareness xmlns="http://schemas.microsoft.com/SMI/2016/WindowsSettings">system</dpiAwareness>
    </windowsSettings>
  </application>
</assembly>
"@
$ManifestPath = Join-Path $DossierBuild "app.manifest"
[System.IO.File]::WriteAllText($ManifestPath, $ManifestXml, $Utf8SansBom)

# ------------------------------------------------------------
# Code C# partage (animations, barre fluide, boutons, transitions)
# Injecte dans Uninstall.exe ET Lansam_Setup.exe
# ------------------------------------------------------------
$SharedUiCs = @'
    // ==================================================================
    //  BIBLIOTHEQUE UI PARTAGEE (Installeur + Desinstalleur)
    //  Tout est base sur le temps reel (Stopwatch) : memes vitesses quelle
    //  que soit la charge du PC, transitions douces, aucune coupure brutale.
    // ==================================================================
    internal static class Theme
    {
        public static readonly Color BgWindow = Color.FromArgb(14, 17, 29);
        public static readonly Color BgHeader = Color.FromArgb(20, 25, 42);
        public static readonly Color BgCard = Color.FromArgb(24, 30, 50);
        public static readonly Color BgCardHover = Color.FromArgb(31, 39, 64);
        public static readonly Color BgCardSelected = Color.FromArgb(35, 44, 72);
        public static readonly Color BorderSubtle = Color.FromArgb(48, 58, 90);
        public static readonly Color Gold = Color.FromArgb(212, 175, 55);
        public static readonly Color GoldBright = Color.FromArgb(255, 224, 115);
        public static readonly Color BlueAccent = Color.FromArgb(96, 165, 250);
        public static readonly Color Emerald = Color.FromArgb(52, 211, 153);
        public static readonly Color Danger = Color.FromArgb(239, 68, 68);
        public static readonly Color TextPrimary = Color.FromArgb(241, 245, 249);
        public static readonly Color TextMuted = Color.FromArgb(156, 163, 175);

        public static GraphicsPath CreateRoundRect(Rectangle rect, int radius)
        {
            return CreateRoundRect(new RectangleF(rect.X, rect.Y, rect.Width, rect.Height), (float)radius);
        }

        public static GraphicsPath CreateRoundRect(RectangleF rect, float radius)
        {
            GraphicsPath path = new GraphicsPath();
            float d = radius * 2f;
            if (d > rect.Width) d = rect.Width;
            if (d > rect.Height) d = rect.Height;
            if (d <= 0.5f)
            {
                path.AddRectangle(rect);
                return path;
            }
            path.AddArc(rect.X, rect.Y, d, d, 180, 90);
            path.AddArc(rect.Right - d, rect.Y, d, d, 270, 90);
            path.AddArc(rect.Right - d, rect.Bottom - d, d, d, 0, 90);
            path.AddArc(rect.X, rect.Bottom - d, d, d, 90, 90);
            path.CloseFigure();
            return path;
        }
    }

    internal static class Anim
    {
        public static float Clamp01(float t)
        {
            if (t < 0f) return 0f;
            if (t > 1f) return 1f;
            return t;
        }

        public static float Lerp(float a, float b, float t)
        {
            return a + (b - a) * t;
        }

        public static float EaseOutCubic(float t)
        {
            t = Clamp01(t);
            float u = 1f - t;
            return 1f - u * u * u;
        }

        public static float EaseInOutCubic(float t)
        {
            t = Clamp01(t);
            if (t < 0.5f) return 4f * t * t * t;
            float u = -2f * t + 2f;
            return 1f - (u * u * u) / 2f;
        }

        public static float EaseInOutSine(float t)
        {
            t = Clamp01(t);
            return 0.5f - 0.5f * (float)Math.Cos(Math.PI * t);
        }

        public static float EaseOutBack(float t)
        {
            t = Clamp01(t);
            const float c1 = 1.70158f;
            const float c3 = c1 + 1f;
            float u = t - 1f;
            return 1f + c3 * u * u * u + c1 * u * u;
        }

        // Deplacement lineaire vers une cible (utilise pour les transitions de survol)
        public static float Step(float v, float target, float perSecond, float dt)
        {
            float d = perSecond * dt;
            if (v < target) return Math.Min(target, v + d);
            if (v > target) return Math.Max(target, v - d);
            return v;
        }

        // Lissage exponentiel independant de la cadence d'images
        public static float Approach(float current, float target, float rate, float dt)
        {
            float k = 1f - (float)Math.Exp(-rate * dt);
            return current + (target - current) * k;
        }

        public static Color Lerp(Color a, Color b, float t)
        {
            t = Clamp01(t);
            return Color.FromArgb(
                (int)(a.A + (b.A - a.A) * t),
                (int)(a.R + (b.R - a.R) * t),
                (int)(a.G + (b.G - a.G) * t),
                (int)(a.B + (b.B - a.B) * t));
        }

        public static Color Alpha(Color c, float a)
        {
            a = Clamp01(a);
            return Color.FromArgb((int)(c.A * a), c.R, c.G, c.B);
        }
    }

    internal static class GfxUtil
    {
        // Dessine une image avec une opacite donnee, en pixels exacts (independant du DPI)
        public static void DrawBitmapAlpha(Graphics g, Bitmap src, float alpha, float dx, float dy)
        {
            if (src == null || alpha <= 0.003f) return;

            InterpolationMode prevInterp = g.InterpolationMode;
            PixelOffsetMode prevOffset = g.PixelOffsetMode;
            g.PixelOffsetMode = PixelOffsetMode.Half;

            if (alpha >= 0.997f && dx == 0f && dy == 0f)
            {
                g.InterpolationMode = InterpolationMode.NearestNeighbor;
                g.DrawImage(src, new Rectangle(0, 0, src.Width, src.Height), 0, 0, src.Width, src.Height, GraphicsUnit.Pixel);
            }
            else
            {
                g.InterpolationMode = (dx == 0f && dy == 0f) ? InterpolationMode.NearestNeighbor : InterpolationMode.HighQualityBilinear;
                using (System.Drawing.Imaging.ImageAttributes ia = new System.Drawing.Imaging.ImageAttributes())
                {
                    System.Drawing.Imaging.ColorMatrix cm = new System.Drawing.Imaging.ColorMatrix();
                    cm.Matrix33 = Anim.Clamp01(alpha);
                    ia.SetColorMatrix(cm, System.Drawing.Imaging.ColorMatrixFlag.Default, System.Drawing.Imaging.ColorAdjustType.Bitmap);
                    ia.SetWrapMode(WrapMode.TileFlipXY);
                    PointF[] dest = new PointF[]
                    {
                        new PointF(dx, dy),
                        new PointF(dx + src.Width, dy),
                        new PointF(dx, dy + src.Height)
                    };
                    g.DrawImage(src, dest, new RectangleF(0f, 0f, src.Width, src.Height), GraphicsUnit.Pixel, ia);
                }
            }

            g.InterpolationMode = prevInterp;
            g.PixelOffsetMode = prevOffset;
        }
    }

    // Dessine, derriere un controle pose sur la scene, la portion de scene qu'il recouvre
    internal static class Backdrop
    {
        public static bool Draw(Control c, Graphics g)
        {
            Control courant = c;
            int x = 0;
            int y = 0;
            while (courant.Parent != null)
            {
                Control p = courant.Parent;
                x += courant.Left;
                y += courant.Top;
                for (int i = p.Controls.GetChildIndex(courant, false) + 1; i < p.Controls.Count; i++)
                {
                    AnimatedPanel scene = p.Controls[i] as AnimatedPanel;
                    if (scene != null && scene.Visible)
                    {
                        scene.DrawRegion(g, new Rectangle(x, y, c.Width, c.Height));
                        return true;
                    }
                }
                courant = p;
            }
            return false;
        }
    }

    // En-tete et barre de titre : leur fond laisse passer la scene quand elle est affichee
    internal class BackdropPanel : Panel
    {
        public BackdropPanel()
        {
            DoubleBuffered = true;
        }

        protected override void OnPaintBackground(PaintEventArgs e)
        {
            if (!Backdrop.Draw(this, e.Graphics)) base.OnPaintBackground(e);
        }
    }

    internal class BackdropLabel : Label
    {
        public BackdropLabel()
        {
            SetStyle(ControlStyles.AllPaintingInWmPaint, true);
        }

        protected override void OnPaintBackground(PaintEventArgs e)
        {
            // Le rouge est le survol du bouton de fermeture : il doit rester visible
            if (BackColor != Theme.Danger && Backdrop.Draw(this, e.Graphics)) return;
            base.OnPaintBackground(e);
        }
    }

    internal class BackdropPictureBox : PictureBox
    {
        public BackdropPictureBox()
        {
            SetStyle(ControlStyles.AllPaintingInWmPaint, true);
        }

        protected override void OnPaintBackground(PaintEventArgs e)
        {
            if (!Backdrop.Draw(this, e.Graphics)) base.OnPaintBackground(e);
        }
    }

    // Horloge d'animation : fournit le temps reel ecoule (dt) a chaque image
    internal sealed class FrameTimer : IDisposable
    {
        private System.Windows.Forms.Timer _timer;
        private Stopwatch _sw;
        private long _last;

        public event Action<float> Tick;

        public FrameTimer()
        {
            _sw = new Stopwatch();
            _timer = new System.Windows.Forms.Timer();
            _timer.Interval = 15;
            _timer.Tick += OnTimerTick;
        }

        public bool Enabled
        {
            get { return _timer != null && _timer.Enabled; }
        }

        public void Start()
        {
            if (_timer == null || _timer.Enabled) return;
            _sw.Reset();
            _sw.Start();
            _last = 0;
            _timer.Start();
        }

        public void Stop()
        {
            if (_timer == null) return;
            _timer.Stop();
            _sw.Stop();
        }

        private void OnTimerTick(object sender, EventArgs e)
        {
            long now = _sw.ElapsedTicks;
            float dt = (float)((now - _last) / (double)Stopwatch.Frequency);
            _last = now;
            if (dt < 0.001f) dt = 0.001f;
            if (dt > 0.05f) dt = 0.05f;
            Action<float> handler = Tick;
            if (handler != null) handler(dt);
        }

        public void Dispose()
        {
            if (_timer != null)
            {
                _timer.Stop();
                _timer.Tick -= OnTimerTick;
                _timer.Dispose();
                _timer = null;
            }
        }
    }

    // Label dont le texte et la couleur changent en fondu enchaine
    internal class FadingLabel : Control
    {
        private string _shown = "";
        private string _prev = "";
        private float _mix = 1f;
        private Color _fore = Theme.TextMuted;
        private Color _foreFrom = Theme.TextMuted;
        private float _colorMix = 1f;
        private bool _autoEllipsis = true;
        private FrameTimer _ft;

        public FadingLabel()
        {
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint |
                     ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw, true);
        }

        public bool AutoEllipsis
        {
            get { return _autoEllipsis; }
            set { _autoEllipsis = value; Invalidate(); }
        }

        public override string Text
        {
            get { return _shown; }
            set
            {
                string v = value ?? "";
                if (v == _shown) return;
                if (!IsHandleCreated || !Visible)
                {
                    _shown = v;
                    _prev = v;
                    _mix = 1f;
                    Invalidate();
                    return;
                }
                _prev = _shown;
                _shown = v;
                _mix = 0f;
                EnsureTimer();
            }
        }

        public override Color ForeColor
        {
            get { return _fore; }
            set
            {
                if (value == _fore) return;
                if (!IsHandleCreated || !Visible)
                {
                    _fore = value;
                    _foreFrom = value;
                    _colorMix = 1f;
                    Invalidate();
                    return;
                }
                _foreFrom = CurrentColor();
                _fore = value;
                _colorMix = 0f;
                EnsureTimer();
            }
        }

        private Color CurrentColor()
        {
            return Anim.Lerp(_foreFrom, _fore, Anim.EaseInOutCubic(_colorMix));
        }

        private void EnsureTimer()
        {
            if (_ft == null)
            {
                _ft = new FrameTimer();
                _ft.Tick += OnFrame;
            }
            _ft.Start();
        }

        private void OnFrame(float dt)
        {
            bool busy = false;
            if (_mix < 1f)
            {
                _mix = Math.Min(1f, _mix + dt / 0.30f);
                if (_mix < 1f) busy = true;
            }
            if (_colorMix < 1f)
            {
                _colorMix = Math.Min(1f, _colorMix + dt / 0.35f);
                if (_colorMix < 1f) busy = true;
            }
            Invalidate();
            if (!busy && _ft != null) _ft.Stop();
        }

        protected override void OnPaintBackground(PaintEventArgs e)
        {
            if (!Backdrop.Draw(this, e.Graphics)) base.OnPaintBackground(e);
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            g.TextRenderingHint = System.Drawing.Text.TextRenderingHint.AntiAliasGridFit;
            Color c = CurrentColor();
            float m = Anim.EaseOutCubic(_mix);

            using (StringFormat sf = new StringFormat())
            {
                sf.Alignment = StringAlignment.Near;
                sf.LineAlignment = StringAlignment.Near;
                sf.Trimming = _autoEllipsis ? StringTrimming.EllipsisWord : StringTrimming.None;

                if (_mix < 1f && !string.IsNullOrEmpty(_prev))
                {
                    using (SolidBrush b1 = new SolidBrush(Anim.Alpha(c, 1f - m)))
                        g.DrawString(_prev, Font, b1, new RectangleF(0f, -m * 5f, Width, Height), sf);
                }

                if (!string.IsNullOrEmpty(_shown))
                {
                    float a = (_mix < 1f) ? m : 1f;
                    float dy = (_mix < 1f) ? (1f - m) * 5f : 0f;
                    using (SolidBrush b2 = new SolidBrush(Anim.Alpha(c, a)))
                        g.DrawString(_shown, Font, b2, new RectangleF(0f, dy, Width, Height), sf);
                }
            }
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing && _ft != null)
            {
                _ft.Dispose();
                _ft = null;
            }
            base.Dispose(disposing);
        }
    }

    internal class ModernProgressBar : Control
    {
        private int _target;
        private float _display;
        private Color _accent = Theme.Gold;
        private Color _accentFrom = Theme.Gold;
        private float _accentMix = 1f;
        private float _shimmer;
        private float _flash = 1f;
        private float _vis = 1f;
        private bool _hiding;
        private Bitmap _buf;
        private Font _font;
        private FrameTimer _ft;

        public int Value
        {
            get { return _target; }
            set
            {
                int clamped = Math.Max(0, Math.Min(100, value));
                if (_target == clamped) return;
                _target = clamped;
                EnsureTimer();
            }
        }

        public void SetValueImmediate(int value)
        {
            _target = Math.Max(0, Math.Min(100, value));
            _display = _target;
            Invalidate();
        }

        public Color AccentColor
        {
            get { return _accent; }
            set
            {
                if (value == _accent) return;
                if (!IsHandleCreated || !Visible)
                {
                    _accent = value;
                    _accentFrom = value;
                    _accentMix = 1f;
                    Invalidate();
                    return;
                }
                _accentFrom = Anim.Lerp(_accentFrom, _accent, Anim.EaseInOutCubic(_accentMix));
                _accent = value;
                _accentMix = 0f;
                EnsureTimer();
            }
        }

        public ModernProgressBar()
        {
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint |
                     ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw, true);
            _font = new Font(Loc.FontName, 8.5f, FontStyle.Bold);
            Height = 24;
        }

        public void HideSmoothly()
        {
            if (!Visible) return;
            _hiding = true;
            EnsureTimer();
        }

        protected override void OnVisibleChanged(EventArgs e)
        {
            base.OnVisibleChanged(e);
            if (Visible)
            {
                _hiding = false;
                _vis = 0f;
                EnsureTimer();
            }
            else if (_ft != null)
            {
                _ft.Stop();
            }
        }

        private void EnsureTimer()
        {
            if (_ft == null)
            {
                _ft = new FrameTimer();
                _ft.Tick += OnFrame;
            }
            _ft.Start();
        }

        private void OnFrame(float dt)
        {
            bool busy = false;

            float diff = _target - _display;
            if (Math.Abs(diff) > 0.02f)
            {
                float step = diff * (1f - (float)Math.Exp(-5.5f * dt));
                float minStep = 7f * dt;
                if (Math.Abs(step) < minStep)
                    step = Math.Sign(diff) * Math.Min(Math.Abs(diff), minStep);
                _display += step;
                busy = true;
            }
            else if (_display != _target)
            {
                _display = _target;
            }

            if (_accentMix < 1f)
            {
                _accentMix = Math.Min(1f, _accentMix + dt / 0.40f);
                if (_accentMix < 1f) busy = true;
            }

            if (_hiding)
            {
                _vis -= dt / 0.30f;
                if (_vis <= 0f)
                {
                    _vis = 0f;
                    _hiding = false;
                    Visible = false;
                    return;
                }
                busy = true;
            }
            else if (_vis < 1f)
            {
                _vis = Math.Min(1f, _vis + dt / 0.30f);
                if (_vis < 1f) busy = true;
            }

            if (_display > 0.5f && _display < 99.5f)
            {
                _shimmer += dt / 1.7f;
                if (_shimmer > 1f) _shimmer -= 1f;
                busy = true;
            }

            if (_display >= 99.5f)
            {
                if (_flash < 1f)
                {
                    _flash = Math.Min(1f, _flash + dt / 0.7f);
                    busy = true;
                }
            }
            else
            {
                _flash = 0f;
            }

            Invalidate();
            if (!busy && _ft != null) _ft.Stop();
        }

        protected override void OnPaintBackground(PaintEventArgs e)
        {
            if (!Backdrop.Draw(this, e.Graphics)) base.OnPaintBackground(e);
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            if (_vis >= 0.999f)
            {
                PaintBar(e.Graphics);
                return;
            }

            if (_buf == null || _buf.Width != Width || _buf.Height != Height)
            {
                if (_buf != null) _buf.Dispose();
                _buf = new Bitmap(Math.Max(1, Width), Math.Max(1, Height), System.Drawing.Imaging.PixelFormat.Format32bppArgb);
            }
            using (Graphics bg = Graphics.FromImage(_buf))
            {
                bg.Clear(Color.Transparent);
                PaintBar(bg);
            }
            GfxUtil.DrawBitmapAlpha(e.Graphics, _buf, Anim.EaseOutCubic(_vis), 0f, 0f);
        }

        private void PaintBar(Graphics g)
        {
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.TextRenderingHint = System.Drawing.Text.TextRenderingHint.AntiAliasGridFit;

            Color accent = Anim.Lerp(_accentFrom, _accent, Anim.EaseInOutCubic(_accentMix));
            Rectangle rect = new Rectangle(0, 0, Width - 1, Height - 1);

            using (GraphicsPath bgPath = Theme.CreateRoundRect(rect, 6))
            using (SolidBrush bgBrush = new SolidBrush(Color.FromArgb(10, 13, 22)))
            using (Pen borderPen = new Pen(Theme.BorderSubtle, 1f))
            {
                g.FillPath(bgBrush, bgPath);
                g.DrawPath(borderPen, bgPath);
            }

            float fillW = (Width - 4f) * (_display / 100f);
            if (fillW >= 1.5f)
            {
                RectangleF fillRect = new RectangleF(2f, 2f, fillW, Height - 5f);
                using (GraphicsPath fillPath = Theme.CreateRoundRect(fillRect, 5f))
                {
                    using (LinearGradientBrush grad = new LinearGradientBrush(
                        fillRect, Color.FromArgb(150, accent), accent, LinearGradientMode.Horizontal))
                    {
                        g.FillPath(grad, fillPath);
                    }

                    GraphicsState st = g.Save();
                    g.SetClip(fillPath, CombineMode.Intersect);

                    // Reflet lumineux qui balaie la barre pendant le travail
                    float shimmerPower = Anim.Clamp01((100f - _display) / 8f);
                    if (shimmerPower > 0.01f && fillW > 24f)
                    {
                        float band = 60f;
                        float x0 = 2f - band + _shimmer * (fillW + band);
                        RectangleF br = new RectangleF(x0, 2f, band, Height - 5f);
                        using (LinearGradientBrush sh = new LinearGradientBrush(
                            br, Color.FromArgb(0, 255, 255, 255), Color.FromArgb(0, 255, 255, 255), LinearGradientMode.Horizontal))
                        {
                            ColorBlend cb = new ColorBlend(3);
                            cb.Positions = new float[] { 0f, 0.5f, 1f };
                            cb.Colors = new Color[]
                            {
                                Color.FromArgb(0, 255, 255, 255),
                                Color.FromArgb((int)(78f * shimmerPower), 255, 255, 255),
                                Color.FromArgb(0, 255, 255, 255)
                            };
                            sh.InterpolationColors = cb;
                            g.FillRectangle(sh, br);
                        }
                    }

                    // Eclat final quand la barre atteint 100 %
                    if (_display >= 99.5f && _flash < 1f)
                    {
                        int fa = (int)(90f * Math.Sin(Math.PI * _flash));
                        if (fa > 0)
                        {
                            using (SolidBrush fb = new SolidBrush(Color.FromArgb(fa, 255, 255, 255)))
                                g.FillRectangle(fb, fillRect);
                        }
                    }

                    // Fin lisere brillant sur le dessus
                    if (fillW > 14f)
                    {
                        using (Pen hl = new Pen(Color.FromArgb(55, 255, 255, 255), 1f))
                            g.DrawLine(hl, 7f, 3.5f, 2f + fillW - 5f, 3.5f);
                    }

                    g.Restore(st);
                }
            }

            int pct = (int)Math.Round(_display);
            string pctText = pct + " %";
            using (StringFormat sf = new StringFormat())
            {
                sf.Alignment = StringAlignment.Center;
                sf.LineAlignment = StringAlignment.Center;
                using (SolidBrush shadow = new SolidBrush(Color.FromArgb(110, 0, 0, 0)))
                    g.DrawString(pctText, _font, shadow, new RectangleF(0f, 1f, Width, Height), sf);
                using (SolidBrush txtBrush = new SolidBrush(Theme.TextPrimary))
                    g.DrawString(pctText, _font, txtBrush, new RectangleF(0f, 0f, Width, Height), sf);
            }
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing)
            {
                if (_ft != null) { _ft.Dispose(); _ft = null; }
                if (_buf != null) { _buf.Dispose(); _buf = null; }
                if (_font != null) { _font.Dispose(); _font = null; }
            }
            base.Dispose(disposing);
        }
    }

    internal class ModernButton : Control
    {
        private bool _hovered;
        private bool _pressed;
        private Color _baseBack;
        private Color _hoverBack;
        private Color _borderColor;
        private Color _foreColorCustom;
        private Color _fromBase;
        private Color _fromHover;
        private Color _fromBorder;
        private Color _fromFore;
        private float _colorMix = 1f;
        private float _hoverT;
        private float _pressT;
        private float _enabledT = 1f;
        private string _shownText;
        private string _prevText;
        private float _textMix = 1f;
        private FrameTimer _ft;

        public ModernButton(string text, Color baseBack, Color hoverBack, Color borderColor, Color foreColor)
        {
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint |
                     ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw, true);
            _baseBack = baseBack;
            _hoverBack = hoverBack;
            _borderColor = borderColor;
            _foreColorCustom = foreColor;
            _fromBase = baseBack;
            _fromHover = hoverBack;
            _fromBorder = borderColor;
            _fromFore = foreColor;
            Cursor = Cursors.Hand;
            Font = new Font(Loc.FontName, 9.5f, FontStyle.Bold);
            Size = new Size(136, 38);
            Text = text;
        }

        private Color CurBase() { return Anim.Lerp(_fromBase, _baseBack, Anim.EaseInOutCubic(_colorMix)); }
        private Color CurHover() { return Anim.Lerp(_fromHover, _hoverBack, Anim.EaseInOutCubic(_colorMix)); }
        private Color CurBorder() { return Anim.Lerp(_fromBorder, _borderColor, Anim.EaseInOutCubic(_colorMix)); }
        private Color CurFore() { return Anim.Lerp(_fromFore, _foreColorCustom, Anim.EaseInOutCubic(_colorMix)); }

        public void SetColors(Color baseBack, Color hoverBack, Color borderColor, Color foreColor)
        {
            if (baseBack == _baseBack && hoverBack == _hoverBack && borderColor == _borderColor && foreColor == _foreColorCustom)
                return;

            if (!IsHandleCreated || !Visible)
            {
                _baseBack = baseBack;
                _hoverBack = hoverBack;
                _borderColor = borderColor;
                _foreColorCustom = foreColor;
                _fromBase = baseBack;
                _fromHover = hoverBack;
                _fromBorder = borderColor;
                _fromFore = foreColor;
                _colorMix = 1f;
                Invalidate();
                return;
            }

            _fromBase = CurBase();
            _fromHover = CurHover();
            _fromBorder = CurBorder();
            _fromFore = CurFore();
            _baseBack = baseBack;
            _hoverBack = hoverBack;
            _borderColor = borderColor;
            _foreColorCustom = foreColor;
            _colorMix = 0f;
            EnsureTimer();
        }

        private void EnsureTimer()
        {
            if (_ft == null)
            {
                _ft = new FrameTimer();
                _ft.Tick += OnFrame;
            }
            _ft.Start();
        }

        private void OnFrame(float dt)
        {
            bool busy = false;

            float hoverTarget = (_hovered && Enabled) ? 1f : 0f;
            _hoverT = Anim.Step(_hoverT, hoverTarget, 1f / 0.16f, dt);
            if (_hoverT != hoverTarget) busy = true;

            float pressTarget = (_pressed && Enabled) ? 1f : 0f;
            _pressT = Anim.Step(_pressT, pressTarget, 1f / 0.08f, dt);
            if (_pressT != pressTarget) busy = true;

            float enabledTarget = Enabled ? 1f : 0f;
            _enabledT = Anim.Step(_enabledT, enabledTarget, 1f / 0.25f, dt);
            if (_enabledT != enabledTarget) busy = true;

            if (_colorMix < 1f)
            {
                _colorMix = Math.Min(1f, _colorMix + dt / 0.35f);
                if (_colorMix < 1f) busy = true;
            }
            if (_textMix < 1f)
            {
                _textMix = Math.Min(1f, _textMix + dt / 0.22f);
                if (_textMix < 1f) busy = true;
            }

            Invalidate();
            if (!busy && _ft != null) _ft.Stop();
        }

        protected override void OnTextChanged(EventArgs e)
        {
            base.OnTextChanged(e);
            if (_shownText == null || !IsHandleCreated || !Visible)
            {
                _shownText = Text;
                _prevText = null;
                _textMix = 1f;
            }
            else if (_shownText != Text)
            {
                _prevText = _shownText;
                _shownText = Text;
                _textMix = 0f;
                EnsureTimer();
            }
            Invalidate();
        }

        protected override void OnEnabledChanged(EventArgs e)
        {
            base.OnEnabledChanged(e);
            if (!IsHandleCreated)
            {
                _enabledT = Enabled ? 1f : 0f;
                Invalidate();
                return;
            }
            EnsureTimer();
        }

        protected override void OnMouseEnter(EventArgs e)
        {
            _hovered = true;
            EnsureTimer();
            base.OnMouseEnter(e);
        }

        protected override void OnMouseLeave(EventArgs e)
        {
            _hovered = false;
            _pressed = false;
            EnsureTimer();
            base.OnMouseLeave(e);
        }

        protected override void OnMouseDown(MouseEventArgs e)
        {
            if (e.Button == MouseButtons.Left)
            {
                _pressed = true;
                EnsureTimer();
            }
            base.OnMouseDown(e);
        }

        protected override void OnMouseUp(MouseEventArgs e)
        {
            _pressed = false;
            EnsureTimer();
            base.OnMouseUp(e);
        }

        protected override void OnPaintBackground(PaintEventArgs e)
        {
            if (!Backdrop.Draw(this, e.Graphics)) base.OnPaintBackground(e);
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.TextRenderingHint = System.Drawing.Text.TextRenderingHint.AntiAliasGridFit;

            float hov = Anim.EaseOutCubic(_hoverT);
            float prs = _pressT;
            float en = Anim.EaseInOutCubic(_enabledT);

            Color baseC = CurBase();
            Color fill = Anim.Lerp(baseC, CurHover(), hov);
            fill = Anim.Lerp(fill, baseC, prs);
            fill = Anim.Lerp(fill, Color.Black, 0.14f * prs);
            fill = Anim.Lerp(Color.FromArgb(26, 30, 44), fill, en);

            Color border = Anim.Lerp(CurBorder(), Color.White, 0.14f * hov);
            border = Anim.Lerp(Color.FromArgb(45, 50, 70), border, en);

            Color txt = Anim.Lerp(Color.FromArgb(105, 112, 128), CurFore(), en);

            float inset = prs * 1f;
            RectangleF rect = new RectangleF(inset, inset, Width - 1f - inset * 2f, Height - 1f - inset * 2f);

            using (GraphicsPath path = Theme.CreateRoundRect(rect, 7f))
            using (SolidBrush brush = new SolidBrush(fill))
            using (Pen pen = new Pen(border, 1.4f))
            {
                g.FillPath(brush, path);
                g.DrawPath(pen, path);
            }

            using (StringFormat sf = new StringFormat())
            {
                sf.Alignment = StringAlignment.Center;
                sf.LineAlignment = StringAlignment.Center;

                if (_textMix < 1f && _prevText != null)
                {
                    float m = Anim.EaseOutCubic(_textMix);
                    using (SolidBrush b1 = new SolidBrush(Anim.Alpha(txt, 1f - m)))
                        g.DrawString(_prevText, Font, b1, new RectangleF(0f, -m * 4f, Width, Height), sf);
                    using (SolidBrush b2 = new SolidBrush(Anim.Alpha(txt, m)))
                        g.DrawString(_shownText ?? Text, Font, b2, new RectangleF(0f, (1f - m) * 4f, Width, Height), sf);
                }
                else
                {
                    using (SolidBrush b = new SolidBrush(txt))
                        g.DrawString(_shownText ?? Text, Font, b, new RectangleF(0f, 0f, Width, Height), sf);
                }
            }
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing && _ft != null)
            {
                _ft.Dispose();
                _ft = null;
            }
            base.Dispose(disposing);
        }
    }

    internal class OptionCard : Control
    {
        private bool _hovered;
        private bool _selected;
        private float _hoverT;
        private float _selT;
        private Color _accentColor;
        private string _title;
        private string _description;
        private string _badgeText;
        private string _iconGlyph;
        private Font _titleFont;
        private Font _descFont;
        private Font _badgeFont;
        private Font _iconFont;
        private FrameTimer _ft;

        public bool Selected
        {
            get { return _selected; }
            set
            {
                if (_selected == value) return;
                _selected = value;
                if (!IsHandleCreated || !Visible)
                {
                    _selT = value ? 1f : 0f;
                    Invalidate();
                    return;
                }
                EnsureTimer();
            }
        }

        public OptionCard(string title, string description, string badgeText, string iconGlyph, Color accentColor)
        {
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint |
                     ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw, true);
            _title = title;
            _description = description;
            _badgeText = badgeText;
            _iconGlyph = iconGlyph;
            _accentColor = accentColor;
            _titleFont = new Font(Loc.FontName, 10.5f, FontStyle.Bold);
            _descFont = new Font(Loc.FontName, 8.8f, FontStyle.Regular);
            _badgeFont = new Font(Loc.FontName, 8f, FontStyle.Bold);
            _iconFont = new Font("Segoe UI Symbol", 15f, FontStyle.Bold);
            Cursor = Cursors.Hand;
            Size = new Size(594, 102);
        }

        private void EnsureTimer()
        {
            if (_ft == null)
            {
                _ft = new FrameTimer();
                _ft.Tick += OnFrame;
            }
            _ft.Start();
        }

        private void OnFrame(float dt)
        {
            bool busy = false;
            float hoverTarget = _hovered ? 1f : 0f;
            _hoverT = Anim.Step(_hoverT, hoverTarget, 1f / 0.18f, dt);
            if (_hoverT != hoverTarget) busy = true;

            float selTarget = _selected ? 1f : 0f;
            _selT = Anim.Step(_selT, selTarget, 1f / 0.32f, dt);
            if (_selT != selTarget) busy = true;

            Invalidate();
            if (!busy && _ft != null) _ft.Stop();
        }

        protected override void OnMouseEnter(EventArgs e)
        {
            _hovered = true;
            EnsureTimer();
            base.OnMouseEnter(e);
        }

        protected override void OnMouseLeave(EventArgs e)
        {
            _hovered = false;
            EnsureTimer();
            base.OnMouseLeave(e);
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.TextRenderingHint = System.Drawing.Text.TextRenderingHint.ClearTypeGridFit;
            Rectangle rect = new Rectangle(0, 0, Width - 1, Height - 1);

            float hov = Anim.EaseOutCubic(_hoverT);
            float sel = Anim.EaseInOutCubic(_selT);

            Color bg = Anim.Lerp(Anim.Lerp(Theme.BgCard, Theme.BgCardHover, hov), Theme.BgCardSelected, sel);
            Color border = Anim.Lerp(Anim.Lerp(Theme.BorderSubtle, Color.FromArgb(85, 98, 138), hov), _accentColor, sel);
            float borderWidth = Anim.Lerp(1.1f, 1.8f, sel);

            using (GraphicsPath path = Theme.CreateRoundRect(rect, 9))
            using (SolidBrush bgBrush = new SolidBrush(bg))
            using (Pen borderPen = new Pen(border, borderWidth))
            {
                g.FillPath(bgBrush, path);
                g.DrawPath(borderPen, path);
            }

            Rectangle iconBox = new Rectangle(16, (Height - 46) / 2, 46, 46);
            using (GraphicsPath iconPath = Theme.CreateRoundRect(iconBox, 8))
            using (SolidBrush iconBg = new SolidBrush(Color.FromArgb((int)(36f + 16f * sel), _accentColor)))
            using (Pen iconBorder = new Pen(Color.FromArgb((int)(110f + 70f * sel), _accentColor), 1f))
            {
                g.FillPath(iconBg, iconPath);
                g.DrawPath(iconBorder, iconPath);
            }

            using (SolidBrush iconBrush = new SolidBrush(_accentColor))
            using (StringFormat sfIcon = new StringFormat())
            {
                sfIcon.Alignment = StringAlignment.Center;
                sfIcon.LineAlignment = StringAlignment.Center;
                g.DrawString(_iconGlyph, _iconFont, iconBrush, iconBox, sfIcon);
            }

            using (SolidBrush titleBrush = new SolidBrush(Theme.TextPrimary))
            {
                g.DrawString(_title, _titleFont, titleBrush, 76, 13);
            }

            using (SolidBrush descBrush = new SolidBrush(Theme.TextMuted))
            {
                RectangleF descRect = new RectangleF(76, 36, Width - 124, 42);
                g.DrawString(_description, _descFont, descBrush, descRect);
            }

            if (!string.IsNullOrEmpty(_badgeText))
            {
                using (SolidBrush badgeBrush = new SolidBrush(_accentColor))
                {
                    g.DrawString(_badgeText, _badgeFont, badgeBrush, 76, Height - 22);
                }
            }

            int radioSize = 18;
            Rectangle radioRect = new Rectangle(Width - 36, (Height - radioSize) / 2, radioSize, radioSize);
            using (Pen radioPen = new Pen(Anim.Lerp(Theme.TextMuted, _accentColor, sel), 1.8f))
            {
                g.DrawEllipse(radioPen, radioRect);
            }

            float dot = (radioSize - 8) * Anim.EaseOutBack(_selT);
            if (dot > 0.5f)
            {
                float rcx = radioRect.X + radioSize / 2f;
                float rcy = radioRect.Y + radioSize / 2f;
                using (SolidBrush dotBrush = new SolidBrush(_accentColor))
                {
                    g.FillEllipse(dotBrush, rcx - dot / 2f, rcy - dot / 2f, dot, dot);
                }
            }
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing)
            {
                if (_ft != null) { _ft.Dispose(); _ft = null; }
                if (_titleFont != null) { _titleFont.Dispose(); _titleFont = null; }
                if (_descFont != null) { _descFont.Dispose(); _descFont = null; }
                if (_badgeFont != null) { _badgeFont.Dispose(); _badgeFont = null; }
                if (_iconFont != null) { _iconFont.Dispose(); _iconFont = null; }
            }
            base.Dispose(disposing);
        }
    }

    // Fondu enchaine entre deux captures d'ecran (changement de vue statique)
    internal sealed class CrossfadeOverlay : Control
    {
        private Bitmap _from;
        private Bitmap _to;
        private float _t;
        private float _dur;
        private FrameTimer _ft;

        public CrossfadeOverlay(Bitmap from, Bitmap to, Rectangle bounds, float seconds)
        {
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint |
                     ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw, true);
            _from = from;
            _to = to;
            _dur = Math.Max(0.05f, seconds);
            Bounds = bounds;
            _ft = new FrameTimer();
            _ft.Tick += OnFrame;
        }

        public void Begin()
        {
            _ft.Start();
        }

        private void OnFrame(float dt)
        {
            _t += dt / _dur;
            if (_t >= 1f)
            {
                _ft.Stop();
                Control p = Parent;
                if (p != null) p.Controls.Remove(this);
                Dispose();
                return;
            }
            Invalidate();
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            g.Clear(Theme.BgWindow);
            GfxUtil.DrawBitmapAlpha(g, _from, 1f, 0f, 0f);
            GfxUtil.DrawBitmapAlpha(g, _to, Anim.EaseInOutCubic(_t), 0f, 0f);
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing)
            {
                if (_ft != null) { _ft.Dispose(); _ft = null; }
                if (_from != null) { _from.Dispose(); _from = null; }
                if (_to != null) { _to.Dispose(); _to = null; }
            }
            base.Dispose(disposing);
        }
    }

    internal static class ScreenFade
    {
        public static Bitmap CaptureRegion(Control host, Rectangle region)
        {
            try
            {
                int w = host.ClientSize.Width;
                int h = host.ClientSize.Height;
                if (w <= 0 || h <= 0) return null;
                using (Bitmap full = new Bitmap(w, h, System.Drawing.Imaging.PixelFormat.Format32bppArgb))
                {
                    host.DrawToBitmap(full, new Rectangle(0, 0, w, h));
                    Rectangle rr = Rectangle.Intersect(region, new Rectangle(0, 0, w, h));
                    if (rr.Width <= 0 || rr.Height <= 0) return null;
                    return full.Clone(rr, System.Drawing.Imaging.PixelFormat.Format32bppArgb);
                }
            }
            catch
            {
                return null;
            }
        }

        // Execute un changement d'interface en le masquant par un fondu enchaine
        public static void Play(Control host, Rectangle region, Action change, float seconds)
        {
            Bitmap from = null;
            if (host.IsHandleCreated && host.Visible) from = CaptureRegion(host, region);

            change();
            if (from == null) return;

            Bitmap to = CaptureRegion(host, region);
            if (to == null)
            {
                from.Dispose();
                return;
            }

            CrossfadeOverlay ov = new CrossfadeOverlay(from, to, region, seconds);
            host.Controls.Add(ov);
            ov.BringToFront();
            ov.Begin();
        }
    }

    internal enum ProgressStage
    {
        Prepare,
        RestoreSaves,
        BackupSaves,
        InstallFiles,
        RepairFiles,
        UpdateShortcuts,
        RegisterWindows,
        DeleteSaves,
        DeleteFiles,
        DeleteShortcuts,
        CleanRegistry
    }

    internal class ProgressInfo
    {
        public ProgressStage Stage;
        public string Message;
        public int CurrentItem;
        public int TotalItems;

        public ProgressInfo(ProgressStage stage, string message, int currentItem = 0, int totalItems = 0)
        {
            Stage = stage;
            Message = message;
            CurrentItem = currentItem;
            TotalItems = totalItems;
        }
    }

    // Panneau anime de base : gere le fondu enchaine depuis une image sortante
    // (ancienne vue, ancienne etape...) vers la scene courante.
    internal abstract class AnimatedPanel : Control
    {
        private Bitmap _from;
        private Bitmap _buffer;
        private float _blend = 1f;
        private float _blendDuration = 0.5f;
        private Bitmap _frame;

        // Zone ou la composition (icones, titres) est placee ; le fond couvre tout le panneau
        protected Rectangle Content;

        protected AnimatedPanel()
        {
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint |
                     ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw, true);
            BackColor = Theme.BgWindow;
        }

        protected abstract void PaintScene(Graphics g);

        public void BeginTransition(Bitmap from, float seconds)
        {
            if (_from != null)
            {
                _from.Dispose();
                _from = null;
            }
            _from = from;
            _blend = 0f;
            _blendDuration = Math.Max(0.05f, seconds);
            Present();
        }

        private void RenderFrame()
        {
            int w = Math.Max(1, Width);
            int h = Math.Max(1, Height);
            if (_frame == null || _frame.Width != w || _frame.Height != h)
            {
                if (_frame != null) _frame.Dispose();
                _frame = new Bitmap(w, h, System.Drawing.Imaging.PixelFormat.Format32bppPArgb);
            }
            using (Graphics g = Graphics.FromImage(_frame))
            {
                g.Clear(Theme.BgWindow);
                PaintComposite(g);
            }
        }

        // Recompose la scene puis rafraichit le panneau et les controles poses dessus
        public void Present()
        {
            RenderFrame();
            Invalidate();
            if (Parent == null) return;
            int mine = Parent.Controls.GetChildIndex(this, false);
            for (int i = 0; i < mine; i++)
            {
                if (Parent.Controls[i].Visible) Parent.Controls[i].Invalidate(true);
            }
        }

        public void DrawRegion(Graphics g, Rectangle region)
        {
            if (_frame == null) RenderFrame();
            g.Clear(Theme.BgWindow);
            g.DrawImage(_frame, new Rectangle(0, 0, region.Width, region.Height),
                region.X - Left, region.Y - Top, region.Width, region.Height, GraphicsUnit.Pixel);
        }

        protected void AdvanceTransition(float dt)
        {
            if (_blend >= 1f) return;
            _blend += dt / _blendDuration;
            if (_blend >= 1f)
            {
                _blend = 1f;
                if (_from != null)
                {
                    _from.Dispose();
                    _from = null;
                }
            }
        }

        // Capture exacte de ce qui est affiche (transition en cours comprise)
        public Bitmap CaptureFrame()
        {
            int w = Math.Max(1, Width);
            int h = Math.Max(1, Height);
            Bitmap bmp = new Bitmap(w, h, System.Drawing.Imaging.PixelFormat.Format32bppArgb);
            using (Graphics g = Graphics.FromImage(bmp))
            {
                g.Clear(Theme.BgWindow);
                PaintComposite(g);
            }
            return bmp;
        }

        private static void PrepareGraphics(Graphics g)
        {
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.TextRenderingHint = System.Drawing.Text.TextRenderingHint.AntiAliasGridFit;
        }

        private void PaintComposite(Graphics g)
        {
            if (_from == null && _blend >= 1f)
            {
                PrepareGraphics(g);
                PaintScene(g);
                return;
            }

            if (_buffer == null || _buffer.Width != Width || _buffer.Height != Height)
            {
                if (_buffer != null) _buffer.Dispose();
                _buffer = new Bitmap(Math.Max(1, Width), Math.Max(1, Height), System.Drawing.Imaging.PixelFormat.Format32bppArgb);
            }

            using (Graphics bg = Graphics.FromImage(_buffer))
            {
                bg.Clear(Theme.BgWindow);
                PrepareGraphics(bg);
                PaintScene(bg);
            }

            float k = Anim.EaseInOutCubic(_blend);
            g.Clear(Theme.BgWindow);
            if (_from != null) GfxUtil.DrawBitmapAlpha(g, _from, 1f, 0f, 0f);
            GfxUtil.DrawBitmapAlpha(g, _buffer, k, 0f, (1f - k) * 8f);
        }

        protected override void OnPaintBackground(PaintEventArgs e)
        {
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            if (_frame == null) RenderFrame();
            e.Graphics.DrawImage(_frame, new Rectangle(0, 0, _frame.Width, _frame.Height),
                0, 0, _frame.Width, _frame.Height, GraphicsUnit.Pixel);
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing)
            {
                if (_from != null) { _from.Dispose(); _from = null; }
                if (_buffer != null) { _buffer.Dispose(); _buffer = null; }
                if (_frame != null) { _frame.Dispose(); _frame = null; }
            }
            base.Dispose(disposing);
        }
    }

    internal class ProgressAnimationPanel : AnimatedPanel
    {
        private class FlyingItem
        {
            public float Progress;
            public float Speed;
            public float Size;
            public float Arc;
            public int Variant;
            public Color Color;
            public float TrailAccum;
        }

        private class SparkParticle
        {
            public float X, Y, VX, VY;
            public float Life, MaxLife;
            public float Size;
            public Color Color;
        }

        private ProgressStage _stage;
        private string _statusText = "";
        private string _prevStatusText = "";
        private float _statusMix = 1f;
        private int _percent;
        private int _currentItem;
        private int _totalItems;
        private float _dispPercent;
        private float _dispItem;

        private float _time;
        private float _stageTime;
        private float _spawnAccum;
        private float _emitAccum;
        private float _folderPulse;
        private float _badgePulse1;
        private float _badgePulse2;

        private List<FlyingItem> _flyingItems = new List<FlyingItem>();
        private List<SparkParticle> _sparks = new List<SparkParticle>();
        private Random _rng = new Random();

        private Font _badgeFont;
        private Font _stageTitleFont;
        private Font _stageSubFont;

        public ProgressAnimationPanel(Size scene, Rectangle content)
        {
            Size = scene;
            Content = content;
            _badgeFont = new Font(Loc.FontName, 8f, FontStyle.Bold);
            _stageTitleFont = new Font(Loc.FontName, 12.5f, FontStyle.Bold);
            _stageSubFont = new Font(Loc.FontName, 8.8f, FontStyle.Regular);
            ApplyStage(ProgressStage.Prepare);
        }

        private float HeadlineTop
        {
            get { return Content.Height - 77f; }
        }

        private float CenterY
        {
            get { return 36f + (HeadlineTop - 36f) * 0.5f + 5f; }
        }

        // Etape de depart : aucune transition interne (le fondu vient de l'ancienne vue)
        public void SetInitialStage(ProgressStage stage, string statusText, int percent)
        {
            ApplyStage(stage);
            _statusText = statusText ?? "";
            _prevStatusText = _statusText;
            _statusMix = 1f;
            _percent = percent;
            _dispPercent = percent;
            Present();
        }

        public void SetStage(ProgressStage stage, string statusText, int percent, int currentItem, int totalItems)
        {
            string newText = statusText ?? "";

            if (_stage != stage)
            {
                // Fondu enchaine depuis l'image exacte de l'etape precedente
                BeginTransition(CaptureFrame(), 0.55f);
                ApplyStage(stage);
                _statusText = newText;
                _prevStatusText = newText;
                _statusMix = 1f;
            }
            else if (newText != _statusText)
            {
                _prevStatusText = _statusText;
                _statusText = newText;
                _statusMix = 0f;
            }

            _percent = percent;
            _currentItem = currentItem;
            _totalItems = totalItems;
            Present();
        }

        private void ApplyStage(ProgressStage stage)
        {
            _stage = stage;
            _stageTime = 0f;
            _spawnAccum = 0f;
            _emitAccum = 0f;
            _flyingItems.Clear();
            _sparks.Clear();
            _folderPulse = 0f;
            _badgePulse1 = 0f;
            _badgePulse2 = 0f;
            SeedInitialElements();
        }

        private void SeedInitialElements()
        {
            if (_stage == ProgressStage.InstallFiles || _stage == ProgressStage.RepairFiles)
            {
                Color c = (_stage == ProgressStage.RepairFiles) ? Theme.BlueAccent : Theme.GoldBright;
                for (int i = 0; i < 3; i++)
                {
                    _flyingItems.Add(new FlyingItem
                    {
                        Progress = i * 0.30f,
                        Speed = 0.88f,
                        Size = 16f,
                        Variant = i % 3,
                        Color = (i == 1 && _stage == ProgressStage.InstallFiles) ? Theme.Emerald : c
                    });
                }
            }
            else if (_stage == ProgressStage.UpdateShortcuts)
            {
                _flyingItems.Add(new FlyingItem { Progress = 0.05f, Speed = 0.95f, Arc = 32f, Size = 24f, Variant = 0, Color = Theme.GoldBright });
                _flyingItems.Add(new FlyingItem { Progress = 0.0f, Speed = 0.80f, Arc = 36f, Size = 24f, Variant = 1, Color = Theme.Emerald });
            }
            else if (_stage == ProgressStage.RestoreSaves || _stage == ProgressStage.BackupSaves)
            {
                for (int i = 0; i < 4; i++)
                {
                    _flyingItems.Add(new FlyingItem
                    {
                        Progress = i * 0.25f,
                        Speed = 0.62f,
                        Size = 11f,
                        Variant = i % 2,
                        Color = Theme.Emerald
                    });
                }
            }
        }

        private Color GetStageAccent()
        {
            switch (_stage)
            {
                case ProgressStage.RestoreSaves:
                case ProgressStage.BackupSaves:
                    return Theme.Emerald;
                case ProgressStage.RepairFiles:
                    return Theme.BlueAccent;
                case ProgressStage.DeleteSaves:
                case ProgressStage.DeleteFiles:
                case ProgressStage.DeleteShortcuts:
                case ProgressStage.CleanRegistry:
                    return Theme.Danger;
                default:
                    return Theme.GoldBright;
            }
        }

        private string GetStageBadgeLabel()
        {
            switch (_stage)
            {
                case ProgressStage.Prepare:
                case ProgressStage.InstallFiles:
                case ProgressStage.UpdateShortcuts:
                case ProgressStage.RegisterWindows:
                    return Loc.T("cat_install");
                case ProgressStage.RestoreSaves:
                case ProgressStage.BackupSaves:
                    return Loc.T("cat_saves");
                case ProgressStage.RepairFiles:
                    return Loc.T("cat_repair");
                case ProgressStage.DeleteSaves:
                case ProgressStage.DeleteFiles:
                case ProgressStage.DeleteShortcuts:
                case ProgressStage.CleanRegistry:
                    return Loc.T("cat_clean");
                default:
                    return Loc.T("cat_default");
            }
        }

        private string GetStageHeadline()
        {
            string key = "h_" + _stage.ToString();
            string s = Loc.T(key, "__NOM_JEU__");
            if (s == key) s = Loc.T("h_default");
            return s;
        }

        private bool IsNumericStage()
        {
            return (_stage == ProgressStage.InstallFiles || _stage == ProgressStage.RepairFiles) && _totalItems > 0;
        }

        private string GetDetailLine()
        {
            if (IsNumericStage())
            {
                int item = (int)Math.Round(_dispItem);
                int pct = (int)Math.Round(_dispPercent);
                return Loc.T("detail_items", item, _totalItems, pct);
            }
            return _statusText;
        }

        private static PointF Bezier(PointF p0, PointF p1, PointF p2, PointF p3, float t)
        {
            float u = 1f - t;
            float b0 = u * u * u;
            float b1 = 3f * u * u * t;
            float b2 = 3f * u * t * t;
            float b3 = t * t * t;
            return new PointF(
                b0 * p0.X + b1 * p1.X + b2 * p2.X + b3 * p3.X,
                b0 * p0.Y + b1 * p1.Y + b2 * p2.Y + b3 * p3.Y);
        }

        // Trajectoire unique : la meme courbe sert au trait pointille ET aux fichiers en vol
        private static PointF[] GetArc(float cx, float cy)
        {
            return new PointF[]
            {
                new PointF(cx - 125f + 34f, cy - 8f),
                new PointF(cx - 35f, cy - 62f),
                new PointF(cx + 35f, cy - 62f),
                new PointF(cx + 125f - 34f, cy - 8f)
            };
        }

        private void AddSpark(float x, float y, float vx, float vy, float maxLife, float size, Color color)
        {
            if (_sparks.Count > 240) return;
            _sparks.Add(new SparkParticle { X = x, Y = y, VX = vx, VY = vy, Life = 1f, MaxLife = maxLife, Size = size, Color = color });
        }

        private void Burst(float x, float y, int count, float minSpeed, float maxSpeed, float maxLife, float size, Color color)
        {
            for (int s = 0; s < count; s++)
            {
                double ang = (Math.PI * 2.0 * s) / count + _rng.NextDouble() * 0.4;
                float sp = minSpeed + (float)_rng.NextDouble() * (maxSpeed - minSpeed);
                AddSpark(x, y, (float)(Math.Cos(ang) * sp), (float)(Math.Sin(ang) * sp), maxLife, size, color);
            }
        }

        private void SpawnFileItem()
        {
            Color c = (_stage == ProgressStage.RepairFiles) ? Theme.BlueAccent : Theme.GoldBright;
            if (_stage == ProgressStage.InstallFiles && _rng.Next(3) == 0) c = Theme.Emerald;
            _flyingItems.Add(new FlyingItem
            {
                Progress = 0f,
                Speed = 0.82f + (float)_rng.NextDouble() * 0.16f,
                Size = 15f + (float)_rng.NextDouble() * 3f,
                Variant = _rng.Next(3),
                Color = c
            });
        }

        public void UpdateAnimation(float dt)
        {
            AdvanceTransition(dt);

            _time += dt;
            _stageTime += dt;
            _folderPulse = Math.Max(0f, _folderPulse - dt * 2.6f);
            _badgePulse1 = Math.Max(0f, _badgePulse1 - dt * 1.9f);
            _badgePulse2 = Math.Max(0f, _badgePulse2 - dt * 1.9f);
            _dispPercent = Anim.Approach(_dispPercent, _percent, 6f, dt);
            _dispItem = Anim.Approach(_dispItem, _currentItem, 8f, dt);
            if (_statusMix < 1f) _statusMix = Math.Min(1f, _statusMix + dt / 0.28f);

            float cx = Content.Width / 2f;
            float cy = CenterY;

            if (_stage == ProgressStage.InstallFiles || _stage == ProgressStage.RepairFiles)
            {
                PointF[] arc = GetArc(cx, cy);

                _spawnAccum += dt;
                if (_spawnAccum >= 0.34f)
                {
                    _spawnAccum -= 0.34f;
                    SpawnFileItem();
                }

                for (int i = _flyingItems.Count - 1; i >= 0; i--)
                {
                    FlyingItem item = _flyingItems[i];
                    item.Progress += dt * item.Speed;

                    float t = Anim.EaseInOutSine(Math.Min(1f, item.Progress));
                    PointF pos = Bezier(arc[0], arc[1], arc[2], arc[3], t);

                    item.TrailAccum += dt * 34f;
                    while (item.TrailAccum >= 1f)
                    {
                        item.TrailAccum -= 1f;
                        AddSpark(
                            pos.X, pos.Y,
                            ((float)_rng.NextDouble() - 0.5f) * 18f,
                            ((float)_rng.NextDouble() - 0.5f) * 18f,
                            0.45f, 2.5f, item.Color);
                    }

                    if (item.Progress >= 1f)
                    {
                        _folderPulse = 1f;
                        Burst(arc[3].X, arc[3].Y, 6, 25f, 70f, 0.5f, 3f, item.Color);
                        _flyingItems.RemoveAt(i);
                    }
                }
            }
            else if (_stage == ProgressStage.UpdateShortcuts)
            {
                for (int i = 0; i < _flyingItems.Count; i++)
                {
                    FlyingItem item = _flyingItems[i];
                    float prev = item.Progress;
                    item.Progress += dt * item.Speed;

                    if (prev < 1f && item.Progress >= 1f)
                    {
                        float targetX = (item.Variant == 0) ? (cx - 122f) : (cx + 122f);
                        if (item.Variant == 0) _badgePulse1 = 1f;
                        else _badgePulse2 = 1f;
                        Burst(targetX, cy, 10, 35f, 70f, 0.65f, 3.2f, item.Color);
                    }

                    if (item.Progress > 1.7f)
                    {
                        item.Progress = 0f;
                    }
                }
            }
            else if (_stage == ProgressStage.RestoreSaves || _stage == ProgressStage.BackupSaves)
            {
                for (int i = 0; i < _flyingItems.Count; i++)
                {
                    FlyingItem item = _flyingItems[i];
                    item.Progress += dt * item.Speed;
                    if (item.Progress >= 1f)
                    {
                        item.Progress -= 1f;
                        _folderPulse = 0.85f;
                    }
                }
            }
            else if (_stage == ProgressStage.DeleteSaves || _stage == ProgressStage.DeleteFiles ||
                     _stage == ProgressStage.DeleteShortcuts || _stage == ProgressStage.CleanRegistry)
            {
                _emitAccum += dt * 26f;
                while (_emitAccum >= 1f)
                {
                    _emitAccum -= 1f;
                    AddSpark(
                        cx + ((float)_rng.NextDouble() - 0.5f) * 90f,
                        cy + ((float)_rng.NextDouble() - 0.5f) * 40f,
                        ((float)_rng.NextDouble() - 0.5f) * 26f,
                        -(28f + (float)_rng.NextDouble() * 48f),
                        0.85f,
                        2.5f + (float)_rng.NextDouble() * 3.5f,
                        (_rng.Next(2) == 0) ? Theme.Danger : Color.FromArgb(252, 165, 165));
                }
            }

            for (int i = _sparks.Count - 1; i >= 0; i--)
            {
                SparkParticle sp = _sparks[i];
                sp.X += sp.VX * dt;
                sp.Y += sp.VY * dt;
                sp.Life -= dt / sp.MaxLife;
                if (sp.Life <= 0f) _sparks.RemoveAt(i);
            }

            Present();
        }

        protected override void PaintScene(Graphics g)
        {
            Color accent = GetStageAccent();
            GraphicsState origine = g.Save();
            g.TranslateTransform(Content.X, Content.Y);

            float cx = Content.Width / 2f;
            float cy = CenterY;

            // Halo radial ambiant autour de l'animation centrale
            float haloR = 135f + (float)Math.Sin(_time * 2.4f) * 10f;
            using (GraphicsPath gpHalo = new GraphicsPath())
            {
                gpHalo.AddEllipse(cx - haloR, cy - haloR * 0.72f, haloR * 2f, haloR * 1.44f);
                using (PathGradientBrush pgb = new PathGradientBrush(gpHalo))
                {
                    pgb.CenterColor = Color.FromArgb(26, accent);
                    pgb.SurroundColors = new Color[] { Color.FromArgb(0, accent) };
                    g.FillPath(pgb, gpHalo);
                }
            }

            // Badge d'etape en haut de la carte
            string badgeText = GetStageBadgeLabel();
            SizeF badgeSize = g.MeasureString(badgeText, _badgeFont);
            float pillW = badgeSize.Width + 24f;
            float pillH = 22f;
            RectangleF pillRect = new RectangleF((Content.Width - pillW) / 2f, 14f, pillW, pillH);
            using (GraphicsPath pillPath = Theme.CreateRoundRect(pillRect, 11f))
            using (SolidBrush pillBg = new SolidBrush(Color.FromArgb(34, accent)))
            using (Pen pillPen = new Pen(Color.FromArgb(120, accent), 1f))
            using (SolidBrush pillTxt = new SolidBrush(accent))
            using (StringFormat sf = new StringFormat())
            {
                sf.Alignment = StringAlignment.Center;
                sf.LineAlignment = StringAlignment.Center;
                g.FillPath(pillBg, pillPath);
                g.DrawPath(pillPen, pillPath);
                g.DrawString(badgeText, _badgeFont, pillTxt, pillRect, sf);
            }

            // Animation specifique a l'operation en cours
            switch (_stage)
            {
                case ProgressStage.Prepare:
                    DrawPrepareAnimation(g, cx, cy, accent);
                    break;
                case ProgressStage.RestoreSaves:
                    DrawSavesTransferAnimation(g, cx, cy, true);
                    break;
                case ProgressStage.BackupSaves:
                    DrawSavesTransferAnimation(g, cx, cy, false);
                    break;
                case ProgressStage.InstallFiles:
                    DrawFilesTransferAnimation(g, cx, cy, false);
                    break;
                case ProgressStage.RepairFiles:
                    DrawFilesTransferAnimation(g, cx, cy, true);
                    break;
                case ProgressStage.UpdateShortcuts:
                    DrawShortcutsAnimation(g, cx, cy);
                    break;
                case ProgressStage.RegisterWindows:
                    DrawRegistryAnimation(g, cx, cy, false);
                    break;
                case ProgressStage.CleanRegistry:
                    DrawRegistryAnimation(g, cx, cy, true);
                    break;
                default:
                    DrawDeleteAnimation(g, cx, cy);
                    break;
            }

            // Particules d'etincelles / braises
            for (int i = 0; i < _sparks.Count; i++)
            {
                SparkParticle sp = _sparks[i];
                int alpha = Math.Max(0, Math.Min(255, (int)(sp.Life * 255f)));
                using (SolidBrush b = new SolidBrush(Color.FromArgb(alpha, sp.Color)))
                {
                    g.FillEllipse(b, sp.X - sp.Size / 2f, sp.Y - sp.Size / 2f, sp.Size, sp.Size);
                }
            }

            // Titre de l'action et sous-texte dynamique en bas de la carte
            float headTop = HeadlineTop;
            using (SolidBrush titleBrush = new SolidBrush(Theme.TextPrimary))
            using (StringFormat sf = new StringFormat())
            {
                sf.Alignment = StringAlignment.Center;
                sf.LineAlignment = StringAlignment.Center;
                g.DrawString(GetStageHeadline(), _stageTitleFont, titleBrush, new RectangleF(18f, headTop, Content.Width - 36f, 28f), sf);
            }

            using (StringFormat sf = new StringFormat())
            {
                sf.Alignment = StringAlignment.Center;
                sf.LineAlignment = StringAlignment.Center;
                sf.Trimming = StringTrimming.EllipsisCharacter;

                float subTop = headTop + 30f;
                if (_statusMix < 1f && !IsNumericStage() && !string.IsNullOrEmpty(_prevStatusText))
                {
                    float m = Anim.EaseOutCubic(_statusMix);
                    using (SolidBrush oldBrush = new SolidBrush(Anim.Alpha(Theme.TextMuted, 1f - m)))
                        g.DrawString(_prevStatusText, _stageSubFont, oldBrush, new RectangleF(24f, subTop - m * 4f, Content.Width - 48f, 24f), sf);
                    using (SolidBrush newBrush = new SolidBrush(Anim.Alpha(Theme.TextMuted, m)))
                        g.DrawString(_statusText, _stageSubFont, newBrush, new RectangleF(24f, subTop + (1f - m) * 4f, Content.Width - 48f, 24f), sf);
                }
                else
                {
                    using (SolidBrush subBrush = new SolidBrush(Theme.TextMuted))
                        g.DrawString(GetDetailLine(), _stageSubFont, subBrush, new RectangleF(24f, subTop, Content.Width - 48f, 24f), sf);
                }
            }

            g.Restore(origine);
        }

        private void DrawPrepareAnimation(Graphics g, float cx, float cy, Color accent)
        {
            // Cadre blueprint (pointilles qui defilent doucement)
            RectangleF box = new RectangleF(cx - 54f, cy - 40f, 108f, 80f);
            using (Pen dashPen = new Pen(Color.FromArgb(140, accent), 1.5f))
            using (SolidBrush fill = new SolidBrush(Color.FromArgb(24, accent)))
            {
                dashPen.DashStyle = DashStyle.Dash;
                dashPen.DashOffset = _time * 3f;
                g.FillRectangle(fill, box);
                g.DrawRectangle(dashPen, box.X, box.Y, box.Width, box.Height);
            }

            // Engrenage central rotatif
            float angle = _time * 85f;
            int teeth = 8;
            float rOuter = 24f;
            float rInner = 16f;
            using (Pen gearPen = new Pen(accent, 2.2f))
            {
                g.DrawEllipse(gearPen, cx - rInner, cy - rInner, rInner * 2f, rInner * 2f);
                g.DrawEllipse(gearPen, cx - 6f, cy - 6f, 12f, 12f);
                for (int i = 0; i < teeth; i++)
                {
                    double rad = (angle + i * (360.0 / teeth)) * Math.PI / 180.0;
                    float x1 = cx + (float)Math.Cos(rad) * rInner;
                    float y1 = cy + (float)Math.Sin(rad) * rInner;
                    float x2 = cx + (float)Math.Cos(rad) * rOuter;
                    float y2 = cy + (float)Math.Sin(rad) * rOuter;
                    g.DrawLine(gearPen, x1, y1, x2, y2);
                }
            }

            // Faisceau de balayage vertical (s'estompe aux extremites)
            float s = (float)Math.Sin(_time * 3.5f) * 0.5f + 0.5f;
            float scanY = (cy - 36f) + s * 72f;
            float edgeFade = 0.35f + 0.65f * (float)Math.Sin(Math.PI * s);
            using (Pen scanPen = new Pen(Color.FromArgb((int)(200f * edgeFade), Theme.Emerald), 2f))
            {
                g.DrawLine(scanPen, cx - 50f, scanY, cx + 50f, scanY);
            }
        }

        private void DrawSavesTransferAnimation(Graphics g, float cx, float cy, bool isRestore)
        {
            float leftX = cx - 125f;
            float rightX = cx + 125f;

            // Coffre de sauvegarde (gauche)
            DrawShieldVault(g, leftX, cy, Theme.Emerald, !isRestore ? _folderPulse : 0f);

            // Dossier de jeu (droite)
            DrawStylizedFolder(g, rightX, cy, Theme.GoldBright, isRestore ? _folderPulse : 0f);

            // Ligne guide pointillee
            using (Pen guidePen = new Pen(Color.FromArgb(75, Theme.Emerald), 1.4f))
            {
                guidePen.DashStyle = DashStyle.Dot;
                g.DrawLine(guidePen, leftX + 38f, cy, rightX - 38f, cy);
            }

            // Spheres de donnees en transit (fondu aux deux extremites)
            for (int i = 0; i < _flyingItems.Count; i++)
            {
                FlyingItem item = _flyingItems[i];
                float p = Anim.Clamp01(item.Progress);
                float t = isRestore ? p : (1f - p);
                float x = (leftX + 36f) + ((rightX - 36f) - (leftX + 36f)) * t;
                float y = cy + (float)Math.Sin(t * Math.PI * 2f + item.Variant) * 10f;
                float a = Anim.Clamp01(p / 0.12f) * Anim.Clamp01((1f - p) / 0.12f);

                using (SolidBrush glow = new SolidBrush(Color.FromArgb((int)(70f * a), Theme.Emerald)))
                using (SolidBrush core = new SolidBrush(Anim.Alpha(Theme.Emerald, a)))
                {
                    g.FillEllipse(glow, x - 9f, y - 9f, 18f, 18f);
                    g.FillEllipse(core, x - 4.5f, y - 4.5f, 9f, 9f);
                }
            }
        }

        private void DrawFilesTransferAnimation(Graphics g, float cx, float cy, bool isRepair)
        {
            Color mainAccent = isRepair ? Theme.BlueAccent : Theme.GoldBright;
            float leftX = cx - 125f;
            float rightX = cx + 125f;

            // Paquet / archive source a gauche
            DrawArchiveCrate(g, leftX, cy, mainAccent, _time);

            // Dossier de destination a droite (rebondit a chaque fichier recu)
            DrawStylizedFolder(g, rightX, cy, isRepair ? Theme.BlueAccent : Theme.Emerald, _folderPulse);

            // Trajectoire courbe en pointilles (meme courbe que les fichiers)
            PointF[] arc = GetArc(cx, cy);
            using (GraphicsPath arcPath = new GraphicsPath())
            using (Pen arcPen = new Pen(Color.FromArgb(55, mainAccent), 1.3f))
            {
                arcPen.DashStyle = DashStyle.Dash;
                arcPath.AddBezier(arc[0], arc[1], arc[2], arc[3]);
                g.DrawPath(arcPen, arcPath);
            }

            // Mini icones de fichiers volant le long de l'arc
            for (int i = 0; i < _flyingItems.Count; i++)
            {
                FlyingItem item = _flyingItems[i];
                float p = Anim.Clamp01(item.Progress);
                float t = Anim.EaseInOutSine(p);
                PointF pos = Bezier(arc[0], arc[1], arc[2], arc[3], t);
                float fadeIn = Anim.Clamp01(p / 0.14f);
                float fadeOut = Anim.Clamp01((1f - p) / 0.10f);
                float a = fadeIn * fadeOut;
                float scale = 0.6f + 0.4f * fadeIn;
                float tilt = (t - 0.5f) * 24f;
                DrawMiniDocument(g, pos.X, pos.Y, item.Size * scale, item.Color, a, tilt);
            }

            if (isRepair)
            {
                // Croix de maintenance pulsante sous la trajectoire
                float pulse = 0.7f + 0.3f * (float)Math.Sin(_time * 5f);
                using (Pen plusPen = new Pen(Color.FromArgb((int)(180f * pulse), Theme.BlueAccent), 2.5f))
                {
                    g.DrawLine(plusPen, cx - 10f, cy + 28f, cx + 10f, cy + 28f);
                    g.DrawLine(plusPen, cx, cy + 18f, cx, cy + 38f);
                }
            }
        }

        private void DrawShortcutsAnimation(Graphics g, float cx, float cy)
        {
            float leftX = cx - 122f;
            float rightX = cx + 122f;

            // Icone ecran Bureau a gauche
            DrawDesktopScreen(g, leftX, cy, Theme.GoldBright, _badgePulse1);

            // Icone grille Menu Demarrer a droite
            DrawStartMenuGrid(g, rightX, cy, Theme.Emerald, _badgePulse2);

            // Centre : icone d'origine du jeu
            RectangleF centerBox = new RectangleF(cx - 20f, cy - 20f, 40f, 40f);
            using (GraphicsPath p = Theme.CreateRoundRect(centerBox, 8f))
            using (SolidBrush b = new SolidBrush(Color.FromArgb(40, Theme.Gold)))
            using (Pen pen = new Pen(Theme.Gold, 1.5f))
            {
                g.FillPath(b, p);
                g.DrawPath(pen, p);
            }
            DrawShortcutBadge(g, cx, cy, 22f, Theme.GoldBright, 1f);

            // Tuiles de raccourci : elles s'envolent puis s'estompent a l'arrivee
            for (int i = 0; i < _flyingItems.Count; i++)
            {
                FlyingItem item = _flyingItems[i];
                float t = Anim.Clamp01(item.Progress);
                if (item.Progress >= 1f) continue;
                float ease = 1f - (1f - t) * (1f - t);
                float targetX = (item.Variant == 0) ? leftX : rightX;
                float x = cx + (targetX - cx) * ease;
                float y = cy - (float)Math.Sin(ease * Math.PI) * item.Arc;
                float a = Anim.Clamp01(t / 0.10f) * Anim.Clamp01((1f - t) / 0.18f);
                DrawShortcutBadge(g, x, y, item.Size, item.Color, a);
            }
        }

        private void DrawRegistryAnimation(Graphics g, float cx, float cy, bool isClean)
        {
            Color col = isClean ? Theme.Danger : Theme.BlueAccent;
            float spread;
            if (isClean) spread = Anim.EaseOutCubic(_stageTime / 1.4f) * 22f + (float)Math.Sin(_time * 4f) * 2f;
            else spread = 2f;

            // Quatre blocs parfaitement centres autour du point (cx, cy)
            float dx = 14f + spread;
            float dy = 13f + spread * 0.6f;
            PointF[] centers = new PointF[]
            {
                new PointF(-dx, -dy),
                new PointF(dx, -dy),
                new PointF(-dx, dy),
                new PointF(dx, dy)
            };

            for (int i = 0; i < centers.Length; i++)
            {
                float wave = (float)Math.Sin(_time * 4.5f - i * 0.8f) * 0.5f + 0.5f;
                int alpha = isClean ? Math.Max(40, 220 - (int)(_stageTime * 90f)) : (int)(110f + wave * 130f);
                RectangleF pane = new RectangleF(cx + centers[i].X - 11f, cy + centers[i].Y - 11f, 22f, 22f);
                using (GraphicsPath path = Theme.CreateRoundRect(pane, 4f))
                using (SolidBrush fill = new SolidBrush(Color.FromArgb(alpha / 3, col)))
                using (Pen pen = new Pen(Color.FromArgb(alpha, col), 1.8f))
                {
                    g.FillPath(fill, path);
                    g.DrawPath(pen, path);
                }
            }

            if (!isClean)
            {
                // Anneau de synchronisation autour des 4 blocs
                float ringR = 46f + (float)Math.Sin(_time * 3f) * 4f;
                using (Pen ringPen = new Pen(Color.FromArgb(110, Theme.GoldBright), 1.5f))
                {
                    ringPen.DashStyle = DashStyle.Dash;
                    ringPen.DashOffset = -_time * 2f;
                    g.DrawEllipse(ringPen, cx - ringR, cy - ringR, ringR * 2f, ringR * 2f);
                }
            }
        }

        private void DrawDeleteAnimation(Graphics g, float cx, float cy)
        {
            float shrink = 1f - 0.65f * Anim.EaseOutCubic(_stageTime / 2.8f);
            float w = 58f * shrink;
            float h = 46f * shrink;

            RectangleF rect = new RectangleF(cx - w / 2f, cy - h / 2f, w, h);
            using (GraphicsPath path = Theme.CreateRoundRect(rect, 7f))
            using (SolidBrush fill = new SolidBrush(Color.FromArgb(45, Theme.Danger)))
            using (Pen pen = new Pen(Theme.Danger, 1.8f))
            {
                g.FillPath(fill, path);
                g.DrawPath(pen, path);
            }

            // Croix de suppression au centre
            float cross = 14f * shrink;
            using (Pen xPen = new Pen(Theme.Danger, 2.4f))
            {
                xPen.StartCap = LineCap.Round;
                xPen.EndCap = LineCap.Round;
                g.DrawLine(xPen, cx - cross, cy - cross, cx + cross, cy + cross);
                g.DrawLine(xPen, cx + cross, cy - cross, cx - cross, cy + cross);
            }
        }

        private static void DrawArchiveCrate(Graphics g, float x, float y, Color accent, float time)
        {
            float bob = (float)Math.Sin(time * 4.2f) * 2.5f;
            RectangleF box = new RectangleF(x - 28f, y - 24f + bob, 56f, 48f);
            using (GraphicsPath p = Theme.CreateRoundRect(box, 7f))
            using (SolidBrush fill = new SolidBrush(Color.FromArgb(35, accent)))
            using (Pen pen = new Pen(accent, 1.8f))
            {
                g.FillPath(fill, p);
                g.DrawPath(pen, p);
                g.DrawLine(pen, box.Left, box.Top + 14f, box.Right, box.Top + 14f);
                g.DrawLine(pen, x, box.Top, x, box.Bottom);
            }
        }

        private static void DrawStylizedFolder(Graphics g, float x, float y, Color accent, float pulse)
        {
            float pe = Anim.EaseOutCubic(pulse);
            float scale = 1f + pe * 0.14f;
            float w = 62f * scale;
            float h = 46f * scale;
            float left = x - w / 2f;
            float top = y - h / 2f;

            if (pulse > 0.05f)
            {
                float r = 42f + (1f - pulse) * 22f;
                using (Pen ring = new Pen(Color.FromArgb((int)(pulse * 180f), accent), 2f))
                {
                    g.DrawEllipse(ring, x - r, y - r, r * 2f, r * 2f);
                }
            }

            RectangleF tab = new RectangleF(left, top - 6f, w * 0.44f, 10f);
            RectangleF body = new RectangleF(left, top, w, h);

            using (GraphicsPath tabPath = Theme.CreateRoundRect(tab, 4f))
            using (GraphicsPath bodyPath = Theme.CreateRoundRect(body, 7f))
            using (SolidBrush fill = new SolidBrush(Color.FromArgb(42, accent)))
            using (Pen pen = new Pen(accent, 1.8f))
            {
                g.FillPath(fill, tabPath);
                g.DrawPath(pen, tabPath);
                g.FillPath(fill, bodyPath);
                g.DrawPath(pen, bodyPath);
            }
        }

        private static void DrawMiniDocument(Graphics g, float x, float y, float size, Color color, float alpha, float angle)
        {
            if (alpha <= 0.01f) return;
            GraphicsState st = g.Save();
            g.TranslateTransform(x, y);
            g.RotateTransform(angle);

            float w = size * 0.82f;
            float h = size;
            RectangleF rect = new RectangleF(-w / 2f, -h / 2f, w, h);
            using (GraphicsPath p = Theme.CreateRoundRect(rect, 3f))
            using (SolidBrush fill = new SolidBrush(Color.FromArgb((int)(220f * alpha), 20, 26, 44)))
            using (Pen pen = new Pen(Anim.Alpha(color, alpha), 1.5f))
            {
                g.FillPath(fill, p);
                g.DrawPath(pen, p);
                g.DrawLine(pen, rect.Left + 3f, rect.Top + 5f, rect.Right - 3f, rect.Top + 5f);
                g.DrawLine(pen, rect.Left + 3f, rect.Top + 9f, rect.Right - 5f, rect.Top + 9f);
            }
            g.Restore(st);
        }

        private static void DrawShieldVault(Graphics g, float x, float y, Color accent, float pulse)
        {
            float scale = 1f + Anim.EaseOutCubic(pulse) * 0.12f;
            float w = 48f * scale;
            float h = 54f * scale;
            PointF[] pts = new PointF[]
            {
                new PointF(x, y - h / 2f),
                new PointF(x + w / 2f, y - h * 0.25f),
                new PointF(x + w * 0.38f, y + h * 0.28f),
                new PointF(x, y + h / 2f),
                new PointF(x - w * 0.38f, y + h * 0.28f),
                new PointF(x - w / 2f, y - h * 0.25f)
            };
            using (SolidBrush fill = new SolidBrush(Color.FromArgb(38, accent)))
            using (Pen pen = new Pen(accent, 1.8f))
            {
                g.FillPolygon(fill, pts);
                g.DrawPolygon(pen, pts);
            }
        }

        private static void DrawDesktopScreen(Graphics g, float x, float y, Color accent, float pulse)
        {
            if (pulse > 0.05f)
            {
                float r = 42f + (1f - pulse) * 20f;
                using (Pen ring = new Pen(Color.FromArgb((int)(pulse * 180f), accent), 2f))
                    g.DrawEllipse(ring, x - r, y - r, r * 2f, r * 2f);
            }

            RectangleF screen = new RectangleF(x - 32f, y - 24f, 64f, 42f);
            using (GraphicsPath p = Theme.CreateRoundRect(screen, 5f))
            using (SolidBrush fill = new SolidBrush(Color.FromArgb(32, accent)))
            using (Pen pen = new Pen(accent, 1.7f))
            {
                g.FillPath(fill, p);
                g.DrawPath(pen, p);
                g.DrawLine(pen, x - 12f, y + 23f, x + 12f, y + 23f);
                g.DrawLine(pen, x, y + 18f, x, y + 23f);
            }
        }

        private static void DrawStartMenuGrid(Graphics g, float x, float y, Color accent, float pulse)
        {
            if (pulse > 0.05f)
            {
                float r = 42f + (1f - pulse) * 20f;
                using (Pen ring = new Pen(Color.FromArgb((int)(pulse * 180f), accent), 2f))
                    g.DrawEllipse(ring, x - r, y - r, r * 2f, r * 2f);
            }

            RectangleF panel = new RectangleF(x - 28f, y - 26f, 56f, 52f);
            using (GraphicsPath p = Theme.CreateRoundRect(panel, 6f))
            using (SolidBrush fill = new SolidBrush(Color.FromArgb(32, accent)))
            using (Pen pen = new Pen(accent, 1.7f))
            {
                g.FillPath(fill, p);
                g.DrawPath(pen, p);
                for (int r = 0; r < 2; r++)
                {
                    for (int c = 0; c < 2; c++)
                    {
                        g.DrawRectangle(pen, x - 18f + c * 20f, y - 16f + r * 18f, 14f, 12f);
                    }
                }
            }
        }

        private static void DrawShortcutBadge(Graphics g, float x, float y, float size, Color accent, float alpha)
        {
            if (alpha <= 0.01f) return;
            RectangleF tile = new RectangleF(x - size / 2f, y - size / 2f, size, size);
            using (GraphicsPath p = Theme.CreateRoundRect(tile, 5f))
            using (SolidBrush fill = new SolidBrush(Color.FromArgb((int)(230f * alpha), 18, 24, 42)))
            using (Pen pen = new Pen(Anim.Alpha(accent, alpha), 1.6f))
            {
                g.FillPath(fill, p);
                g.DrawPath(pen, p);
                // Fleche diagonale caracteristique d'un raccourci Windows
                float ax = tile.Left + 5f;
                float ay = tile.Bottom - 5f;
                float bx = tile.Right - 5f;
                float by = tile.Top + 5f;
                g.DrawLine(pen, ax, ay, bx, by);
                g.DrawLine(pen, bx - 6f, by, bx, by);
                g.DrawLine(pen, bx, by, bx, by + 6f);
            }
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing)
            {
                if (_badgeFont != null) { _badgeFont.Dispose(); _badgeFont = null; }
                if (_stageTitleFont != null) { _stageTitleFont.Dispose(); _stageTitleFont = null; }
                if (_stageSubFont != null) { _stageSubFont.Dispose(); _stageSubFont = null; }
            }
            base.Dispose(disposing);
        }
    }

    internal class CompletionAnimationPanel : AnimatedPanel
    {
        public enum AnimationType { Install, Repair, Uninstall }

        private class Particle
        {
            public float X, Y, VX, VY;
            public float Size;
            public float Rotation, RotationSpeed;
            public Color Color;
            public float Life, MaxLife;
            public float Drag, Gravity;
            public int Shape;
            public float ShimmerPhase;
            public float Age;
            public float FadeIn;
            public float Delay;
        }

        private class Ring
        {
            public float StartTime;
            public float Duration;
            public Color Color;
            public float MaxRadius;
            public float Thickness;
        }

        private AnimationType _type;
        private string _title;
        private string _subtitle;
        private float _time;
        private float _bgPhase;
        private float _ambientAccum;
        private Random _random = new Random();

        private List<Particle> _confetti = new List<Particle>();
        private List<Particle> _burst = new List<Particle>();
        private List<Particle> _sparkles = new List<Particle>();
        private List<Particle> _dust = new List<Particle>();
        private List<Ring> _rings = new List<Ring>();

        private Color _accent;
        private Color _accentSecondary;

        private float _circleScale;
        private float _checkProgress;
        private float _checkGlow;
        private float _titleAlpha;
        private float _titleOffsetY;
        private float _subtitleAlpha;
        private float _subtitleOffsetY;

        private Font _titleFont;
        private Font _subFont;

        public float AnimationTime { get { return _time; } }

        // Decalage vertical : centre la composition quand le panneau est moins haut que 275 px
        private float OffsetY
        {
            get { return (Content.Height - 275f) / 2f; }
        }

        private float CenterY
        {
            get { return 92f + OffsetY; }
        }

        public CompletionAnimationPanel(AnimationType type, string title, string subtitle, Size scene, Rectangle content)
        {
            Size = scene;
            Content = content;
            _type = type;
            _title = title;
            _subtitle = subtitle;

            switch (type)
            {
                case AnimationType.Install:
                    _accent = Theme.Emerald;
                    _accentSecondary = Theme.GoldBright;
                    break;
                case AnimationType.Repair:
                    _accent = Theme.BlueAccent;
                    _accentSecondary = Color.FromArgb(191, 219, 254);
                    break;
                default:
                    _accent = Theme.Danger;
                    _accentSecondary = Color.FromArgb(209, 213, 219);
                    break;
            }

            _titleFont = new Font(Loc.FontName, 17.5f, FontStyle.Bold);
            _subFont = new Font(Loc.FontName, 10f);

            InitializeParticles();
        }

        private void InitializeParticles()
        {
            float cx = Content.Width / 2f;
            float cy = CenterY;

            switch (_type)
            {
                case AnimationType.Install:
                {
                    Color[] cols = {
                        Theme.Emerald, Theme.GoldBright, Theme.Gold,
                        Color.FromArgb(110, 231, 183), Color.FromArgb(255, 240, 180),
                        Color.FromArgb(52, 211, 153)
                    };
                    for (int i = 0; i < 75; i++)
                    {
                        _confetti.Add(new Particle {
                            X = (float)_random.NextDouble() * Width - Content.X,
                            Y = -40f - (float)_random.NextDouble() * 600f,
                            VX = (float)(_random.NextDouble() - 0.5) * 1.4f,
                            VY = 1.2f + (float)_random.NextDouble() * 2.2f,
                            Size = 4f + (float)_random.NextDouble() * 5f,
                            Rotation = (float)_random.NextDouble() * 360f,
                            RotationSpeed = (float)(_random.NextDouble() - 0.5) * 8f,
                            Color = cols[_random.Next(cols.Length)],
                            Life = 1f, MaxLife = 1f,
                            Drag = 1f, Gravity = 0.05f,
                            Shape = _random.Next(3),
                            ShimmerPhase = (float)_random.NextDouble() * 6.28f
                        });
                    }
                    for (int i = 0; i < 48; i++)
                    {
                        double a = _random.NextDouble() * Math.PI * 2;
                        double sp = 2.5 + _random.NextDouble() * 3.5;
                        _burst.Add(new Particle {
                            X = cx, Y = cy,
                            VX = (float)(Math.Cos(a) * sp),
                            VY = (float)(Math.Sin(a) * sp),
                            Size = 3f + (float)_random.NextDouble() * 3f,
                            Color = cols[_random.Next(cols.Length)],
                            Life = 1f, MaxLife = 1.3f,
                            Drag = 0.93f, Gravity = 0.08f,
                            Shape = 2,
                            ShimmerPhase = (float)_random.NextDouble() * 6.28f,
                            Delay = 0.30f
                        });
                    }
                    for (int i = 0; i < 24; i++)
                    {
                        _sparkles.Add(NewSparkle(Theme.GoldBright, Content.Height - 25f, 25f, 0.4f, 0.6f, 2.5f, -0.002f));
                    }
                    _rings.Add(new Ring { StartTime = 0.0f, Duration = 0.9f, Color = Theme.GoldBright, MaxRadius = 210f, Thickness = 2f });
                    _rings.Add(new Ring { StartTime = 0.30f, Duration = 0.8f, Color = Theme.Emerald, MaxRadius = 240f, Thickness = 1.5f });
                    _rings.Add(new Ring { StartTime = 0.60f, Duration = 0.9f, Color = Theme.Gold, MaxRadius = 220f, Thickness = 1f });
                    break;
                }

                case AnimationType.Repair:
                {
                    Color[] cols = {
                        Theme.BlueAccent, Color.FromArgb(147, 197, 253),
                        Color.FromArgb(191, 219, 254), Color.White,
                        Color.FromArgb(96, 165, 250)
                    };
                    for (int i = 0; i < 65; i++)
                    {
                        double a = _random.NextDouble() * Math.PI * 2;
                        double sp = 1.5 + _random.NextDouble() * 3f;
                        _burst.Add(new Particle {
                            X = cx, Y = cy,
                            VX = (float)(Math.Cos(a) * sp),
                            VY = (float)(Math.Sin(a) * sp),
                            Size = 2f + (float)_random.NextDouble() * 3f,
                            Color = cols[_random.Next(cols.Length)],
                            Life = 1f, MaxLife = 1.2f,
                            Drag = 0.96f, Gravity = 0.01f,
                            Shape = 3,
                            ShimmerPhase = (float)_random.NextDouble() * 6.28f,
                            Delay = 0.30f
                        });
                    }
                    for (int i = 0; i < 24; i++)
                    {
                        _sparkles.Add(NewSparkle(Theme.BlueAccent, Content.Height - 65f, 45f, 0.3f, 0.5f, 2f, -0.001f));
                    }
                    _rings.Add(new Ring { StartTime = 0.20f, Duration = 0.9f, Color = Theme.BlueAccent, MaxRadius = 220f, Thickness = 2.5f });
                    _rings.Add(new Ring { StartTime = 0.45f, Duration = 0.9f, Color = Color.FromArgb(147, 197, 253), MaxRadius = 200f, Thickness = 1.8f });
                    _rings.Add(new Ring { StartTime = 0.70f, Duration = 0.9f, Color = Color.White, MaxRadius = 180f, Thickness = 1f });
                    break;
                }

                default:
                {
                    for (int i = 0; i < 60; i++)
                    {
                        _dust.Add(NewDust(false));
                    }
                    _rings.Add(new Ring { StartTime = 0.30f, Duration = 1.2f, Color = Theme.Danger, MaxRadius = 220f, Thickness = 1.5f });
                    _rings.Add(new Ring { StartTime = 0.60f, Duration = 1.2f, Color = Color.FromArgb(156, 163, 175), MaxRadius = 200f, Thickness = 1f });
                    break;
                }
            }
        }

        private Particle NewSparkle(Color color, float baseY, float rangeY, float vxRange, float vyBase, float maxLife, float gravity)
        {
            return new Particle {
                X = Content.Width * 0.16f + (float)_random.NextDouble() * (Content.Width * 0.68f),
                Y = baseY + (float)_random.NextDouble() * rangeY,
                VX = (float)(_random.NextDouble() - 0.5) * vxRange,
                VY = -(0.3f + (float)_random.NextDouble() * vyBase),
                Size = 1.5f + (float)_random.NextDouble() * 2f,
                Color = color,
                Life = 1f, MaxLife = maxLife,
                Drag = 0.99f, Gravity = gravity,
                Shape = 3,
                ShimmerPhase = (float)_random.NextDouble() * 6.28f,
                FadeIn = 0.35f
            };
        }

        private Particle NewDust(bool fromAmbient)
        {
            Color[] cols = {
                Theme.Danger, Color.FromArgb(248, 113, 113),
                Color.FromArgb(156, 163, 175), Color.FromArgb(209, 213, 219),
                Color.FromArgb(107, 114, 128)
            };
            return new Particle {
                X = (float)_random.NextDouble() * Width - Content.X,
                Y = Content.Height * 0.58f + (float)_random.NextDouble() * (Content.Height * 0.36f),
                VX = (float)(_random.NextDouble() - 0.5) * 0.6f,
                VY = -(0.3f + (float)_random.NextDouble() * 1f),
                Size = 1.5f + (float)_random.NextDouble() * 4f,
                Rotation = (float)_random.NextDouble() * 360f,
                RotationSpeed = (float)(_random.NextDouble() - 0.5) * 4f,
                Color = cols[_random.Next(cols.Length)],
                Life = 1f, MaxLife = 2f,
                Drag = 0.995f, Gravity = -0.005f,
                Shape = _random.Next(2),
                ShimmerPhase = (float)_random.NextDouble() * 6.28f,
                FadeIn = 0.4f
            };
        }

        public void UpdateAnimation(float dt)
        {
            AdvanceTransition(dt);

            _time += dt;
            _bgPhase += dt * 0.5f;

            _circleScale = Anim.EaseOutBack(Math.Min(1f, _time / 0.5f));

            if (_time > 0.35f)
                _checkProgress = Anim.EaseOutCubic(Math.Min(1f, (_time - 0.35f) / 0.6f));

            if (_time > 0.95f)
                _checkGlow = Math.Min(1f, (_time - 0.95f) / 0.5f);

            if (_time > 0.65f)
            {
                float t = Math.Min(1f, (_time - 0.65f) / 0.6f);
                _titleAlpha = Anim.EaseOutCubic(t);
                _titleOffsetY = (1f - Anim.EaseOutBack(t)) * 20f;
            }

            if (_time > 0.95f)
            {
                float t = Math.Min(1f, (_time - 0.95f) / 0.5f);
                _subtitleAlpha = t;
                _subtitleOffsetY = (1f - Anim.EaseOutCubic(t)) * 15f;
            }

            UpdateList(_confetti, dt, false);
            UpdateList(_burst, dt, true);
            UpdateList(_sparkles, dt, true);
            UpdateList(_dust, dt, true);
            EmitAmbient(dt);

            Present();
        }

        // Petites particules continues pour que l'ecran final reste vivant
        private void EmitAmbient(float dt)
        {
            if (_time < 0.9f) return;
            _ambientAccum += dt;
            float interval = (_type == AnimationType.Uninstall) ? 0.09f : 0.14f;
            while (_ambientAccum >= interval)
            {
                _ambientAccum -= interval;
                if (_type == AnimationType.Uninstall)
                {
                    if (_dust.Count < 90) _dust.Add(NewDust(true));
                }
                else if (_type == AnimationType.Repair)
                {
                    if (_sparkles.Count < 40) _sparkles.Add(NewSparkle(Theme.BlueAccent, Content.Height - 65f, 45f, 0.3f, 0.5f, 2f, -0.001f));
                }
                else
                {
                    if (_sparkles.Count < 40) _sparkles.Add(NewSparkle(Theme.GoldBright, Content.Height - 25f, 25f, 0.4f, 0.6f, 2.5f, -0.002f));
                }
            }
        }

        // Physique basee sur le temps reel (k = 1 correspond a une image a 60 Hz)
        private void UpdateList(List<Particle> list, float dt, bool decrementLife)
        {
            float k = dt * 60f;
            for (int i = list.Count - 1; i >= 0; i--)
            {
                Particle p = list[i];

                if (p.Delay > 0f)
                {
                    p.Delay -= dt;
                    continue;
                }

                float drag = (p.Drag == 1f) ? 1f : (float)Math.Pow(p.Drag, k);
                p.VX *= drag;
                p.VY = p.VY * drag + p.Gravity * k;
                p.X += p.VX * k;
                p.Y += p.VY * k;
                p.Rotation += p.RotationSpeed * k;
                p.ShimmerPhase += dt * 4f;
                p.Age += dt;

                if (decrementLife)
                {
                    p.Life -= dt / p.MaxLife;
                    if (p.Life <= 0f || p.Y < -Content.Y - 40f)
                    {
                        list.RemoveAt(i);
                    }
                }
                else if (p.Y > Height - Content.Y + 40f)
                {
                    list.RemoveAt(i);
                }
            }
        }

        protected override void PaintScene(Graphics g)
        {
            float cx = Content.Width / 2f;
            float cy = CenterY;

            GraphicsState origine = g.Save();
            g.TranslateTransform(Content.X, Content.Y);

            DrawBackground(g, cx, cy);
            DrawRings(g, cx, cy);
            DrawParticles(g, _confetti);
            DrawParticles(g, _dust);
            DrawGlow(g, cx, cy);
            DrawCircle(g, cx, cy);
            DrawCheckmark(g, cx, cy);
            DrawParticles(g, _burst);
            DrawParticles(g, _sparkles);
            DrawTexts(g, cx);

            g.Restore(origine);
        }

        private void DrawBackground(Graphics g, float cx, float cy)
        {
            float pulse = 0.5f + 0.5f * (float)Math.Sin(_bgPhase * 1.2f);
            int alpha = (int)(8f + pulse * 12f);
            float radius = 230f + (float)Math.Sin(_bgPhase * 0.8f) * 30f;

            using (GraphicsPath gp = new GraphicsPath())
            {
                gp.AddEllipse(cx - radius, cy - radius, radius * 2f, radius * 2f);
                using (PathGradientBrush pgb = new PathGradientBrush(gp))
                {
                    pgb.CenterColor = Color.FromArgb(alpha, _accent);
                    pgb.SurroundColors = new Color[] { Color.FromArgb(0, _accent) };
                    g.FillPath(pgb, gp);
                }
            }
        }

        private void DrawRings(Graphics g, float cx, float cy)
        {
            for (int i = 0; i < _rings.Count; i++)
            {
                Ring ring = _rings[i];
                if (_time < ring.StartTime) continue;
                float t = (_time - ring.StartTime) / ring.Duration;
                if (t > 1f) continue;

                float progress = Anim.EaseOutCubic(t);
                float radius = ring.MaxRadius * progress;
                int alpha = (int)((1f - progress) * 200f);
                if (alpha <= 0 || radius < 1f) continue;

                using (Pen pen = new Pen(Color.FromArgb(alpha, ring.Color), ring.Thickness))
                    g.DrawEllipse(pen, cx - radius, cy - radius, radius * 2f, radius * 2f);
            }
        }

        private void DrawGlow(Graphics g, float cx, float cy)
        {
            if (_circleScale < 0.3f) return;

            float baseRadius = 56f * _circleScale;
            float glowRadius = baseRadius + 42f * _circleScale;
            float pulse = 0.6f + 0.4f * (float)Math.Sin(_time * 3f);
            int alpha = (int)(30f + 30f * pulse);

            for (int layer = 0; layer < 3; layer++)
            {
                float r = glowRadius + layer * 12f;
                int layerAlpha = alpha / (layer + 1);
                using (GraphicsPath gp = new GraphicsPath())
                {
                    gp.AddEllipse(cx - r, cy - r, r * 2f, r * 2f);
                    using (PathGradientBrush pgb = new PathGradientBrush(gp))
                    {
                        pgb.CenterColor = Color.FromArgb(layerAlpha, _accent);
                        pgb.SurroundColors = new Color[] { Color.FromArgb(0, _accent) };
                        g.FillPath(pgb, gp);
                    }
                }
            }
        }

        private void DrawCircle(Graphics g, float cx, float cy)
        {
            float radius = 56f * _circleScale;
            if (radius < 1f) return;

            using (GraphicsPath gp = new GraphicsPath())
            {
                gp.AddEllipse(cx - radius, cy - radius, radius * 2f, radius * 2f);
                using (PathGradientBrush pgb = new PathGradientBrush(gp))
                {
                    pgb.CenterColor = Color.FromArgb(70, _accent);
                    pgb.SurroundColors = new Color[] { Color.FromArgb(15, _accent) };
                    g.FillPath(pgb, gp);
                }
            }

            using (Pen pen = new Pen(_accent, 3f))
                g.DrawEllipse(pen, cx - radius, cy - radius, radius * 2f, radius * 2f);

            if (radius > 6f)
            {
                using (Pen pen = new Pen(Color.FromArgb(60, 255, 255, 255), 1f))
                    g.DrawEllipse(pen, cx - radius + 4f, cy - radius + 4f, radius * 2f - 8f, radius * 2f - 8f);
            }
        }

        private void DrawCheckmark(Graphics g, float cx, float cy)
        {
            if (_checkProgress <= 0f) return;

            PointF p1 = new PointF(cx - 22f, cy);
            PointF p2 = new PointF(cx - 5f, cy + 17f);
            PointF p3 = new PointF(cx + 24f, cy - 18f);

            float seg1 = Distance(p1, p2);
            float seg2 = Distance(p2, p3);
            float total = seg1 + seg2;
            float drawLen = total * _checkProgress;

            if (_checkGlow > 0f)
            {
                float pulse = 0.6f + 0.4f * (float)Math.Sin(_time * 3f);
                int glowAlpha = (int)(_checkGlow * pulse * 130f);
                if (glowAlpha > 0)
                {
                    using (Pen pen = new Pen(Color.FromArgb(glowAlpha, _accent), 14f))
                    {
                        pen.StartCap = LineCap.Round;
                        pen.EndCap = LineCap.Round;
                        pen.LineJoin = LineJoin.Round;
                        DrawPartialCheckmark(g, pen, p1, p2, p3, drawLen, seg1, seg2);
                    }
                }
            }

            using (Pen pen = new Pen(_accent, 5f))
            {
                pen.StartCap = LineCap.Round;
                pen.EndCap = LineCap.Round;
                pen.LineJoin = LineJoin.Round;
                DrawPartialCheckmark(g, pen, p1, p2, p3, drawLen, seg1, seg2);
            }

            using (Pen pen = new Pen(Color.FromArgb(110, 255, 255, 255), 1.5f))
            {
                pen.StartCap = LineCap.Round;
                pen.EndCap = LineCap.Round;
                DrawPartialCheckmark(g, pen, p1, p2, p3, drawLen, seg1, seg2);
            }
        }

        private void DrawPartialCheckmark(Graphics g, Pen pen, PointF p1, PointF p2, PointF p3, float drawLen, float seg1, float seg2)
        {
            if (drawLen <= seg1)
            {
                float t = seg1 > 0f ? drawLen / seg1 : 0f;
                g.DrawLine(pen, p1, Lerp(p1, p2, t));
            }
            else
            {
                float t = seg2 > 0f ? (drawLen - seg1) / seg2 : 0f;
                g.DrawLine(pen, p1, p2);
                g.DrawLine(pen, p2, Lerp(p2, p3, t));
            }
        }

        private void DrawParticles(Graphics g, List<Particle> particles)
        {
            for (int i = 0; i < particles.Count; i++)
            {
                Particle p = particles[i];
                if (p.Delay > 0f) continue;

                float life = Math.Max(0f, Math.Min(1f, p.Life));
                float fin = (p.FadeIn > 0f) ? Anim.Clamp01(p.Age / p.FadeIn) : 1f;
                int alpha = (int)(life * fin * 255f);
                if (alpha < 5) continue;

                if (p.Shape == 3)
                {
                    float shim = 0.5f + 0.5f * (float)Math.Sin(p.ShimmerPhase);
                    alpha = (int)(alpha * (0.4f + shim * 0.6f));
                }

                Color color = Color.FromArgb(alpha, p.Color);
                GraphicsState state = g.Save();
                g.TranslateTransform(p.X, p.Y);
                g.RotateTransform(p.Rotation);

                using (SolidBrush brush = new SolidBrush(color))
                {
                    switch (p.Shape)
                    {
                        case 0: g.FillRectangle(brush, -p.Size / 2f, -p.Size / 2f, p.Size, p.Size); break;
                        case 1: g.FillEllipse(brush, -p.Size / 2f, -p.Size / 2f, p.Size, p.Size); break;
                        case 2: DrawStar(g, brush, p.Size); break;
                        case 3: DrawSparkle(g, brush, p.Size); break;
                    }
                }

                g.Restore(state);
            }
        }

        private void DrawStar(Graphics g, Brush brush, float size)
        {
            float h = size / 2f;
            float q = h * 0.3f;
            PointF[] pts = new PointF[]
            {
                new PointF(0f, -h), new PointF(q, 0f), new PointF(h, 0f), new PointF(q, q),
                new PointF(0f, h), new PointF(-q, q), new PointF(-h, 0f), new PointF(-q, 0f)
            };
            g.FillPolygon(brush, pts);
        }

        private void DrawSparkle(Graphics g, Brush brush, float size)
        {
            float w = size * 0.35f;
            float h = size;
            g.FillRectangle(brush, -w / 2f, -h / 2f, w, h);
            g.FillRectangle(brush, -h / 2f, -w / 2f, h, w);
        }

        private void DrawTexts(Graphics g, float cx)
        {
            float oy = OffsetY;

            if (_titleAlpha > 0f)
            {
                int alpha = (int)(_titleAlpha * 255f);
                float breathe = 0.85f + 0.15f * (float)Math.Sin(_time * 2.4f);

                using (StringFormat sf = new StringFormat())
                {
                    sf.Alignment = StringAlignment.Center;
                    sf.LineAlignment = StringAlignment.Center;
                    using (SolidBrush glow = new SolidBrush(Color.FromArgb((int)(alpha * 0.33f * breathe), _accentSecondary)))
                        g.DrawString(_title, _titleFont, glow, new RectangleF(0f, 165f + oy + _titleOffsetY, Content.Width, 38f), sf);
                    using (SolidBrush brush = new SolidBrush(Color.FromArgb(alpha, _accent)))
                        g.DrawString(_title, _titleFont, brush, new RectangleF(0f, 166f + oy + _titleOffsetY, Content.Width, 36f), sf);
                }
            }

            if (_subtitleAlpha > 0f && !string.IsNullOrEmpty(_subtitle))
            {
                int alpha = (int)(_subtitleAlpha * 200f);
                using (SolidBrush brush = new SolidBrush(Color.FromArgb(alpha, Theme.TextMuted)))
                using (StringFormat sf = new StringFormat())
                {
                    sf.Alignment = StringAlignment.Center;
                    sf.LineAlignment = StringAlignment.Center;
                    g.DrawString(_subtitle, _subFont, brush, new RectangleF(0f, 210f + oy + _subtitleOffsetY, Content.Width, 28f), sf);
                }
            }
        }

        private static PointF Lerp(PointF a, PointF b, float t)
        {
            return new PointF(a.X + (b.X - a.X) * t, a.Y + (b.Y - a.Y) * t);
        }

        private static float Distance(PointF a, PointF b)
        {
            float dx = b.X - a.X;
            float dy = b.Y - a.Y;
            return (float)Math.Sqrt(dx * dx + dy * dy);
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing)
            {
                if (_titleFont != null) { _titleFont.Dispose(); _titleFont = null; }
                if (_subFont != null) { _subFont.Dispose(); _subFont = null; }
            }
            base.Dispose(disposing);
        }
    }
'@

# 9-10. Code de l'installateur / desinstallateur
$SetupCs = @'
using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

#if UNINSTALLER
[assembly: AssemblyTitle("Desinstallateur __NOM_JEU__")]
[assembly: AssemblyDescription("Assistant de desinstallation officiel pour __NOM_JEU__")]
#else
[assembly: AssemblyTitle("Assistant d'installation __NOM_JEU__")]
[assembly: AssemblyDescription("Installateur officiel pour __NOM_JEU__")]
#endif
[assembly: AssemblyCompany("__EDITEUR_JEU__")]
[assembly: AssemblyProduct("__NOM_JEU__")]
[assembly: AssemblyCopyright("Copyright \u00a9 __EDITEUR_JEU__")]
[assembly: AssemblyVersion("__VERSION_JEU__.0")]
[assembly: AssemblyFileVersion("__VERSION_JEU__.0")]

namespace LansamInstaller
{
    //__SHARED_UI__

    // ==================================================================
    //  LOCALISATION (10 langues) - fr, en, zh, es, ar, ru, de, ja, pt, hi
    // ==================================================================
    internal static class Loc
    {
        public static readonly string[] Codes = new string[] { "fr", "en", "zh", "es", "ar", "ru", "de", "ja", "pt", "hi" };
        public static readonly string[] Names = new string[] { "Fran\u00e7ais", "English", "\u4e2d\u6587", "Espa\u00f1ol", "\u0627\u0644\u0639\u0631\u0628\u064a\u0629", "\u0420\u0443\u0441\u0441\u043a\u0438\u0439", "Deutsch", "\u65e5\u672c\u8a9e", "Portugu\u00eas", "\u0939\u093f\u0928\u094d\u0926\u0940" };
        private static Dictionary<string, string[]> _t = new Dictionary<string, string[]>();
        private static int _idx = 1;

        static Loc()
        {
            Build();
            _idx = Detect();
        }

        public static int Index
        {
            get { return _idx; }
            set { if (value >= 0 && value < Codes.Length) _idx = value; }
        }

        public static string Code { get { return Codes[_idx]; } }

        public static string FontName
        {
            get
            {
                switch (_idx)
                {
                    case 2: return "Microsoft YaHei UI";
                    case 7: return "Yu Gothic UI";
                    case 9: return "Nirmala UI";
                    default: return "Segoe UI";
                }
            }
        }

        public static int Detect()
        {
            try
            {
                string two = System.Globalization.CultureInfo.CurrentUICulture.TwoLetterISOLanguageName.ToLowerInvariant();
                int i = Array.IndexOf(Codes, two);
                if (i >= 0) return i;
            }
            catch { }
            return 1;
        }

        public static string T(string key)
        {
            string[] v;
            if (_t.TryGetValue(key, out v))
            {
                string s = v[_idx];
                if (!string.IsNullOrEmpty(s)) return s;
                if (!string.IsNullOrEmpty(v[1])) return v[1];
                return v[0];
            }
            return key;
        }

        public static string T(string key, params object[] args)
        {
            try { return string.Format(T(key), args); }
            catch (FormatException) { return T(key); }
        }

        private static void A(string key, params string[] v)
        {
            _t[key] = v;
        }

        private static void Build()
        {
            A("w_verify_before", "V\u00e9rification de l'int\u00e9grit\u00e9 des fichiers d'installation...", "Verifying the integrity of the installation files...", "\u6b63\u5728\u6821\u9a8c\u5b89\u88c5\u6587\u4ef6\u7684\u5b8c\u6574\u6027...", "Verificando la integridad de los archivos de instalaci\u00f3n...", "\u062c\u0627\u0631\u064d \u0627\u0644\u062a\u062d\u0642\u0642 \u0645\u0646 \u0633\u0644\u0627\u0645\u0629 \u0645\u0644\u0641\u0627\u062a \u0627\u0644\u062a\u062b\u0628\u064a\u062a...", "\u041f\u0440\u043e\u0432\u0435\u0440\u043a\u0430 \u0446\u0435\u043b\u043e\u0441\u0442\u043d\u043e\u0441\u0442\u0438 \u0443\u0441\u0442\u0430\u043d\u043e\u0432\u043e\u0447\u043d\u044b\u0445 \u0444\u0430\u0439\u043b\u043e\u0432...", "Integrit\u00e4t der Installationsdateien wird gepr\u00fcft...", "\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb\u30d5\u30a1\u30a4\u30eb\u306e\u6574\u5408\u6027\u3092\u78ba\u8a8d\u3057\u3066\u3044\u307e\u3059...", "A verificar a integridade dos ficheiros de instala\u00e7\u00e3o...", "\u0907\u0902\u0938\u094d\u091f\u0949\u0932\u0947\u0936\u0928 \u092b\u093c\u093e\u0907\u0932\u094b\u0902 \u0915\u0940 \u0905\u0916\u0902\u0921\u0924\u093e \u091c\u093e\u0901\u091a\u0940 \u091c\u093e \u0930\u0939\u0940 \u0939\u0948...");
            A("w_verify_after", "V\u00e9rification de l'int\u00e9grit\u00e9 des fichiers install\u00e9s...", "Verifying the integrity of the installed files...", "\u6b63\u5728\u6821\u9a8c\u5df2\u5b89\u88c5\u6587\u4ef6\u7684\u5b8c\u6574\u6027...", "Verificando la integridad de los archivos instalados...", "\u062c\u0627\u0631\u064d \u0627\u0644\u062a\u062d\u0642\u0642 \u0645\u0646 \u0633\u0644\u0627\u0645\u0629 \u0627\u0644\u0645\u0644\u0641\u0627\u062a \u0627\u0644\u0645\u062b\u0628\u0651\u062a\u0629...", "\u041f\u0440\u043e\u0432\u0435\u0440\u043a\u0430 \u0446\u0435\u043b\u043e\u0441\u0442\u043d\u043e\u0441\u0442\u0438 \u0443\u0441\u0442\u0430\u043d\u043e\u0432\u043b\u0435\u043d\u043d\u044b\u0445 \u0444\u0430\u0439\u043b\u043e\u0432...", "Integrit\u00e4t der installierten Dateien wird gepr\u00fcft...", "\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb\u3055\u308c\u305f\u30d5\u30a1\u30a4\u30eb\u306e\u6574\u5408\u6027\u3092\u78ba\u8a8d\u3057\u3066\u3044\u307e\u3059...", "A verificar a integridade dos ficheiros instalados...", "\u0907\u0902\u0938\u094d\u091f\u0949\u0932 \u0915\u0940 \u0917\u0908 \u092b\u093c\u093e\u0907\u0932\u094b\u0902 \u0915\u0940 \u0905\u0916\u0902\u0921\u0924\u093e \u091c\u093e\u0901\u091a\u0940 \u091c\u093e \u0930\u0939\u0940 \u0939\u0948...");
            A("e_integrity_src", "Le programme d'installation est endommag\u00e9 (fichier corrompu : {0}). T\u00e9l\u00e9chargez-le \u00e0 nouveau.", "The installer is damaged (corrupted file: {0}). Please download it again.", "\u5b89\u88c5\u7a0b\u5e8f\u5df2\u635f\u574f\uff08\u6587\u4ef6\u635f\u574f\uff1a{0}\uff09\u3002\u8bf7\u91cd\u65b0\u4e0b\u8f7d\u3002", "El instalador est\u00e1 da\u00f1ado (archivo corrupto: {0}). Desc\u00e1rguelo de nuevo.", "\u0628\u0631\u0646\u0627\u0645\u062c \u0627\u0644\u062a\u062b\u0628\u064a\u062a \u062a\u0627\u0644\u0641 (\u0645\u0644\u0641 \u062a\u0627\u0644\u0641: {0}). \u064a\u0631\u062c\u0649 \u062a\u0646\u0632\u064a\u0644\u0647 \u0645\u0631\u0629 \u0623\u062e\u0631\u0649.", "\u0423\u0441\u0442\u0430\u043d\u043e\u0432\u0449\u0438\u043a \u043f\u043e\u0432\u0440\u0435\u0436\u0434\u0451\u043d (\u043f\u043e\u0432\u0440\u0435\u0436\u0434\u0451\u043d \u0444\u0430\u0439\u043b: {0}). \u0421\u043a\u0430\u0447\u0430\u0439\u0442\u0435 \u0435\u0433\u043e \u0437\u0430\u043d\u043e\u0432\u043e.", "Das Installationsprogramm ist besch\u00e4digt (defekte Datei: {0}). Bitte laden Sie es erneut herunter.", "\u30a4\u30f3\u30b9\u30c8\u30fc\u30e9\u30fc\u304c\u7834\u640d\u3057\u3066\u3044\u307e\u3059\uff08\u7834\u640d\u3057\u305f\u30d5\u30a1\u30a4\u30eb\uff1a{0}\uff09\u3002\u3082\u3046\u4e00\u5ea6\u30c0\u30a6\u30f3\u30ed\u30fc\u30c9\u3057\u3066\u304f\u3060\u3055\u3044\u3002", "O instalador est\u00e1 danificado (ficheiro corrompido: {0}). Transfira-o novamente.", "\u0907\u0902\u0938\u094d\u091f\u0949\u0932\u0930 \u0915\u094d\u0937\u0924\u093f\u0917\u094d\u0930\u0938\u094d\u0924 \u0939\u0948 (\u0916\u0930\u093e\u092c \u092b\u093c\u093e\u0907\u0932: {0})\u0964 \u0915\u0943\u092a\u092f\u093e \u0907\u0938\u0947 \u0926\u094b\u092c\u093e\u0930\u093e \u0921\u093e\u0909\u0928\u0932\u094b\u0921 \u0915\u0930\u0947\u0902\u0964");
            A("e_integrity_dst", "Un fichier install\u00e9 est incorrect ou endommag\u00e9 : {0}. Relancez l'installation.", "An installed file is incorrect or damaged: {0}. Please run the installation again.", "\u6709\u5df2\u5b89\u88c5\u7684\u6587\u4ef6\u4e0d\u6b63\u786e\u6216\u5df2\u635f\u574f\uff1a{0}\u3002\u8bf7\u91cd\u65b0\u8fd0\u884c\u5b89\u88c5\u3002", "Un archivo instalado es incorrecto o est\u00e1 da\u00f1ado: {0}. Vuelva a ejecutar la instalaci\u00f3n.", "\u0645\u0644\u0641 \u0645\u062b\u0628\u0651\u062a \u063a\u064a\u0631 \u0635\u062d\u064a\u062d \u0623\u0648 \u062a\u0627\u0644\u0641: {0}. \u0623\u0639\u062f \u062a\u0634\u063a\u064a\u0644 \u0627\u0644\u062a\u062b\u0628\u064a\u062a.", "\u0423\u0441\u0442\u0430\u043d\u043e\u0432\u043b\u0435\u043d\u043d\u044b\u0439 \u0444\u0430\u0439\u043b \u043d\u0435\u0432\u0435\u0440\u0435\u043d \u0438\u043b\u0438 \u043f\u043e\u0432\u0440\u0435\u0436\u0434\u0451\u043d: {0}. \u0417\u0430\u043f\u0443\u0441\u0442\u0438\u0442\u0435 \u0443\u0441\u0442\u0430\u043d\u043e\u0432\u043a\u0443 \u0437\u0430\u043d\u043e\u0432\u043e.", "Eine installierte Datei ist fehlerhaft oder besch\u00e4digt: {0}. Bitte starten Sie die Installation erneut.", "\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb\u3055\u308c\u305f\u30d5\u30a1\u30a4\u30eb\u304c\u6b63\u3057\u304f\u306a\u3044\u304b\u7834\u640d\u3057\u3066\u3044\u307e\u3059\uff1a{0}\u3002\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb\u3092\u3084\u308a\u76f4\u3057\u3066\u304f\u3060\u3055\u3044\u3002", "Um ficheiro instalado est\u00e1 incorreto ou danificado: {0}. Execute a instala\u00e7\u00e3o novamente.", "\u0907\u0902\u0938\u094d\u091f\u0949\u0932 \u0915\u0940 \u0917\u0908 \u092b\u093c\u093e\u0907\u0932 \u0917\u0932\u0924 \u092f\u093e \u0916\u0930\u093e\u092c \u0939\u0948: {0}\u0964 \u0915\u0943\u092a\u092f\u093e \u0907\u0902\u0938\u094d\u091f\u0949\u0932\u0947\u0936\u0928 \u0926\u094b\u092c\u093e\u0930\u093e \u091a\u0932\u093e\u090f\u0901\u0964");
            A("d_prereq_t", "Configuration requise", "System requirements", "\u7cfb\u7edf\u8981\u6c42", "Requisitos del sistema", "\u0645\u062a\u0637\u0644\u0628\u0627\u062a \u0627\u0644\u0646\u0638\u0627\u0645", "\u0421\u0438\u0441\u0442\u0435\u043c\u043d\u044b\u0435 \u0442\u0440\u0435\u0431\u043e\u0432\u0430\u043d\u0438\u044f", "Systemvoraussetzungen", "\u52d5\u4f5c\u74b0\u5883", "Requisitos do sistema", "\u0938\u093f\u0938\u094d\u091f\u092e \u0906\u0935\u0936\u094d\u092f\u0915\u0924\u093e\u090f\u0901");
            A("e_winver", "{0} n\u00e9cessite Windows 10 ou plus r\u00e9cent.\nVersion d\u00e9tect\u00e9e : {1}.", "{0} requires Windows 10 or newer.\nDetected version: {1}.", "{0} \u9700\u8981 Windows 10 \u6216\u66f4\u9ad8\u7248\u672c\u3002\n\u68c0\u6d4b\u5230\u7684\u7248\u672c\uff1a{1}\u3002", "{0} requiere Windows 10 o posterior.\nVersi\u00f3n detectada: {1}.", "\u064a\u062a\u0637\u0644\u0628 {0} \u0646\u0638\u0627\u0645 Windows 10 \u0623\u0648 \u0623\u062d\u062f\u062b.\n\u0627\u0644\u0625\u0635\u062f\u0627\u0631 \u0627\u0644\u0645\u0643\u062a\u0634\u0641: {1}.", "{0} \u0442\u0440\u0435\u0431\u0443\u0435\u0442 Windows 10 \u0438\u043b\u0438 \u043d\u043e\u0432\u0435\u0435.\n\u041e\u0431\u043d\u0430\u0440\u0443\u0436\u0435\u043d\u0430 \u0432\u0435\u0440\u0441\u0438\u044f: {1}.", "{0} ben\u00f6tigt Windows 10 oder neuer.\nErkannte Version: {1}.", "{0} \u306b\u306f Windows 10 \u4ee5\u964d\u304c\u5fc5\u8981\u3067\u3059\u3002\n\u691c\u51fa\u3055\u308c\u305f\u30d0\u30fc\u30b8\u30e7\u30f3\uff1a{1}\u3002", "{0} requer Windows 10 ou posterior.\nVers\u00e3o detetada: {1}.", "{0} \u0915\u0947 \u0932\u093f\u090f Windows 10 \u092f\u093e \u0928\u092f\u093e \u0938\u0902\u0938\u094d\u0915\u0930\u0923 \u091a\u093e\u0939\u093f\u090f\u0964\n\u092a\u0924\u093e \u091a\u0932\u093e \u0938\u0902\u0938\u094d\u0915\u0930\u0923: {1}\u0964");
            A("e_space_detail", "Espace disque insuffisant sur {0} :\n{1} Mo disponibles, {2} Mo n\u00e9cessaires.\nLib\u00e9rez de l'espace ou choisissez un autre disque.", "Not enough disk space on {0}:\n{1} MB available, {2} MB required.\nFree up some space or choose another drive.", "{0} \u4e0a\u7684\u78c1\u76d8\u7a7a\u95f4\u4e0d\u8db3\uff1a\n\u53ef\u7528 {1} MB\uff0c\u9700\u8981 {2} MB\u3002\n\u8bf7\u91ca\u653e\u7a7a\u95f4\u6216\u9009\u62e9\u5176\u4ed6\u78c1\u76d8\u3002", "Espacio en disco insuficiente en {0}:\n{1} MB disponibles, {2} MB necesarios.\nLibere espacio o elija otra unidad.", "\u0645\u0633\u0627\u062d\u0629 \u0627\u0644\u0642\u0631\u0635 \u063a\u064a\u0631 \u0643\u0627\u0641\u064a\u0629 \u0639\u0644\u0649 {0}:\n\u0627\u0644\u0645\u062a\u0627\u062d {1} \u0645\u064a\u063a\u0627\u0628\u0627\u064a\u062a\u060c \u0627\u0644\u0645\u0637\u0644\u0648\u0628 {2} \u0645\u064a\u063a\u0627\u0628\u0627\u064a\u062a.\n\u062d\u0631\u0651\u0631 \u0628\u0639\u0636 \u0627\u0644\u0645\u0633\u0627\u062d\u0629 \u0623\u0648 \u0627\u062e\u062a\u0631 \u0642\u0631\u0635\u064b\u0627 \u0622\u062e\u0631.", "\u041d\u0435\u0434\u043e\u0441\u0442\u0430\u0442\u043e\u0447\u043d\u043e \u043c\u0435\u0441\u0442\u0430 \u043d\u0430 \u0434\u0438\u0441\u043a\u0435 {0}:\n\u0434\u043e\u0441\u0442\u0443\u043f\u043d\u043e {1} \u041c\u0411, \u0442\u0440\u0435\u0431\u0443\u0435\u0442\u0441\u044f {2} \u041c\u0411.\n\u041e\u0441\u0432\u043e\u0431\u043e\u0434\u0438\u0442\u0435 \u043c\u0435\u0441\u0442\u043e \u0438\u043b\u0438 \u0432\u044b\u0431\u0435\u0440\u0438\u0442\u0435 \u0434\u0440\u0443\u0433\u043e\u0439 \u0434\u0438\u0441\u043a.", "Nicht gen\u00fcgend Speicherplatz auf {0}:\n{1} MB verf\u00fcgbar, {2} MB erforderlich.\nGeben Sie Speicherplatz frei oder w\u00e4hlen Sie ein anderes Laufwerk.", "{0} \u306e\u7a7a\u304d\u5bb9\u91cf\u304c\u4e0d\u8db3\u3057\u3066\u3044\u307e\u3059\uff1a\n\u7a7a\u304d {1} MB\u3001\u5fc5\u8981 {2} MB\u3002\n\u7a7a\u304d\u5bb9\u91cf\u3092\u78ba\u4fdd\u3059\u308b\u304b\u3001\u5225\u306e\u30c9\u30e9\u30a4\u30d6\u3092\u9078\u629e\u3057\u3066\u304f\u3060\u3055\u3044\u3002", "Espa\u00e7o em disco insuficiente em {0}:\n{1} MB dispon\u00edveis, {2} MB necess\u00e1rios.\nLibere espa\u00e7o ou escolha outra unidade.", "{0} \u092a\u0930 \u0921\u093f\u0938\u094d\u0915 \u0938\u094d\u0925\u093e\u0928 \u0915\u092e \u0939\u0948:\n{1} MB \u0909\u092a\u0932\u092c\u094d\u0927, {2} MB \u091a\u093e\u0939\u093f\u090f\u0964\n\u091c\u0917\u0939 \u0916\u093e\u0932\u0940 \u0915\u0930\u0947\u0902 \u092f\u093e \u0915\u094b\u0908 \u0914\u0930 \u0921\u094d\u0930\u093e\u0907\u0935 \u091a\u0941\u0928\u0947\u0902\u0964");
            A("hdr_update", "MISE \u00c0 JOUR DISPONIBLE", "UPDATE AVAILABLE", "\u6709\u53ef\u7528\u66f4\u65b0", "ACTUALIZACI\u00d3N DISPONIBLE", "\u062a\u062d\u062f\u064a\u062b \u0645\u062a\u0627\u062d", "\u0414\u041e\u0421\u0422\u0423\u041f\u041d\u041e \u041e\u0411\u041d\u041e\u0412\u041b\u0415\u041d\u0418\u0415", "UPDATE VERF\u00dcGBAR", "\u30a2\u30c3\u30d7\u30c7\u30fc\u30c8\u304c\u3042\u308a\u307e\u3059", "ATUALIZA\u00c7\u00c3O DISPON\u00cdVEL", "\u0905\u092a\u0921\u0947\u091f \u0909\u092a\u0932\u092c\u094d\u0927 \u0939\u0948");
            A("c_update_t", "Mettre \u00e0 jour {0}", "Update {0}", "\u66f4\u65b0 {0}", "Actualizar {0}", "\u062a\u062d\u062f\u064a\u062b {0}", "\u041e\u0431\u043d\u043e\u0432\u0438\u0442\u044c {0}", "{0} aktualisieren", "{0} \u3092\u66f4\u65b0", "Atualizar {0}", "{0} \u0905\u092a\u0921\u0947\u091f \u0915\u0930\u0947\u0902");
            A("c_update_d", "Installe la version {0} par-dessus la version {1}. Vos sauvegardes et vos raccourcis sont conserv\u00e9s.", "Installs version {0} over version {1}. Your saves and shortcuts are kept.", "\u5728 {1} \u7248\u672c\u4e0a\u5b89\u88c5 {0} \u7248\u672c\uff0c\u5e76\u4fdd\u7559\u60a8\u7684\u5b58\u6863\u548c\u5feb\u6377\u65b9\u5f0f\u3002", "Instala la versi\u00f3n {0} sobre la versi\u00f3n {1}. Se conservan sus partidas y accesos directos.", "\u064a\u062b\u0628\u0651\u062a \u0627\u0644\u0625\u0635\u062f\u0627\u0631 {0} \u0641\u0648\u0642 \u0627\u0644\u0625\u0635\u062f\u0627\u0631 {1}. \u064a\u062a\u0645 \u0627\u0644\u0627\u062d\u062a\u0641\u0627\u0638 \u0628\u0645\u0644\u0641\u0627\u062a \u0627\u0644\u062d\u0641\u0638 \u0648\u0627\u0644\u0627\u062e\u062a\u0635\u0627\u0631\u0627\u062a.", "\u0423\u0441\u0442\u0430\u043d\u0430\u0432\u043b\u0438\u0432\u0430\u0435\u0442 \u0432\u0435\u0440\u0441\u0438\u044e {0} \u043f\u043e\u0432\u0435\u0440\u0445 \u0432\u0435\u0440\u0441\u0438\u0438 {1}. \u0421\u043e\u0445\u0440\u0430\u043d\u0435\u043d\u0438\u044f \u0438 \u044f\u0440\u043b\u044b\u043a\u0438 \u0441\u043e\u0445\u0440\u0430\u043d\u044f\u044e\u0442\u0441\u044f.", "Installiert Version {0} \u00fcber Version {1}. Spielst\u00e4nde und Verkn\u00fcpfungen bleiben erhalten.", "\u30d0\u30fc\u30b8\u30e7\u30f3 {1} \u306e\u4e0a\u306b\u30d0\u30fc\u30b8\u30e7\u30f3 {0} \u3092\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb\u3057\u307e\u3059\u3002\u30bb\u30fc\u30d6\u30c7\u30fc\u30bf\u3068\u30b7\u30e7\u30fc\u30c8\u30ab\u30c3\u30c8\u306f\u4fdd\u6301\u3055\u308c\u307e\u3059\u3002", "Instala a vers\u00e3o {0} sobre a vers\u00e3o {1}. Os jogos guardados e os atalhos s\u00e3o mantidos.", "\u0938\u0902\u0938\u094d\u0915\u0930\u0923 {1} \u0915\u0947 \u090a\u092a\u0930 \u0938\u0902\u0938\u094d\u0915\u0930\u0923 {0} \u0907\u0902\u0938\u094d\u091f\u0949\u0932 \u0915\u0930\u0924\u093e \u0939\u0948\u0964 \u0906\u092a\u0915\u0940 \u0938\u0947\u0935 \u092b\u093c\u093e\u0907\u0932\u0947\u0902 \u0914\u0930 \u0936\u0949\u0930\u094d\u091f\u0915\u091f \u0938\u0941\u0930\u0915\u094d\u0937\u093f\u0924 \u0930\u0939\u0924\u0947 \u0939\u0948\u0902\u0964");
            A("c_update_b", "{0} \u2192 {1} \u2022 Recommand\u00e9", "{0} \u2192 {1} \u2022 Recommended", "{0} \u2192 {1} \u2022 \u63a8\u8350", "{0} \u2192 {1} \u2022 Recomendado", "{0} \u2190 {1} \u2022 \u0645\u0648\u0635\u0649 \u0628\u0647", "{0} \u2192 {1} \u2022 \u0420\u0435\u043a\u043e\u043c\u0435\u043d\u0434\u0443\u0435\u0442\u0441\u044f", "{0} \u2192 {1} \u2022 Empfohlen", "{0} \u2192 {1} \u2022 \u63a8\u5968", "{0} \u2192 {1} \u2022 Recomendado", "{0} \u2192 {1} \u2022 \u0905\u0928\u0941\u0936\u0902\u0938\u093f\u0924");
            A("st_update", "Mise \u00e0 jour de la version {0} vers la version {1} dans : {2}", "Updating from version {0} to version {1} in: {2}", "\u6b63\u5728\u4ece {0} \u7248\u672c\u66f4\u65b0\u5230 {1} \u7248\u672c\uff1a{2}", "Actualizando de la versi\u00f3n {0} a la versi\u00f3n {1} en: {2}", "\u0627\u0644\u062a\u062d\u062f\u064a\u062b \u0645\u0646 \u0627\u0644\u0625\u0635\u062f\u0627\u0631 {0} \u0625\u0644\u0649 \u0627\u0644\u0625\u0635\u062f\u0627\u0631 {1} \u0641\u064a: {2}", "\u041e\u0431\u043d\u043e\u0432\u043b\u0435\u043d\u0438\u0435 \u0441 \u0432\u0435\u0440\u0441\u0438\u0438 {0} \u0434\u043e \u0432\u0435\u0440\u0441\u0438\u0438 {1} \u0432: {2}", "Aktualisierung von Version {0} auf Version {1} in: {2}", "\u30d0\u30fc\u30b8\u30e7\u30f3 {0} \u304b\u3089\u30d0\u30fc\u30b8\u30e7\u30f3 {1} \u3078\u66f4\u65b0\u3057\u307e\u3059\uff1a{2}", "A atualizar da vers\u00e3o {0} para a vers\u00e3o {1} em: {2}", "\u0938\u0902\u0938\u094d\u0915\u0930\u0923 {0} \u0938\u0947 \u0938\u0902\u0938\u094d\u0915\u0930\u0923 {1} \u092e\u0947\u0902 \u0905\u092a\u0921\u0947\u091f: {2}");
            A("b_update", "Mettre \u00e0 jour", "Update", "\u66f4\u65b0", "Actualizar", "\u062a\u062d\u062f\u064a\u062b", "\u041e\u0431\u043d\u043e\u0432\u0438\u0442\u044c", "Aktualisieren", "\u66f4\u65b0", "Atualizar", "\u0905\u092a\u0921\u0947\u091f \u0915\u0930\u0947\u0902");
            A("w_prep_update", "Pr\u00e9paration de la mise \u00e0 jour de {0}...", "Preparing the update of {0}...", "\u6b63\u5728\u51c6\u5907\u66f4\u65b0 {0}...", "Preparando la actualizaci\u00f3n de {0}...", "\u062c\u0627\u0631\u064d \u062a\u062c\u0647\u064a\u0632 \u062a\u062d\u062f\u064a\u062b {0}...", "\u041f\u043e\u0434\u0433\u043e\u0442\u043e\u0432\u043a\u0430 \u043e\u0431\u043d\u043e\u0432\u043b\u0435\u043d\u0438\u044f {0}...", "Aktualisierung von {0} wird vorbereitet...", "{0} \u306e\u66f4\u65b0\u3092\u6e96\u5099\u3057\u3066\u3044\u307e\u3059...", "A preparar a atualiza\u00e7\u00e3o de {0}...", "{0} \u0915\u0947 \u0905\u092a\u0921\u0947\u091f \u0915\u0940 \u0924\u0948\u092f\u093e\u0930\u0940...");
            A("w_files_update", "Mise \u00e0 jour des fichiers ({0}/{1})...", "Updating files ({0}/{1})...", "\u6b63\u5728\u66f4\u65b0\u6587\u4ef6\uff08{0}/{1}\uff09...", "Actualizando archivos ({0}/{1})...", "\u062c\u0627\u0631\u064d \u062a\u062d\u062f\u064a\u062b \u0627\u0644\u0645\u0644\u0641\u0627\u062a ({0}/{1})...", "\u041e\u0431\u043d\u043e\u0432\u043b\u0435\u043d\u0438\u0435 \u0444\u0430\u0439\u043b\u043e\u0432 ({0}/{1})...", "Dateien werden aktualisiert ({0}/{1})...", "\u30d5\u30a1\u30a4\u30eb\u3092\u66f4\u65b0\u4e2d ({0}/{1})...", "A atualizar ficheiros ({0}/{1})...", "\u092b\u093c\u093e\u0907\u0932\u0947\u0902 \u0905\u092a\u0921\u0947\u091f \u0939\u094b \u0930\u0939\u0940 \u0939\u0948\u0902 ({0}/{1})...");
            A("done_update", "Mise \u00e0 jour termin\u00e9e avec succ\u00e8s !", "Update completed successfully!", "\u66f4\u65b0\u6210\u529f\u5b8c\u6210\uff01", "\u00a1Actualizaci\u00f3n completada con \u00e9xito!", "\u0627\u0643\u062a\u0645\u0644 \u0627\u0644\u062a\u062d\u062f\u064a\u062b \u0628\u0646\u062c\u0627\u062d!", "\u041e\u0431\u043d\u043e\u0432\u043b\u0435\u043d\u0438\u0435 \u0443\u0441\u043f\u0435\u0448\u043d\u043e \u0437\u0430\u0432\u0435\u0440\u0448\u0435\u043d\u043e!", "Aktualisierung erfolgreich abgeschlossen!", "\u66f4\u65b0\u304c\u6b63\u5e38\u306b\u5b8c\u4e86\u3057\u307e\u3057\u305f\uff01", "Atualiza\u00e7\u00e3o conclu\u00edda com sucesso!", "\u0905\u092a\u0921\u0947\u091f \u0938\u092b\u0932\u0924\u093e\u092a\u0942\u0930\u094d\u0935\u0915 \u092a\u0942\u0930\u093e \u0939\u0941\u0906!");
            A("a_update_t", "Mise \u00e0 jour r\u00e9ussie !", "Update successful!", "\u66f4\u65b0\u6210\u529f\uff01", "\u00a1Actualizaci\u00f3n exitosa!", "\u062a\u0645 \u0627\u0644\u062a\u062d\u062f\u064a\u062b \u0628\u0646\u062c\u0627\u062d!", "\u041e\u0431\u043d\u043e\u0432\u043b\u0435\u043d\u0438\u0435 \u0432\u044b\u043f\u043e\u043b\u043d\u0435\u043d\u043e!", "Aktualisierung erfolgreich!", "\u66f4\u65b0\u5b8c\u4e86\uff01", "Atualiza\u00e7\u00e3o conclu\u00edda!", "\u0905\u092a\u0921\u0947\u091f \u0938\u092b\u0932!");
            A("a_update_s", "{0} est maintenant \u00e0 la version {1}.", "{0} is now at version {1}.", "{0} \u73b0\u5df2\u66f4\u65b0\u5230 {1} \u7248\u672c\u3002", "{0} ahora est\u00e1 en la versi\u00f3n {1}.", "\u0623\u0635\u0628\u062d {0} \u0627\u0644\u0622\u0646 \u0628\u0627\u0644\u0625\u0635\u062f\u0627\u0631 {1}.", "{0} \u0442\u0435\u043f\u0435\u0440\u044c \u0432\u0435\u0440\u0441\u0438\u0438 {1}.", "{0} ist jetzt auf Version {1}.", "{0} \u306f\u30d0\u30fc\u30b8\u30e7\u30f3 {1} \u306b\u306a\u308a\u307e\u3057\u305f\u3002", "{0} est\u00e1 agora na vers\u00e3o {1}.", "{0} \u0905\u092c \u0938\u0902\u0938\u094d\u0915\u0930\u0923 {1} \u092a\u0930 \u0939\u0948\u0964");
            A("d_downgrade", "Une version plus r\u00e9cente ({0}) est d\u00e9j\u00e0 install\u00e9e.\nInstaller la version {1} la remplacera. Continuer ?", "A newer version ({0}) is already installed.\nInstalling version {1} will replace it. Continue?", "\u5df2\u5b89\u88c5\u66f4\u65b0\u7684\u7248\u672c\uff08{0}\uff09\u3002\n\u5b89\u88c5 {1} \u7248\u672c\u5c06\u66ff\u6362\u5b83\u3002\u662f\u5426\u7ee7\u7eed\uff1f", "Ya hay instalada una versi\u00f3n m\u00e1s reciente ({0}).\nInstalar la versi\u00f3n {1} la reemplazar\u00e1. \u00bfContinuar?", "\u064a\u0648\u062c\u062f \u0625\u0635\u062f\u0627\u0631 \u0623\u062d\u062f\u062b ({0}) \u0645\u062b\u0628\u0651\u062a \u0628\u0627\u0644\u0641\u0639\u0644.\n\u0633\u064a\u0624\u062f\u064a \u062a\u062b\u0628\u064a\u062a \u0627\u0644\u0625\u0635\u062f\u0627\u0631 {1} \u0625\u0644\u0649 \u0627\u0633\u062a\u0628\u062f\u0627\u0644\u0647. \u0647\u0644 \u062a\u0631\u064a\u062f \u0627\u0644\u0645\u062a\u0627\u0628\u0639\u0629\u061f", "\u0423\u0436\u0435 \u0443\u0441\u0442\u0430\u043d\u043e\u0432\u043b\u0435\u043d\u0430 \u0431\u043e\u043b\u0435\u0435 \u043d\u043e\u0432\u0430\u044f \u0432\u0435\u0440\u0441\u0438\u044f ({0}).\n\u0423\u0441\u0442\u0430\u043d\u043e\u0432\u043a\u0430 \u0432\u0435\u0440\u0441\u0438\u0438 {1} \u0437\u0430\u043c\u0435\u043d\u0438\u0442 \u0435\u0451. \u041f\u0440\u043e\u0434\u043e\u043b\u0436\u0438\u0442\u044c?", "Eine neuere Version ({0}) ist bereits installiert.\nDie Installation von Version {1} ersetzt sie. Fortfahren?", "\u3088\u308a\u65b0\u3057\u3044\u30d0\u30fc\u30b8\u30e7\u30f3\uff08{0}\uff09\u304c\u65e2\u306b\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb\u3055\u308c\u3066\u3044\u307e\u3059\u3002\n\u30d0\u30fc\u30b8\u30e7\u30f3 {1} \u3092\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb\u3059\u308b\u3068\u7f6e\u304d\u63db\u3048\u3089\u308c\u307e\u3059\u3002\u7d9a\u884c\u3057\u307e\u3059\u304b\uff1f", "J\u00e1 est\u00e1 instalada uma vers\u00e3o mais recente ({0}).\nInstalar a vers\u00e3o {1} ir\u00e1 substitu\u00ed-la. Continuar?", "\u0928\u092f\u093e \u0938\u0902\u0938\u094d\u0915\u0930\u0923 ({0}) \u092a\u0939\u0932\u0947 \u0938\u0947 \u0907\u0902\u0938\u094d\u091f\u0949\u0932 \u0939\u0948\u0964\n\u0938\u0902\u0938\u094d\u0915\u0930\u0923 {1} \u0907\u0902\u0938\u094d\u091f\u0949\u0932 \u0915\u0930\u0928\u0947 \u092a\u0930 \u0935\u0939 \u092c\u0926\u0932 \u091c\u093e\u090f\u0917\u093e\u0964 \u091c\u093e\u0930\u0940 \u0930\u0916\u0947\u0902?");
            A("b_newfolder", "Nouveau dossier", "New folder", "\u65b0\u5efa\u6587\u4ef6\u5939", "Nueva carpeta", "\u0645\u062c\u0644\u062f \u062c\u062f\u064a\u062f", "\u041d\u043e\u0432\u0430\u044f \u043f\u0430\u043f\u043a\u0430", "Neuer Ordner", "\u65b0\u3057\u3044\u30d5\u30a9\u30eb\u30c0\u30fc", "Nova pasta", "\u0928\u092f\u093e \u092b\u093c\u094b\u0932\u094d\u0921\u0930");
            A("l_thispc", "Ce PC", "This PC", "\u6b64\u7535\u8111", "Este equipo", "\u0647\u0630\u0627 \u0627\u0644\u0643\u0645\u0628\u064a\u0648\u062a\u0631", "\u042d\u0442\u043e\u0442 \u043a\u043e\u043c\u043f\u044c\u044e\u0442\u0435\u0440", "Dieser PC", "PC", "Este PC", "\u092f\u0939 \u092a\u0940\u0938\u0940");
            A("l_desktop", "Bureau", "Desktop", "\u684c\u9762", "Escritorio", "\u0633\u0637\u062d \u0627\u0644\u0645\u0643\u062a\u0628", "\u0420\u0430\u0431\u043e\u0447\u0438\u0439 \u0441\u0442\u043e\u043b", "Desktop", "\u30c7\u30b9\u30af\u30c8\u30c3\u30d7", "Ambiente de trabalho", "\u0921\u0947\u0938\u094d\u0915\u091f\u0949\u092a");
            A("l_documents", "Documents", "Documents", "\u6587\u6863", "Documentos", "\u0627\u0644\u0645\u0633\u062a\u0646\u062f\u0627\u062a", "\u0414\u043e\u043a\u0443\u043c\u0435\u043d\u0442\u044b", "Dokumente", "\u30c9\u30ad\u30e5\u30e1\u30f3\u30c8", "Documentos", "\u0926\u0938\u094d\u0924\u093e\u0935\u0947\u091c\u093c");
            A("l_selected_folder", "Dossier s\u00e9lectionn\u00e9", "Selected folder", "\u6240\u9009\u6587\u4ef6\u5939", "Carpeta seleccionada", "\u0627\u0644\u0645\u062c\u0644\u062f \u0627\u0644\u0645\u062d\u062f\u062f", "\u0412\u044b\u0431\u0440\u0430\u043d\u043d\u0430\u044f \u043f\u0430\u043f\u043a\u0430", "Ausgew\u00e4hlter Ordner", "\u9078\u629e\u3057\u305f\u30d5\u30a9\u30eb\u30c0\u30fc", "Pasta selecionada", "\u091a\u0941\u0928\u093e \u0917\u092f\u093e \u092b\u093c\u094b\u0932\u094d\u0921\u0930");
            A("hdr_fresh", "NOUVELLE INSTALLATION", "NEW INSTALLATION", "\u5168\u65b0\u5b89\u88c5", "NUEVA INSTALACI\u00d3N", "\u062a\u062b\u0628\u064a\u062a \u062c\u062f\u064a\u062f", "\u041d\u041e\u0412\u0410\u042f \u0423\u0421\u0422\u0410\u041d\u041e\u0412\u041a\u0410", "NEUINSTALLATION", "\u65b0\u898f\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb", "NOVA INSTALA\u00c7\u00c3O", "\u0928\u0908 \u0938\u094d\u0925\u093e\u092a\u0928\u093e");
            A("hdr_options", "OPTIONS D'INSTALLATION", "INSTALLATION OPTIONS", "\u5b89\u88c5\u9009\u9879", "OPCIONES DE INSTALACI\u00d3N", "\u062e\u064a\u0627\u0631\u0627\u062a \u0627\u0644\u062a\u062b\u0628\u064a\u062a", "\u041f\u0410\u0420\u0410\u041c\u0415\u0422\u0420\u042b \u0423\u0421\u0422\u0410\u041d\u041e\u0412\u041a\u0418", "INSTALLATIONSOPTIONEN", "\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb\u30aa\u30d7\u30b7\u30e7\u30f3", "OP\u00c7\u00d5ES DE INSTALA\u00c7\u00c3O", "\u0938\u094d\u0925\u093e\u092a\u0928\u093e \u0935\u093f\u0915\u0932\u094d\u092a");
            A("hdr_maint", "MODE MAINTENANCE", "MAINTENANCE MODE", "\u7ef4\u62a4\u6a21\u5f0f", "MODO DE MANTENIMIENTO", "\u0648\u0636\u0639 \u0627\u0644\u0635\u064a\u0627\u0646\u0629", "\u0420\u0415\u0416\u0418\u041c \u041e\u0411\u0421\u041b\u0423\u0416\u0418\u0412\u0410\u041d\u0418\u042f", "WARTUNGSMODUS", "\u30e1\u30f3\u30c6\u30ca\u30f3\u30b9\u30e2\u30fc\u30c9", "MODO DE MANUTEN\u00c7\u00c3O", "\u0930\u0916\u0930\u0916\u093e\u0935 \u092e\u094b\u0921");
            A("hdr_un", "D\u00c9SINSTALLATION", "UNINSTALL", "\u5378\u8f7d", "DESINSTALACI\u00d3N", "\u0625\u0644\u063a\u0627\u0621 \u0627\u0644\u062a\u062b\u0628\u064a\u062a", "\u0423\u0414\u0410\u041b\u0415\u041d\u0418\u0415", "DEINSTALLATION", "\u30a2\u30f3\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb", "DESINSTALA\u00c7\u00c3O", "\u0905\u0928\u0907\u0902\u0938\u094d\u091f\u0949\u0932");
            A("t_install", "Installer {0}", "Install {0}", "\u5b89\u88c5 {0}", "Instalar {0}", "\u062a\u062b\u0628\u064a\u062a {0}", "\u0423\u0441\u0442\u0430\u043d\u043e\u0432\u043a\u0430 {0}", "{0} installieren", "{0} \u3092\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb", "Instalar {0}", "{0} \u0907\u0902\u0938\u094d\u091f\u0949\u0932 \u0915\u0930\u0947\u0902");
            A("t_maint", "Maintenance de {0}", "{0} maintenance", "{0} \u7ef4\u62a4", "Mantenimiento de {0}", "\u0635\u064a\u0627\u0646\u0629 {0}", "\u041e\u0431\u0441\u043b\u0443\u0436\u0438\u0432\u0430\u043d\u0438\u0435 {0}", "Wartung von {0}", "{0} \u306e\u30e1\u30f3\u30c6\u30ca\u30f3\u30b9", "Manuten\u00e7\u00e3o de {0}", "{0} \u0915\u093e \u0930\u0916\u0930\u0916\u093e\u0935");
            A("t_un", "D\u00e9sinstaller {0}", "Uninstall {0}", "\u5378\u8f7d {0}", "Desinstalar {0}", "\u0625\u0644\u063a\u0627\u0621 \u062a\u062b\u0628\u064a\u062a {0}", "\u0423\u0434\u0430\u043b\u0435\u043d\u0438\u0435 {0}", "{0} deinstallieren", "{0} \u3092\u30a2\u30f3\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb", "Desinstalar {0}", "{0} \u0905\u0928\u0907\u0902\u0938\u094d\u091f\u0949\u0932 \u0915\u0930\u0947\u0902");
            A("sub_ver", "Version {0} \u2022 {1}", "Version {0} \u2022 {1}", "\u7248\u672c {0} \u2022 {1}", "Versi\u00f3n {0} \u2022 {1}", "\u0627\u0644\u0625\u0635\u062f\u0627\u0631 {0} \u2022 {1}", "\u0412\u0435\u0440\u0441\u0438\u044f {0} \u2022 {1}", "Version {0} \u2022 {1}", "\u30d0\u30fc\u30b8\u30e7\u30f3 {0} \u2022 {1}", "Vers\u00e3o {0} \u2022 {1}", "\u0938\u0902\u0938\u094d\u0915\u0930\u0923 {0} \u2022 {1}");
            A("sub_installed", "Version install\u00e9e : {0} \u2022 {1}", "Installed version: {0} \u2022 {1}", "\u5df2\u5b89\u88c5\u7248\u672c\uff1a{0} \u2022 {1}", "Versi\u00f3n instalada: {0} \u2022 {1}", "\u0627\u0644\u0625\u0635\u062f\u0627\u0631 \u0627\u0644\u0645\u062b\u0628\u0651\u062a: {0} \u2022 {1}", "\u0423\u0441\u0442\u0430\u043d\u043e\u0432\u043b\u0435\u043d\u043d\u0430\u044f \u0432\u0435\u0440\u0441\u0438\u044f: {0} \u2022 {1}", "Installierte Version: {0} \u2022 {1}", "\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb\u6e08\u307f\u30d0\u30fc\u30b8\u30e7\u30f3\uff1a{0} \u2022 {1}", "Vers\u00e3o instalada: {0} \u2022 {1}", "\u0907\u0902\u0938\u094d\u091f\u0949\u0932 \u0915\u093f\u092f\u093e \u0917\u092f\u093e \u0938\u0902\u0938\u094d\u0915\u0930\u0923: {0} \u2022 {1}");
            A("sub_target", "Dossier cible : {0}", "Target folder: {0}", "\u76ee\u6807\u6587\u4ef6\u5939\uff1a{0}", "Carpeta de destino: {0}", "\u0627\u0644\u0645\u062c\u0644\u062f \u0627\u0644\u0647\u062f\u0641: {0}", "\u041f\u0430\u043f\u043a\u0430 \u0443\u0441\u0442\u0430\u043d\u043e\u0432\u043a\u0438: {0}", "Zielordner: {0}", "\u5bfe\u8c61\u30d5\u30a9\u30eb\u30c0\u30fc\uff1a{0}", "Pasta de destino: {0}", "\u0932\u0915\u094d\u0937\u094d\u092f \u092b\u093c\u094b\u0932\u094d\u0921\u0930: {0}");
            A("btn_notes", "Nouveaut\u00e9s", "What's new", "\u66f4\u65b0\u5185\u5bb9", "Novedades", "\u0627\u0644\u062c\u062f\u064a\u062f", "\u0427\u0442\u043e \u043d\u043e\u0432\u043e\u0433\u043e", "Neuigkeiten", "\u66f4\u65b0\u60c5\u5831", "Novidades", "\u0928\u092f\u093e \u0915\u094d\u092f\u093e \u0939\u0948");
            A("st_ready", "Pr\u00eat \u00e0 installer {0}.", "Ready to install {0}.", "\u5df2\u51c6\u5907\u597d\u5b89\u88c5 {0}\u3002", "Listo para instalar {0}.", "{0} \u062c\u0627\u0647\u0632 \u0644\u0644\u062a\u062b\u0628\u064a\u062a.", "\u0413\u043e\u0442\u043e\u0432\u043e \u043a \u0443\u0441\u0442\u0430\u043d\u043e\u0432\u043a\u0435 {0}.", "Bereit zur Installation von {0}.", "{0} \u3092\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb\u3059\u308b\u6e96\u5099\u304c\u3067\u304d\u307e\u3057\u305f\u3002", "Pronto para instalar {0}.", "{0} \u0907\u0902\u0938\u094d\u091f\u0949\u0932 \u0915\u0930\u0928\u0947 \u0915\u0947 \u0932\u093f\u090f \u0924\u0948\u092f\u093e\u0930\u0964");
            A("st_options", "Choisissez vos options d'installation.", "Choose your installation options.", "\u8bf7\u9009\u62e9\u5b89\u88c5\u9009\u9879\u3002", "Elija sus opciones de instalaci\u00f3n.", "\u0627\u062e\u062a\u0631 \u062e\u064a\u0627\u0631\u0627\u062a \u0627\u0644\u062a\u062b\u0628\u064a\u062a.", "\u0412\u044b\u0431\u0435\u0440\u0438\u0442\u0435 \u043f\u0430\u0440\u0430\u043c\u0435\u0442\u0440\u044b \u0443\u0441\u0442\u0430\u043d\u043e\u0432\u043a\u0438.", "W\u00e4hlen Sie Ihre Installationsoptionen.", "\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb\u30aa\u30d7\u30b7\u30e7\u30f3\u3092\u9078\u629e\u3057\u3066\u304f\u3060\u3055\u3044\u3002", "Escolha as op\u00e7\u00f5es de instala\u00e7\u00e3o.", "\u0905\u092a\u0928\u0947 \u0938\u094d\u0925\u093e\u092a\u0928\u093e \u0935\u093f\u0915\u0932\u094d\u092a \u091a\u0941\u0928\u0947\u0902\u0964");
            A("st_saves_choice", "Choisissez comment g\u00e9rer vos sauvegardes avant de continuer.", "Choose how to handle your saves before continuing.", "\u7ee7\u7eed\u4e4b\u524d\uff0c\u8bf7\u9009\u62e9\u5982\u4f55\u5904\u7406\u60a8\u7684\u5b58\u6863\u3002", "Elija c\u00f3mo gestionar sus partidas guardadas antes de continuar.", "\u0627\u062e\u062a\u0631 \u0643\u064a\u0641\u064a\u0629 \u0627\u0644\u062a\u0639\u0627\u0645\u0644 \u0645\u0639 \u0645\u0644\u0641\u0627\u062a \u0627\u0644\u062d\u0641\u0638 \u0642\u0628\u0644 \u0627\u0644\u0645\u062a\u0627\u0628\u0639\u0629.", "\u0412\u044b\u0431\u0435\u0440\u0438\u0442\u0435, \u043a\u0430\u043a \u043f\u043e\u0441\u0442\u0443\u043f\u0438\u0442\u044c \u0441 \u0441\u043e\u0445\u0440\u0430\u043d\u0435\u043d\u0438\u044f\u043c\u0438, \u043f\u0440\u0435\u0436\u0434\u0435 \u0447\u0435\u043c \u043f\u0440\u043e\u0434\u043e\u043b\u0436\u0438\u0442\u044c.", "W\u00e4hlen Sie, wie Ihre Spielst\u00e4nde behandelt werden sollen.", "\u7d9a\u884c\u3059\u308b\u524d\u306b\u3001\u30bb\u30fc\u30d6\u30c7\u30fc\u30bf\u306e\u6271\u3044\u3092\u9078\u629e\u3057\u3066\u304f\u3060\u3055\u3044\u3002", "Escolha como tratar os seus jogos guardados antes de continuar.", "\u091c\u093e\u0930\u0940 \u0930\u0916\u0928\u0947 \u0938\u0947 \u092a\u0939\u0932\u0947 \u091a\u0941\u0928\u0947\u0902 \u0915\u093f \u0906\u092a\u0915\u0940 \u0938\u0947\u0935 \u092b\u093c\u093e\u0907\u0932\u094b\u0902 \u0915\u093e \u0915\u094d\u092f\u093e \u0915\u0930\u0928\u093e \u0939\u0948\u0964");
            A("st_repair", "R\u00e9paration de l'installation existante dans : {0}", "Repairing the existing installation in: {0}", "\u6b63\u5728\u4fee\u590d\u73b0\u6709\u5b89\u88c5\uff1a{0}", "Reparaci\u00f3n de la instalaci\u00f3n existente en: {0}", "\u0625\u0635\u0644\u0627\u062d \u0627\u0644\u062a\u062b\u0628\u064a\u062a \u0627\u0644\u0645\u0648\u062c\u0648\u062f \u0641\u064a: {0}", "\u0412\u043e\u0441\u0441\u0442\u0430\u043d\u043e\u0432\u043b\u0435\u043d\u0438\u0435 \u0441\u0443\u0449\u0435\u0441\u0442\u0432\u0443\u044e\u0449\u0435\u0439 \u0443\u0441\u0442\u0430\u043d\u043e\u0432\u043a\u0438 \u0432: {0}", "Reparatur der vorhandenen Installation in: {0}", "\u65e2\u5b58\u306e\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb\u3092\u4fee\u5fa9\u3057\u307e\u3059\uff1a{0}", "Repara\u00e7\u00e3o da instala\u00e7\u00e3o existente em: {0}", "\u092e\u094c\u091c\u0942\u0926\u093e \u0907\u0902\u0938\u094d\u091f\u0949\u0932\u0947\u0936\u0928 \u0915\u0940 \u092e\u0930\u092e\u094d\u092e\u0924: {0}");
            A("st_un_next", "Passez \u00e0 l'\u00e9tape suivante pour configurer la suppression.", "Go to the next step to configure the removal.", "\u8bf7\u8fdb\u5165\u4e0b\u4e00\u6b65\u4ee5\u914d\u7f6e\u5378\u8f7d\u9009\u9879\u3002", "Pase al siguiente paso para configurar la eliminaci\u00f3n.", "\u0627\u0646\u062a\u0642\u0644 \u0625\u0644\u0649 \u0627\u0644\u062e\u0637\u0648\u0629 \u0627\u0644\u062a\u0627\u0644\u064a\u0629 \u0644\u0625\u0639\u062f\u0627\u062f \u0627\u0644\u0625\u0632\u0627\u0644\u0629.", "\u041f\u0435\u0440\u0435\u0439\u0434\u0438\u0442\u0435 \u043a \u0441\u043b\u0435\u0434\u0443\u044e\u0449\u0435\u043c\u0443 \u0448\u0430\u0433\u0443, \u0447\u0442\u043e\u0431\u044b \u043d\u0430\u0441\u0442\u0440\u043e\u0438\u0442\u044c \u0443\u0434\u0430\u043b\u0435\u043d\u0438\u0435.", "Fahren Sie fort, um die Deinstallation zu konfigurieren.", "\u6b21\u306e\u624b\u9806\u306b\u9032\u3093\u3067\u30a2\u30f3\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb\u3092\u8a2d\u5b9a\u3057\u3066\u304f\u3060\u3055\u3044\u3002", "Avance para configurar a remo\u00e7\u00e3o.", "\u0939\u091f\u093e\u0928\u0947 \u0915\u094b \u0915\u0949\u0928\u094d\u092b\u093c\u093f\u0917\u0930 \u0915\u0930\u0928\u0947 \u0915\u0947 \u0932\u093f\u090f \u0905\u0917\u0932\u0947 \u091a\u0930\u0923 \u092a\u0930 \u091c\u093e\u090f\u0901\u0964");
            A("st_launching", "Lancement de {0}...", "Launching {0}...", "\u6b63\u5728\u542f\u52a8 {0}...", "Iniciando {0}...", "\u062c\u0627\u0631\u064d \u062a\u0634\u063a\u064a\u0644 {0}...", "\u0417\u0430\u043f\u0443\u0441\u043a {0}...", "{0} wird gestartet...", "{0} \u3092\u8d77\u52d5\u3057\u3066\u3044\u307e\u3059...", "A iniciar {0}...", "{0} \u0936\u0941\u0930\u0942 \u0939\u094b \u0930\u0939\u093e \u0939\u0948...");
            A("st_waiting", "Ouverture de {0} en cours...", "Opening {0}...", "\u6b63\u5728\u6253\u5f00 {0}...", "Abriendo {0}...", "\u062c\u0627\u0631\u064d \u0641\u062a\u062d {0}...", "\u041e\u0442\u043a\u0440\u044b\u0442\u0438\u0435 {0}...", "{0} wird ge\u00f6ffnet...", "{0} \u3092\u958b\u3044\u3066\u3044\u307e\u3059...", "A abrir {0}...", "{0} \u0916\u0941\u0932 \u0930\u0939\u093e \u0939\u0948...");
            A("st_launch_fail", "Impossible de lancer le jeu : {0}", "Unable to launch the game: {0}", "\u65e0\u6cd5\u542f\u52a8\u6e38\u620f\uff1a{0}", "No se pudo iniciar el juego: {0}", "\u062a\u0639\u0630\u0651\u0631 \u062a\u0634\u063a\u064a\u0644 \u0627\u0644\u0644\u0639\u0628\u0629: {0}", "\u041d\u0435 \u0443\u0434\u0430\u043b\u043e\u0441\u044c \u0437\u0430\u043f\u0443\u0441\u0442\u0438\u0442\u044c \u0438\u0433\u0440\u0443: {0}", "Das Spiel konnte nicht gestartet werden: {0}", "\u30b2\u30fc\u30e0\u3092\u8d77\u52d5\u3067\u304d\u307e\u305b\u3093\uff1a{0}", "N\u00e3o foi poss\u00edvel iniciar o jogo: {0}", "\u0917\u0947\u092e \u0936\u0941\u0930\u0942 \u0928\u0939\u0940\u0902 \u0939\u094b \u0938\u0915\u093e: {0}");
            A("st_error", "Erreur : {0}", "Error: {0}", "\u9519\u8bef\uff1a{0}", "Error: {0}", "\u062e\u0637\u0623: {0}", "\u041e\u0448\u0438\u0431\u043a\u0430: {0}", "Fehler: {0}", "\u30a8\u30e9\u30fc\uff1a{0}", "Erro: {0}", "\u0924\u094d\u0930\u0941\u091f\u093f: {0}");
            A("done_install", "Installation termin\u00e9e avec succ\u00e8s !", "Installation completed successfully!", "\u5b89\u88c5\u6210\u529f\u5b8c\u6210\uff01", "\u00a1Instalaci\u00f3n completada con \u00e9xito!", "\u0627\u0643\u062a\u0645\u0644 \u0627\u0644\u062a\u062b\u0628\u064a\u062a \u0628\u0646\u062c\u0627\u062d!", "\u0423\u0441\u0442\u0430\u043d\u043e\u0432\u043a\u0430 \u0443\u0441\u043f\u0435\u0448\u043d\u043e \u0437\u0430\u0432\u0435\u0440\u0448\u0435\u043d\u0430!", "Installation erfolgreich abgeschlossen!", "\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb\u304c\u6b63\u5e38\u306b\u5b8c\u4e86\u3057\u307e\u3057\u305f\uff01", "Instala\u00e7\u00e3o conclu\u00edda com sucesso!", "\u0907\u0902\u0938\u094d\u091f\u0949\u0932\u0947\u0936\u0928 \u0938\u092b\u0932\u0924\u093e\u092a\u0942\u0930\u094d\u0935\u0915 \u092a\u0942\u0930\u093e \u0939\u0941\u0906!");
            A("done_repair", "R\u00e9paration termin\u00e9e avec succ\u00e8s !", "Repair completed successfully!", "\u4fee\u590d\u6210\u529f\u5b8c\u6210\uff01", "\u00a1Reparaci\u00f3n completada con \u00e9xito!", "\u0627\u0643\u062a\u0645\u0644 \u0627\u0644\u0625\u0635\u0644\u0627\u062d \u0628\u0646\u062c\u0627\u062d!", "\u0412\u043e\u0441\u0441\u0442\u0430\u043d\u043e\u0432\u043b\u0435\u043d\u0438\u0435 \u0443\u0441\u043f\u0435\u0448\u043d\u043e \u0437\u0430\u0432\u0435\u0440\u0448\u0435\u043d\u043e!", "Reparatur erfolgreich abgeschlossen!", "\u4fee\u5fa9\u304c\u6b63\u5e38\u306b\u5b8c\u4e86\u3057\u307e\u3057\u305f\uff01", "Repara\u00e7\u00e3o conclu\u00edda com sucesso!", "\u092e\u0930\u092e\u094d\u092e\u0924 \u0938\u092b\u0932\u0924\u093e\u092a\u0942\u0930\u094d\u0935\u0915 \u092a\u0942\u0930\u0940 \u0939\u0941\u0908!");
            A("done_keep", "D\u00e9sinstallation termin\u00e9e. Vos sauvegardes ont \u00e9t\u00e9 conserv\u00e9es.", "Uninstall complete. Your saves have been kept.", "\u5378\u8f7d\u5b8c\u6210\uff0c\u60a8\u7684\u5b58\u6863\u5df2\u4fdd\u7559\u3002", "Desinstalaci\u00f3n completada. Se conservaron sus partidas guardadas.", "\u0627\u0643\u062a\u0645\u0644 \u0625\u0644\u063a\u0627\u0621 \u0627\u0644\u062a\u062b\u0628\u064a\u062a. \u062a\u0645 \u0627\u0644\u0627\u062d\u062a\u0641\u0627\u0638 \u0628\u0645\u0644\u0641\u0627\u062a \u0627\u0644\u062d\u0641\u0638.", "\u0423\u0434\u0430\u043b\u0435\u043d\u0438\u0435 \u0437\u0430\u0432\u0435\u0440\u0448\u0435\u043d\u043e. \u0412\u0430\u0448\u0438 \u0441\u043e\u0445\u0440\u0430\u043d\u0435\u043d\u0438\u044f \u0441\u043e\u0445\u0440\u0430\u043d\u0435\u043d\u044b.", "Deinstallation abgeschlossen. Ihre Spielst\u00e4nde wurden behalten.", "\u30a2\u30f3\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb\u304c\u5b8c\u4e86\u3057\u307e\u3057\u305f\u3002\u30bb\u30fc\u30d6\u30c7\u30fc\u30bf\u306f\u4fdd\u6301\u3055\u308c\u3066\u3044\u307e\u3059\u3002", "Desinstala\u00e7\u00e3o conclu\u00edda. Os seus jogos guardados foram mantidos.", "\u0905\u0928\u0907\u0902\u0938\u094d\u091f\u0949\u0932 \u092a\u0942\u0930\u093e \u0939\u0941\u0906\u0964 \u0906\u092a\u0915\u0940 \u0938\u0947\u0935 \u092b\u093c\u093e\u0907\u0932\u0947\u0902 \u0938\u0941\u0930\u0915\u094d\u0937\u093f\u0924 \u0930\u0916\u0940 \u0917\u0908 \u0939\u0948\u0902\u0964");
            A("done_all", "D\u00e9sinstallation compl\u00e8te termin\u00e9e.", "Full uninstall complete.", "\u5df2\u5b8c\u5168\u5378\u8f7d\u3002", "Desinstalaci\u00f3n completa terminada.", "\u0627\u0643\u062a\u0645\u0644 \u0625\u0644\u063a\u0627\u0621 \u0627\u0644\u062a\u062b\u0628\u064a\u062a \u0628\u0627\u0644\u0643\u0627\u0645\u0644.", "\u041f\u043e\u043b\u043d\u043e\u0435 \u0443\u0434\u0430\u043b\u0435\u043d\u0438\u0435 \u0437\u0430\u0432\u0435\u0440\u0448\u0435\u043d\u043e.", "Vollst\u00e4ndige Deinstallation abgeschlossen.", "\u5b8c\u5168\u306a\u30a2\u30f3\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb\u304c\u5b8c\u4e86\u3057\u307e\u3057\u305f\u3002", "Desinstala\u00e7\u00e3o completa conclu\u00edda.", "\u092a\u0942\u0930\u094d\u0923 \u0905\u0928\u0907\u0902\u0938\u094d\u091f\u0949\u0932 \u092a\u0942\u0930\u093e \u0939\u0941\u0906\u0964");
            A("w_prep_install", "Pr\u00e9paration du dossier d'installation...", "Preparing the installation folder...", "\u6b63\u5728\u51c6\u5907\u5b89\u88c5\u6587\u4ef6\u5939...", "Preparando la carpeta de instalaci\u00f3n...", "\u062c\u0627\u0631\u064d \u062a\u062c\u0647\u064a\u0632 \u0645\u062c\u0644\u062f \u0627\u0644\u062a\u062b\u0628\u064a\u062a...", "\u041f\u043e\u0434\u0433\u043e\u0442\u043e\u0432\u043a\u0430 \u043f\u0430\u043f\u043a\u0438 \u0443\u0441\u0442\u0430\u043d\u043e\u0432\u043a\u0438...", "Installationsordner wird vorbereitet...", "\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb\u30d5\u30a9\u30eb\u30c0\u30fc\u3092\u6e96\u5099\u3057\u3066\u3044\u307e\u3059...", "A preparar a pasta de instala\u00e7\u00e3o...", "\u0907\u0902\u0938\u094d\u091f\u0949\u0932\u0947\u0936\u0928 \u092b\u093c\u094b\u0932\u094d\u0921\u0930 \u0924\u0948\u092f\u093e\u0930 \u0915\u093f\u092f\u093e \u091c\u093e \u0930\u0939\u093e \u0939\u0948...");
            A("w_prep_repair", "Pr\u00e9paration de la r\u00e9paration de {0}...", "Preparing the repair of {0}...", "\u6b63\u5728\u51c6\u5907\u4fee\u590d {0}...", "Preparando la reparaci\u00f3n de {0}...", "\u062c\u0627\u0631\u064d \u062a\u062c\u0647\u064a\u0632 \u0625\u0635\u0644\u0627\u062d {0}...", "\u041f\u043e\u0434\u0433\u043e\u0442\u043e\u0432\u043a\u0430 \u0432\u043e\u0441\u0441\u0442\u0430\u043d\u043e\u0432\u043b\u0435\u043d\u0438\u044f {0}...", "Reparatur von {0} wird vorbereitet...", "{0} \u306e\u4fee\u5fa9\u3092\u6e96\u5099\u3057\u3066\u3044\u307e\u3059...", "A preparar a repara\u00e7\u00e3o de {0}...", "{0} \u0915\u0940 \u092e\u0930\u092e\u094d\u092e\u0924 \u0915\u0940 \u0924\u0948\u092f\u093e\u0930\u0940...");
            A("w_restore", "Restauration automatique de vos sauvegardes pr\u00e9c\u00e9dentes...", "Automatically restoring your previous saves...", "\u6b63\u5728\u81ea\u52a8\u6062\u590d\u60a8\u4e4b\u524d\u7684\u5b58\u6863...", "Restaurando autom\u00e1ticamente sus partidas anteriores...", "\u062c\u0627\u0631\u064d \u0627\u0633\u062a\u0639\u0627\u062f\u0629 \u0645\u0644\u0641\u0627\u062a \u0627\u0644\u062d\u0641\u0638 \u0627\u0644\u0633\u0627\u0628\u0642\u0629 \u062a\u0644\u0642\u0627\u0626\u064a\u064b\u0627...", "\u0410\u0432\u0442\u043e\u043c\u0430\u0442\u0438\u0447\u0435\u0441\u043a\u043e\u0435 \u0432\u043e\u0441\u0441\u0442\u0430\u043d\u043e\u0432\u043b\u0435\u043d\u0438\u0435 \u043f\u0440\u0435\u0434\u044b\u0434\u0443\u0449\u0438\u0445 \u0441\u043e\u0445\u0440\u0430\u043d\u0435\u043d\u0438\u0439...", "Fr\u00fchere Spielst\u00e4nde werden automatisch wiederhergestellt...", "\u4ee5\u524d\u306e\u30bb\u30fc\u30d6\u30c7\u30fc\u30bf\u3092\u81ea\u52d5\u7684\u306b\u5fa9\u5143\u3057\u3066\u3044\u307e\u3059...", "A restaurar automaticamente os seus jogos guardados...", "\u0906\u092a\u0915\u0940 \u092a\u093f\u091b\u0932\u0940 \u0938\u0947\u0935 \u092b\u093c\u093e\u0907\u0932\u0947\u0902 \u0905\u092a\u0928\u0947-\u0906\u092a \u092c\u0939\u093e\u0932 \u0939\u094b \u0930\u0939\u0940 \u0939\u0948\u0902...");
            A("w_files_install", "Installation des fichiers ({0}/{1})...", "Installing files ({0}/{1})...", "\u6b63\u5728\u5b89\u88c5\u6587\u4ef6\uff08{0}/{1}\uff09...", "Instalando archivos ({0}/{1})...", "\u062c\u0627\u0631\u064d \u062a\u062b\u0628\u064a\u062a \u0627\u0644\u0645\u0644\u0641\u0627\u062a ({0}/{1})...", "\u0423\u0441\u0442\u0430\u043d\u043e\u0432\u043a\u0430 \u0444\u0430\u0439\u043b\u043e\u0432 ({0}/{1})...", "Dateien werden installiert ({0}/{1})...", "\u30d5\u30a1\u30a4\u30eb\u3092\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb\u4e2d ({0}/{1})...", "A instalar ficheiros ({0}/{1})...", "\u092b\u093c\u093e\u0907\u0932\u0947\u0902 \u0907\u0902\u0938\u094d\u091f\u0949\u0932 \u0939\u094b \u0930\u0939\u0940 \u0939\u0948\u0902 ({0}/{1})...");
            A("w_files_repair", "R\u00e9paration des fichiers ({0}/{1})...", "Repairing files ({0}/{1})...", "\u6b63\u5728\u4fee\u590d\u6587\u4ef6\uff08{0}/{1}\uff09...", "Reparando archivos ({0}/{1})...", "\u062c\u0627\u0631\u064d \u0625\u0635\u0644\u0627\u062d \u0627\u0644\u0645\u0644\u0641\u0627\u062a ({0}/{1})...", "\u0412\u043e\u0441\u0441\u0442\u0430\u043d\u043e\u0432\u043b\u0435\u043d\u0438\u0435 \u0444\u0430\u0439\u043b\u043e\u0432 ({0}/{1})...", "Dateien werden repariert ({0}/{1})...", "\u30d5\u30a1\u30a4\u30eb\u3092\u4fee\u5fa9\u4e2d ({0}/{1})...", "A reparar ficheiros ({0}/{1})...", "\u092b\u093c\u093e\u0907\u0932\u094b\u0902 \u0915\u0940 \u092e\u0930\u092e\u094d\u092e\u0924 \u0939\u094b \u0930\u0939\u0940 \u0939\u0948 ({0}/{1})...");
            A("w_shortcuts", "Mise \u00e0 jour des raccourcis...", "Updating shortcuts...", "\u6b63\u5728\u66f4\u65b0\u5feb\u6377\u65b9\u5f0f...", "Actualizando accesos directos...", "\u062c\u0627\u0631\u064d \u062a\u062d\u062f\u064a\u062b \u0627\u0644\u0627\u062e\u062a\u0635\u0627\u0631\u0627\u062a...", "\u041e\u0431\u043d\u043e\u0432\u043b\u0435\u043d\u0438\u0435 \u044f\u0440\u043b\u044b\u043a\u043e\u0432...", "Verkn\u00fcpfungen werden aktualisiert...", "\u30b7\u30e7\u30fc\u30c8\u30ab\u30c3\u30c8\u3092\u66f4\u65b0\u3057\u3066\u3044\u307e\u3059...", "A atualizar atalhos...", "\u0936\u0949\u0930\u094d\u091f\u0915\u091f \u0905\u092a\u0921\u0947\u091f \u0939\u094b \u0930\u0939\u0947 \u0939\u0948\u0902...");
            A("w_register", "Enregistrement dans Windows...", "Registering with Windows...", "\u6b63\u5728\u6ce8\u518c\u5230 Windows...", "Registrando en Windows...", "\u062c\u0627\u0631\u064d \u0627\u0644\u062a\u0633\u062c\u064a\u0644 \u0641\u064a \u0648\u064a\u0646\u062f\u0648\u0632...", "\u0420\u0435\u0433\u0438\u0441\u0442\u0440\u0430\u0446\u0438\u044f \u0432 Windows...", "Registrierung in Windows...", "Windows \u306b\u767b\u9332\u3057\u3066\u3044\u307e\u3059...", "A registar no Windows...", "Windows \u092e\u0947\u0902 \u092a\u0902\u091c\u0940\u0915\u0930\u0923 \u0939\u094b \u0930\u0939\u093e \u0939\u0948...");
            A("w_un_backup", "Sauvegarde locale de vos donn\u00e9es de progression...", "Backing up your progress data locally...", "\u6b63\u5728\u672c\u5730\u5907\u4efd\u60a8\u7684\u6e38\u620f\u8fdb\u5ea6...", "Haciendo copia local de su progreso...", "\u062c\u0627\u0631\u064d \u062d\u0641\u0638 \u0646\u0633\u062e\u0629 \u0645\u062d\u0644\u064a\u0629 \u0645\u0646 \u0628\u064a\u0627\u0646\u0627\u062a \u062a\u0642\u062f\u0645\u0643...", "\u041b\u043e\u043a\u0430\u043b\u044c\u043d\u043e\u0435 \u0440\u0435\u0437\u0435\u0440\u0432\u043d\u043e\u0435 \u043a\u043e\u043f\u0438\u0440\u043e\u0432\u0430\u043d\u0438\u0435 \u0432\u0430\u0448\u0435\u0433\u043e \u043f\u0440\u043e\u0433\u0440\u0435\u0441\u0441\u0430...", "Ihr Spielfortschritt wird lokal gesichert...", "\u9032\u884c\u72b6\u6cc1\u30c7\u30fc\u30bf\u3092\u30ed\u30fc\u30ab\u30eb\u306b\u30d0\u30c3\u30af\u30a2\u30c3\u30d7\u3057\u3066\u3044\u307e\u3059...", "A criar c\u00f3pia local do seu progresso...", "\u0906\u092a\u0915\u0940 \u092a\u094d\u0930\u0917\u0924\u093f \u0915\u093e \u0938\u094d\u0925\u093e\u0928\u0940\u092f \u092c\u0948\u0915\u0905\u092a \u0932\u093f\u092f\u093e \u091c\u093e \u0930\u0939\u093e \u0939\u0948...");
            A("w_un_delsaves", "Suppression compl\u00e8te des donn\u00e9es et sauvegardes...", "Deleting all data and saves...", "\u6b63\u5728\u5f7b\u5e95\u5220\u9664\u6570\u636e\u548c\u5b58\u6863...", "Eliminando todos los datos y partidas...", "\u062c\u0627\u0631\u064d \u062d\u0630\u0641 \u062c\u0645\u064a\u0639 \u0627\u0644\u0628\u064a\u0627\u0646\u0627\u062a \u0648\u0645\u0644\u0641\u0627\u062a \u0627\u0644\u062d\u0641\u0638...", "\u041f\u043e\u043b\u043d\u043e\u0435 \u0443\u0434\u0430\u043b\u0435\u043d\u0438\u0435 \u0434\u0430\u043d\u043d\u044b\u0445 \u0438 \u0441\u043e\u0445\u0440\u0430\u043d\u0435\u043d\u0438\u0439...", "Alle Daten und Spielst\u00e4nde werden gel\u00f6scht...", "\u3059\u3079\u3066\u306e\u30c7\u30fc\u30bf\u3068\u30bb\u30fc\u30d6\u30c7\u30fc\u30bf\u3092\u524a\u9664\u3057\u3066\u3044\u307e\u3059...", "A eliminar todos os dados e jogos guardados...", "\u0938\u092d\u0940 \u0921\u0947\u091f\u093e \u0914\u0930 \u0938\u0947\u0935 \u092b\u093c\u093e\u0907\u0932\u0947\u0902 \u0939\u091f\u093e\u0908 \u091c\u093e \u0930\u0939\u0940 \u0939\u0948\u0902...");
            A("w_un_files", "Suppression des fichiers de l'application...", "Removing application files...", "\u6b63\u5728\u5220\u9664\u5e94\u7528\u7a0b\u5e8f\u6587\u4ef6...", "Eliminando los archivos de la aplicaci\u00f3n...", "\u062c\u0627\u0631\u064d \u062d\u0630\u0641 \u0645\u0644\u0641\u0627\u062a \u0627\u0644\u062a\u0637\u0628\u064a\u0642...", "\u0423\u0434\u0430\u043b\u0435\u043d\u0438\u0435 \u0444\u0430\u0439\u043b\u043e\u0432 \u043f\u0440\u0438\u043b\u043e\u0436\u0435\u043d\u0438\u044f...", "Anwendungsdateien werden entfernt...", "\u30a2\u30d7\u30ea\u30b1\u30fc\u30b7\u30e7\u30f3\u306e\u30d5\u30a1\u30a4\u30eb\u3092\u524a\u9664\u3057\u3066\u3044\u307e\u3059...", "A remover os ficheiros da aplica\u00e7\u00e3o...", "\u0910\u092a \u0915\u0940 \u092b\u093c\u093e\u0907\u0932\u0947\u0902 \u0939\u091f\u093e\u0908 \u091c\u093e \u0930\u0939\u0940 \u0939\u0948\u0902...");
            A("w_un_shortcuts", "Suppression des raccourcis...", "Removing shortcuts...", "\u6b63\u5728\u5220\u9664\u5feb\u6377\u65b9\u5f0f...", "Eliminando accesos directos...", "\u062c\u0627\u0631\u064d \u062d\u0630\u0641 \u0627\u0644\u0627\u062e\u062a\u0635\u0627\u0631\u0627\u062a...", "\u0423\u0434\u0430\u043b\u0435\u043d\u0438\u0435 \u044f\u0440\u043b\u044b\u043a\u043e\u0432...", "Verkn\u00fcpfungen werden entfernt...", "\u30b7\u30e7\u30fc\u30c8\u30ab\u30c3\u30c8\u3092\u524a\u9664\u3057\u3066\u3044\u307e\u3059...", "A remover atalhos...", "\u0936\u0949\u0930\u094d\u091f\u0915\u091f \u0939\u091f\u093e\u090f \u091c\u093e \u0930\u0939\u0947 \u0939\u0948\u0902...");
            A("w_un_registry", "Nettoyage du Registre Windows...", "Cleaning the Windows Registry...", "\u6b63\u5728\u6e05\u7406 Windows \u6ce8\u518c\u8868...", "Limpiando el Registro de Windows...", "\u062c\u0627\u0631\u064d \u062a\u0646\u0638\u064a\u0641 \u0633\u062c\u0644 \u0648\u064a\u0646\u062f\u0648\u0632...", "\u041e\u0447\u0438\u0441\u0442\u043a\u0430 \u0440\u0435\u0435\u0441\u0442\u0440\u0430 Windows...", "Windows-Registrierung wird bereinigt...", "Windows \u30ec\u30b8\u30b9\u30c8\u30ea\u3092\u30af\u30ea\u30fc\u30f3\u30a2\u30c3\u30d7\u3057\u3066\u3044\u307e\u3059...", "A limpar o Registo do Windows...", "Windows \u0930\u091c\u093f\u0938\u094d\u091f\u094d\u0930\u0940 \u0938\u093e\u092b\u093c \u0915\u0940 \u091c\u093e \u0930\u0939\u0940 \u0939\u0948...");
            A("a_install_t", "Installation r\u00e9ussie !", "Installation successful!", "\u5b89\u88c5\u6210\u529f\uff01", "\u00a1Instalaci\u00f3n exitosa!", "\u062a\u0645 \u0627\u0644\u062a\u062b\u0628\u064a\u062a \u0628\u0646\u062c\u0627\u062d!", "\u0423\u0441\u0442\u0430\u043d\u043e\u0432\u043a\u0430 \u0432\u044b\u043f\u043e\u043b\u043d\u0435\u043d\u0430!", "Installation erfolgreich!", "\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb\u5b8c\u4e86\uff01", "Instala\u00e7\u00e3o conclu\u00edda!", "\u0907\u0902\u0938\u094d\u091f\u0949\u0932\u0947\u0936\u0928 \u0938\u092b\u0932!");
            A("a_install_s", "{0} est pr\u00eat \u00e0 \u00eatre lanc\u00e9.", "{0} is ready to launch.", "{0} \u5df2\u53ef\u542f\u52a8\u3002", "{0} est\u00e1 listo para jugar.", "{0} \u062c\u0627\u0647\u0632 \u0644\u0644\u062a\u0634\u063a\u064a\u0644.", "{0} \u0433\u043e\u0442\u043e\u0432 \u043a \u0437\u0430\u043f\u0443\u0441\u043a\u0443.", "{0} ist startbereit.", "{0} \u3092\u8d77\u52d5\u3067\u304d\u307e\u3059\u3002", "{0} est\u00e1 pronto a iniciar.", "{0} \u0936\u0941\u0930\u0942 \u0915\u0930\u0928\u0947 \u0915\u0947 \u0932\u093f\u090f \u0924\u0948\u092f\u093e\u0930 \u0939\u0948\u0964");
            A("a_repair_t", "R\u00e9paration r\u00e9ussie !", "Repair successful!", "\u4fee\u590d\u6210\u529f\uff01", "\u00a1Reparaci\u00f3n exitosa!", "\u062a\u0645 \u0627\u0644\u0625\u0635\u0644\u0627\u062d \u0628\u0646\u062c\u0627\u062d!", "\u0412\u043e\u0441\u0441\u0442\u0430\u043d\u043e\u0432\u043b\u0435\u043d\u0438\u0435 \u0432\u044b\u043f\u043e\u043b\u043d\u0435\u043d\u043e!", "Reparatur erfolgreich!", "\u4fee\u5fa9\u5b8c\u4e86\uff01", "Repara\u00e7\u00e3o conclu\u00edda!", "\u092e\u0930\u092e\u094d\u092e\u0924 \u0938\u092b\u0932!");
            A("a_repair_s", "Tous les fichiers ont \u00e9t\u00e9 restaur\u00e9s avec succ\u00e8s.", "All files were restored successfully.", "\u6240\u6709\u6587\u4ef6\u5747\u5df2\u6210\u529f\u6062\u590d\u3002", "Todos los archivos se restauraron correctamente.", "\u062a\u0645\u062a \u0627\u0633\u062a\u0639\u0627\u062f\u0629 \u062c\u0645\u064a\u0639 \u0627\u0644\u0645\u0644\u0641\u0627\u062a \u0628\u0646\u062c\u0627\u062d.", "\u0412\u0441\u0435 \u0444\u0430\u0439\u043b\u044b \u0443\u0441\u043f\u0435\u0448\u043d\u043e \u0432\u043e\u0441\u0441\u0442\u0430\u043d\u043e\u0432\u043b\u0435\u043d\u044b.", "Alle Dateien wurden erfolgreich wiederhergestellt.", "\u3059\u3079\u3066\u306e\u30d5\u30a1\u30a4\u30eb\u304c\u6b63\u5e38\u306b\u5fa9\u5143\u3055\u308c\u307e\u3057\u305f\u3002", "Todos os ficheiros foram restaurados com sucesso.", "\u0938\u092d\u0940 \u092b\u093c\u093e\u0907\u0932\u0947\u0902 \u0938\u092b\u0932\u0924\u093e\u092a\u0942\u0930\u094d\u0935\u0915 \u092c\u0939\u093e\u0932 \u0939\u094b \u0917\u0908\u0902\u0964");
            A("a_un_t", "D\u00e9sinstallation termin\u00e9e", "Uninstall complete", "\u5378\u8f7d\u5b8c\u6210", "Desinstalaci\u00f3n completada", "\u0627\u0643\u062a\u0645\u0644 \u0625\u0644\u063a\u0627\u0621 \u0627\u0644\u062a\u062b\u0628\u064a\u062a", "\u0423\u0434\u0430\u043b\u0435\u043d\u0438\u0435 \u0437\u0430\u0432\u0435\u0440\u0448\u0435\u043d\u043e", "Deinstallation abgeschlossen", "\u30a2\u30f3\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb\u5b8c\u4e86", "Desinstala\u00e7\u00e3o conclu\u00edda", "\u0905\u0928\u0907\u0902\u0938\u094d\u091f\u0949\u0932 \u092a\u0942\u0930\u093e \u0939\u0941\u0906");
            A("a_un_keep_s", "Vos sauvegardes ont \u00e9t\u00e9 conserv\u00e9es en lieu s\u00fbr.", "Your saves have been kept safe.", "\u60a8\u7684\u5b58\u6863\u5df2\u59a5\u5584\u4fdd\u7559\u3002", "Sus partidas guardadas se han conservado a salvo.", "\u062a\u0645 \u0627\u0644\u0627\u062d\u062a\u0641\u0627\u0638 \u0628\u0645\u0644\u0641\u0627\u062a \u0627\u0644\u062d\u0641\u0638 \u0641\u064a \u0645\u0643\u0627\u0646 \u0622\u0645\u0646.", "\u0412\u0430\u0448\u0438 \u0441\u043e\u0445\u0440\u0430\u043d\u0435\u043d\u0438\u044f \u043d\u0430\u0434\u0451\u0436\u043d\u043e \u0441\u043e\u0445\u0440\u0430\u043d\u0435\u043d\u044b.", "Ihre Spielst\u00e4nde wurden sicher aufbewahrt.", "\u30bb\u30fc\u30d6\u30c7\u30fc\u30bf\u306f\u5b89\u5168\u306b\u4fdd\u7ba1\u3055\u308c\u3066\u3044\u307e\u3059\u3002", "Os seus jogos guardados foram mantidos em seguran\u00e7a.", "\u0906\u092a\u0915\u0940 \u0938\u0947\u0935 \u092b\u093c\u093e\u0907\u0932\u0947\u0902 \u0938\u0941\u0930\u0915\u094d\u0937\u093f\u0924 \u0930\u0916\u0940 \u0917\u0908 \u0939\u0948\u0902\u0964");
            A("a_un_all_s", "Toutes les donn\u00e9es ont \u00e9t\u00e9 supprim\u00e9es.", "All data has been deleted.", "\u6240\u6709\u6570\u636e\u5747\u5df2\u5220\u9664\u3002", "Todos los datos se han eliminado.", "\u062a\u0645 \u062d\u0630\u0641 \u062c\u0645\u064a\u0639 \u0627\u0644\u0628\u064a\u0627\u0646\u0627\u062a.", "\u0412\u0441\u0435 \u0434\u0430\u043d\u043d\u044b\u0435 \u0443\u0434\u0430\u043b\u0435\u043d\u044b.", "Alle Daten wurden gel\u00f6scht.", "\u3059\u3079\u3066\u306e\u30c7\u30fc\u30bf\u304c\u524a\u9664\u3055\u308c\u307e\u3057\u305f\u3002", "Todos os dados foram eliminados.", "\u0938\u093e\u0930\u093e \u0921\u0947\u091f\u093e \u0939\u091f\u093e \u0926\u093f\u092f\u093e \u0917\u092f\u093e \u0939\u0948\u0964");
            A("cat_install", "INSTALLATION", "INSTALLATION", "\u5b89\u88c5", "INSTALACI\u00d3N", "\u0627\u0644\u062a\u062b\u0628\u064a\u062a", "\u0423\u0421\u0422\u0410\u041d\u041e\u0412\u041a\u0410", "INSTALLATION", "\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb", "INSTALA\u00c7\u00c3O", "\u0907\u0902\u0938\u094d\u091f\u0949\u0932\u0947\u0936\u0928");
            A("cat_saves", "SAUVEGARDES", "SAVES", "\u5b58\u6863", "PARTIDAS GUARDADAS", "\u0645\u0644\u0641\u0627\u062a \u0627\u0644\u062d\u0641\u0638", "\u0421\u041e\u0425\u0420\u0410\u041d\u0415\u041d\u0418\u042f", "SPIELST\u00c4NDE", "\u30bb\u30fc\u30d6\u30c7\u30fc\u30bf", "JOGOS GUARDADOS", "\u0938\u0947\u0935 \u092b\u093c\u093e\u0907\u0932\u0947\u0902");
            A("cat_repair", "R\u00c9PARATION", "REPAIR", "\u4fee\u590d", "REPARACI\u00d3N", "\u0627\u0644\u0625\u0635\u0644\u0627\u062d", "\u0412\u041e\u0421\u0421\u0422\u0410\u041d\u041e\u0412\u041b\u0415\u041d\u0418\u0415", "REPARATUR", "\u4fee\u5fa9", "REPARA\u00c7\u00c3O", "\u092e\u0930\u092e\u094d\u092e\u0924");
            A("cat_clean", "NETTOYAGE", "CLEANUP", "\u6e05\u7406", "LIMPIEZA", "\u0627\u0644\u062a\u0646\u0638\u064a\u0641", "\u041e\u0427\u0418\u0421\u0422\u041a\u0410", "BEREINIGUNG", "\u30af\u30ea\u30fc\u30f3\u30a2\u30c3\u30d7", "LIMPEZA", "\u0938\u092b\u093c\u093e\u0908");
            A("cat_default", "OP\u00c9RATION EN COURS", "OPERATION IN PROGRESS", "\u64cd\u4f5c\u8fdb\u884c\u4e2d", "OPERACI\u00d3N EN CURSO", "\u0627\u0644\u0639\u0645\u0644\u064a\u0629 \u062c\u0627\u0631\u064a\u0629", "\u0412\u042b\u041f\u041e\u041b\u041d\u042f\u0415\u0422\u0421\u042f \u041e\u041f\u0415\u0420\u0410\u0426\u0418\u042f", "VORGANG L\u00c4UFT", "\u51e6\u7406\u4e2d", "OPERA\u00c7\u00c3O EM CURSO", "\u0915\u093e\u0930\u094d\u092f \u091c\u093e\u0930\u0940 \u0939\u0948");
            A("h_Prepare", "Pr\u00e9paration de l'espace d'installation", "Preparing the installation space", "\u6b63\u5728\u51c6\u5907\u5b89\u88c5\u7a7a\u95f4", "Preparando el espacio de instalaci\u00f3n", "\u062a\u062c\u0647\u064a\u0632 \u0645\u0633\u0627\u062d\u0629 \u0627\u0644\u062a\u062b\u0628\u064a\u062a", "\u041f\u043e\u0434\u0433\u043e\u0442\u043e\u0432\u043a\u0430 \u043c\u0435\u0441\u0442\u0430 \u0434\u043b\u044f \u0443\u0441\u0442\u0430\u043d\u043e\u0432\u043a\u0438", "Installationsumgebung wird vorbereitet", "\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb\u5148\u3092\u6e96\u5099\u3057\u3066\u3044\u307e\u3059", "A preparar o espa\u00e7o de instala\u00e7\u00e3o", "\u0907\u0902\u0938\u094d\u091f\u0949\u0932\u0947\u0936\u0928 \u0938\u094d\u0925\u093e\u0928 \u0924\u0948\u092f\u093e\u0930 \u0915\u093f\u092f\u093e \u091c\u093e \u0930\u0939\u093e \u0939\u0948");
            A("h_RestoreSaves", "Restauration de vos parties sauvegard\u00e9es", "Restoring your saved games", "\u6b63\u5728\u6062\u590d\u60a8\u7684\u5b58\u6863", "Restaurando sus partidas guardadas", "\u0627\u0633\u062a\u0639\u0627\u062f\u0629 \u0645\u0644\u0641\u0627\u062a \u0627\u0644\u062d\u0641\u0638 \u0627\u0644\u062e\u0627\u0635\u0629 \u0628\u0643", "\u0412\u043e\u0441\u0441\u0442\u0430\u043d\u043e\u0432\u043b\u0435\u043d\u0438\u0435 \u0432\u0430\u0448\u0438\u0445 \u0441\u043e\u0445\u0440\u0430\u043d\u0435\u043d\u0438\u0439", "Gespeicherte Spiele werden wiederhergestellt", "\u30bb\u30fc\u30d6\u30c7\u30fc\u30bf\u3092\u5fa9\u5143\u3057\u3066\u3044\u307e\u3059", "A restaurar os seus jogos guardados", "\u0906\u092a\u0915\u0940 \u0938\u0947\u0935 \u0915\u0940 \u0917\u0908 \u0917\u0947\u092e \u092c\u0939\u093e\u0932 \u0939\u094b \u0930\u0939\u0940 \u0939\u0948\u0902");
            A("h_BackupSaves", "Mise \u00e0 l'abri de vos sauvegardes", "Putting your saves in a safe place", "\u6b63\u5728\u5b89\u5168\u4fdd\u5b58\u60a8\u7684\u5b58\u6863", "Poniendo a salvo sus partidas", "\u062d\u0641\u0638 \u0645\u0644\u0641\u0627\u062a \u0627\u0644\u062d\u0641\u0638 \u0641\u064a \u0645\u0643\u0627\u0646 \u0622\u0645\u0646", "\u041d\u0430\u0434\u0451\u0436\u043d\u043e\u0435 \u0445\u0440\u0430\u043d\u0435\u043d\u0438\u0435 \u0432\u0430\u0448\u0438\u0445 \u0441\u043e\u0445\u0440\u0430\u043d\u0435\u043d\u0438\u0439", "Ihre Spielst\u00e4nde werden gesichert", "\u30bb\u30fc\u30d6\u30c7\u30fc\u30bf\u3092\u5b89\u5168\u306b\u4fdd\u7ba1\u3057\u3066\u3044\u307e\u3059", "A p\u00f4r os seus jogos guardados em seguran\u00e7a", "\u0906\u092a\u0915\u0940 \u0938\u0947\u0935 \u092b\u093c\u093e\u0907\u0932\u0947\u0902 \u0938\u0941\u0930\u0915\u094d\u0937\u093f\u0924 \u0915\u0940 \u091c\u093e \u0930\u0939\u0940 \u0939\u0948\u0902");
            A("h_InstallFiles", "D\u00e9ploiement des fichiers de {0}", "Deploying {0} files", "\u6b63\u5728\u90e8\u7f72 {0} \u7684\u6587\u4ef6", "Desplegando los archivos de {0}", "\u0646\u0634\u0631 \u0645\u0644\u0641\u0627\u062a {0}", "\u0420\u0430\u0437\u0432\u0451\u0440\u0442\u044b\u0432\u0430\u043d\u0438\u0435 \u0444\u0430\u0439\u043b\u043e\u0432 {0}", "Dateien von {0} werden bereitgestellt", "{0} \u306e\u30d5\u30a1\u30a4\u30eb\u3092\u5c55\u958b\u3057\u3066\u3044\u307e\u3059", "A implementar os ficheiros de {0}", "{0} \u0915\u0940 \u092b\u093c\u093e\u0907\u0932\u0947\u0902 \u0932\u0917\u093e\u0908 \u091c\u093e \u0930\u0939\u0940 \u0939\u0948\u0902");
            A("h_RepairFiles", "V\u00e9rification et r\u00e9paration des fichiers", "Checking and repairing files", "\u6b63\u5728\u68c0\u67e5\u5e76\u4fee\u590d\u6587\u4ef6", "Verificando y reparando archivos", "\u0641\u062d\u0635 \u0627\u0644\u0645\u0644\u0641\u0627\u062a \u0648\u0625\u0635\u0644\u0627\u062d\u0647\u0627", "\u041f\u0440\u043e\u0432\u0435\u0440\u043a\u0430 \u0438 \u0432\u043e\u0441\u0441\u0442\u0430\u043d\u043e\u0432\u043b\u0435\u043d\u0438\u0435 \u0444\u0430\u0439\u043b\u043e\u0432", "Dateien werden gepr\u00fcft und repariert", "\u30d5\u30a1\u30a4\u30eb\u3092\u78ba\u8a8d\u3057\u3066\u4fee\u5fa9\u3057\u3066\u3044\u307e\u3059", "A verificar e reparar ficheiros", "\u092b\u093c\u093e\u0907\u0932\u094b\u0902 \u0915\u0940 \u091c\u093e\u0901\u091a \u0914\u0930 \u092e\u0930\u092e\u094d\u092e\u0924 \u0939\u094b \u0930\u0939\u0940 \u0939\u0948");
            A("h_UpdateShortcuts", "Cr\u00e9ation des raccourcis et \u00e9pinglages", "Creating shortcuts and pins", "\u6b63\u5728\u521b\u5efa\u5feb\u6377\u65b9\u5f0f\u548c\u56fa\u5b9a\u9879", "Creando accesos directos y anclajes", "\u0625\u0646\u0634\u0627\u0621 \u0627\u0644\u0627\u062e\u062a\u0635\u0627\u0631\u0627\u062a \u0648\u0627\u0644\u062a\u062b\u0628\u064a\u062a\u0627\u062a", "\u0421\u043e\u0437\u0434\u0430\u043d\u0438\u0435 \u044f\u0440\u043b\u044b\u043a\u043e\u0432 \u0438 \u0437\u0430\u043a\u0440\u0435\u043f\u043b\u0435\u043d\u0438\u0439", "Verkn\u00fcpfungen und Anheftungen werden erstellt", "\u30b7\u30e7\u30fc\u30c8\u30ab\u30c3\u30c8\u3068\u30d4\u30f3\u7559\u3081\u3092\u4f5c\u6210\u3057\u3066\u3044\u307e\u3059", "A criar atalhos e afixa\u00e7\u00f5es", "\u0936\u0949\u0930\u094d\u091f\u0915\u091f \u0914\u0930 \u092a\u093f\u0928 \u092c\u0928\u093e\u090f \u091c\u093e \u0930\u0939\u0947 \u0939\u0948\u0902");
            A("h_RegisterWindows", "Enregistrement de l'application dans Windows", "Registering the application with Windows", "\u6b63\u5728\u5c06\u5e94\u7528\u7a0b\u5e8f\u6ce8\u518c\u5230 Windows", "Registrando la aplicaci\u00f3n en Windows", "\u062a\u0633\u062c\u064a\u0644 \u0627\u0644\u062a\u0637\u0628\u064a\u0642 \u0641\u064a \u0648\u064a\u0646\u062f\u0648\u0632", "\u0420\u0435\u0433\u0438\u0441\u0442\u0440\u0430\u0446\u0438\u044f \u043f\u0440\u0438\u043b\u043e\u0436\u0435\u043d\u0438\u044f \u0432 Windows", "Anwendung wird in Windows registriert", "\u30a2\u30d7\u30ea\u30b1\u30fc\u30b7\u30e7\u30f3\u3092 Windows \u306b\u767b\u9332\u3057\u3066\u3044\u307e\u3059", "A registar a aplica\u00e7\u00e3o no Windows", "\u0910\u092a \u0915\u094b Windows \u092e\u0947\u0902 \u092a\u0902\u091c\u0940\u0915\u0943\u0924 \u0915\u093f\u092f\u093e \u091c\u093e \u0930\u0939\u093e \u0939\u0948");
            A("h_DeleteSaves", "Suppression des donn\u00e9es et sauvegardes", "Deleting data and saves", "\u6b63\u5728\u5220\u9664\u6570\u636e\u548c\u5b58\u6863", "Eliminando datos y partidas guardadas", "\u062d\u0630\u0641 \u0627\u0644\u0628\u064a\u0627\u0646\u0627\u062a \u0648\u0645\u0644\u0641\u0627\u062a \u0627\u0644\u062d\u0641\u0638", "\u0423\u0434\u0430\u043b\u0435\u043d\u0438\u0435 \u0434\u0430\u043d\u043d\u044b\u0445 \u0438 \u0441\u043e\u0445\u0440\u0430\u043d\u0435\u043d\u0438\u0439", "Daten und Spielst\u00e4nde werden gel\u00f6scht", "\u30c7\u30fc\u30bf\u3068\u30bb\u30fc\u30d6\u30c7\u30fc\u30bf\u3092\u524a\u9664\u3057\u3066\u3044\u307e\u3059", "A eliminar dados e jogos guardados", "\u0921\u0947\u091f\u093e \u0914\u0930 \u0938\u0947\u0935 \u092b\u093c\u093e\u0907\u0932\u0947\u0902 \u0939\u091f\u093e\u0908 \u091c\u093e \u0930\u0939\u0940 \u0939\u0948\u0902");
            A("h_DeleteFiles", "Suppression des fichiers d'installation", "Removing installation files", "\u6b63\u5728\u5220\u9664\u5b89\u88c5\u6587\u4ef6", "Eliminando los archivos de instalaci\u00f3n", "\u062d\u0630\u0641 \u0645\u0644\u0641\u0627\u062a \u0627\u0644\u062a\u062b\u0628\u064a\u062a", "\u0423\u0434\u0430\u043b\u0435\u043d\u0438\u0435 \u0443\u0441\u0442\u0430\u043d\u043e\u0432\u043b\u0435\u043d\u043d\u044b\u0445 \u0444\u0430\u0439\u043b\u043e\u0432", "Installationsdateien werden entfernt", "\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb\u30d5\u30a1\u30a4\u30eb\u3092\u524a\u9664\u3057\u3066\u3044\u307e\u3059", "A remover os ficheiros de instala\u00e7\u00e3o", "\u0907\u0902\u0938\u094d\u091f\u0949\u0932\u0947\u0936\u0928 \u092b\u093c\u093e\u0907\u0932\u0947\u0902 \u0939\u091f\u093e\u0908 \u091c\u093e \u0930\u0939\u0940 \u0939\u0948\u0902");
            A("h_DeleteShortcuts", "Retrait des raccourcis Windows", "Removing Windows shortcuts", "\u6b63\u5728\u79fb\u9664 Windows \u5feb\u6377\u65b9\u5f0f", "Quitando los accesos directos de Windows", "\u0625\u0632\u0627\u0644\u0629 \u0627\u062e\u062a\u0635\u0627\u0631\u0627\u062a \u0648\u064a\u0646\u062f\u0648\u0632", "\u0423\u0434\u0430\u043b\u0435\u043d\u0438\u0435 \u044f\u0440\u043b\u044b\u043a\u043e\u0432 Windows", "Windows-Verkn\u00fcpfungen werden entfernt", "Windows \u306e\u30b7\u30e7\u30fc\u30c8\u30ab\u30c3\u30c8\u3092\u524a\u9664\u3057\u3066\u3044\u307e\u3059", "A remover os atalhos do Windows", "Windows \u0936\u0949\u0930\u094d\u091f\u0915\u091f \u0939\u091f\u093e\u090f \u091c\u093e \u0930\u0939\u0947 \u0939\u0948\u0902");
            A("h_CleanRegistry", "Nettoyage des entr\u00e9es du Registre", "Cleaning Registry entries", "\u6b63\u5728\u6e05\u7406\u6ce8\u518c\u8868\u9879", "Limpiando las entradas del Registro", "\u062a\u0646\u0638\u064a\u0641 \u0645\u062f\u062e\u0644\u0627\u062a \u0627\u0644\u0633\u062c\u0644", "\u041e\u0447\u0438\u0441\u0442\u043a\u0430 \u0437\u0430\u043f\u0438\u0441\u0435\u0439 \u0440\u0435\u0435\u0441\u0442\u0440\u0430", "Registrierungseintr\u00e4ge werden bereinigt", "\u30ec\u30b8\u30b9\u30c8\u30ea\u306e\u30a8\u30f3\u30c8\u30ea\u3092\u30af\u30ea\u30fc\u30f3\u30a2\u30c3\u30d7\u3057\u3066\u3044\u307e\u3059", "A limpar as entradas do Registo", "\u0930\u091c\u093f\u0938\u094d\u091f\u094d\u0930\u0940 \u092a\u094d\u0930\u0935\u093f\u0937\u094d\u091f\u093f\u092f\u093e\u0901 \u0938\u093e\u092b\u093c \u0915\u0940 \u091c\u093e \u0930\u0939\u0940 \u0939\u0948\u0902");
            A("h_default", "Traitement en cours...", "Processing...", "\u6b63\u5728\u5904\u7406...", "Procesando...", "\u062c\u0627\u0631\u064d \u0627\u0644\u0645\u0639\u0627\u0644\u062c\u0629...", "\u041e\u0431\u0440\u0430\u0431\u043e\u0442\u043a\u0430...", "Verarbeitung l\u00e4uft...", "\u51e6\u7406\u4e2d...", "A processar...", "\u092a\u094d\u0930\u094b\u0938\u0947\u0938 \u0939\u094b \u0930\u0939\u093e \u0939\u0948...");
            A("detail_items", "{0} / {1} \u00e9l\u00e9ments trait\u00e9s ({2} %)", "{0} / {1} items processed ({2}%)", "\u5df2\u5904\u7406 {0} / {1} \u9879\uff08{2}%\uff09", "{0} / {1} elementos procesados ({2} %)", "\u062a\u0645\u062a \u0645\u0639\u0627\u0644\u062c\u0629 {0} / {1} \u0639\u0646\u0635\u0631\u064b\u0627 ({2}%)", "\u041e\u0431\u0440\u0430\u0431\u043e\u0442\u0430\u043d\u043e \u044d\u043b\u0435\u043c\u0435\u043d\u0442\u043e\u0432: {0} / {1} ({2} %)", "{0} / {1} Elemente verarbeitet ({2} %)", "{0} / {1} \u9805\u76ee\u3092\u51e6\u7406\u6e08\u307f ({2}%)", "{0} / {1} elementos processados ({2} %)", "{0} / {1} \u0906\u0907\u091f\u092e \u092a\u094d\u0930\u094b\u0938\u0947\u0938 \u0939\u0941\u090f ({2}%)");
            A("m_label", "UNE INSTALLATION DE {0} EST D\u00c9J\u00c0 PR\u00c9SENTE", "AN INSTALLATION OF {0} ALREADY EXISTS", "\u5df2\u68c0\u6d4b\u5230 {0} \u7684\u73b0\u6709\u5b89\u88c5", "YA EXISTE UNA INSTALACI\u00d3N DE {0}", "\u064a\u0648\u062c\u062f \u062a\u062b\u0628\u064a\u062a \u0644\u0640 {0} \u0628\u0627\u0644\u0641\u0639\u0644", "\u0423\u0421\u0422\u0410\u041d\u041e\u0412\u041a\u0410 {0} \u0423\u0416\u0415 \u0421\u0423\u0429\u0415\u0421\u0422\u0412\u0423\u0415\u0422", "{0} IST BEREITS INSTALLIERT", "{0} \u306f\u65e2\u306b\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb\u3055\u308c\u3066\u3044\u307e\u3059", "J\u00c1 EXISTE UMA INSTALA\u00c7\u00c3O DE {0}", "{0} \u0915\u0940 \u0938\u094d\u0925\u093e\u092a\u0928\u093e \u092a\u0939\u0932\u0947 \u0938\u0947 \u092e\u094c\u091c\u0942\u0926 \u0939\u0948");
            A("c_repair_t", "R\u00e9parer {0}", "Repair {0}", "\u4fee\u590d {0}", "Reparar {0}", "\u0625\u0635\u0644\u0627\u062d {0}", "\u0412\u043e\u0441\u0441\u0442\u0430\u043d\u043e\u0432\u0438\u0442\u044c {0}", "{0} reparieren", "{0} \u3092\u4fee\u5fa9", "Reparar {0}", "{0} \u0915\u0940 \u092e\u0930\u092e\u094d\u092e\u0924 \u0915\u0930\u0947\u0902");
            A("c_repair_d", "R\u00e9installe proprement tous les fichiers du jeu, r\u00e9pare les raccourcis et conserve int\u00e9gralement vos sauvegardes.", "Cleanly reinstalls all game files, repairs shortcuts and fully keeps your saves.", "\u91cd\u65b0\u5b89\u88c5\u6240\u6709\u6e38\u620f\u6587\u4ef6\u3001\u4fee\u590d\u5feb\u6377\u65b9\u5f0f\uff0c\u5e76\u5b8c\u6574\u4fdd\u7559\u60a8\u7684\u5b58\u6863\u3002", "Reinstala limpiamente todos los archivos del juego, repara los accesos directos y conserva \u00edntegramente sus partidas.", "\u064a\u0639\u064a\u062f \u062a\u062b\u0628\u064a\u062a \u062c\u0645\u064a\u0639 \u0645\u0644\u0641\u0627\u062a \u0627\u0644\u0644\u0639\u0628\u0629 \u0628\u0634\u0643\u0644 \u0646\u0638\u064a\u0641 \u0648\u064a\u0635\u0644\u062d \u0627\u0644\u0627\u062e\u062a\u0635\u0627\u0631\u0627\u062a \u0648\u064a\u062d\u062a\u0641\u0638 \u0628\u0645\u0644\u0641\u0627\u062a \u0627\u0644\u062d\u0641\u0638 \u0628\u0627\u0644\u0643\u0627\u0645\u0644.", "\u0417\u0430\u043d\u043e\u0432\u043e \u0443\u0441\u0442\u0430\u043d\u0430\u0432\u043b\u0438\u0432\u0430\u0435\u0442 \u0432\u0441\u0435 \u0444\u0430\u0439\u043b\u044b \u0438\u0433\u0440\u044b, \u0432\u043e\u0441\u0441\u0442\u0430\u043d\u0430\u0432\u043b\u0438\u0432\u0430\u0435\u0442 \u044f\u0440\u043b\u044b\u043a\u0438 \u0438 \u043f\u043e\u043b\u043d\u043e\u0441\u0442\u044c\u044e \u0441\u043e\u0445\u0440\u0430\u043d\u044f\u0435\u0442 \u0432\u0430\u0448\u0438 \u0441\u043e\u0445\u0440\u0430\u043d\u0435\u043d\u0438\u044f.", "Installiert alle Spieldateien sauber neu, repariert Verkn\u00fcpfungen und beh\u00e4lt Ihre Spielst\u00e4nde vollst\u00e4ndig.", "\u3059\u3079\u3066\u306e\u30b2\u30fc\u30e0\u30d5\u30a1\u30a4\u30eb\u3092\u30af\u30ea\u30fc\u30f3\u306b\u518d\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb\u3057\u3001\u30b7\u30e7\u30fc\u30c8\u30ab\u30c3\u30c8\u3092\u4fee\u5fa9\u3057\u3001\u30bb\u30fc\u30d6\u30c7\u30fc\u30bf\u306f\u305d\u306e\u307e\u307e\u4fdd\u6301\u3057\u307e\u3059\u3002", "Reinstala todos os ficheiros do jogo, repara os atalhos e mant\u00e9m integralmente os seus jogos guardados.", "\u0917\u0947\u092e \u0915\u0940 \u0938\u092d\u0940 \u092b\u093c\u093e\u0907\u0932\u0947\u0902 \u0938\u093e\u092b\u093c \u0924\u0930\u0940\u0915\u0947 \u0938\u0947 \u0926\u094b\u092c\u093e\u0930\u093e \u0907\u0902\u0938\u094d\u091f\u0949\u0932 \u0915\u0930\u0924\u093e \u0939\u0948, \u0936\u0949\u0930\u094d\u091f\u0915\u091f \u0920\u0940\u0915 \u0915\u0930\u0924\u093e \u0939\u0948 \u0914\u0930 \u0906\u092a\u0915\u0940 \u0938\u0947\u0935 \u092b\u093c\u093e\u0907\u0932\u0947\u0902 \u092a\u0942\u0930\u0940 \u0924\u0930\u0939 \u0938\u0941\u0930\u0915\u094d\u0937\u093f\u0924 \u0930\u0916\u0924\u093e \u0939\u0948\u0964");
            A("c_repair_b", "Recommand\u00e9 en cas de fichier manquant ou corrompu", "Recommended if a file is missing or corrupted", "\u6587\u4ef6\u7f3a\u5931\u6216\u635f\u574f\u65f6\u63a8\u8350\u4f7f\u7528", "Recomendado si falta un archivo o est\u00e1 da\u00f1ado", "\u0645\u0648\u0635\u0649 \u0628\u0647 \u0639\u0646\u062f \u0641\u0642\u062f\u0627\u0646 \u0645\u0644\u0641 \u0623\u0648 \u062a\u0644\u0641\u0647", "\u0420\u0435\u043a\u043e\u043c\u0435\u043d\u0434\u0443\u0435\u0442\u0441\u044f \u043f\u0440\u0438 \u043e\u0442\u0441\u0443\u0442\u0441\u0442\u0432\u0438\u0438 \u0438\u043b\u0438 \u043f\u043e\u0432\u0440\u0435\u0436\u0434\u0435\u043d\u0438\u0438 \u0444\u0430\u0439\u043b\u0430", "Empfohlen bei fehlenden oder besch\u00e4digten Dateien", "\u30d5\u30a1\u30a4\u30eb\u304c\u6b20\u843d\u307e\u305f\u306f\u7834\u640d\u3057\u3066\u3044\u308b\u5834\u5408\u306b\u63a8\u5968", "Recomendado se um ficheiro estiver em falta ou corrompido", "\u092b\u093c\u093e\u0907\u0932 \u0917\u0941\u092e \u092f\u093e \u0916\u0930\u093e\u092c \u0939\u094b\u0928\u0947 \u092a\u0930 \u0905\u0928\u0941\u0936\u0902\u0938\u093f\u0924");
            A("c_un_d", "Retire {0} de votre ordinateur avec la possibilit\u00e9 de conserver ou d'effacer vos sauvegardes.", "Removes {0} from your computer, letting you keep or erase your saves.", "\u4ece\u60a8\u7684\u7535\u8111\u4e2d\u79fb\u9664 {0}\uff0c\u5e76\u53ef\u9009\u62e9\u4fdd\u7559\u6216\u5220\u9664\u5b58\u6863\u3002", "Elimina {0} de su equipo con la posibilidad de conservar o borrar sus partidas.", "\u064a\u0632\u064a\u0644 {0} \u0645\u0646 \u062c\u0647\u0627\u0632\u0643 \u0645\u0639 \u0625\u0645\u0643\u0627\u0646\u064a\u0629 \u0627\u0644\u0627\u062d\u062a\u0641\u0627\u0638 \u0628\u0645\u0644\u0641\u0627\u062a \u0627\u0644\u062d\u0641\u0638 \u0623\u0648 \u062d\u0630\u0641\u0647\u0627.", "\u0423\u0434\u0430\u043b\u044f\u0435\u0442 {0} \u0441 \u043a\u043e\u043c\u043f\u044c\u044e\u0442\u0435\u0440\u0430; \u0441\u043e\u0445\u0440\u0430\u043d\u0435\u043d\u0438\u044f \u043c\u043e\u0436\u043d\u043e \u043e\u0441\u0442\u0430\u0432\u0438\u0442\u044c \u0438\u043b\u0438 \u0441\u0442\u0435\u0440\u0435\u0442\u044c.", "Entfernt {0} von Ihrem Computer; Spielst\u00e4nde k\u00f6nnen behalten oder gel\u00f6scht werden.", "{0} \u3092\u30b3\u30f3\u30d4\u30e5\u30fc\u30bf\u30fc\u304b\u3089\u524a\u9664\u3057\u307e\u3059\u3002\u30bb\u30fc\u30d6\u30c7\u30fc\u30bf\u306f\u4fdd\u6301\u307e\u305f\u306f\u524a\u9664\u3092\u9078\u3079\u307e\u3059\u3002", "Remove {0} do computador, com a possibilidade de manter ou apagar os jogos guardados.", "{0} \u0915\u094b \u0906\u092a\u0915\u0947 \u0915\u0902\u092a\u094d\u092f\u0942\u091f\u0930 \u0938\u0947 \u0939\u091f\u093e\u0924\u093e \u0939\u0948; \u0938\u0947\u0935 \u092b\u093c\u093e\u0907\u0932\u0947\u0902 \u0930\u0916\u0928\u0947 \u092f\u093e \u092e\u093f\u091f\u093e\u0928\u0947 \u0915\u093e \u0935\u093f\u0915\u0932\u094d\u092a \u092e\u093f\u0932\u0924\u093e \u0939\u0948\u0964");
            A("c_un_b", "Ouvre les options de gestion des sauvegardes", "Opens the saves management options", "\u6253\u5f00\u5b58\u6863\u7ba1\u7406\u9009\u9879", "Abre las opciones de gesti\u00f3n de partidas", "\u064a\u0641\u062a\u062d \u062e\u064a\u0627\u0631\u0627\u062a \u0625\u062f\u0627\u0631\u0629 \u0645\u0644\u0641\u0627\u062a \u0627\u0644\u062d\u0641\u0638", "\u041e\u0442\u043a\u0440\u044b\u0432\u0430\u0435\u0442 \u043f\u0430\u0440\u0430\u043c\u0435\u0442\u0440\u044b \u0443\u043f\u0440\u0430\u0432\u043b\u0435\u043d\u0438\u044f \u0441\u043e\u0445\u0440\u0430\u043d\u0435\u043d\u0438\u044f\u043c\u0438", "\u00d6ffnet die Optionen zur Spielstandverwaltung", "\u30bb\u30fc\u30d6\u30c7\u30fc\u30bf\u306e\u7ba1\u7406\u30aa\u30d7\u30b7\u30e7\u30f3\u3092\u958b\u304d\u307e\u3059", "Abre as op\u00e7\u00f5es de gest\u00e3o dos jogos guardados", "\u0938\u0947\u0935 \u092b\u093c\u093e\u0907\u0932\u094b\u0902 \u0915\u0947 \u092a\u094d\u0930\u092c\u0902\u0927\u0928 \u0915\u0947 \u0935\u093f\u0915\u0932\u094d\u092a \u0916\u094b\u0932\u0924\u093e \u0939\u0948");
            A("u_section", "GESTION DES SAUVEGARDES LORS DE LA D\u00c9SINSTALLATION", "SAVES HANDLING DURING UNINSTALL", "\u5378\u8f7d\u65f6\u7684\u5b58\u6863\u5904\u7406", "GESTI\u00d3N DE PARTIDAS DURANTE LA DESINSTALACI\u00d3N", "\u0627\u0644\u062a\u0639\u0627\u0645\u0644 \u0645\u0639 \u0645\u0644\u0641\u0627\u062a \u0627\u0644\u062d\u0641\u0638 \u0623\u062b\u0646\u0627\u0621 \u0625\u0644\u063a\u0627\u0621 \u0627\u0644\u062a\u062b\u0628\u064a\u062a", "\u0420\u0410\u0411\u041e\u0422\u0410 \u0421 \u0421\u041e\u0425\u0420\u0410\u041d\u0415\u041d\u0418\u042f\u041c\u0418 \u041f\u0420\u0418 \u0423\u0414\u0410\u041b\u0415\u041d\u0418\u0418", "UMGANG MIT SPIELST\u00c4NDEN BEI DER DEINSTALLATION", "\u30a2\u30f3\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb\u6642\u306e\u30bb\u30fc\u30d6\u30c7\u30fc\u30bf\u306e\u6271\u3044", "GEST\u00c3O DOS JOGOS GUARDADOS NA DESINSTALA\u00c7\u00c3O", "\u0905\u0928\u0907\u0902\u0938\u094d\u091f\u0949\u0932 \u0915\u0947 \u0926\u094c\u0930\u093e\u0928 \u0938\u0947\u0935 \u092b\u093c\u093e\u0907\u0932\u094b\u0902 \u0915\u093e \u092a\u094d\u0930\u092c\u0902\u0927\u0928");
            A("c_keep_t", "D\u00e9sinstaller en conservant les sauvegardes", "Uninstall and keep saves", "\u5378\u8f7d\u5e76\u4fdd\u7559\u5b58\u6863", "Desinstalar conservando las partidas", "\u0625\u0644\u063a\u0627\u0621 \u0627\u0644\u062a\u062b\u0628\u064a\u062a \u0645\u0639 \u0627\u0644\u0627\u062d\u062a\u0641\u0627\u0638 \u0628\u0645\u0644\u0641\u0627\u062a \u0627\u0644\u062d\u0641\u0638", "\u0423\u0434\u0430\u043b\u0438\u0442\u044c, \u0441\u043e\u0445\u0440\u0430\u043d\u0438\u0432 \u0441\u043e\u0445\u0440\u0430\u043d\u0435\u043d\u0438\u044f", "Deinstallieren und Spielst\u00e4nde behalten", "\u30bb\u30fc\u30d6\u30c7\u30fc\u30bf\u3092\u6b8b\u3057\u3066\u30a2\u30f3\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb", "Desinstalar mantendo os jogos guardados", "\u0938\u0947\u0935 \u092b\u093c\u093e\u0907\u0932\u0947\u0902 \u0930\u0916\u0915\u0930 \u0905\u0928\u0907\u0902\u0938\u094d\u091f\u0949\u0932 \u0915\u0930\u0947\u0902");
            A("c_keep_d", "Conserve vos parties pour une future r\u00e9installation.", "Keeps your progress for a future reinstall.", "\u4fdd\u7559\u60a8\u7684\u6e38\u620f\u8fdb\u5ea6\uff0c\u4ee5\u4fbf\u5c06\u6765\u91cd\u65b0\u5b89\u88c5\u3002", "Conserva su progreso para una futura reinstalaci\u00f3n.", "\u064a\u062d\u062a\u0641\u0638 \u0628\u062a\u0642\u062f\u0645\u0643 \u0644\u0625\u0639\u0627\u062f\u0629 \u062a\u062b\u0628\u064a\u062a \u0645\u0633\u062a\u0642\u0628\u0644\u064a\u0629.", "\u0421\u043e\u0445\u0440\u0430\u043d\u044f\u0435\u0442 \u0432\u0430\u0448 \u043f\u0440\u043e\u0433\u0440\u0435\u0441\u0441 \u0434\u043b\u044f \u0431\u0443\u0434\u0443\u0449\u0435\u0439 \u043f\u0435\u0440\u0435\u0443\u0441\u0442\u0430\u043d\u043e\u0432\u043a\u0438.", "Beh\u00e4lt Ihren Fortschritt f\u00fcr eine sp\u00e4tere Neuinstallation.", "\u5c06\u6765\u306e\u518d\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb\u306b\u5099\u3048\u3066\u9032\u884c\u72b6\u6cc1\u3092\u4fdd\u6301\u3057\u307e\u3059\u3002", "Mant\u00e9m o seu progresso para uma futura reinstala\u00e7\u00e3o.", "\u092d\u0935\u093f\u0937\u094d\u092f \u092e\u0947\u0902 \u0926\u094b\u092c\u093e\u0930\u093e \u0907\u0902\u0938\u094d\u091f\u0949\u0932 \u0915\u0947 \u0932\u093f\u090f \u0906\u092a\u0915\u0940 \u092a\u094d\u0930\u0917\u0924\u093f \u0938\u0941\u0930\u0915\u094d\u0937\u093f\u0924 \u0930\u0916\u0924\u093e \u0939\u0948\u0964");
            A("c_keep_b_n", "{0} fichier(s) de sauvegarde d\u00e9tect\u00e9(s) \u2022 Restauration auto \u00e0 la r\u00e9installation", "{0} save file(s) found \u2022 Auto-restore on reinstall", "\u68c0\u6d4b\u5230 {0} \u4e2a\u5b58\u6863\u6587\u4ef6 \u2022 \u91cd\u65b0\u5b89\u88c5\u65f6\u81ea\u52a8\u6062\u590d", "{0} archivo(s) de partida detectado(s) \u2022 Restauraci\u00f3n autom\u00e1tica al reinstalar", "\u062a\u0645 \u0627\u0644\u0639\u062b\u0648\u0631 \u0639\u0644\u0649 {0} \u0645\u0644\u0641 \u062d\u0641\u0638 \u2022 \u0627\u0633\u062a\u0639\u0627\u062f\u0629 \u062a\u0644\u0642\u0627\u0626\u064a\u0629 \u0639\u0646\u062f \u0625\u0639\u0627\u062f\u0629 \u0627\u0644\u062a\u062b\u0628\u064a\u062a", "\u041d\u0430\u0439\u0434\u0435\u043d\u043e \u0444\u0430\u0439\u043b\u043e\u0432 \u0441\u043e\u0445\u0440\u0430\u043d\u0435\u043d\u0438\u0439: {0} \u2022 \u0410\u0432\u0442\u043e\u0432\u043e\u0441\u0441\u0442\u0430\u043d\u043e\u0432\u043b\u0435\u043d\u0438\u0435 \u043f\u0440\u0438 \u043f\u0435\u0440\u0435\u0443\u0441\u0442\u0430\u043d\u043e\u0432\u043a\u0435", "{0} Spielstand-Datei(en) gefunden \u2022 Automatische Wiederherstellung bei Neuinstallation", "\u30bb\u30fc\u30d6\u30d5\u30a1\u30a4\u30eb\u3092 {0} \u4ef6\u691c\u51fa \u2022 \u518d\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb\u6642\u306b\u81ea\u52d5\u5fa9\u5143", "{0} ficheiro(s) de jogo guardado detetado(s) \u2022 Restauro autom\u00e1tico ao reinstalar", "{0} \u0938\u0947\u0935 \u092b\u093c\u093e\u0907\u0932(\u0947\u0902) \u092e\u093f\u0932\u0940\u0902 \u2022 \u0926\u094b\u092c\u093e\u0930\u093e \u0907\u0902\u0938\u094d\u091f\u0949\u0932 \u092a\u0930 \u0905\u092a\u0928\u0947-\u0906\u092a \u092c\u0939\u093e\u0932");
            A("c_keep_b_0", "Aucune sauvegarde active d\u00e9tect\u00e9e \u2022 Pr\u00eat pour une future r\u00e9installation", "No active saves found \u2022 Ready for a future reinstall", "\u672a\u68c0\u6d4b\u5230\u6709\u6548\u5b58\u6863 \u2022 \u53ef\u968f\u65f6\u91cd\u65b0\u5b89\u88c5", "No se detectaron partidas activas \u2022 Listo para una futura reinstalaci\u00f3n", "\u0644\u0645 \u064a\u062a\u0645 \u0627\u0644\u0639\u062b\u0648\u0631 \u0639\u0644\u0649 \u0645\u0644\u0641\u0627\u062a \u062d\u0641\u0638 \u0646\u0634\u0637\u0629 \u2022 \u062c\u0627\u0647\u0632 \u0644\u0625\u0639\u0627\u062f\u0629 \u062a\u062b\u0628\u064a\u062a \u0645\u0633\u062a\u0642\u0628\u0644\u064a\u0629", "\u0410\u043a\u0442\u0438\u0432\u043d\u044b\u0445 \u0441\u043e\u0445\u0440\u0430\u043d\u0435\u043d\u0438\u0439 \u043d\u0435 \u043d\u0430\u0439\u0434\u0435\u043d\u043e \u2022 \u0413\u043e\u0442\u043e\u0432\u043e \u043a \u0431\u0443\u0434\u0443\u0449\u0435\u0439 \u043f\u0435\u0440\u0435\u0443\u0441\u0442\u0430\u043d\u043e\u0432\u043a\u0435", "Keine aktiven Spielst\u00e4nde gefunden \u2022 Bereit f\u00fcr eine sp\u00e4tere Neuinstallation", "\u6709\u52b9\u306a\u30bb\u30fc\u30d6\u30c7\u30fc\u30bf\u306f\u3042\u308a\u307e\u305b\u3093 \u2022 \u5c06\u6765\u306e\u518d\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb\u306b\u5bfe\u5fdc", "Nenhum jogo guardado ativo detetado \u2022 Pronto para uma futura reinstala\u00e7\u00e3o", "\u0915\u094b\u0908 \u0938\u0915\u094d\u0930\u093f\u092f \u0938\u0947\u0935 \u092b\u093c\u093e\u0907\u0932 \u0928\u0939\u0940\u0902 \u092e\u093f\u0932\u0940 \u2022 \u092d\u0935\u093f\u0937\u094d\u092f \u0915\u0947 \u0930\u0940-\u0907\u0902\u0938\u094d\u091f\u0949\u0932 \u0915\u0947 \u0932\u093f\u090f \u0924\u0948\u092f\u093e\u0930");
            A("c_all_t", "D\u00e9sinstaller compl\u00e8tement", "Uninstall completely", "\u5b8c\u5168\u5378\u8f7d", "Desinstalar por completo", "\u0625\u0644\u063a\u0627\u0621 \u0627\u0644\u062a\u062b\u0628\u064a\u062a \u0628\u0627\u0644\u0643\u0627\u0645\u0644", "\u0423\u0434\u0430\u043b\u0438\u0442\u044c \u043f\u043e\u043b\u043d\u043e\u0441\u0442\u044c\u044e", "Vollst\u00e4ndig deinstallieren", "\u5b8c\u5168\u306b\u30a2\u30f3\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb", "Desinstalar completamente", "\u092a\u0942\u0930\u0940 \u0924\u0930\u0939 \u0905\u0928\u0907\u0902\u0938\u094d\u091f\u0949\u0932 \u0915\u0930\u0947\u0902");
            A("c_all_d", "Supprime l'application, les raccourcis, les entr\u00e9es Windows ainsi que toutes les sauvegardes associ\u00e9es.", "Removes the application, shortcuts, Windows entries and all associated saves.", "\u5220\u9664\u5e94\u7528\u7a0b\u5e8f\u3001\u5feb\u6377\u65b9\u5f0f\u3001Windows \u6761\u76ee\u4ee5\u53ca\u6240\u6709\u76f8\u5173\u5b58\u6863\u3002", "Elimina la aplicaci\u00f3n, los accesos directos, las entradas de Windows y todas las partidas asociadas.", "\u064a\u062d\u0630\u0641 \u0627\u0644\u062a\u0637\u0628\u064a\u0642 \u0648\u0627\u0644\u0627\u062e\u062a\u0635\u0627\u0631\u0627\u062a \u0648\u0645\u062f\u062e\u0644\u0627\u062a \u0648\u064a\u0646\u062f\u0648\u0632 \u0648\u062c\u0645\u064a\u0639 \u0645\u0644\u0641\u0627\u062a \u0627\u0644\u062d\u0641\u0638 \u0627\u0644\u0645\u0631\u062a\u0628\u0637\u0629.", "\u0423\u0434\u0430\u043b\u044f\u0435\u0442 \u043f\u0440\u0438\u043b\u043e\u0436\u0435\u043d\u0438\u0435, \u044f\u0440\u043b\u044b\u043a\u0438, \u0437\u0430\u043f\u0438\u0441\u0438 Windows \u0438 \u0432\u0441\u0435 \u0441\u0432\u044f\u0437\u0430\u043d\u043d\u044b\u0435 \u0441\u043e\u0445\u0440\u0430\u043d\u0435\u043d\u0438\u044f.", "Entfernt die Anwendung, Verkn\u00fcpfungen, Windows-Eintr\u00e4ge und alle zugeh\u00f6rigen Spielst\u00e4nde.", "\u30a2\u30d7\u30ea\u30b1\u30fc\u30b7\u30e7\u30f3\u3001\u30b7\u30e7\u30fc\u30c8\u30ab\u30c3\u30c8\u3001Windows \u306e\u30a8\u30f3\u30c8\u30ea\u3001\u95a2\u9023\u3059\u308b\u30bb\u30fc\u30d6\u30c7\u30fc\u30bf\u3092\u3059\u3079\u3066\u524a\u9664\u3057\u307e\u3059\u3002", "Remove a aplica\u00e7\u00e3o, os atalhos, as entradas do Windows e todos os jogos guardados associados.", "\u0910\u092a, \u0936\u0949\u0930\u094d\u091f\u0915\u091f, Windows \u092a\u094d\u0930\u0935\u093f\u0937\u094d\u091f\u093f\u092f\u093e\u0901 \u0914\u0930 \u0938\u092d\u0940 \u0938\u0902\u092c\u0902\u0927\u093f\u0924 \u0938\u0947\u0935 \u092b\u093c\u093e\u0907\u0932\u0947\u0902 \u0939\u091f\u093e \u0926\u0947\u0924\u093e \u0939\u0948\u0964");
            A("c_all_b", "Action irr\u00e9versible \u2022 Toutes les donn\u00e9es seront effac\u00e9es", "Irreversible \u2022 All data will be erased", "\u6b64\u64cd\u4f5c\u4e0d\u53ef\u64a4\u9500 \u2022 \u6240\u6709\u6570\u636e\u5c06\u88ab\u6e05\u9664", "Acci\u00f3n irreversible \u2022 Se borrar\u00e1n todos los datos", "\u0625\u062c\u0631\u0627\u0621 \u0644\u0627 \u0631\u062c\u0639\u0629 \u0641\u064a\u0647 \u2022 \u0633\u064a\u062a\u0645 \u0645\u0633\u062d \u062c\u0645\u064a\u0639 \u0627\u0644\u0628\u064a\u0627\u0646\u0627\u062a", "\u041d\u0435\u043e\u0431\u0440\u0430\u0442\u0438\u043c\u043e \u2022 \u0412\u0441\u0435 \u0434\u0430\u043d\u043d\u044b\u0435 \u0431\u0443\u0434\u0443\u0442 \u0441\u0442\u0451\u0440\u0442\u044b", "Nicht umkehrbar \u2022 Alle Daten werden gel\u00f6scht", "\u5143\u306b\u623b\u305b\u307e\u305b\u3093 \u2022 \u3059\u3079\u3066\u306e\u30c7\u30fc\u30bf\u304c\u6d88\u53bb\u3055\u308c\u307e\u3059", "A\u00e7\u00e3o irrevers\u00edvel \u2022 Todos os dados ser\u00e3o apagados", "\u092f\u0939 \u0935\u093e\u092a\u0938 \u0928\u0939\u0940\u0902 \u0939\u094b \u0938\u0915\u0924\u093e \u2022 \u0938\u093e\u0930\u093e \u0921\u0947\u091f\u093e \u092e\u093f\u091f \u091c\u093e\u090f\u0917\u093e");
            A("l_dir", "DOSSIER D'INSTALLATION", "INSTALLATION FOLDER", "\u5b89\u88c5\u6587\u4ef6\u5939", "CARPETA DE INSTALACI\u00d3N", "\u0645\u062c\u0644\u062f \u0627\u0644\u062a\u062b\u0628\u064a\u062a", "\u041f\u0410\u041f\u041a\u0410 \u0423\u0421\u0422\u0410\u041d\u041e\u0412\u041a\u0418", "INSTALLATIONSORDNER", "\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb\u5148\u30d5\u30a9\u30eb\u30c0\u30fc", "PASTA DE INSTALA\u00c7\u00c3O", "\u0907\u0902\u0938\u094d\u091f\u0949\u0932\u0947\u0936\u0928 \u092b\u093c\u094b\u0932\u094d\u0921\u0930");
            A("l_saves", "DOSSIER DES SAUVEGARDES", "SAVES FOLDER", "\u5b58\u6863\u6587\u4ef6\u5939", "CARPETA DE PARTIDAS GUARDADAS", "\u0645\u062c\u0644\u062f \u0645\u0644\u0641\u0627\u062a \u0627\u0644\u062d\u0641\u0638", "\u041f\u0410\u041f\u041a\u0410 \u0421\u041e\u0425\u0420\u0410\u041d\u0415\u041d\u0418\u0419", "SPIELSTAND-ORDNER", "\u30bb\u30fc\u30d6\u30c7\u30fc\u30bf\u306e\u4fdd\u5b58\u5148", "PASTA DOS JOGOS GUARDADOS", "\u0938\u0947\u0935 \u092b\u093c\u093e\u0907\u0932\u094b\u0902 \u0915\u093e \u092b\u093c\u094b\u0932\u094d\u0921\u0930");
            A("l_scope", "INSTALLER POUR", "INSTALL FOR", "\u5b89\u88c5\u8303\u56f4", "INSTALAR PARA", "\u0627\u0644\u062a\u062b\u0628\u064a\u062a \u0644\u0640", "\u0423\u0421\u0422\u0410\u041d\u041e\u0412\u0418\u0422\u042c \u0414\u041b\u042f", "INSTALLIEREN F\u00dcR", "\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb\u5bfe\u8c61", "INSTALAR PARA", "\u0907\u0928\u0915\u0947 \u0932\u093f\u090f \u0907\u0902\u0938\u094d\u091f\u0949\u0932 \u0915\u0930\u0947\u0902");
            A("b_browse", "Parcourir...", "Browse...", "\u6d4f\u89c8...", "Examinar...", "\u0627\u0633\u062a\u0639\u0631\u0627\u0636...", "\u041e\u0431\u0437\u043e\u0440...", "Durchsuchen...", "\u53c2\u7167...", "Procurar...", "\u092c\u094d\u0930\u093e\u0909\u091c\u093c \u0915\u0930\u0947\u0902...");
            A("b_default", "Par d\u00e9faut", "Default", "\u9ed8\u8ba4", "Predeterminado", "\u0627\u0644\u0627\u0641\u062a\u0631\u0627\u0636\u064a", "\u041f\u043e \u0443\u043c\u043e\u043b\u0447\u0430\u043d\u0438\u044e", "Standard", "\u65e2\u5b9a", "Predefinido", "\u0921\u093f\u092b\u093c\u0949\u0932\u094d\u091f");
            A("s_current", "Profil actuel uniquement", "Current profile only", "\u4ec5\u5f53\u524d\u7528\u6237", "Solo el perfil actual", "\u0627\u0644\u0645\u0644\u0641 \u0627\u0644\u0634\u062e\u0635\u064a \u0627\u0644\u062d\u0627\u0644\u064a \u0641\u0642\u0637", "\u0422\u043e\u043b\u044c\u043a\u043e \u0442\u0435\u043a\u0443\u0449\u0438\u0439 \u043f\u0440\u043e\u0444\u0438\u043b\u044c", "Nur aktuelles Profil", "\u73fe\u5728\u306e\u30d7\u30ed\u30d5\u30a1\u30a4\u30eb\u306e\u307f", "Apenas o perfil atual", "\u0915\u0947\u0935\u0932 \u0935\u0930\u094d\u0924\u092e\u093e\u0928 \u092a\u094d\u0930\u094b\u092b\u093c\u093e\u0907\u0932");
            A("s_all", "Tous les profils (droits administrateur)", "All profiles (administrator rights)", "\u6240\u6709\u7528\u6237\uff08\u9700\u8981\u7ba1\u7406\u5458\u6743\u9650\uff09", "Todos los perfiles (derechos de administrador)", "\u062c\u0645\u064a\u0639 \u0627\u0644\u0645\u0644\u0641\u0627\u062a \u0627\u0644\u0634\u062e\u0635\u064a\u0629 (\u0635\u0644\u0627\u062d\u064a\u0627\u062a \u0627\u0644\u0645\u0633\u0624\u0648\u0644)", "\u0412\u0441\u0435 \u043f\u0440\u043e\u0444\u0438\u043b\u0438 (\u043f\u0440\u0430\u0432\u0430 \u0430\u0434\u043c\u0438\u043d\u0438\u0441\u0442\u0440\u0430\u0442\u043e\u0440\u0430)", "Alle Profile (Administratorrechte)", "\u3059\u3079\u3066\u306e\u30d7\u30ed\u30d5\u30a1\u30a4\u30eb\uff08\u7ba1\u7406\u8005\u6a29\u9650\uff09", "Todos os perfis (direitos de administrador)", "\u0938\u092d\u0940 \u092a\u094d\u0930\u094b\u092b\u093c\u093e\u0907\u0932 (\u0935\u094d\u092f\u0935\u0938\u094d\u0925\u093e\u092a\u0915 \u0905\u0927\u093f\u0915\u093e\u0930)");
            A("s_some", "Certains profils (droits administrateur)", "Selected profiles (administrator rights)", "\u6307\u5b9a\u7528\u6237\uff08\u9700\u8981\u7ba1\u7406\u5458\u6743\u9650\uff09", "Perfiles seleccionados (derechos de administrador)", "\u0645\u0644\u0641\u0627\u062a \u0634\u062e\u0635\u064a\u0629 \u0645\u062d\u062f\u062f\u0629 (\u0635\u0644\u0627\u062d\u064a\u0627\u062a \u0627\u0644\u0645\u0633\u0624\u0648\u0644)", "\u0412\u044b\u0431\u0440\u0430\u043d\u043d\u044b\u0435 \u043f\u0440\u043e\u0444\u0438\u043b\u0438 (\u043f\u0440\u0430\u0432\u0430 \u0430\u0434\u043c\u0438\u043d\u0438\u0441\u0442\u0440\u0430\u0442\u043e\u0440\u0430)", "Ausgew\u00e4hlte Profile (Administratorrechte)", "\u9078\u629e\u3057\u305f\u30d7\u30ed\u30d5\u30a1\u30a4\u30eb\uff08\u7ba1\u7406\u8005\u6a29\u9650\uff09", "Perfis selecionados (direitos de administrador)", "\u091a\u0941\u0928\u0940 \u0939\u0941\u0908 \u092a\u094d\u0930\u094b\u092b\u093c\u093e\u0907\u0932 (\u0935\u094d\u092f\u0935\u0938\u094d\u0925\u093e\u092a\u0915 \u0905\u0927\u093f\u0915\u093e\u0930)");
            A("b_choose", "Choisir...", "Choose...", "\u9009\u62e9...", "Elegir...", "\u0627\u062e\u062a\u064a\u0627\u0631...", "\u0412\u044b\u0431\u0440\u0430\u0442\u044c...", "Ausw\u00e4hlen...", "\u9078\u629e...", "Escolher...", "\u091a\u0941\u0928\u0947\u0902...");
            A("n_profiles", "{0} profil(s) s\u00e9lectionn\u00e9(s)", "{0} profile(s) selected", "\u5df2\u9009\u62e9 {0} \u4e2a\u7528\u6237", "{0} perfil(es) seleccionado(s)", "\u062a\u0645 \u062a\u062d\u062f\u064a\u062f {0} \u0645\u0644\u0641 \u0634\u062e\u0635\u064a", "\u0412\u044b\u0431\u0440\u0430\u043d\u043e \u043f\u0440\u043e\u0444\u0438\u043b\u0435\u0439: {0}", "{0} Profil(e) ausgew\u00e4hlt", "{0} \u4ef6\u306e\u30d7\u30ed\u30d5\u30a1\u30a4\u30eb\u3092\u9078\u629e\u4e2d", "{0} perfil(is) selecionado(s)", "{0} \u092a\u094d\u0930\u094b\u092b\u093c\u093e\u0907\u0932 \u091a\u0941\u0928\u0940 \u0917\u0908");
            A("banner", "\u2714 Sauvegarde pr\u00e9c\u00e9dente d\u00e9tect\u00e9e ({0} fichier(s)) : restauration automatique activ\u00e9e.", "\u2714 Previous save detected ({0} file(s)): automatic restore enabled.", "\u2714 \u68c0\u6d4b\u5230\u4ee5\u524d\u7684\u5b58\u6863\uff08{0} \u4e2a\u6587\u4ef6\uff09\uff1a\u5df2\u542f\u7528\u81ea\u52a8\u6062\u590d\u3002", "\u2714 Partida anterior detectada ({0} archivo(s)): restauraci\u00f3n autom\u00e1tica activada.", "\u2714 \u062a\u0645 \u0627\u0644\u0639\u062b\u0648\u0631 \u0639\u0644\u0649 \u062d\u0641\u0638 \u0633\u0627\u0628\u0642 ({0} \u0645\u0644\u0641): \u0627\u0644\u0627\u0633\u062a\u0639\u0627\u062f\u0629 \u0627\u0644\u062a\u0644\u0642\u0627\u0626\u064a\u0629 \u0645\u0641\u0639\u0651\u0644\u0629.", "\u2714 \u041d\u0430\u0439\u0434\u0435\u043d\u043e \u043f\u0440\u0435\u0434\u044b\u0434\u0443\u0449\u0435\u0435 \u0441\u043e\u0445\u0440\u0430\u043d\u0435\u043d\u0438\u0435 (\u0444\u0430\u0439\u043b\u043e\u0432: {0}): \u0430\u0432\u0442\u043e\u0432\u043e\u0441\u0441\u0442\u0430\u043d\u043e\u0432\u043b\u0435\u043d\u0438\u0435 \u0432\u043a\u043b\u044e\u0447\u0435\u043d\u043e.", "\u2714 Fr\u00fchere Sicherung erkannt ({0} Datei(en)): automatische Wiederherstellung aktiv.", "\u2714 \u4ee5\u524d\u306e\u30bb\u30fc\u30d6\u30c7\u30fc\u30bf\u3092\u691c\u51fa\u3057\u307e\u3057\u305f\uff08{0} \u30d5\u30a1\u30a4\u30eb\uff09\uff1a\u81ea\u52d5\u5fa9\u5143\u304c\u6709\u52b9\u3067\u3059\u3002", "\u2714 Jogo guardado anterior detetado ({0} ficheiro(s)): restauro autom\u00e1tico ativado.", "\u2714 \u092a\u093f\u091b\u0932\u0940 \u0938\u0947\u0935 \u092e\u093f\u0932\u0940 ({0} \u092b\u093c\u093e\u0907\u0932): \u0911\u091f\u094b-\u0930\u093f\u0938\u094d\u091f\u094b\u0930 \u091a\u093e\u0932\u0942 \u0939\u0948\u0964");
            A("p_current_tag", "(profil actuel)", "(current profile)", "\uff08\u5f53\u524d\u7528\u6237\uff09", "(perfil actual)", "(\u0627\u0644\u0645\u0644\u0641 \u0627\u0644\u062d\u0627\u0644\u064a)", "(\u0442\u0435\u043a\u0443\u0449\u0438\u0439)", "(aktuelles Profil)", "\uff08\u73fe\u5728\uff09", "(perfil atual)", "(\u0935\u0930\u094d\u0924\u092e\u093e\u0928)");
            A("o_desktop", "Cr\u00e9er un raccourci sur le Bureau", "Create a desktop shortcut", "\u521b\u5efa\u684c\u9762\u5feb\u6377\u65b9\u5f0f", "Crear un acceso directo en el escritorio", "\u0625\u0646\u0634\u0627\u0621 \u0627\u062e\u062a\u0635\u0627\u0631 \u0639\u0644\u0649 \u0633\u0637\u062d \u0627\u0644\u0645\u0643\u062a\u0628", "\u0421\u043e\u0437\u0434\u0430\u0442\u044c \u044f\u0440\u043b\u044b\u043a \u043d\u0430 \u0440\u0430\u0431\u043e\u0447\u0435\u043c \u0441\u0442\u043e\u043b\u0435", "Verkn\u00fcpfung auf dem Desktop erstellen", "\u30c7\u30b9\u30af\u30c8\u30c3\u30d7\u306b\u30b7\u30e7\u30fc\u30c8\u30ab\u30c3\u30c8\u3092\u4f5c\u6210", "Criar um atalho no ambiente de trabalho", "\u0921\u0947\u0938\u094d\u0915\u091f\u0949\u092a \u0936\u0949\u0930\u094d\u091f\u0915\u091f \u092c\u0928\u093e\u090f\u0901");
            A("o_start", "Cr\u00e9er un raccourci dans le Menu D\u00e9marrer", "Create a Start Menu shortcut", "\u521b\u5efa\u5f00\u59cb\u83dc\u5355\u5feb\u6377\u65b9\u5f0f", "Crear un acceso directo en el men\u00fa Inicio", "\u0625\u0646\u0634\u0627\u0621 \u0627\u062e\u062a\u0635\u0627\u0631 \u0641\u064a \u0642\u0627\u0626\u0645\u0629 \u0627\u0628\u062f\u0623", "\u0421\u043e\u0437\u0434\u0430\u0442\u044c \u044f\u0440\u043b\u044b\u043a \u0432 \u043c\u0435\u043d\u044e \u00ab\u041f\u0443\u0441\u043a\u00bb", "Verkn\u00fcpfung im Startmen\u00fc erstellen", "\u30b9\u30bf\u30fc\u30c8\u30e1\u30cb\u30e5\u30fc\u306b\u30b7\u30e7\u30fc\u30c8\u30ab\u30c3\u30c8\u3092\u4f5c\u6210", "Criar um atalho no menu Iniciar", "\u0938\u094d\u091f\u093e\u0930\u094d\u091f \u092e\u0947\u0928\u0942 \u0936\u0949\u0930\u094d\u091f\u0915\u091f \u092c\u0928\u093e\u090f\u0901");
            A("o_taskbar", "\u00c9pingler \u00e0 la barre des t\u00e2ches", "Pin to the taskbar", "\u56fa\u5b9a\u5230\u4efb\u52a1\u680f", "Anclar a la barra de tareas", "\u062a\u062b\u0628\u064a\u062a \u0641\u064a \u0634\u0631\u064a\u0637 \u0627\u0644\u0645\u0647\u0627\u0645", "\u0417\u0430\u043a\u0440\u0435\u043f\u0438\u0442\u044c \u043d\u0430 \u043f\u0430\u043d\u0435\u043b\u0438 \u0437\u0430\u0434\u0430\u0447", "An die Taskleiste anheften", "\u30bf\u30b9\u30af\u30d0\u30fc\u306b\u30d4\u30f3\u7559\u3081", "Afixar na barra de tarefas", "\u091f\u093e\u0938\u094d\u0915\u092c\u093e\u0930 \u092a\u0930 \u092a\u093f\u0928 \u0915\u0930\u0947\u0902");
            A("o_startpin", "\u00c9pingler \u00e0 l'\u00e9cran de d\u00e9marrage", "Pin to the Start screen", "\u56fa\u5b9a\u5230\u201c\u5f00\u59cb\u201d\u5c4f\u5e55", "Anclar a la pantalla de inicio", "\u062a\u062b\u0628\u064a\u062a \u0641\u064a \u0634\u0627\u0634\u0629 \u0627\u0628\u062f\u0623", "\u0417\u0430\u043a\u0440\u0435\u043f\u0438\u0442\u044c \u043d\u0430 \u043d\u0430\u0447\u0430\u043b\u044c\u043d\u043e\u043c \u044d\u043a\u0440\u0430\u043d\u0435", "An Start anheften", "\u30b9\u30bf\u30fc\u30c8\u306b\u30d4\u30f3\u7559\u3081", "Afixar no ecr\u00e3 Iniciar", "\u0938\u094d\u091f\u093e\u0930\u094d\u091f \u0938\u094d\u0915\u094d\u0930\u0940\u0928 \u092a\u0930 \u092a\u093f\u0928 \u0915\u0930\u0947\u0902");
            A("o_open", "Ouvrir le dossier d'installation \u00e0 la fin", "Open the installation folder when finished", "\u5b89\u88c5\u5b8c\u6210\u540e\u6253\u5f00\u5b89\u88c5\u6587\u4ef6\u5939", "Abrir la carpeta de instalaci\u00f3n al terminar", "\u0641\u062a\u062d \u0645\u062c\u0644\u062f \u0627\u0644\u062a\u062b\u0628\u064a\u062a \u0639\u0646\u062f \u0627\u0644\u0627\u0646\u062a\u0647\u0627\u0621", "\u041e\u0442\u043a\u0440\u044b\u0442\u044c \u043f\u0430\u043f\u043a\u0443 \u0443\u0441\u0442\u0430\u043d\u043e\u0432\u043a\u0438 \u043f\u043e \u0437\u0430\u0432\u0435\u0440\u0448\u0435\u043d\u0438\u0438", "Installationsordner nach Abschluss \u00f6ffnen", "\u5b8c\u4e86\u5f8c\u306b\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb\u30d5\u30a9\u30eb\u30c0\u30fc\u3092\u958b\u304f", "Abrir a pasta de instala\u00e7\u00e3o no fim", "\u0938\u092e\u093e\u092a\u094d\u0924 \u0939\u094b\u0928\u0947 \u092a\u0930 \u0907\u0902\u0938\u094d\u091f\u0949\u0932\u0947\u0936\u0928 \u092b\u093c\u094b\u0932\u094d\u0921\u0930 \u0916\u094b\u0932\u0947\u0902");
            A("o_pin_note", "Selon votre version de Windows, l'\u00e9pinglage peut \u00eatre refus\u00e9 par le syst\u00e8me.", "Depending on your Windows version, pinning may be refused by the system.", "\u6839\u636e\u60a8\u7684 Windows \u7248\u672c\uff0c\u7cfb\u7edf\u53ef\u80fd\u4f1a\u62d2\u7edd\u56fa\u5b9a\u64cd\u4f5c\u3002", "Seg\u00fan su versi\u00f3n de Windows, el sistema puede rechazar el anclaje.", "\u062d\u0633\u0628 \u0625\u0635\u062f\u0627\u0631 \u0648\u064a\u0646\u062f\u0648\u0632 \u0644\u062f\u064a\u0643\u060c \u0642\u062f \u064a\u0631\u0641\u0636 \u0627\u0644\u0646\u0638\u0627\u0645 \u0627\u0644\u062a\u062b\u0628\u064a\u062a.", "\u0412 \u0437\u0430\u0432\u0438\u0441\u0438\u043c\u043e\u0441\u0442\u0438 \u043e\u0442 \u0432\u0435\u0440\u0441\u0438\u0438 Windows \u0441\u0438\u0441\u0442\u0435\u043c\u0430 \u043c\u043e\u0436\u0435\u0442 \u043e\u0442\u043a\u043b\u043e\u043d\u0438\u0442\u044c \u0437\u0430\u043a\u0440\u0435\u043f\u043b\u0435\u043d\u0438\u0435.", "Je nach Windows-Version kann das System das Anheften verweigern.", "Windows \u306e\u30d0\u30fc\u30b8\u30e7\u30f3\u306b\u3088\u3063\u3066\u306f\u3001\u30d4\u30f3\u7559\u3081\u304c\u30b7\u30b9\u30c6\u30e0\u306b\u62d2\u5426\u3055\u308c\u308b\u5834\u5408\u304c\u3042\u308a\u307e\u3059\u3002", "Consoante a vers\u00e3o do Windows, o sistema pode recusar a afixa\u00e7\u00e3o.", "\u0906\u092a\u0915\u0947 Windows \u0938\u0902\u0938\u094d\u0915\u0930\u0923 \u0915\u0947 \u0905\u0928\u0941\u0938\u093e\u0930 \u0938\u093f\u0938\u094d\u091f\u092e \u092a\u093f\u0928 \u0915\u0930\u0928\u0947 \u0938\u0947 \u092e\u0928\u093e \u0915\u0930 \u0938\u0915\u0924\u093e \u0939\u0948\u0964");
            A("b_cancel", "Annuler", "Cancel", "\u53d6\u6d88", "Cancelar", "\u0625\u0644\u063a\u0627\u0621", "\u041e\u0442\u043c\u0435\u043d\u0430", "Abbrechen", "\u30ad\u30e3\u30f3\u30bb\u30eb", "Cancelar", "\u0930\u0926\u094d\u0926 \u0915\u0930\u0947\u0902");
            A("b_install", "Installer", "Install", "\u5b89\u88c5", "Instalar", "\u062a\u062b\u0628\u064a\u062a", "\u0423\u0441\u0442\u0430\u043d\u043e\u0432\u0438\u0442\u044c", "Installieren", "\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb", "Instalar", "\u0907\u0902\u0938\u094d\u091f\u0949\u0932 \u0915\u0930\u0947\u0902");
            A("b_next", "Suivant \u2192", "Next \u2192", "\u4e0b\u4e00\u6b65 \u2192", "Siguiente \u2192", "\u0627\u0644\u062a\u0627\u0644\u064a \u2190", "\u0414\u0430\u043b\u0435\u0435 \u2192", "Weiter \u2192", "\u6b21\u3078 \u2192", "Seguinte \u2192", "\u0906\u0917\u0947 \u2192");
            A("b_back", "\u2190 Retour", "\u2190 Back", "\u2190 \u8fd4\u56de", "\u2190 Atr\u00e1s", "\u2192 \u0631\u062c\u0648\u0639", "\u2190 \u041d\u0430\u0437\u0430\u0434", "\u2190 Zur\u00fcck", "\u2190 \u623b\u308b", "\u2190 Voltar", "\u2190 \u0935\u093e\u092a\u0938");
            A("b_close", "Fermer", "Close", "\u5173\u95ed", "Cerrar", "\u0625\u063a\u0644\u0627\u0642", "\u0417\u0430\u043a\u0440\u044b\u0442\u044c", "Schlie\u00dfen", "\u9589\u3058\u308b", "Fechar", "\u092c\u0902\u0926 \u0915\u0930\u0947\u0902");
            A("b_finish", "Terminer", "Finish", "\u5b8c\u6210", "Finalizar", "\u0625\u0646\u0647\u0627\u0621", "\u0413\u043e\u0442\u043e\u0432\u043e", "Fertig", "\u5b8c\u4e86", "Concluir", "\u0938\u092e\u093e\u092a\u094d\u0924");
            A("b_launch", "Lancer {0}", "Launch {0}", "\u542f\u52a8 {0}", "Iniciar {0}", "\u062a\u0634\u063a\u064a\u0644 {0}", "\u0417\u0430\u043f\u0443\u0441\u0442\u0438\u0442\u044c {0}", "{0} starten", "{0} \u3092\u8d77\u52d5", "Iniciar {0}", "{0} \u0936\u0941\u0930\u0942 \u0915\u0930\u0947\u0902");
            A("b_launching", "Lancement...", "Launching...", "\u6b63\u5728\u542f\u52a8...", "Iniciando...", "\u062c\u0627\u0631\u064d \u0627\u0644\u062a\u0634\u063a\u064a\u0644...", "\u0417\u0430\u043f\u0443\u0441\u043a...", "Start...", "\u8d77\u52d5\u4e2d...", "A iniciar...", "\u0936\u0941\u0930\u0942 \u0939\u094b \u0930\u0939\u093e \u0939\u0948...");
            A("b_repair", "R\u00e9parer", "Repair", "\u4fee\u590d", "Reparar", "\u0625\u0635\u0644\u0627\u062d", "\u0412\u043e\u0441\u0441\u0442\u0430\u043d\u043e\u0432\u0438\u0442\u044c", "Reparieren", "\u4fee\u5fa9", "Reparar", "\u092e\u0930\u092e\u094d\u092e\u0924 \u0915\u0930\u0947\u0902");
            A("b_uninstall", "D\u00e9sinstaller", "Uninstall", "\u5378\u8f7d", "Desinstalar", "\u0625\u0644\u063a\u0627\u0621 \u0627\u0644\u062a\u062b\u0628\u064a\u062a", "\u0423\u0434\u0430\u043b\u0438\u0442\u044c", "Deinstallieren", "\u30a2\u30f3\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb", "Desinstalar", "\u0905\u0928\u0907\u0902\u0938\u094d\u091f\u0949\u0932 \u0915\u0930\u0947\u0902");
            A("b_ok", "OK", "OK", "\u786e\u5b9a", "Aceptar", "\u0645\u0648\u0627\u0641\u0642", "\u041e\u041a", "OK", "OK", "OK", "\u0920\u0940\u0915 \u0939\u0948");
            A("b_yes", "Oui", "Yes", "\u662f", "S\u00ed", "\u0646\u0639\u0645", "\u0414\u0430", "Ja", "\u306f\u3044", "Sim", "\u0939\u093e\u0901");
            A("b_no", "Non", "No", "\u5426", "No", "\u0644\u0627", "\u041d\u0435\u0442", "Nein", "\u3044\u3044\u3048", "N\u00e3o", "\u0928\u0939\u0940\u0902");
            A("d_invalid", "Choisissez un dossier d'installation valide.", "Please choose a valid installation folder.", "\u8bf7\u9009\u62e9\u6709\u6548\u7684\u5b89\u88c5\u6587\u4ef6\u5939\u3002", "Elija una carpeta de instalaci\u00f3n v\u00e1lida.", "\u0627\u062e\u062a\u0631 \u0645\u062c\u0644\u062f \u062a\u062b\u0628\u064a\u062a \u0635\u0627\u0644\u062d\u064b\u0627.", "\u0412\u044b\u0431\u0435\u0440\u0438\u0442\u0435 \u0434\u043e\u043f\u0443\u0441\u0442\u0438\u043c\u0443\u044e \u043f\u0430\u043f\u043a\u0443 \u0434\u043b\u044f \u0443\u0441\u0442\u0430\u043d\u043e\u0432\u043a\u0438.", "Bitte w\u00e4hlen Sie einen g\u00fcltigen Installationsordner.", "\u6709\u52b9\u306a\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb\u5148\u30d5\u30a9\u30eb\u30c0\u30fc\u3092\u9078\u629e\u3057\u3066\u304f\u3060\u3055\u3044\u3002", "Escolha uma pasta de instala\u00e7\u00e3o v\u00e1lida.", "\u0915\u0943\u092a\u092f\u093e \u090f\u0915 \u092e\u093e\u0928\u094d\u092f \u0907\u0902\u0938\u094d\u091f\u0949\u0932\u0947\u0936\u0928 \u092b\u093c\u094b\u0932\u094d\u0921\u0930 \u091a\u0941\u0928\u0947\u0902\u0964");
            A("d_notempty", "Le dossier \u00ab {0} \u00bb n'est pas vide.\nInstaller {1} dedans quand m\u00eame ?", "The folder \"{0}\" is not empty.\nInstall {1} in it anyway?", "\u6587\u4ef6\u5939\u201c{0}\u201d\u4e0d\u4e3a\u7a7a\u3002\n\u4ecd\u8981\u5c06 {1} \u5b89\u88c5\u5230\u5176\u4e2d\u5417\uff1f", "La carpeta \u00ab{0}\u00bb no est\u00e1 vac\u00eda.\n\u00bfInstalar {1} en ella de todos modos?", "\u0627\u0644\u0645\u062c\u0644\u062f \"{0}\" \u0644\u064a\u0633 \u0641\u0627\u0631\u063a\u064b\u0627.\n\u0647\u0644 \u062a\u0631\u064a\u062f \u062a\u062b\u0628\u064a\u062a {1} \u0641\u064a\u0647 \u0639\u0644\u0649 \u0623\u064a \u062d\u0627\u0644\u061f", "\u041f\u0430\u043f\u043a\u0430 \u00ab{0}\u00bb \u043d\u0435 \u043f\u0443\u0441\u0442\u0430.\n\u0412\u0441\u0451 \u0440\u0430\u0432\u043d\u043e \u0443\u0441\u0442\u0430\u043d\u043e\u0432\u0438\u0442\u044c {1} \u0432 \u043d\u0435\u0451?", "Der Ordner \u201e{0}\u201c ist nicht leer.\n{1} trotzdem dort installieren?", "\u30d5\u30a9\u30eb\u30c0\u30fc\u300c{0}\u300d\u306f\u7a7a\u3067\u306f\u3042\u308a\u307e\u305b\u3093\u3002\n\u305d\u308c\u3067\u3082 {1} \u3092\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb\u3057\u307e\u3059\u304b\uff1f", "A pasta \"{0}\" n\u00e3o est\u00e1 vazia.\nInstalar {1} nela mesmo assim?", "\u092b\u093c\u094b\u0932\u094d\u0921\u0930 \u201c{0}\u201d \u0916\u093e\u0932\u0940 \u0928\u0939\u0940\u0902 \u0939\u0948\u0964\n\u092b\u093f\u0930 \u092d\u0940 {1} \u0907\u0938\u092e\u0947\u0902 \u0907\u0902\u0938\u094d\u091f\u0949\u0932 \u0915\u0930\u0947\u0902?");
            A("d_needadmin", "Ce dossier n\u00e9cessite les droits administrateur.\nRelancer l'installateur en administrateur ?", "This folder requires administrator rights.\nRestart the installer as administrator?", "\u6b64\u6587\u4ef6\u5939\u9700\u8981\u7ba1\u7406\u5458\u6743\u9650\u3002\n\u8981\u4ee5\u7ba1\u7406\u5458\u8eab\u4efd\u91cd\u65b0\u542f\u52a8\u5b89\u88c5\u7a0b\u5e8f\u5417\uff1f", "Esta carpeta requiere derechos de administrador.\n\u00bfReiniciar el instalador como administrador?", "\u064a\u062a\u0637\u0644\u0628 \u0647\u0630\u0627 \u0627\u0644\u0645\u062c\u0644\u062f \u0635\u0644\u0627\u062d\u064a\u0627\u062a \u0627\u0644\u0645\u0633\u0624\u0648\u0644.\n\u0647\u0644 \u062a\u0631\u064a\u062f \u0625\u0639\u0627\u062f\u0629 \u062a\u0634\u063a\u064a\u0644 \u0627\u0644\u0645\u062b\u0628\u0651\u062a \u0643\u0645\u0633\u0624\u0648\u0644\u061f", "\u0414\u043b\u044f \u044d\u0442\u043e\u0439 \u043f\u0430\u043f\u043a\u0438 \u043d\u0443\u0436\u043d\u044b \u043f\u0440\u0430\u0432\u0430 \u0430\u0434\u043c\u0438\u043d\u0438\u0441\u0442\u0440\u0430\u0442\u043e\u0440\u0430.\n\u041f\u0435\u0440\u0435\u0437\u0430\u043f\u0443\u0441\u0442\u0438\u0442\u044c \u0443\u0441\u0442\u0430\u043d\u043e\u0432\u0449\u0438\u043a \u043e\u0442 \u0438\u043c\u0435\u043d\u0438 \u0430\u0434\u043c\u0438\u043d\u0438\u0441\u0442\u0440\u0430\u0442\u043e\u0440\u0430?", "Dieser Ordner erfordert Administratorrechte.\nInstallationsprogramm als Administrator neu starten?", "\u3053\u306e\u30d5\u30a9\u30eb\u30c0\u30fc\u306b\u306f\u7ba1\u7406\u8005\u6a29\u9650\u304c\u5fc5\u8981\u3067\u3059\u3002\n\u7ba1\u7406\u8005\u3068\u3057\u3066\u30a4\u30f3\u30b9\u30c8\u30fc\u30e9\u30fc\u3092\u518d\u8d77\u52d5\u3057\u307e\u3059\u304b\uff1f", "Esta pasta requer direitos de administrador.\nReiniciar o instalador como administrador?", "\u0907\u0938 \u092b\u093c\u094b\u0932\u094d\u0921\u0930 \u0915\u0947 \u0932\u093f\u090f \u0935\u094d\u092f\u0935\u0938\u094d\u0925\u093e\u092a\u0915 \u0905\u0927\u093f\u0915\u093e\u0930 \u091a\u093e\u0939\u093f\u090f\u0964\n\u0915\u094d\u092f\u093e \u0907\u0902\u0938\u094d\u091f\u0949\u0932\u0930 \u0915\u094b \u0935\u094d\u092f\u0935\u0938\u094d\u0925\u093e\u092a\u0915 \u0915\u0947 \u0930\u0942\u092a \u092e\u0947\u0902 \u0926\u094b\u092c\u093e\u0930\u093e \u0936\u0941\u0930\u0942 \u0915\u0930\u0947\u0902?");
            A("d_admin_refused", "Les droits administrateur ont \u00e9t\u00e9 refus\u00e9s. L'op\u00e9ration n'a pas d\u00e9marr\u00e9.", "Administrator rights were denied. The operation did not start.", "\u7ba1\u7406\u5458\u6743\u9650\u88ab\u62d2\u7edd\uff0c\u64cd\u4f5c\u672a\u5f00\u59cb\u3002", "Se denegaron los derechos de administrador. La operaci\u00f3n no se inici\u00f3.", "\u062a\u0645 \u0631\u0641\u0636 \u0635\u0644\u0627\u062d\u064a\u0627\u062a \u0627\u0644\u0645\u0633\u0624\u0648\u0644. \u0644\u0645 \u062a\u0628\u062f\u0623 \u0627\u0644\u0639\u0645\u0644\u064a\u0629.", "\u0412 \u043f\u0440\u0430\u0432\u0430\u0445 \u0430\u0434\u043c\u0438\u043d\u0438\u0441\u0442\u0440\u0430\u0442\u043e\u0440\u0430 \u043e\u0442\u043a\u0430\u0437\u0430\u043d\u043e. \u041e\u043f\u0435\u0440\u0430\u0446\u0438\u044f \u043d\u0435 \u043d\u0430\u0447\u0430\u0442\u0430.", "Administratorrechte wurden verweigert. Der Vorgang wurde nicht gestartet.", "\u7ba1\u7406\u8005\u6a29\u9650\u304c\u62d2\u5426\u3055\u308c\u307e\u3057\u305f\u3002\u64cd\u4f5c\u306f\u958b\u59cb\u3055\u308c\u307e\u305b\u3093\u3067\u3057\u305f\u3002", "Os direitos de administrador foram recusados. A opera\u00e7\u00e3o n\u00e3o foi iniciada.", "\u0935\u094d\u092f\u0935\u0938\u094d\u0925\u093e\u092a\u0915 \u0905\u0927\u093f\u0915\u093e\u0930 \u0905\u0938\u094d\u0935\u0940\u0915\u093e\u0930 \u0915\u093f\u090f \u0917\u090f\u0964 \u0915\u093e\u0930\u094d\u092f \u0936\u0941\u0930\u0942 \u0928\u0939\u0940\u0902 \u0939\u0941\u0906\u0964");
            A("d_running_t", "{0} est ouvert", "{0} is running", "{0} \u6b63\u5728\u8fd0\u884c", "{0} est\u00e1 abierto", "{0} \u0642\u064a\u062f \u0627\u0644\u062a\u0634\u063a\u064a\u0644", "{0} \u0437\u0430\u043f\u0443\u0449\u0435\u043d", "{0} l\u00e4uft", "{0} \u306f\u5b9f\u884c\u4e2d\u3067\u3059", "{0} est\u00e1 aberto", "{0} \u091a\u0932 \u0930\u0939\u093e \u0939\u0948");
            A("d_running", "{0} est actuellement en cours d'ex\u00e9cution.\nSouhaitez-vous le fermer automatiquement pour continuer ?", "{0} is currently running.\nDo you want to close it automatically to continue?", "{0} \u5f53\u524d\u6b63\u5728\u8fd0\u884c\u3002\n\u662f\u5426\u81ea\u52a8\u5173\u95ed\u5b83\u4ee5\u7ee7\u7eed\uff1f", "{0} se est\u00e1 ejecutando actualmente.\n\u00bfDesea cerrarlo autom\u00e1ticamente para continuar?", "{0} \u0642\u064a\u062f \u0627\u0644\u062a\u0634\u063a\u064a\u0644 \u062d\u0627\u0644\u064a\u064b\u0627.\n\u0647\u0644 \u062a\u0631\u064a\u062f \u0625\u063a\u0644\u0627\u0642\u0647 \u062a\u0644\u0642\u0627\u0626\u064a\u064b\u0627 \u0644\u0644\u0645\u062a\u0627\u0628\u0639\u0629\u061f", "{0} \u0441\u0435\u0439\u0447\u0430\u0441 \u0437\u0430\u043f\u0443\u0449\u0435\u043d.\n\u0417\u0430\u043a\u0440\u044b\u0442\u044c \u0435\u0433\u043e \u0430\u0432\u0442\u043e\u043c\u0430\u0442\u0438\u0447\u0435\u0441\u043a\u0438, \u0447\u0442\u043e\u0431\u044b \u043f\u0440\u043e\u0434\u043e\u043b\u0436\u0438\u0442\u044c?", "{0} wird gerade ausgef\u00fchrt.\nM\u00f6chten Sie es automatisch schlie\u00dfen, um fortzufahren?", "{0} \u306f\u73fe\u5728\u5b9f\u884c\u4e2d\u3067\u3059\u3002\n\u7d9a\u884c\u3059\u308b\u305f\u3081\u306b\u81ea\u52d5\u7684\u306b\u7d42\u4e86\u3057\u307e\u3059\u304b\uff1f", "{0} est\u00e1 atualmente em execu\u00e7\u00e3o.\nDeseja fech\u00e1-lo automaticamente para continuar?", "{0} \u0905\u092d\u0940 \u091a\u0932 \u0930\u0939\u093e \u0939\u0948\u0964\n\u0915\u094d\u092f\u093e \u091c\u093e\u0930\u0940 \u0930\u0916\u0928\u0947 \u0915\u0947 \u0932\u093f\u090f \u0907\u0938\u0947 \u0905\u092a\u0928\u0947-\u0906\u092a \u092c\u0902\u0926 \u0915\u0930\u0947\u0902?");
            A("d_err_t", "{0} \u2014 Erreur", "{0} \u2014 Error", "{0} \u2014 \u9519\u8bef", "{0} \u2014 Error", "{0} \u2014 \u062e\u0637\u0623", "{0} \u2014 \u041e\u0448\u0438\u0431\u043a\u0430", "{0} \u2014 Fehler", "{0} \u2014 \u30a8\u30e9\u30fc", "{0} \u2014 Erro", "{0} \u2014 \u0924\u094d\u0930\u0941\u091f\u093f");
            A("d_err", "L'op\u00e9ration a rencontr\u00e9 une erreur :\n\n{0}", "The operation encountered an error:\n\n{0}", "\u64cd\u4f5c\u9047\u5230\u9519\u8bef\uff1a\n\n{0}", "La operaci\u00f3n encontr\u00f3 un error:\n\n{0}", "\u0648\u0627\u062c\u0647\u062a \u0627\u0644\u0639\u0645\u0644\u064a\u0629 \u062e\u0637\u0623\u064b:\n\n{0}", "\u041f\u0440\u0438 \u0432\u044b\u043f\u043e\u043b\u043d\u0435\u043d\u0438\u0438 \u043e\u043f\u0435\u0440\u0430\u0446\u0438\u0438 \u043f\u0440\u043e\u0438\u0437\u043e\u0448\u043b\u0430 \u043e\u0448\u0438\u0431\u043a\u0430:\n\n{0}", "Beim Vorgang ist ein Fehler aufgetreten:\n\n{0}", "\u64cd\u4f5c\u4e2d\u306b\u30a8\u30e9\u30fc\u304c\u767a\u751f\u3057\u307e\u3057\u305f\uff1a\n\n{0}", "A opera\u00e7\u00e3o encontrou um erro:\n\n{0}", "\u0915\u093e\u0930\u094d\u092f \u092e\u0947\u0902 \u0924\u094d\u0930\u0941\u091f\u093f \u0939\u0941\u0908:\n\n{0}");
            A("d_already", "L'installateur ou le d\u00e9sinstallateur est d\u00e9j\u00e0 ouvert.", "The installer or uninstaller is already open.", "\u5b89\u88c5\u7a0b\u5e8f\u6216\u5378\u8f7d\u7a0b\u5e8f\u5df2\u5728\u8fd0\u884c\u3002", "El instalador o el desinstalador ya est\u00e1 abierto.", "\u0627\u0644\u0645\u062b\u0628\u0651\u062a \u0623\u0648 \u0628\u0631\u0646\u0627\u0645\u062c \u0625\u0644\u063a\u0627\u0621 \u0627\u0644\u062a\u062b\u0628\u064a\u062a \u0645\u0641\u062a\u0648\u062d \u0628\u0627\u0644\u0641\u0639\u0644.", "\u0423\u0441\u0442\u0430\u043d\u043e\u0432\u0449\u0438\u043a \u0438\u043b\u0438 \u0434\u0435\u0438\u043d\u0441\u0442\u0430\u043b\u043b\u044f\u0442\u043e\u0440 \u0443\u0436\u0435 \u0437\u0430\u043f\u0443\u0449\u0435\u043d.", "Das Installations- oder Deinstallationsprogramm ist bereits ge\u00f6ffnet.", "\u30a4\u30f3\u30b9\u30c8\u30fc\u30e9\u30fc\u307e\u305f\u306f\u30a2\u30f3\u30a4\u30f3\u30b9\u30c8\u30fc\u30e9\u30fc\u306f\u65e2\u306b\u8d77\u52d5\u3057\u3066\u3044\u307e\u3059\u3002", "O instalador ou o desinstalador j\u00e1 est\u00e1 aberto.", "\u0907\u0902\u0938\u094d\u091f\u0949\u0932\u0930 \u092f\u093e \u0905\u0928\u0907\u0902\u0938\u094d\u091f\u0949\u0932\u0930 \u092a\u0939\u0932\u0947 \u0938\u0947 \u0916\u0941\u0932\u093e \u0939\u0948\u0964");
            A("d_pick_dir", "Choisissez le dossier o\u00f9 installer {0}", "Choose the folder to install {0} in", "\u9009\u62e9\u5b89\u88c5 {0} \u7684\u6587\u4ef6\u5939", "Elija la carpeta donde instalar {0}", "\u0627\u062e\u062a\u0631 \u0627\u0644\u0645\u062c\u0644\u062f \u0627\u0644\u0630\u064a \u0633\u064a\u062a\u0645 \u062a\u062b\u0628\u064a\u062a {0} \u0641\u064a\u0647", "\u0412\u044b\u0431\u0435\u0440\u0438\u0442\u0435 \u043f\u0430\u043f\u043a\u0443 \u0434\u043b\u044f \u0443\u0441\u0442\u0430\u043d\u043e\u0432\u043a\u0438 {0}", "W\u00e4hlen Sie den Ordner f\u00fcr die Installation von {0}", "{0} \u306e\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb\u5148\u30d5\u30a9\u30eb\u30c0\u30fc\u3092\u9078\u629e", "Escolha a pasta onde instalar {0}", "{0} \u0907\u0902\u0938\u094d\u091f\u0949\u0932 \u0915\u0930\u0928\u0947 \u0915\u093e \u092b\u093c\u094b\u0932\u094d\u0921\u0930 \u091a\u0941\u0928\u0947\u0902");
            A("d_pick_saves", "Choisissez le dossier des sauvegardes", "Choose the saves folder", "\u9009\u62e9\u5b58\u6863\u6587\u4ef6\u5939", "Elija la carpeta de partidas guardadas", "\u0627\u062e\u062a\u0631 \u0645\u062c\u0644\u062f \u0645\u0644\u0641\u0627\u062a \u0627\u0644\u062d\u0641\u0638", "\u0412\u044b\u0431\u0435\u0440\u0438\u0442\u0435 \u043f\u0430\u043f\u043a\u0443 \u0441\u043e\u0445\u0440\u0430\u043d\u0435\u043d\u0438\u0439", "W\u00e4hlen Sie den Spielstand-Ordner", "\u30bb\u30fc\u30d6\u30c7\u30fc\u30bf\u306e\u4fdd\u5b58\u5148\u30d5\u30a9\u30eb\u30c0\u30fc\u3092\u9078\u629e", "Escolha a pasta dos jogos guardados", "\u0938\u0947\u0935 \u092b\u093c\u093e\u0907\u0932\u094b\u0902 \u0915\u093e \u092b\u093c\u094b\u0932\u094d\u0921\u0930 \u091a\u0941\u0928\u0947\u0902");
            A("d_profiles_t", "Choisir les profils", "Choose profiles", "\u9009\u62e9\u7528\u6237", "Elegir perfiles", "\u0627\u062e\u062a\u064a\u0627\u0631 \u0627\u0644\u0645\u0644\u0641\u0627\u062a \u0627\u0644\u0634\u062e\u0635\u064a\u0629", "\u0412\u044b\u0431\u043e\u0440 \u043f\u0440\u043e\u0444\u0438\u043b\u0435\u0439", "Profile ausw\u00e4hlen", "\u30d7\u30ed\u30d5\u30a1\u30a4\u30eb\u3092\u9078\u629e", "Escolher perfis", "\u092a\u094d\u0930\u094b\u092b\u093c\u093e\u0907\u0932 \u091a\u0941\u0928\u0947\u0902");
            A("d_profiles_d", "Cochez les profils Windows sur lesquels installer {0}.", "Tick the Windows profiles to install {0} for.", "\u52fe\u9009\u8981\u5b89\u88c5 {0} \u7684 Windows \u7528\u6237\u3002", "Marque los perfiles de Windows para los que instalar {0}.", "\u062d\u062f\u0651\u062f \u0645\u0644\u0641\u0627\u062a \u0648\u064a\u0646\u062f\u0648\u0632 \u0627\u0644\u0634\u062e\u0635\u064a\u0629 \u0627\u0644\u062a\u064a \u0633\u064a\u062a\u0645 \u062a\u062b\u0628\u064a\u062a {0} \u0644\u0647\u0627.", "\u041e\u0442\u043c\u0435\u0442\u044c\u0442\u0435 \u043f\u0440\u043e\u0444\u0438\u043b\u0438 Windows, \u0434\u043b\u044f \u043a\u043e\u0442\u043e\u0440\u044b\u0445 \u043d\u0443\u0436\u043d\u043e \u0443\u0441\u0442\u0430\u043d\u043e\u0432\u0438\u0442\u044c {0}.", "W\u00e4hlen Sie die Windows-Profile, f\u00fcr die {0} installiert werden soll.", "{0} \u3092\u30a4\u30f3\u30b9\u30c8\u30fc\u30eb\u3059\u308b Windows \u30d7\u30ed\u30d5\u30a1\u30a4\u30eb\u306b\u30c1\u30a7\u30c3\u30af\u3092\u5165\u308c\u3066\u304f\u3060\u3055\u3044\u3002", "Selecione os perfis do Windows para os quais instalar {0}.", "\u091c\u093f\u0928 Windows \u092a\u094d\u0930\u094b\u092b\u093c\u093e\u0907\u0932 \u0915\u0947 \u0932\u093f\u090f {0} \u0907\u0902\u0938\u094d\u091f\u0949\u0932 \u0915\u0930\u0928\u093e \u0939\u0948 \u0909\u0928\u094d\u0939\u0947\u0902 \u091a\u0941\u0928\u0947\u0902\u0964");
            A("d_profiles_none", "S\u00e9lectionnez au moins un profil.", "Select at least one profile.", "\u8bf7\u81f3\u5c11\u9009\u62e9\u4e00\u4e2a\u7528\u6237\u3002", "Seleccione al menos un perfil.", "\u062d\u062f\u0651\u062f \u0645\u0644\u0641\u064b\u0627 \u0634\u062e\u0635\u064a\u064b\u0627 \u0648\u0627\u062d\u062f\u064b\u0627 \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644.", "\u0412\u044b\u0431\u0435\u0440\u0438\u0442\u0435 \u0445\u043e\u0442\u044f \u0431\u044b \u043e\u0434\u0438\u043d \u043f\u0440\u043e\u0444\u0438\u043b\u044c.", "W\u00e4hlen Sie mindestens ein Profil aus.", "\u5c11\u306a\u304f\u3068\u3082 1 \u3064\u306e\u30d7\u30ed\u30d5\u30a1\u30a4\u30eb\u3092\u9078\u629e\u3057\u3066\u304f\u3060\u3055\u3044\u3002", "Selecione pelo menos um perfil.", "\u0915\u092e \u0938\u0947 \u0915\u092e \u090f\u0915 \u092a\u094d\u0930\u094b\u092b\u093c\u093e\u0907\u0932 \u091a\u0941\u0928\u0947\u0902\u0964");
            A("d_notes_t", "Nouveaut\u00e9s de la version {0}", "What's new in version {0}", "\u7248\u672c {0} \u66f4\u65b0\u5185\u5bb9", "Novedades de la versi\u00f3n {0}", "\u062c\u062f\u064a\u062f \u0627\u0644\u0625\u0635\u062f\u0627\u0631 {0}", "\u0427\u0442\u043e \u043d\u043e\u0432\u043e\u0433\u043e \u0432 \u0432\u0435\u0440\u0441\u0438\u0438 {0}", "Neuigkeiten in Version {0}", "\u30d0\u30fc\u30b8\u30e7\u30f3 {0} \u306e\u66f4\u65b0\u60c5\u5831", "Novidades da vers\u00e3o {0}", "\u0938\u0902\u0938\u094d\u0915\u0930\u0923 {0} \u092e\u0947\u0902 \u0928\u092f\u093e \u0915\u094d\u092f\u093e \u0939\u0948");
            A("d_saves_noaccess", "Impossible d'\u00e9crire dans le dossier des sauvegardes choisi. Choisissez un autre emplacement.", "Cannot write to the chosen saves folder. Please choose another location.", "\u65e0\u6cd5\u5199\u5165\u6240\u9009\u7684\u5b58\u6863\u6587\u4ef6\u5939\uff0c\u8bf7\u9009\u62e9\u5176\u4ed6\u4f4d\u7f6e\u3002", "No se puede escribir en la carpeta de partidas elegida. Elija otra ubicaci\u00f3n.", "\u062a\u0639\u0630\u0651\u0631\u062a \u0627\u0644\u0643\u062a\u0627\u0628\u0629 \u0641\u064a \u0645\u062c\u0644\u062f \u0645\u0644\u0641\u0627\u062a \u0627\u0644\u062d\u0641\u0638 \u0627\u0644\u0645\u062d\u062f\u062f. \u0627\u062e\u062a\u0631 \u0645\u0648\u0642\u0639\u064b\u0627 \u0622\u062e\u0631.", "\u041d\u0435 \u0443\u0434\u0430\u0451\u0442\u0441\u044f \u0437\u0430\u043f\u0438\u0441\u0430\u0442\u044c \u0432 \u0432\u044b\u0431\u0440\u0430\u043d\u043d\u0443\u044e \u043f\u0430\u043f\u043a\u0443 \u0441\u043e\u0445\u0440\u0430\u043d\u0435\u043d\u0438\u0439. \u0412\u044b\u0431\u0435\u0440\u0438\u0442\u0435 \u0434\u0440\u0443\u0433\u043e\u0435 \u0440\u0430\u0441\u043f\u043e\u043b\u043e\u0436\u0435\u043d\u0438\u0435.", "Im gew\u00e4hlten Spielstand-Ordner kann nicht geschrieben werden. W\u00e4hlen Sie einen anderen Ort.", "\u9078\u629e\u3057\u305f\u30bb\u30fc\u30d6\u30c7\u30fc\u30bf\u30d5\u30a9\u30eb\u30c0\u30fc\u306b\u66f8\u304d\u8fbc\u3081\u307e\u305b\u3093\u3002\u5225\u306e\u5834\u6240\u3092\u9078\u629e\u3057\u3066\u304f\u3060\u3055\u3044\u3002", "N\u00e3o \u00e9 poss\u00edvel escrever na pasta de jogos guardados escolhida. Escolha outra localiza\u00e7\u00e3o.", "\u091a\u0941\u0928\u0947 \u0917\u090f \u0938\u0947\u0935 \u092b\u093c\u094b\u0932\u094d\u0921\u0930 \u092e\u0947\u0902 \u0932\u093f\u0916\u0928\u093e \u0938\u0902\u092d\u0935 \u0928\u0939\u0940\u0902 \u0939\u0948\u0964 \u0915\u0943\u092a\u092f\u093e \u0915\u094b\u0908 \u0914\u0930 \u0938\u094d\u0925\u093e\u0928 \u091a\u0941\u0928\u0947\u0902\u0964");
            A("e_space", "Espace disque insuffisant : {0} Mo n\u00e9cessaires.", "Not enough disk space: {0} MB required.", "\u78c1\u76d8\u7a7a\u95f4\u4e0d\u8db3\uff1a\u9700\u8981 {0} MB\u3002", "Espacio en disco insuficiente: se necesitan {0} MB.", "\u0645\u0633\u0627\u062d\u0629 \u0627\u0644\u0642\u0631\u0635 \u063a\u064a\u0631 \u0643\u0627\u0641\u064a\u0629: \u064a\u0644\u0632\u0645 {0} \u0645\u064a\u063a\u0627\u0628\u0627\u064a\u062a.", "\u041d\u0435\u0434\u043e\u0441\u0442\u0430\u0442\u043e\u0447\u043d\u043e \u043c\u0435\u0441\u0442\u0430 \u043d\u0430 \u0434\u0438\u0441\u043a\u0435: \u0442\u0440\u0435\u0431\u0443\u0435\u0442\u0441\u044f {0} \u041c\u0411.", "Nicht gen\u00fcgend Speicherplatz: {0} MB erforderlich.", "\u30c7\u30a3\u30b9\u30af\u306e\u7a7a\u304d\u5bb9\u91cf\u304c\u4e0d\u8db3\u3057\u3066\u3044\u307e\u3059\uff1a{0} MB \u5fc5\u8981\u3067\u3059\u3002", "Espa\u00e7o em disco insuficiente: s\u00e3o necess\u00e1rios {0} MB.", "\u0921\u093f\u0938\u094d\u0915 \u092e\u0947\u0902 \u091c\u0917\u0939 \u0915\u092e \u0939\u0948: {0} MB \u091a\u093e\u0939\u093f\u090f\u0964");
            A("e_archive", "Archive interne du jeu introuvable.", "Internal game archive not found.", "\u627e\u4e0d\u5230\u5185\u7f6e\u7684\u6e38\u620f\u538b\u7f29\u5305\u3002", "No se encontr\u00f3 el archivo interno del juego.", "\u062a\u0639\u0630\u0651\u0631 \u0627\u0644\u0639\u062b\u0648\u0631 \u0639\u0644\u0649 \u0623\u0631\u0634\u064a\u0641 \u0627\u0644\u0644\u0639\u0628\u0629 \u0627\u0644\u062f\u0627\u062e\u0644\u064a.", "\u0412\u043d\u0443\u0442\u0440\u0435\u043d\u043d\u0438\u0439 \u0430\u0440\u0445\u0438\u0432 \u0438\u0433\u0440\u044b \u043d\u0435 \u043d\u0430\u0439\u0434\u0435\u043d.", "Das interne Spielarchiv wurde nicht gefunden.", "\u30b2\u30fc\u30e0\u306e\u5185\u90e8\u30a2\u30fc\u30ab\u30a4\u30d6\u304c\u898b\u3064\u304b\u308a\u307e\u305b\u3093\u3002", "Arquivo interno do jogo n\u00e3o encontrado.", "\u0917\u0947\u092e \u0915\u093e \u0906\u0902\u0924\u0930\u093f\u0915 \u0906\u0930\u094d\u0915\u093e\u0907\u0935 \u0928\u0939\u0940\u0902 \u092e\u093f\u0932\u093e\u0964");
            A("e_access", "Acc\u00e8s refus\u00e9 \u00e0 \u00ab {0} \u00bb. Choisissez un autre dossier ou lancez l'installateur en administrateur.", "Access denied to \"{0}\". Choose another folder or run the installer as administrator.", "\u62d2\u7edd\u8bbf\u95ee\u201c{0}\u201d\u3002\u8bf7\u9009\u62e9\u5176\u4ed6\u6587\u4ef6\u5939\u6216\u4ee5\u7ba1\u7406\u5458\u8eab\u4efd\u8fd0\u884c\u5b89\u88c5\u7a0b\u5e8f\u3002", "Acceso denegado a \u00ab{0}\u00bb. Elija otra carpeta o ejecute el instalador como administrador.", "\u062a\u0645 \u0631\u0641\u0636 \u0627\u0644\u0648\u0635\u0648\u0644 \u0625\u0644\u0649 \"{0}\". \u0627\u062e\u062a\u0631 \u0645\u062c\u0644\u062f\u064b\u0627 \u0622\u062e\u0631 \u0623\u0648 \u0634\u063a\u0651\u0644 \u0627\u0644\u0645\u062b\u0628\u0651\u062a \u0643\u0645\u0633\u0624\u0648\u0644.", "\u041d\u0435\u0442 \u0434\u043e\u0441\u0442\u0443\u043f\u0430 \u043a \u00ab{0}\u00bb. \u0412\u044b\u0431\u0435\u0440\u0438\u0442\u0435 \u0434\u0440\u0443\u0433\u0443\u044e \u043f\u0430\u043f\u043a\u0443 \u0438\u043b\u0438 \u0437\u0430\u043f\u0443\u0441\u0442\u0438\u0442\u0435 \u0443\u0441\u0442\u0430\u043d\u043e\u0432\u0449\u0438\u043a \u043e\u0442 \u0438\u043c\u0435\u043d\u0438 \u0430\u0434\u043c\u0438\u043d\u0438\u0441\u0442\u0440\u0430\u0442\u043e\u0440\u0430.", "Zugriff auf \u201e{0}\u201c verweigert. W\u00e4hlen Sie einen anderen Ordner oder starten Sie das Programm als Administrator.", "\u300c{0}\u300d\u3078\u306e\u30a2\u30af\u30bb\u30b9\u304c\u62d2\u5426\u3055\u308c\u307e\u3057\u305f\u3002\u5225\u306e\u30d5\u30a9\u30eb\u30c0\u30fc\u3092\u9078\u3076\u304b\u3001\u7ba1\u7406\u8005\u3068\u3057\u3066\u5b9f\u884c\u3057\u3066\u304f\u3060\u3055\u3044\u3002", "Acesso negado a \"{0}\". Escolha outra pasta ou execute o instalador como administrador.", "\u201c{0}\u201d \u0924\u0915 \u092a\u0939\u0941\u0901\u091a \u0905\u0938\u094d\u0935\u0940\u0915\u0943\u0924\u0964 \u0915\u094b\u0908 \u0914\u0930 \u092b\u093c\u094b\u0932\u094d\u0921\u0930 \u091a\u0941\u0928\u0947\u0902 \u092f\u093e \u0907\u0902\u0938\u094d\u091f\u0949\u0932\u0930 \u0915\u094b \u0935\u094d\u092f\u0935\u0938\u094d\u0925\u093e\u092a\u0915 \u0915\u0947 \u0930\u0942\u092a \u092e\u0947\u0902 \u091a\u0932\u093e\u090f\u0901\u0964");
            A("notes_body", "\u2022 Installateur : choix des profils Windows, dossier des sauvegardes personnalisable, 10 langues.\n\u2022 Nouvelles options : \u00e9pinglage \u00e0 la barre des t\u00e2ches et \u00e0 l'\u00e9cran de d\u00e9marrage, ouverture du dossier en fin d'installation.\n\u2022 Jeu : la taille de la fen\u00eatre et le plein \u00e9cran sont m\u00e9moris\u00e9s, pause automatique quand la fen\u00eatre perd le focus.\n\u2022 Le num\u00e9ro de version est maintenant affich\u00e9 dans l'installateur et dans le jeu.\n\u2022 Le d\u00e9sinstallateur ne laisse plus aucun fichier derri\u00e8re lui.", "\u2022 Installer: Windows profile selection, customizable saves folder, 10 languages.\n\u2022 New options: pin to the taskbar and Start screen, open the folder when the installation ends.\n\u2022 Game: window size and fullscreen are remembered, automatic pause when the window loses focus.\n\u2022 The version number is now displayed in the installer and in the game.\n\u2022 The uninstaller no longer leaves any file behind.", "\u2022 \u5b89\u88c5\u7a0b\u5e8f\uff1a\u53ef\u9009\u62e9 Windows \u7528\u6237\u3001\u81ea\u5b9a\u4e49\u5b58\u6863\u6587\u4ef6\u5939\u3001\u652f\u6301 10 \u79cd\u8bed\u8a00\u3002\n\u2022 \u65b0\u9009\u9879\uff1a\u56fa\u5b9a\u5230\u4efb\u52a1\u680f\u548c\u201c\u5f00\u59cb\u201d\u5c4f\u5e55\uff0c\u5b89\u88c5\u7ed3\u675f\u65f6\u6253\u5f00\u6587\u4ef6\u5939\u3002\n\u2022 \u6e38\u620f\uff1a\u8bb0\u4f4f\u7a97\u53e3\u5927\u5c0f\u548c\u5168\u5c4f\u72b6\u6001\uff0c\u7a97\u53e3\u5931\u53bb\u7126\u70b9\u65f6\u81ea\u52a8\u6682\u505c\u3002\n\u2022 \u5b89\u88c5\u7a0b\u5e8f\u548c\u6e38\u620f\u4e2d\u73b0\u5728\u4f1a\u663e\u793a\u7248\u672c\u53f7\u3002\n\u2022 \u5378\u8f7d\u7a0b\u5e8f\u4e0d\u518d\u7559\u4e0b\u4efb\u4f55\u6587\u4ef6\u3002", "\u2022 Instalador: selecci\u00f3n de perfiles de Windows, carpeta de partidas personalizable, 10 idiomas.\n\u2022 Nuevas opciones: anclar a la barra de tareas y a la pantalla de inicio, abrir la carpeta al terminar la instalaci\u00f3n.\n\u2022 Juego: se recuerdan el tama\u00f1o de la ventana y el pantalla completa, pausa autom\u00e1tica al perder el foco.\n\u2022 El n\u00famero de versi\u00f3n ahora se muestra en el instalador y en el juego.\n\u2022 El desinstalador ya no deja ning\u00fan archivo.", "\u2022 \u0627\u0644\u0645\u062b\u0628\u0651\u062a: \u0627\u062e\u062a\u064a\u0627\u0631 \u0645\u0644\u0641\u0627\u062a \u0648\u064a\u0646\u062f\u0648\u0632 \u0627\u0644\u0634\u062e\u0635\u064a\u0629\u060c \u0645\u062c\u0644\u062f \u0645\u0644\u0641\u0627\u062a \u062d\u0641\u0638 \u0642\u0627\u0628\u0644 \u0644\u0644\u062a\u062e\u0635\u064a\u0635\u060c 10 \u0644\u063a\u0627\u062a.\n\u2022 \u062e\u064a\u0627\u0631\u0627\u062a \u062c\u062f\u064a\u062f\u0629: \u0627\u0644\u062a\u062b\u0628\u064a\u062a \u0641\u064a \u0634\u0631\u064a\u0637 \u0627\u0644\u0645\u0647\u0627\u0645 \u0648\u0634\u0627\u0634\u0629 \u0627\u0628\u062f\u0623\u060c \u0648\u0641\u062a\u062d \u0627\u0644\u0645\u062c\u0644\u062f \u0639\u0646\u062f \u0627\u0646\u062a\u0647\u0627\u0621 \u0627\u0644\u062a\u062b\u0628\u064a\u062a.\n\u2022 \u0627\u0644\u0644\u0639\u0628\u0629: \u064a\u062a\u0645 \u062a\u0630\u0643\u0651\u0631 \u062d\u062c\u0645 \u0627\u0644\u0646\u0627\u0641\u0630\u0629 \u0648\u0627\u0644\u0634\u0627\u0634\u0629 \u0627\u0644\u0643\u0627\u0645\u0644\u0629\u060c \u0648\u0625\u064a\u0642\u0627\u0641 \u0645\u0624\u0642\u062a \u062a\u0644\u0642\u0627\u0626\u064a \u0639\u0646\u062f \u0641\u0642\u062f\u0627\u0646 \u0627\u0644\u062a\u0631\u0643\u064a\u0632.\n\u2022 \u064a\u0638\u0647\u0631 \u0631\u0642\u0645 \u0627\u0644\u0625\u0635\u062f\u0627\u0631 \u0627\u0644\u0622\u0646 \u0641\u064a \u0627\u0644\u0645\u062b\u0628\u0651\u062a \u0648\u0641\u064a \u0627\u0644\u0644\u0639\u0628\u0629.\n\u2022 \u0644\u0645 \u064a\u0639\u062f \u0628\u0631\u0646\u0627\u0645\u062c \u0625\u0644\u063a\u0627\u0621 \u0627\u0644\u062a\u062b\u0628\u064a\u062a \u064a\u062a\u0631\u0643 \u0623\u064a \u0645\u0644\u0641 \u062e\u0644\u0641\u0647.", "\u2022 \u0423\u0441\u0442\u0430\u043d\u043e\u0432\u0449\u0438\u043a: \u0432\u044b\u0431\u043e\u0440 \u043f\u0440\u043e\u0444\u0438\u043b\u0435\u0439 Windows, \u043d\u0430\u0441\u0442\u0440\u0430\u0438\u0432\u0430\u0435\u043c\u0430\u044f \u043f\u0430\u043f\u043a\u0430 \u0441\u043e\u0445\u0440\u0430\u043d\u0435\u043d\u0438\u0439, 10 \u044f\u0437\u044b\u043a\u043e\u0432.\n\u2022 \u041d\u043e\u0432\u044b\u0435 \u043f\u0430\u0440\u0430\u043c\u0435\u0442\u0440\u044b: \u0437\u0430\u043a\u0440\u0435\u043f\u043b\u0435\u043d\u0438\u0435 \u043d\u0430 \u043f\u0430\u043d\u0435\u043b\u0438 \u0437\u0430\u0434\u0430\u0447 \u0438 \u043d\u0430\u0447\u0430\u043b\u044c\u043d\u043e\u043c \u044d\u043a\u0440\u0430\u043d\u0435, \u043e\u0442\u043a\u0440\u044b\u0442\u0438\u0435 \u043f\u0430\u043f\u043a\u0438 \u043f\u043e\u0441\u043b\u0435 \u0443\u0441\u0442\u0430\u043d\u043e\u0432\u043a\u0438.\n\u2022 \u0418\u0433\u0440\u0430: \u0437\u0430\u043f\u043e\u043c\u0438\u043d\u0430\u044e\u0442\u0441\u044f \u0440\u0430\u0437\u043c\u0435\u0440 \u043e\u043a\u043d\u0430 \u0438 \u043f\u043e\u043b\u043d\u043e\u044d\u043a\u0440\u0430\u043d\u043d\u044b\u0439 \u0440\u0435\u0436\u0438\u043c, \u0430\u0432\u0442\u043e\u043c\u0430\u0442\u0438\u0447\u0435\u0441\u043a\u0430\u044f \u043f\u0430\u0443\u0437\u0430 \u043f\u0440\u0438 \u043f\u043e\u0442\u0435\u0440\u0435 \u0444\u043e\u043a\u0443\u0441\u0430.\n\u2022 \u041d\u043e\u043c\u0435\u0440 \u0432\u0435\u0440\u0441\u0438\u0438 \u0442\u0435\u043f\u0435\u0440\u044c \u043e\u0442\u043e\u0431\u0440\u0430\u0436\u0430\u0435\u0442\u0441\u044f \u0432 \u0443\u0441\u0442\u0430\u043d\u043e\u0432\u0449\u0438\u043a\u0435 \u0438 \u0432 \u0438\u0433\u0440\u0435.\n\u2022 \u0414\u0435\u0438\u043d\u0441\u0442\u0430\u043b\u043b\u044f\u0442\u043e\u0440 \u0431\u043e\u043b\u044c\u0448\u0435 \u043d\u0435 \u043e\u0441\u0442\u0430\u0432\u043b\u044f\u0435\u0442 \u0444\u0430\u0439\u043b\u043e\u0432.", "\u2022 Installer: Auswahl von Windows-Profilen, anpassbarer Spielstand-Ordner, 10 Sprachen.\n\u2022 Neue Optionen: Anheften an Taskleiste und Start, Ordner nach der Installation \u00f6ffnen.\n\u2022 Spiel: Fenstergr\u00f6\u00dfe und Vollbild werden gespeichert, automatische Pause bei Fokusverlust.\n\u2022 Die Versionsnummer wird jetzt im Installer und im Spiel angezeigt.\n\u2022 Das Deinstallationsprogramm hinterl\u00e4sst keine Dateien mehr.", "\u2022 \u30a4\u30f3\u30b9\u30c8\u30fc\u30e9\u30fc\uff1aWindows \u30d7\u30ed\u30d5\u30a1\u30a4\u30eb\u306e\u9078\u629e\u3001\u30bb\u30fc\u30d6\u30c7\u30fc\u30bf\u4fdd\u5b58\u5148\u306e\u5909\u66f4\u300110 \u8a00\u8a9e\u306b\u5bfe\u5fdc\u3002\n\u2022 \u65b0\u30aa\u30d7\u30b7\u30e7\u30f3\uff1a\u30bf\u30b9\u30af\u30d0\u30fc\u3068\u30b9\u30bf\u30fc\u30c8\u3078\u306e\u30d4\u30f3\u7559\u3081\u3001\u5b8c\u4e86\u6642\u306b\u30d5\u30a9\u30eb\u30c0\u30fc\u3092\u958b\u304f\u3002\n\u2022 \u30b2\u30fc\u30e0\uff1a\u30a6\u30a3\u30f3\u30c9\u30a6\u30b5\u30a4\u30ba\u3068\u30d5\u30eb\u30b9\u30af\u30ea\u30fc\u30f3\u3092\u8a18\u61b6\u3001\u30d5\u30a9\u30fc\u30ab\u30b9\u3092\u5931\u3046\u3068\u81ea\u52d5\u3067\u4e00\u6642\u505c\u6b62\u3002\n\u2022 \u30d0\u30fc\u30b8\u30e7\u30f3\u756a\u53f7\u3092\u30a4\u30f3\u30b9\u30c8\u30fc\u30e9\u30fc\u3068\u30b2\u30fc\u30e0\u306b\u8868\u793a\u3002\n\u2022 \u30a2\u30f3\u30a4\u30f3\u30b9\u30c8\u30fc\u30e9\u30fc\u304c\u30d5\u30a1\u30a4\u30eb\u3092\u6b8b\u3055\u306a\u304f\u306a\u308a\u307e\u3057\u305f\u3002", "\u2022 Instalador: sele\u00e7\u00e3o de perfis do Windows, pasta de jogos guardados personaliz\u00e1vel, 10 idiomas.\n\u2022 Novas op\u00e7\u00f5es: afixar na barra de tarefas e no ecr\u00e3 Iniciar, abrir a pasta no fim da instala\u00e7\u00e3o.\n\u2022 Jogo: o tamanho da janela e o ecr\u00e3 inteiro s\u00e3o memorizados, pausa autom\u00e1tica quando a janela perde o foco.\n\u2022 O n\u00famero da vers\u00e3o passa a ser apresentado no instalador e no jogo.\n\u2022 O desinstalador j\u00e1 n\u00e3o deixa nenhum ficheiro para tr\u00e1s.", "\u2022 \u0907\u0902\u0938\u094d\u091f\u0949\u0932\u0930: Windows \u092a\u094d\u0930\u094b\u092b\u093c\u093e\u0907\u0932 \u0915\u093e \u091a\u092f\u0928, \u092c\u0926\u0932\u0928\u0947 \u092f\u094b\u0917\u094d\u092f \u0938\u0947\u0935 \u092b\u093c\u094b\u0932\u094d\u0921\u0930, 10 \u092d\u093e\u0937\u093e\u090f\u0901\u0964\n\u2022 \u0928\u090f \u0935\u093f\u0915\u0932\u094d\u092a: \u091f\u093e\u0938\u094d\u0915\u092c\u093e\u0930 \u0914\u0930 \u0938\u094d\u091f\u093e\u0930\u094d\u091f \u0938\u094d\u0915\u094d\u0930\u0940\u0928 \u092a\u0930 \u092a\u093f\u0928, \u0907\u0902\u0938\u094d\u091f\u0949\u0932\u0947\u0936\u0928 \u0915\u0947 \u0905\u0902\u0924 \u092e\u0947\u0902 \u092b\u093c\u094b\u0932\u094d\u0921\u0930 \u0916\u094b\u0932\u0928\u093e\u0964\n\u2022 \u0917\u0947\u092e: \u0935\u093f\u0902\u0921\u094b \u0915\u093e \u0906\u0915\u093e\u0930 \u0914\u0930 \u092b\u093c\u0941\u0932\u0938\u094d\u0915\u094d\u0930\u0940\u0928 \u092f\u093e\u0926 \u0930\u0916\u0947 \u091c\u093e\u0924\u0947 \u0939\u0948\u0902, \u092b\u093c\u094b\u0915\u0938 \u0939\u091f\u0928\u0947 \u092a\u0930 \u0905\u092a\u0928\u0947-\u0906\u092a \u0935\u093f\u0930\u093e\u092e\u0964\n\u2022 \u0938\u0902\u0938\u094d\u0915\u0930\u0923 \u0938\u0902\u0916\u094d\u092f\u093e \u0905\u092c \u0907\u0902\u0938\u094d\u091f\u0949\u0932\u0930 \u0914\u0930 \u0917\u0947\u092e \u092e\u0947\u0902 \u0926\u093f\u0916\u0924\u0940 \u0939\u0948\u0964\n\u2022 \u0905\u0928\u0907\u0902\u0938\u094d\u091f\u0949\u0932\u0930 \u0905\u092c \u0915\u094b\u0908 \u092b\u093c\u093e\u0907\u0932 \u092a\u0940\u091b\u0947 \u0928\u0939\u0940\u0902 \u091b\u094b\u0921\u093c\u0924\u093e\u0964");
        }
    }

    // Donnees conservees d'une instance de l'interface a l'autre (changement de langue)
    internal static class Carry
    {
        public static bool Restart = false;
        public static bool LangChosen = false;   // langue choisie a la main ou transmise : ne plus la remplacer
        public static Dictionary<string, string> Bag = new Dictionary<string, string>();
    }

    // ==================================================================
    //  OUTILS : droits administrateur, profils, chemins, ini, config jeu
    // ==================================================================
    internal static class Elevation
    {
        public static bool IsAdmin()
        {
            try
            {
                using (System.Security.Principal.WindowsIdentity id = System.Security.Principal.WindowsIdentity.GetCurrent())
                {
                    return new System.Security.Principal.WindowsPrincipal(id).IsInRole(System.Security.Principal.WindowsBuiltInRole.Administrator);
                }
            }
            catch { return false; }
        }

        // Relance un executable avec les droits administrateur. Retourne false si l'utilisateur refuse l'UAC.
        public static bool Relaunch(string exe, string arguments)
        {
            try
            {
                ProcessStartInfo psi = new ProcessStartInfo();
                psi.FileName = exe;
                psi.Arguments = arguments;
                psi.UseShellExecute = true;
                psi.Verb = "runas";
                psi.WorkingDirectory = Path.GetTempPath();
                Process.Start(psi);
                return true;
            }
            catch (Win32Exception) { return false; }
            catch (InvalidOperationException) { return false; }
        }
    }

    internal sealed class ProfileInfo
    {
        public string Name;
        public string Path;
        public bool IsCurrent;
        public override string ToString()
        {
            return IsCurrent ? Name + "  " + Loc.T("p_current_tag") : Name;
        }
    }

    internal static class ProfileUtil
    {
        public static string CurrentPath()
        {
            return Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
        }

        public static bool SamePath(string a, string b)
        {
            if (string.IsNullOrEmpty(a) || string.IsNullOrEmpty(b)) return false;
            return string.Equals(a.TrimEnd('\\'), b.TrimEnd('\\'), StringComparison.OrdinalIgnoreCase);
        }

        public static string AppDataOf(string profilePath)
        {
            if (SamePath(profilePath, CurrentPath())) return Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData);
            return System.IO.Path.Combine(profilePath, "AppData", "Roaming");
        }

        public static List<string> DesktopDirsOf(string profilePath)
        {
            List<string> res = new List<string>();
            if (SamePath(profilePath, CurrentPath()))
            {
                res.Add(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory));
                return res;
            }
            string d1 = System.IO.Path.Combine(profilePath, "Desktop");
            string d2 = System.IO.Path.Combine(profilePath, "OneDrive", "Desktop");
            if (Directory.Exists(d1)) res.Add(d1);
            if (Directory.Exists(d2)) res.Add(d2);
            return res;
        }

        public static string StartProgramsOf(string profilePath)
        {
            if (SamePath(profilePath, CurrentPath()))
                return System.IO.Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.StartMenu), "Programs");
            return System.IO.Path.Combine(profilePath, "AppData", "Roaming", "Microsoft", "Windows", "Start Menu", "Programs");
        }

        public static List<ProfileInfo> Enumerate()
        {
            List<ProfileInfo> list = new List<ProfileInfo>();
            string current = CurrentPath();
            try
            {
                using (RegistryKey root = Registry.LocalMachine.OpenSubKey(@"SOFTWARE\Microsoft\Windows NT\CurrentVersion\ProfileList"))
                {
                    if (root != null)
                    {
                        foreach (string sid in root.GetSubKeyNames())
                        {
                            if (!sid.StartsWith("S-1-5-21-") && !sid.StartsWith("S-1-12-1-")) continue;
                            using (RegistryKey k = root.OpenSubKey(sid))
                            {
                                if (k == null) continue;
                                object v = k.GetValue("ProfileImagePath");
                                if (v == null) continue;
                                string p = Environment.ExpandEnvironmentVariables(v.ToString());
                                if (!Directory.Exists(p)) continue;
                                AddProfile(list, p, current);
                            }
                        }
                    }
                }
            }
            catch { }

            if (list.Count == 0)
            {
                try
                {
                    string usersRoot = System.IO.Path.GetDirectoryName(current);
                    if (!string.IsNullOrEmpty(usersRoot) && Directory.Exists(usersRoot))
                    {
                        foreach (string d in Directory.GetDirectories(usersRoot))
                        {
                            string n = System.IO.Path.GetFileName(d);
                            if (n.Equals("Public", StringComparison.OrdinalIgnoreCase) || n.Equals("Default", StringComparison.OrdinalIgnoreCase) ||
                                n.Equals("Default User", StringComparison.OrdinalIgnoreCase) || n.Equals("All Users", StringComparison.OrdinalIgnoreCase)) continue;
                            AddProfile(list, d, current);
                        }
                    }
                }
                catch { }
            }

            bool found = false;
            for (int i = 0; i < list.Count; i++) if (list[i].IsCurrent) found = true;
            if (!found) AddProfile(list, current, current);

            list.Sort(delegate(ProfileInfo a, ProfileInfo b)
            {
                if (a.IsCurrent != b.IsCurrent) return a.IsCurrent ? -1 : 1;
                return string.Compare(a.Name, b.Name, StringComparison.OrdinalIgnoreCase);
            });
            return list;
        }

        private static void AddProfile(List<ProfileInfo> list, string path, string current)
        {
            for (int i = 0; i < list.Count; i++) if (SamePath(list[i].Path, path)) return;
            ProfileInfo p = new ProfileInfo();
            p.Path = path.TrimEnd('\\');
            p.Name = System.IO.Path.GetFileName(p.Path);
            p.IsCurrent = SamePath(path, current);
            list.Add(p);
        }
    }

    internal static class PathUtil
    {
        // Verifie qu'on peut ecrire dans le dossier (ou dans son plus proche parent existant) sans le creer
        public static bool CanWriteTo(string dir)
        {
            try
            {
                string d = dir;
                while (!string.IsNullOrEmpty(d) && !Directory.Exists(d)) d = Path.GetDirectoryName(d);
                if (string.IsNullOrEmpty(d)) return false;
                string test = Path.Combine(d, ".lansam_w_" + Guid.NewGuid().ToString("N") + ".tmp");
                File.WriteAllText(test, "x");
                File.Delete(test);
                return true;
            }
            catch { return false; }
        }

        public static string JsonEscape(string s)
        {
            return (s ?? "").Replace("\\", "\\\\").Replace("\"", "\\\"");
        }
    }

    // Fichier install-info.ini ecrit dans le dossier d'installation
    internal sealed class InstallInfo
    {
        public int Scope = 0;                       // 0 = profil actuel, 1 = tous, 2 = certains
        public List<string> Profiles = new List<string>();
        public int Lang = -1;
        public string SavesDir = "";
        public string OrigProfile = "";

        public static InstallInfo Read(string installDir)
        {
            InstallInfo info = new InstallInfo();
            try
            {
                string file = Path.Combine(installDir, "install-info.ini");
                if (!File.Exists(file)) return info;
                foreach (string line in File.ReadAllLines(file))
                {
                    int eq = line.IndexOf('=');
                    if (eq <= 0) continue;
                    string k = line.Substring(0, eq).Trim().ToLowerInvariant();
                    string v = line.Substring(eq + 1).Trim();
                    if (k == "scope") int.TryParse(v, out info.Scope);
                    else if (k == "lang") int.TryParse(v, out info.Lang);
                    else if (k == "savesdir") info.SavesDir = v;
                    else if (k == "origprofile") info.OrigProfile = v;
                    else if (k == "profiles")
                    {
                        foreach (string p in v.Split('|')) if (p.Trim().Length > 0) info.Profiles.Add(p.Trim());
                    }
                }
            }
            catch { }
            return info;
        }

        public void Write(string installDir)
        {
            try
            {
                string[] lines = new string[]
                {
                    "scope=" + Scope,
                    "lang=" + Lang,
                    "savesdir=" + SavesDir,
                    "origprofile=" + OrigProfile,
                    "profiles=" + string.Join("|", Profiles.ToArray())
                };
                File.WriteAllLines(Path.Combine(installDir, "install-info.ini"), lines, new System.Text.UTF8Encoding(false));
            }
            catch { }
        }
    }

    // Configuration lue par le jeu : %AppData%\__NOM_JEU__\config.json
    internal static class GameConfig
    {
        public static string ReadSavesDir(string appDataRoot)
        {
            try
            {
                string file = Path.Combine(Path.Combine(appDataRoot, "__NOM_JEU__"), "config.json");
                if (!File.Exists(file)) return null;
                string txt = File.ReadAllText(file);
                System.Text.RegularExpressions.Match m = System.Text.RegularExpressions.Regex.Match(txt, "\"savesDir\"\\s*:\\s*\"((?:[^\"\\\\]|\\\\.)*)\"");
                if (!m.Success) return null;
                string v = m.Groups[1].Value.Replace("\\\\", "\u0001").Replace("\\\"", "\"").Replace("\u0001", "\\");
                return v.Trim().Length == 0 ? null : v.Trim();
            }
            catch { return null; }
        }

        public static void WriteSavesDir(string appDataRoot, string savesDirOrNull)
        {
            try
            {
                string dir = Path.Combine(appDataRoot, "__NOM_JEU__");
                string file = Path.Combine(dir, "config.json");
                if (string.IsNullOrEmpty(savesDirOrNull))
                {
                    if (File.Exists(file)) File.Delete(file);
                    return;
                }
                Directory.CreateDirectory(dir);
                File.WriteAllText(file, "{\"savesDir\":\"" + PathUtil.JsonEscape(savesDirOrNull) + "\"}", new System.Text.UTF8Encoding(false));
            }
            catch { }
        }
    }

    // ==================================================================
    //  SELECTEUR DE DOSSIER MODERNE (boite Explorateur, saisie de chemin possible)
    // ==================================================================
    internal static class FolderPicker
    {
        [ComImport, Guid("DC1C5A9C-E88A-4dde-A5A1-60F82A20AEF7")]
        private class FileOpenDialogRCW { }

        [ComImport, Guid("42f85136-db7e-439c-85f1-e4075d135fc8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        private interface IFileDialog
        {
            [PreserveSig] int Show(IntPtr parent);
            void SetFileTypes(uint cFileTypes, IntPtr rgFilterSpec);
            void SetFileTypeIndex(uint iFileType);
            void GetFileTypeIndex(out uint piFileType);
            void Advise(IntPtr pfde, out uint pdwCookie);
            void Unadvise(uint dwCookie);
            void SetOptions(uint fos);
            void GetOptions(out uint pfos);
            void SetDefaultFolder(IShellItem psi);
            void SetFolder(IShellItem psi);
            void GetFolder(out IShellItem ppsi);
            void GetCurrentSelection(out IShellItem ppsi);
            void SetFileName([MarshalAs(UnmanagedType.LPWStr)] string pszName);
            void GetFileName([MarshalAs(UnmanagedType.LPWStr)] out string pszName);
            void SetTitle([MarshalAs(UnmanagedType.LPWStr)] string pszTitle);
            void SetOkButtonLabel([MarshalAs(UnmanagedType.LPWStr)] string pszText);
            void SetFileNameLabel([MarshalAs(UnmanagedType.LPWStr)] string pszLabel);
            void GetResult(out IShellItem ppsi);
            void AddPlace(IShellItem psi, int fdap);
            void SetDefaultExtension([MarshalAs(UnmanagedType.LPWStr)] string pszDefaultExtension);
            void Close([MarshalAs(UnmanagedType.Error)] int hr);
            void SetClientGuid(ref Guid guid);
            void ClearClientData();
            void SetFilter(IntPtr pFilter);
        }

        [ComImport, Guid("43826d1e-e718-42ee-bc55-a1e261c37bfe"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        private interface IShellItem
        {
            void BindToHandler(IntPtr pbc, ref Guid bhid, ref Guid riid, out IntPtr ppv);
            void GetParent(out IShellItem ppsi);
            void GetDisplayName(uint sigdnName, out IntPtr ppszName);
            void GetAttributes(uint sfgaoMask, out uint psfgaoAttribs);
            void Compare(IShellItem psi, uint hint, out int piOrder);
        }

        [DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = false)]
        private static extern void SHCreateItemFromParsingName(string pszPath, IntPtr pbc, ref Guid riid, out IShellItem ppv);

        private const uint FOS_PICKFOLDERS = 0x00000020;
        private const uint FOS_FORCEFILESYSTEM = 0x00000040;
        private const uint FOS_PATHMUSTEXIST = 0x00000800;
        private const uint SIGDN_FILESYSPATH = 0x80058000;

        // Retourne le dossier choisi, ou null si l'utilisateur annule
        public static string Pick(IWin32Window owner, string title, string initialPath)
        {
            return ThemedFolderDialog.Pick(owner, title, initialPath);
        }

        public static string PickCom(IWin32Window owner, string title, string initialPath)
        {
            try
            {
                string r = PickModern(owner, title, initialPath);
                return r;
            }
            catch (OperationCanceledException) { return null; }
            catch (Exception)
            {
                return PickLegacy(owner, title, initialPath);
            }
        }

        private static string PickModern(IWin32Window owner, string title, string initialPath)
        {
            IFileDialog dlg = (IFileDialog)new FileOpenDialogRCW();
            try
            {
                uint opts;
                dlg.GetOptions(out opts);
                dlg.SetOptions(opts | FOS_PICKFOLDERS | FOS_FORCEFILESYSTEM | FOS_PATHMUSTEXIST);
                if (!string.IsNullOrEmpty(title)) dlg.SetTitle(title);

                string start = initialPath;
                try
                {
                    while (!string.IsNullOrEmpty(start) && !Directory.Exists(start)) start = Path.GetDirectoryName(start);
                }
                catch { start = null; }
                if (!string.IsNullOrEmpty(start))
                {
                    Guid iid = new Guid("43826d1e-e718-42ee-bc55-a1e261c37bfe");
                    IShellItem folder;
                    SHCreateItemFromParsingName(start, IntPtr.Zero, ref iid, out folder);
                    if (folder != null) dlg.SetFolder(folder);
                }

                IntPtr hwnd = (owner != null) ? owner.Handle : IntPtr.Zero;
                int hr = dlg.Show(hwnd);
                if (hr == unchecked((int)0x800704C7)) throw new OperationCanceledException();
                if (hr != 0) Marshal.ThrowExceptionForHR(hr);

                IShellItem item;
                dlg.GetResult(out item);
                IntPtr ptr;
                item.GetDisplayName(SIGDN_FILESYSPATH, out ptr);
                string path = Marshal.PtrToStringUni(ptr);
                Marshal.FreeCoTaskMem(ptr);
                return path;
            }
            finally
            {
                Marshal.ReleaseComObject(dlg);
            }
        }

        private static string PickLegacy(IWin32Window owner, string title, string initialPath)
        {
            using (FolderBrowserDialog dlg = new FolderBrowserDialog())
            {
                dlg.Description = title;
                try { if (!string.IsNullOrEmpty(initialPath) && Directory.Exists(initialPath)) dlg.SelectedPath = initialPath; } catch { }
                DialogResult r = (owner != null) ? dlg.ShowDialog(owner) : dlg.ShowDialog();
                return (r == DialogResult.OK) ? dlg.SelectedPath : null;
            }
        }
    }

    // ==================================================================
    //  EPINGLAGE (barre des taches / ecran de demarrage) - meilleur effort
    // ==================================================================
    internal static class PinUtil
    {
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        private static extern IntPtr LoadLibrary(string lpFileName);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern int LoadString(IntPtr hInstance, uint uID, System.Text.StringBuilder lpBuffer, int nBufferMax);

        public static bool PinToTaskbar(string file) { return Pin(file, 5386); }
        public static bool PinToStart(string file) { return Pin(file, 51201); }

        private static object Inv(object target, string name, BindingFlags flags, object[] args)
        {
            return target.GetType().InvokeMember(name, flags, null, target, args);
        }

        private static bool Pin(string file, uint stringId)
        {
            bool ok = false;
            Thread t = new Thread(delegate()
            {
                try
                {
                    if (!File.Exists(file)) return;
                    IntPtr lib = LoadLibrary("shell32.dll");
                    System.Text.StringBuilder sb = new System.Text.StringBuilder(260);
                    if (lib == IntPtr.Zero || LoadString(lib, stringId, sb, sb.Capacity) <= 0) return;
                    string wanted = sb.ToString().Replace("&", "").Trim();
                    if (wanted.Length == 0) return;

                    Type shellType = Type.GetTypeFromProgID("Shell.Application");
                    if (shellType == null) return;
                    object shell = Activator.CreateInstance(shellType);
                    object folder = Inv(shell, "NameSpace", BindingFlags.InvokeMethod, new object[] { Path.GetDirectoryName(file) });
                    if (folder == null) return;
                    object item = Inv(folder, "ParseName", BindingFlags.InvokeMethod, new object[] { Path.GetFileName(file) });
                    if (item == null) return;
                    object verbs = Inv(item, "Verbs", BindingFlags.InvokeMethod, null);
                    if (verbs == null) return;
                    int count = Convert.ToInt32(Inv(verbs, "Count", BindingFlags.GetProperty, null));
                    for (int i = 0; i < count; i++)
                    {
                        object verb = Inv(verbs, "Item", BindingFlags.InvokeMethod, new object[] { i });
                        if (verb == null) continue;
                        string name = Convert.ToString(Inv(verb, "Name", BindingFlags.GetProperty, null)).Replace("&", "").Trim();
                        if (string.Equals(name, wanted, StringComparison.OrdinalIgnoreCase))
                        {
                            Inv(verb, "DoIt", BindingFlags.InvokeMethod, null);
                            ok = true;
                            return;
                        }
                    }
                }
                catch { }
            });
            t.SetApartmentState(ApartmentState.STA);
            t.IsBackground = true;
            t.Start();
            t.Join(8000);
            return ok;
        }
    }

    // ==================================================================
    //  POP-UPS PERSONNALISES (remplacent MessageBox)
    // ==================================================================
    internal enum DlgIcon { None, Info, Warning, Error, Question }

    internal sealed class DarkMenuColors : ProfessionalColorTable
    {
        public override Color MenuItemSelected { get { return Color.FromArgb(38, 50, 78); } }
        public override Color MenuItemSelectedGradientBegin { get { return Color.FromArgb(38, 50, 78); } }
        public override Color MenuItemSelectedGradientEnd { get { return Color.FromArgb(38, 50, 78); } }
        public override Color MenuItemBorder { get { return Theme.Gold; } }
        public override Color MenuBorder { get { return Theme.BorderSubtle; } }
        public override Color ToolStripDropDownBackground { get { return Color.FromArgb(20, 25, 42); } }
        public override Color ImageMarginGradientBegin { get { return Color.FromArgb(20, 25, 42); } }
        public override Color ImageMarginGradientMiddle { get { return Color.FromArgb(20, 25, 42); } }
        public override Color ImageMarginGradientEnd { get { return Color.FromArgb(20, 25, 42); } }
        public override Color CheckBackground { get { return Color.FromArgb(52, 44, 24); } }
        public override Color CheckSelectedBackground { get { return Color.FromArgb(68, 56, 30); } }
    }

    internal sealed class ThemedDialog : Form
    {
        [DllImport("user32.dll")]
        private static extern bool ReleaseCapture();

        [DllImport("user32.dll")]
        private static extern IntPtr SendMessage(IntPtr hWnd, int msg, int wParam, int lParam);

        private const int DialogWidth = 480;

        private DlgIcon _icon;
        private Color _accent;
        private FrameTimer _fade;
        private float _t;
        private DialogResult _primaryResult = DialogResult.OK;
        private DialogResult _secondaryResult = DialogResult.Cancel;
        private bool _hasSecondary;
        private int _headerBottom;

        private ThemedDialog(string title, string message, DlgIcon icon, int buttons, Control body, int bodyHeight)
        {
            _icon = icon;
            switch (icon)
            {
                case DlgIcon.Error: _accent = Theme.Danger; break;
                case DlgIcon.Warning: _accent = Theme.Gold; break;
                case DlgIcon.Question: _accent = Theme.BlueAccent; break;
                default: _accent = Theme.BlueAccent; break;
            }

            AutoScaleDimensions = new SizeF(96F, 96F);
            AutoScaleMode = AutoScaleMode.Dpi;
            FormBorderStyle = FormBorderStyle.None;
            ShowInTaskbar = false;
            BackColor = Theme.BgWindow;
            ForeColor = Theme.TextPrimary;
            Font = new Font(Loc.FontName, 9.5f);
            DoubleBuffered = true;
            Opacity = 0d;

            int textX = (icon == DlgIcon.None) ? 24 : 82;
            int textW = DialogWidth - textX - 24;

            Label lblTitle = new Label();
            lblTitle.Text = title;
            lblTitle.ForeColor = Theme.GoldBright;
            lblTitle.Font = new Font(Loc.FontName, 12f, FontStyle.Bold);
            lblTitle.AutoSize = false;
            lblTitle.AutoEllipsis = true;
            lblTitle.BackColor = Color.Transparent;
            lblTitle.Location = new Point(textX, 22);
            lblTitle.Size = new Size(textW, 26);
            lblTitle.MouseDown += DragStart;
            Controls.Add(lblTitle);

            Label lblMsg = new Label();
            lblMsg.Text = message;
            lblMsg.ForeColor = Theme.TextPrimary;
            lblMsg.Font = new Font(Loc.FontName, 9.5f);
            lblMsg.BackColor = Color.Transparent;
            lblMsg.AutoSize = false;
            int msgH = lblMsg.GetPreferredSize(new Size(textW, 0)).Height + 4;
            if (msgH < 22) msgH = 22;
            lblMsg.Location = new Point(textX, 56);
            lblMsg.Size = new Size(textW, msgH);
            lblMsg.MouseDown += DragStart;
            Controls.Add(lblMsg);

            int y = 56 + msgH;
            if (icon != DlgIcon.None && y < 22 + 40 + 8) y = 22 + 40 + 8;
            _headerBottom = y;

            if (body != null)
            {
                y += 14;
                body.Location = new Point(24, y);
                body.Size = new Size(DialogWidth - 48, bodyHeight);
                Controls.Add(body);
                y += bodyHeight;
            }

            y += 22;

            // 0 = OK, 1 = Oui/Non, 2 = OK/Annuler
            ModernButton primary;
            string primaryText = (buttons == 1) ? Loc.T("b_yes") : Loc.T("b_ok");
            primary = new ModernButton(primaryText, Color.FromArgb(68, 42, 24), Color.FromArgb(95, 58, 32), Theme.Gold, Theme.GoldBright);
            primary.Size = new Size(118, 36);
            primary.Location = new Point(DialogWidth - 24 - 118, y);
            _primaryResult = (buttons == 1) ? DialogResult.Yes : DialogResult.OK;
            primary.Click += delegate { DialogResult = _primaryResult; };
            Controls.Add(primary);

            if (buttons != 0)
            {
                _hasSecondary = true;
                string secText = (buttons == 1) ? Loc.T("b_no") : Loc.T("b_cancel");
                ModernButton secondary = new ModernButton(secText, Color.FromArgb(26, 34, 54), Color.FromArgb(38, 50, 78), Color.FromArgb(82, 108, 158), Color.FromArgb(205, 224, 248));
                secondary.Size = new Size(118, 36);
                secondary.Location = new Point(DialogWidth - 24 - 118 - 10 - 118, y);
                _secondaryResult = (buttons == 1) ? DialogResult.No : DialogResult.Cancel;
                secondary.Click += delegate { DialogResult = _secondaryResult; };
                Controls.Add(secondary);
            }

            ClientSize = new Size(DialogWidth, y + 36 + 22);
        }

        private void DragStart(object sender, MouseEventArgs e)
        {
            if (e.Button == MouseButtons.Left)
            {
                ReleaseCapture();
                SendMessage(Handle, 0xA1, 0x2, 0);
            }
        }

        protected override void OnMouseDown(MouseEventArgs e)
        {
            base.OnMouseDown(e);
            DragStart(this, e);
        }

        protected override bool ProcessCmdKey(ref Message msg, Keys keyData)
        {
            if (keyData == Keys.Enter) { DialogResult = _primaryResult; return true; }
            if (keyData == Keys.Escape) { DialogResult = _hasSecondary ? _secondaryResult : _primaryResult; return true; }
            return base.ProcessCmdKey(ref msg, keyData);
        }

        protected override void OnShown(EventArgs e)
        {
            base.OnShown(e);
            _t = 0f;
            _fade = new FrameTimer();
            _fade.Tick += delegate(float dt)
            {
                if (IsDisposed) { if (_fade != null) _fade.Stop(); return; }
                _t += dt / 0.18f;
                if (_t >= 1f)
                {
                    Opacity = 1d;
                    if (_fade != null) _fade.Stop();
                    return;
                }
                Opacity = Anim.EaseOutCubic(_t);
            };
            _fade.Start();
        }

        protected override void OnFormClosed(FormClosedEventArgs e)
        {
            if (_fade != null) { _fade.Stop(); _fade.Dispose(); _fade = null; }
            base.OnFormClosed(e);
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            base.OnPaint(e);
            Graphics g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            using (Pen border = new Pen(Color.FromArgb(120, Theme.Gold), 1.2f))
                g.DrawRectangle(border, 0, 0, Width - 1, Height - 1);

            if (_icon != DlgIcon.None)
            {
                Rectangle r = new Rectangle(24, 22, 42, 42);
                using (SolidBrush fill = new SolidBrush(Color.FromArgb(46, _accent)))
                    g.FillEllipse(fill, r);
                using (Pen ring = new Pen(_accent, 2f))
                    g.DrawEllipse(ring, r);
                string glyph = "i";
                if (_icon == DlgIcon.Warning) glyph = "!";
                else if (_icon == DlgIcon.Error) glyph = "\u2715";
                else if (_icon == DlgIcon.Question) glyph = "?";
                using (Font f = new Font(Loc.FontName, 15f, FontStyle.Bold))
                using (SolidBrush b = new SolidBrush(_accent))
                using (StringFormat sf = new StringFormat())
                {
                    sf.Alignment = StringAlignment.Center;
                    sf.LineAlignment = StringAlignment.Center;
                    g.TextRenderingHint = System.Drawing.Text.TextRenderingHint.AntiAliasGridFit;
                    g.DrawString(glyph, f, b, new RectangleF(r.X, r.Y - 1, r.Width, r.Height), sf);
                }
            }
        }

        // ---------- API statique ----------
        public static void ShowInfo(IWin32Window owner, string title, string message, DlgIcon icon)
        {
            using (ThemedDialog d = Create(owner, title, message, icon, 0, null, 0))
                d.ShowDialog(owner);
        }

        public static bool Ask(IWin32Window owner, string title, string message, DlgIcon icon)
        {
            using (ThemedDialog d = Create(owner, title, message, icon, 1, null, 0))
                return d.ShowDialog(owner) == DialogResult.Yes;
        }

        private static ThemedDialog Create(IWin32Window owner, string title, string message, DlgIcon icon, int buttons, Control body, int bodyHeight)
        {
            ThemedDialog d = new ThemedDialog(title, message, icon, buttons, body, bodyHeight);
            d.StartPosition = (owner is Form) ? FormStartPosition.CenterParent : FormStartPosition.CenterScreen;
            return d;
        }

        // Liste de profils Windows a cocher. Retourne null si annule.
        public static List<string> PickProfiles(IWin32Window owner, string title, string description, List<ProfileInfo> all, List<string> preselected)
        {
            List<string> state = new List<string>(preselected);
            if (state.Count == 0)
                for (int i = 0; i < all.Count; i++) if (all[i].IsCurrent) state.Add(all[i].Path);

            while (true)
            {
                CheckedListBox lb = new CheckedListBox();
                lb.BorderStyle = BorderStyle.None;
                lb.BackColor = Color.FromArgb(10, 13, 22);
                lb.ForeColor = Theme.TextPrimary;
                lb.Font = new Font(Loc.FontName, 10f);
                lb.CheckOnClick = true;
                lb.IntegralHeight = false;
                lb.HorizontalScrollbar = false;
                for (int i = 0; i < all.Count; i++)
                {
                    bool on = false;
                    for (int j = 0; j < state.Count; j++) if (ProfileUtil.SamePath(state[j], all[i].Path)) on = true;
                    lb.Items.Add(all[i], on);
                }

                DialogResult r;
                List<string> chosen = new List<string>();
                using (ThemedDialog d = Create(owner, title, description, DlgIcon.Question, 2, lb, 170))
                {
                    r = d.ShowDialog(owner);
                    foreach (object o in lb.CheckedItems) chosen.Add(((ProfileInfo)o).Path);
                }

                if (r != DialogResult.OK) return null;
                if (chosen.Count == 0)
                {
                    ShowInfo(owner, title, Loc.T("d_profiles_none"), DlgIcon.Warning);
                    state = chosen;
                    continue;
                }
                return chosen;
            }
        }
    }

    // ==================================================================
    //  ANIMATION DE LANCEMENT (affichee jusqu'a l'ouverture du jeu)
    // ==================================================================
    internal sealed class LaunchOverlay : Control
    {
        private FrameTimer _ft;
        private float _time;
        private Bitmap _logo;
        private string _text;

        public LaunchOverlay(Bitmap logo, string text)
        {
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint |
                     ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw, true);
            BackColor = Theme.BgWindow;
            _logo = logo;
            _text = text;
            _ft = new FrameTimer();
            _ft.Tick += OnFrame;
        }

        public void Begin()
        {
            _time = 0f;
            Visible = true;
            BringToFront();
            _ft.Start();
        }

        public void End()
        {
            if (_ft != null) _ft.Stop();
        }

        private void OnFrame(float dt)
        {
            _time += dt;
            Invalidate();
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            g.Clear(Theme.BgWindow);
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.InterpolationMode = InterpolationMode.HighQualityBicubic;
            g.TextRenderingHint = System.Drawing.Text.TextRenderingHint.AntiAliasGridFit;

            float fade = Anim.EaseOutCubic(Math.Min(1f, _time / 0.45f));
            float cx = Width / 2f;
            float cy = Height / 2f - 18f;

            // Ondes concentriques
            for (int k = 0; k < 3; k++)
            {
                float p = (_time * 0.55f + k / 3f) % 1f;
                float rad = 44f + 70f * p;
                int a = (int)(70f * (1f - p) * fade);
                if (a <= 0) continue;
                using (Pen pen = new Pen(Color.FromArgb(a, Theme.Gold), 1.6f))
                    g.DrawEllipse(pen, cx - rad, cy - rad, rad * 2f, rad * 2f);
            }

            // Logo qui "respire"
            if (_logo != null)
            {
                float pulse = 1f + 0.035f * (float)Math.Sin(_time * 3.2f);
                float size = 64f * pulse;
                ColorMatrix cm = new ColorMatrix();
                cm.Matrix33 = fade;
                using (ImageAttributes ia = new ImageAttributes())
                {
                    ia.SetColorMatrix(cm);
                    g.DrawImage(_logo, new Rectangle((int)(cx - size / 2f), (int)(cy - size / 2f), (int)size, (int)size),
                        0, 0, _logo.Width, _logo.Height, GraphicsUnit.Pixel, ia);
                }
            }

            // Spinner a points avec traine
            const int dots = 12;
            float head = (_time * 1.25f * dots) % dots;
            float ringR = 58f;
            for (int i = 0; i < dots; i++)
            {
                float d = head - i;
                if (d < 0) d += dots;
                float inten = 1f - d / dots;
                inten = inten * inten;
                double ang = (i / (double)dots) * Math.PI * 2.0 - Math.PI / 2.0;
                float px = cx + ringR * (float)Math.Cos(ang);
                float py = cy + ringR * (float)Math.Sin(ang);
                float r = 2.2f + 3.4f * inten;
                int a = (int)((40f + 215f * inten) * fade);
                Color c = Anim.Lerp(Theme.Gold, Theme.GoldBright, inten);
                using (SolidBrush b = new SolidBrush(Color.FromArgb(Math.Max(0, Math.Min(255, a)), c)))
                    g.FillEllipse(b, px - r, py - r, r * 2f, r * 2f);
            }

            // Texte
            using (Font f = new Font(Loc.FontName, 11f))
            using (SolidBrush b = new SolidBrush(Color.FromArgb((int)(235f * fade), Theme.TextPrimary)))
            using (StringFormat sf = new StringFormat())
            {
                sf.Alignment = StringAlignment.Center;
                sf.LineAlignment = StringAlignment.Near;
                g.DrawString(_text, f, b, new RectangleF(10, cy + ringR + 26f, Width - 20, 40), sf);
            }
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing && _ft != null) { _ft.Stop(); _ft.Dispose(); _ft = null; }
            base.Dispose(disposing);
        }
    }


    // ==================================================================
    //  SELECTEUR DE DOSSIER INTEGRE (arbre des dossiers + saisie du chemin)
    // ==================================================================
    internal sealed class ThemedFolderDialog : Form
    {
        [DllImport("user32.dll")]
        private static extern bool ReleaseCapture();

        [DllImport("user32.dll")]
        private static extern IntPtr SendMessage(IntPtr hWnd, int msg, int wParam, int lParam);

        private const string DummyTag = "\u0001dummy";
        private TreeView _tree;
        private TextBox _txt;
        private string _initial;
        private string _result;

        public static string Pick(IWin32Window owner, string title, string initialPath)
        {
            using (ThemedFolderDialog d = new ThemedFolderDialog(title, initialPath))
            {
                d.StartPosition = (owner is Form) ? FormStartPosition.CenterParent : FormStartPosition.CenterScreen;
                DialogResult r = d.ShowDialog(owner);
                return (r == DialogResult.OK) ? d._result : null;
            }
        }

        private ThemedFolderDialog(string title, string initialPath)
        {
            _initial = initialPath;
            AutoScaleDimensions = new SizeF(96F, 96F);
            AutoScaleMode = AutoScaleMode.Dpi;
            FormBorderStyle = FormBorderStyle.None;
            ShowInTaskbar = false;
            BackColor = Theme.BgWindow;
            ForeColor = Theme.TextPrimary;
            Font = new Font(Loc.FontName, 9.5f);
            DoubleBuffered = true;
            ClientSize = new Size(560, 458);

            Label lblTitle = new Label();
            lblTitle.Text = title;
            lblTitle.ForeColor = Theme.GoldBright;
            lblTitle.Font = new Font(Loc.FontName, 12f, FontStyle.Bold);
            lblTitle.AutoSize = false;
            lblTitle.AutoEllipsis = true;
            lblTitle.BackColor = Color.Transparent;
            lblTitle.Location = new Point(24, 18);
            lblTitle.Size = new Size(512, 26);
            lblTitle.MouseDown += DragStart;
            Controls.Add(lblTitle);

            Label lblSel = new Label();
            lblSel.Text = Loc.T("l_selected_folder");
            lblSel.ForeColor = Theme.TextMuted;
            lblSel.Font = new Font(Loc.FontName, 8.4f);
            lblSel.AutoSize = false;
            lblSel.BackColor = Color.Transparent;
            lblSel.Location = new Point(24, 54);
            lblSel.Size = new Size(512, 16);
            Controls.Add(lblSel);

            Panel wrap = new Panel();
            wrap.Location = new Point(24, 72);
            wrap.Size = new Size(512, 34);
            wrap.BackColor = Color.FromArgb(10, 13, 22);
            wrap.Paint += (s, e) =>
            {
                using (Pen p = new Pen(Theme.BorderSubtle, 1f))
                    e.Graphics.DrawRectangle(p, 0, 0, wrap.Width - 1, wrap.Height - 1);
            };
            Controls.Add(wrap);

            _txt = new TextBox();
            _txt.BorderStyle = BorderStyle.None;
            _txt.BackColor = Color.FromArgb(10, 13, 22);
            _txt.ForeColor = Theme.TextPrimary;
            _txt.Font = new Font(Loc.FontName, 9.5f);
            _txt.Location = new Point(10, 8);
            _txt.Size = new Size(492, 20);
            _txt.Text = initialPath ?? "";
            wrap.Controls.Add(_txt);

            Panel treeWrap = new Panel();
            treeWrap.Location = new Point(24, 118);
            treeWrap.Size = new Size(512, 270);
            treeWrap.BackColor = Color.FromArgb(10, 13, 22);
            treeWrap.Padding = new Padding(1);
            treeWrap.Paint += (s, e) =>
            {
                using (Pen p = new Pen(Theme.BorderSubtle, 1f))
                    e.Graphics.DrawRectangle(p, 0, 0, treeWrap.Width - 1, treeWrap.Height - 1);
            };
            Controls.Add(treeWrap);

            _tree = new TreeView();
            _tree.Dock = DockStyle.Fill;
            _tree.BorderStyle = BorderStyle.None;
            _tree.BackColor = Color.FromArgb(10, 13, 22);
            _tree.ForeColor = Theme.TextPrimary;
            _tree.Font = new Font(Loc.FontName, 10f);
            _tree.ShowLines = false;
            _tree.ShowRootLines = true;
            _tree.FullRowSelect = true;
            _tree.HideSelection = false;
            _tree.ItemHeight = 24;
            _tree.Indent = 18;
            _tree.BeforeExpand += (s, e) => Populate(e.Node);
            _tree.AfterSelect += (s, e) =>
            {
                string p = e.Node.Tag as string;
                if (p != null && p != DummyTag) _txt.Text = p;
            };
            treeWrap.Controls.Add(_tree);

            ModernButton ok = new ModernButton(Loc.T("b_ok"), Color.FromArgb(68, 42, 24), Color.FromArgb(95, 58, 32), Theme.Gold, Theme.GoldBright);
            ok.Size = new Size(118, 36);
            ok.Location = new Point(560 - 24 - 118, 404);
            ok.Click += (s, e) => Valider();
            Controls.Add(ok);

            ModernButton cancel = new ModernButton(Loc.T("b_cancel"), Color.FromArgb(26, 34, 54), Color.FromArgb(38, 50, 78), Color.FromArgb(82, 108, 158), Color.FromArgb(205, 224, 248));
            cancel.Size = new Size(118, 36);
            cancel.Location = new Point(560 - 24 - 118 - 10 - 118, 404);
            cancel.Click += (s, e) => { DialogResult = DialogResult.Cancel; };
            Controls.Add(cancel);

            RemplirRacines();
        }

        private void Valider()
        {
            string t = (_txt.Text ?? "").Trim().Trim('"');
            if (t.Length == 0) return;
            try { t = Environment.ExpandEnvironmentVariables(t); } catch { }
            _result = t;
            DialogResult = DialogResult.OK;
        }

        private static TreeNode MakeNode(string text, string path)
        {
            TreeNode n = new TreeNode(text);
            n.Tag = path;
            TreeNode dummy = new TreeNode("");
            dummy.Tag = DummyTag;
            n.Nodes.Add(dummy);
            return n;
        }

        private void RemplirRacines()
        {
            try
            {
                string desktop = Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
                if (!string.IsNullOrEmpty(desktop) && Directory.Exists(desktop)) _tree.Nodes.Add(MakeNode(Loc.T("l_desktop"), desktop));
                string docs = Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments);
                if (!string.IsNullOrEmpty(docs) && Directory.Exists(docs)) _tree.Nodes.Add(MakeNode(Loc.T("l_documents"), docs));
            }
            catch { }

            try
            {
                foreach (DriveInfo di in DriveInfo.GetDrives())
                {
                    try
                    {
                        if (di.DriveType == DriveType.CDRom) continue;
                        if (!di.IsReady) continue;
                        string label = di.Name.TrimEnd('\\');
                        string vol = "";
                        try { vol = di.VolumeLabel; } catch { }
                        if (!string.IsNullOrEmpty(vol)) label = label + "  (" + vol + ")";
                        _tree.Nodes.Add(MakeNode(label, di.Name));
                    }
                    catch { }
                }
            }
            catch { }
        }

        private void Populate(TreeNode node)
        {
            if (node.Nodes.Count != 1) return;
            string first = node.Nodes[0].Tag as string;
            if (first != DummyTag) return;
            node.Nodes.Clear();
            string p = node.Tag as string;
            if (string.IsNullOrEmpty(p)) return;
            try
            {
                string[] dirs = Directory.GetDirectories(p);
                Array.Sort(dirs, StringComparer.OrdinalIgnoreCase);
                for (int i = 0; i < dirs.Length; i++)
                {
                    try
                    {
                        FileAttributes a = File.GetAttributes(dirs[i]);
                        if ((a & FileAttributes.Hidden) != 0 || (a & FileAttributes.System) != 0) continue;
                    }
                    catch { continue; }
                    node.Nodes.Add(MakeNode(Path.GetFileName(dirs[i]), dirs[i]));
                }
            }
            catch { }
        }

        private void SelectPath(string path)
        {
            try
            {
                if (string.IsNullOrEmpty(path)) return;
                string existing = Path.GetFullPath(Environment.ExpandEnvironmentVariables(path)).TrimEnd('\\');
                while (!string.IsNullOrEmpty(existing) && !Directory.Exists(existing + "\\"))
                    existing = Path.GetDirectoryName(existing);
                if (string.IsNullOrEmpty(existing)) return;

                string root = Path.GetPathRoot(existing + "\\");
                TreeNode cur = null;
                foreach (TreeNode n in _tree.Nodes)
                {
                    string tp = n.Tag as string;
                    if (tp != null && string.Equals(tp.TrimEnd('\\'), root.TrimEnd('\\'), StringComparison.OrdinalIgnoreCase)) { cur = n; break; }
                }
                if (cur == null) return;

                string rest = existing.Length > root.TrimEnd('\\').Length ? existing.Substring(root.TrimEnd('\\').Length) : "";
                string[] parts = rest.Split(new char[] { '\\' }, StringSplitOptions.RemoveEmptyEntries);
                for (int i = 0; i < parts.Length; i++)
                {
                    Populate(cur);
                    cur.Expand();
                    TreeNode next = null;
                    foreach (TreeNode c in cur.Nodes)
                    {
                        if (string.Equals(c.Text, parts[i], StringComparison.OrdinalIgnoreCase)) { next = c; break; }
                    }
                    if (next == null) break;
                    cur = next;
                }
                _tree.SelectedNode = cur;
                cur.EnsureVisible();
            }
            catch { }
        }

        protected override void OnShown(EventArgs e)
        {
            base.OnShown(e);
            SelectPath(_initial);
            _txt.Text = _initial ?? "";
            _txt.Focus();
            _txt.SelectionStart = _txt.Text.Length;
        }

        private void DragStart(object sender, MouseEventArgs e)
        {
            if (e.Button == MouseButtons.Left)
            {
                ReleaseCapture();
                SendMessage(Handle, 0xA1, 0x2, 0);
            }
        }

        protected override void OnMouseDown(MouseEventArgs e)
        {
            base.OnMouseDown(e);
            DragStart(this, e);
        }

        protected override bool ProcessCmdKey(ref Message msg, Keys keyData)
        {
            if (keyData == Keys.Enter) { Valider(); return true; }
            if (keyData == Keys.Escape) { DialogResult = DialogResult.Cancel; return true; }
            return base.ProcessCmdKey(ref msg, keyData);
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            base.OnPaint(e);
            using (Pen border = new Pen(Color.FromArgb(120, Theme.Gold), 1.2f))
                e.Graphics.DrawRectangle(border, 0, 0, Width - 1, Height - 1);
        }
    }

    // ==================================================================
    //  CONFIGURATION REQUISE (Windows, espace disque)
    // ==================================================================
    internal static class Prereq
    {
        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
        private struct OSVERSIONINFOEX
        {
            public int dwOSVersionInfoSize;
            public int dwMajorVersion;
            public int dwMinorVersion;
            public int dwBuildNumber;
            public int dwPlatformId;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)]
            public string szCSDVersion;
            public ushort wServicePackMajor;
            public ushort wServicePackMinor;
            public ushort wSuiteMask;
            public byte wProductType;
            public byte wReserved;
        }

        [DllImport("ntdll.dll")]
        private static extern int RtlGetVersion(ref OSVERSIONINFOEX info);

        private static long _payload = -1;

        public static Version OsVersion()
        {
            try
            {
                OSVERSIONINFOEX v = new OSVERSIONINFOEX();
                v.dwOSVersionInfoSize = Marshal.SizeOf(typeof(OSVERSIONINFOEX));
                if (RtlGetVersion(ref v) == 0) return new Version(v.dwMajorVersion, v.dwMinorVersion, v.dwBuildNumber);
            }
            catch { }
            return Environment.OSVersion.Version;
        }

        // Electron 31 : Windows 10 minimum
        public static bool OsSupported(out string message)
        {
            Version v = OsVersion();
            if (v.Major >= 10) { message = null; return true; }
            message = Loc.T("e_winver", "__NOM_JEU__", "Windows " + v.ToString());
            return false;
        }

        public static long PayloadBytes()
        {
            if (_payload >= 0) return _payload;
            long total = 0;
            try
            {
                using (Stream s = Assembly.GetExecutingAssembly().GetManifestResourceStream("Lansam.game.zip"))
                {
                    if (s != null)
                    {
                        using (ZipArchive za = new ZipArchive(s, ZipArchiveMode.Read))
                        {
                            foreach (ZipArchiveEntry en in za.Entries) total += en.Length;
                        }
                    }
                }
            }
            catch { total = 0; }
            _payload = total;
            return _payload;
        }

        public static bool DiskOk(string targetDir, out string message)
        {
            message = null;
            try
            {
                long need = PayloadBytes();
                if (need <= 0) return true;
                need += need / 20 + 20L * 1024 * 1024;
                string root = Path.GetPathRoot(Path.GetFullPath(targetDir));
                if (string.IsNullOrEmpty(root) || root.StartsWith("\\\\")) return true;
                DriveInfo di = new DriveInfo(root);
                long free = di.AvailableFreeSpace;
                if (free < need)
                {
                    message = Loc.T("e_space_detail", root.TrimEnd('\\'), free / (1024 * 1024), need / (1024 * 1024));
                    return false;
                }
            }
            catch { }
            return true;
        }
    }

    internal sealed class IntegrityException : Exception
    {
        public IntegrityException(string message) : base(message) { }
    }

    // ==================================================================
    //  LIGNE DE COMMANDE / INSTALLATION SILENCIEUSE
    // ==================================================================
    internal static class ConsoleUtil
    {
        [DllImport("kernel32.dll")]
        private static extern bool AttachConsole(int dwProcessId);

        private static bool _attached = false;

        public static void Write(string line)
        {
            try
            {
                if (!_attached) { _attached = true; AttachConsole(-1); }
                Console.WriteLine(line);
            }
            catch { }
        }
    }

    internal sealed class SilentOptions
    {
        public bool Silent;
        public bool Help;
        public bool Uninstall;
        public bool Repair;
        public bool DeleteSaves;
        public bool AllUsers;
        public bool NoDesktop;
        public bool NoStartMenu;
        public bool Taskbar;
        public bool StartPin;
        public string Dir;
        public string Saves;
        public string Lang;
        public string Log;

        public const string UsageText =
            "__NOM_JEU__ Setup - command line\n\n" +
            "/S                 silent mode (no window)\n" +
            "/D=<folder>        installation folder\n" +
            "/lang=<code>       fr en zh es ar ru de ja pt hi\n" +
            "/saves=<folder>    saves folder\n" +
            "/allusers          install for all profiles (administrator)\n" +
            "/nodesktop  /nostartmenu  /taskbar  /startpin\n" +
            "/repair            repair or update the existing installation\n" +
            "/uninstall         uninstall (saves are kept)\n" +
            "/deletesaves       with /uninstall: also delete the saves\n" +
            "/log=<file>        write a log file\n\n" +
            "Exit codes: 0 OK, 1 error, 2 invalid parameters,\n" +
            "3 requirements not met, 4 integrity check failed,\n" +
            "740 administrator rights required, 1618 already running.";

        public static SilentOptions Parse(string[] argv)
        {
            SilentOptions o = new SilentOptions();
            for (int i = 1; i < argv.Length; i++)
            {
                string a = argv[i];
                if (string.IsNullOrEmpty(a)) continue;
                if (a[0] != '/' && a[0] != '-') continue;
                string body = a.TrimStart('/', '-');
                string name = body;
                string val = null;
                int eq = body.IndexOf('=');
                if (eq >= 0) { name = body.Substring(0, eq); val = body.Substring(eq + 1).Trim('"'); }
                switch (name.ToLowerInvariant())
                {
                    case "s": case "silent": case "quiet": o.Silent = true; break;
                    case "?": case "help": o.Help = true; break;
                    case "d": case "dir": o.Dir = val; break;
                    case "lang": if (val != null) o.Lang = val; break;
                    case "saves": o.Saves = val; break;
                    case "log": o.Log = val; break;
                    case "allusers": o.AllUsers = true; break;
                    case "nodesktop": o.NoDesktop = true; break;
                    case "nostartmenu": o.NoStartMenu = true; break;
                    case "taskbar": o.Taskbar = true; break;
                    case "startpin": o.StartPin = true; break;
                    case "repair": o.Repair = true; break;
                    case "uninstall": o.Uninstall = true; break;
                    case "deletesaves": o.DeleteSaves = true; break;
                }
            }
            return o;
        }
    }

    internal enum SetupScreenState
    {
        FreshInstall,
        FreshInstallOptions,
        MaintenanceMenu,
        MaintenanceUninstallOptions
    }

    [ComImport, Guid("00021401-0000-0000-C000-000000000046")]
    internal class ShellLinkObject { }

    // L'ordre des methodes doit rester celui de l'interface Windows
    [ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("000214F9-0000-0000-C000-000000000046")]
    internal interface IShellLinkW
    {
        void GetPath([Out, MarshalAs(UnmanagedType.LPWStr)] System.Text.StringBuilder file, int max, IntPtr findData, uint flags);
        void GetIDList(out IntPtr idList);
        void SetIDList(IntPtr idList);
        void GetDescription([Out, MarshalAs(UnmanagedType.LPWStr)] System.Text.StringBuilder name, int max);
        void SetDescription([MarshalAs(UnmanagedType.LPWStr)] string name);
        void GetWorkingDirectory([Out, MarshalAs(UnmanagedType.LPWStr)] System.Text.StringBuilder dir, int max);
        void SetWorkingDirectory([MarshalAs(UnmanagedType.LPWStr)] string dir);
        void GetArguments([Out, MarshalAs(UnmanagedType.LPWStr)] System.Text.StringBuilder args, int max);
        void SetArguments([MarshalAs(UnmanagedType.LPWStr)] string args);
        void GetHotkey(out short hotkey);
        void SetHotkey(short hotkey);
        void GetShowCmd(out int showCmd);
        void SetShowCmd(int showCmd);
        void GetIconLocation([Out, MarshalAs(UnmanagedType.LPWStr)] System.Text.StringBuilder path, int max, out int index);
        void SetIconLocation([MarshalAs(UnmanagedType.LPWStr)] string path, int index);
        void SetRelativePath([MarshalAs(UnmanagedType.LPWStr)] string path, uint reserved);
        void Resolve(IntPtr hwnd, uint flags);
        void SetPath([MarshalAs(UnmanagedType.LPWStr)] string file);
    }

    internal enum WorkerOperation
    {
        Install,
        Repair,
        UninstallKeepSaves,
        UninstallDeleteAll
    }

    public class SetupForm : Form
    {
        private const string AppName = "__NOM_JEU__";
        private const string AppVersion = "__VERSION_JEU__";
        private const string AppPublisher = "__EDITEUR_JEU__";

        [DllImport("user32.dll")]
        private static extern bool ReleaseCapture();

        [DllImport("user32.dll")]
        private static extern IntPtr SendMessage(IntPtr hWnd, int msg, int wParam, int lParam);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern uint PrivateExtractIcons(string szFileName, int nIconIndex, int cxIcon, int cyIcon, IntPtr[] phicon, uint[] piconid, uint nIcons, uint flags);

        [DllImport("user32.dll", SetLastError = true)]
        private static extern bool DestroyIcon(IntPtr hIcon);

        private static Icon ChargerIconeHauteResolution(string exePath, int taille)
        {
            try
            {
                IntPtr[] handles = new IntPtr[1] { IntPtr.Zero };
                uint[] ids = new uint[1] { 0 };
                uint count = PrivateExtractIcons(exePath, 0, taille, taille, handles, ids, 1, 0);
                if (count > 0 && handles[0] != IntPtr.Zero)
                {
                    Icon icon = (Icon)Icon.FromHandle(handles[0]).Clone();
                    DestroyIcon(handles[0]);
                    return icon;
                }
            }
            catch { }
            try { return Icon.ExtractAssociatedIcon(exePath); }
            catch { return null; }
        }

#if UNINSTALLER
        private const bool IsUninstallerBuild = true;
#else
        private const bool IsUninstallerBuild = false;
#endif

        private Label btnCloseWin;
        private Label btnLang;
        private Panel barreTitre;
        private Panel entete;
        private Label lblWinTitle;
        private Label lblVersionPill;
        private ModernButton btnNotes;
        private FadingLabel lblHeaderBadge;
        private FadingLabel lblHeaderTitle;
        private FadingLabel lblHeaderSub;

        // Page 1 : emplacements et profils
        private Panel pnlInstallView;
        private TextBox txtPath;
        private ModernButton btnBrowse;
        private TextBox txtSaves;
        private ModernButton btnSavesBrowse;
        private ModernButton btnSavesDefault;
        private RadioButton radScopeCurrent;
        private RadioButton radScopeAll;
        private RadioButton radScopeSome;
        private ModernButton btnChooseProfiles;
        private Label lblProfilesCount;

        // Page 2 : options
        private Panel pnlOptionsView;
        private CheckBox chkDesktop;
        private CheckBox chkStartMenu;
        private CheckBox chkTaskbar;
        private CheckBox chkStartPin;
        private CheckBox chkOpenFolder;

        private Panel pnlMaintenanceView;
        private OptionCard cardRepair;
        private OptionCard cardUninstall;
        private bool maintenanceRepairSelected = true;

        private Panel pnlUninstallOptionsView;
        private OptionCard cardKeepSaves;
        private OptionCard cardDeleteAll;
        private bool uninstallKeepSavesSelected = true;

        private FadingLabel lblStatus;
        private ModernProgressBar progressBar;
        private ModernButton btnSecondary;
        private ModernButton btnPrimary;
        private BackgroundWorker worker;

        private SetupScreenState currentState;
        private bool operationCompleted = false;
        private string completedGameExe = null;
        private bool completedOpenFolder = false;
        private string completedTargetDir = null;
        private bool lancementEnCours = false;
        private LaunchOverlay launchOverlay;

        private string existingInstallDir = null;
        private string existingVersion = null;
        private string origProfilePath;
        private string activeAppDataDir;
        private string defaultSavesDir;
        private string activeSavesDir;
        private string backupRootDir;
        private string backupSavesDir;
        private string localStorageDir;
        private string backupLocalStorageDir;
        private int preservedBackupCount = 0;

        private string pendingTargetDir = null;
        private List<string> selectedProfiles = new List<string>();
        private List<ProfileInfo> allProfiles = null;
        private bool autoStartInstall = false;
        private string fromTempInstallDir = null;
        private bool updateMode = false;
        private bool downgradeMode = false;
        private bool lastWasUpdate = false;
        private string resumeMode = null;   // repair | keep | all : etape a reprendre apres relance en administrateur
        private string selfTempDir = null;

        private ProgressAnimationPanel progressAnimPanel;
        private CompletionAnimationPanel animationPanel;
        private FrameTimer animationTimer;
        private FrameTimer openTimer;
        private float openT;
        private Bitmap _snapAvantVerrou;

        public SetupForm()
        {
            AutoScaleDimensions = new SizeF(96F, 96F);
            AutoScaleMode = AutoScaleMode.Dpi;

            origProfilePath = ProfileUtil.CurrentPath();
            Dictionary<string, string> autoParams = null;

            string[] cmd = Environment.GetCommandLineArgs();
            for (int i = 1; i < cmd.Length; i++)
            {
                if (cmd[i] == "--auto" && i + 1 < cmd.Length) { autoParams = ReadParamFile(cmd[i + 1]); i++; }
                else if (cmd[i] == "--resume" && i + 1 < cmd.Length) { resumeMode = cmd[i + 1]; i++; }
                else if (cmd[i] == "--lang" && i + 1 < cmd.Length)
                {
                    int lg;
                    if (!Carry.LangChosen && int.TryParse(cmd[i + 1], out lg)) { Loc.Index = lg; Carry.LangChosen = true; }
                    i++;
                }
                else if (cmd[i] == "--from-temp" && i + 1 < cmd.Length) { fromTempInstallDir = cmd[i + 1]; i++; }
            }

            if (autoParams != null)
            {
                int li;
                if (!Carry.LangChosen && autoParams.ContainsKey("lang") && int.TryParse(autoParams["lang"], out li)) { Loc.Index = li; Carry.LangChosen = true; }
                if (autoParams.ContainsKey("origprofile") && autoParams["origprofile"].Length > 0) origProfilePath = autoParams["origprofile"];
            }
            if (fromTempInstallDir != null)
            {
                InstallInfo ii = InstallInfo.Read(fromTempInstallDir);
                if (!Carry.LangChosen && ii.Lang >= 0) { Loc.Index = ii.Lang; Carry.LangChosen = true; }
                if (ii.OrigProfile.Length > 0) origProfilePath = ii.OrigProfile;
                selfTempDir = Path.GetDirectoryName(Application.ExecutablePath);
            }

            Text = AppName + " Setup";
            ClientSize = new Size(650, 530);
            FormBorderStyle = FormBorderStyle.None;
            StartPosition = FormStartPosition.CenterScreen;
            BackColor = Theme.BgWindow;
            Font = new Font(Loc.FontName, 9.5f);
            DoubleBuffered = true;

            try
            {
                Icon = ChargerIconeHauteResolution(Application.ExecutablePath, 64);
            }
            catch { }

            string appData = ProfileUtil.AppDataOf(origProfilePath);
            activeAppDataDir = Path.Combine(appData, AppName);
            defaultSavesDir = Path.Combine(activeAppDataDir, "saves");
            string configured = GameConfig.ReadSavesDir(appData);
            activeSavesDir = !string.IsNullOrEmpty(configured) ? configured : defaultSavesDir;
            backupRootDir = Path.Combine(appData, AppName + "_SavesBackup");
            backupSavesDir = Path.Combine(backupRootDir, "saves");
            localStorageDir = Path.Combine(activeAppDataDir, "Local Storage");
            backupLocalStorageDir = Path.Combine(backupRootDir, "Local Storage");

            preservedBackupCount = CompterSauvegardes(backupSavesDir, backupLocalStorageDir);
            DetecterInstallationExistante();
            if (fromTempInstallDir != null && Directory.Exists(fromTempInstallDir))
            {
                existingInstallDir = fromTempInstallDir;
                if (existingVersion == null) existingVersion = AppVersion;
            }

            if (existingVersion != null && !IsUninstallerBuild)
            {
                int cmpV = CompareVersions(existingVersion, AppVersion);
                updateMode = cmpV < 0;
                downgradeMode = cmpV > 0;
            }

            ConstruireInterface();

            if (autoParams != null) ApplyParams(autoParams);

            if (IsUninstallerBuild && !string.IsNullOrEmpty(existingInstallDir))
                AfficherEtat(SetupScreenState.MaintenanceUninstallOptions);
            else if (autoParams != null)
                AfficherEtat(SetupScreenState.FreshInstallOptions);
            else if (!string.IsNullOrEmpty(existingInstallDir))
                AfficherEtat(SetupScreenState.MaintenanceMenu);
            else
                AfficherEtat(SetupScreenState.FreshInstall);

            RestoreCarry();
            if (autoParams != null) autoStartInstall = true;

            if (resumeMode != null && !string.IsNullOrEmpty(existingInstallDir) && autoParams == null && Carry.Bag.Count == 0)
            {
                if (resumeMode == "repair")
                {
                    maintenanceRepairSelected = true;
                    AfficherEtatInterne(SetupScreenState.MaintenanceMenu);
                }
                else if (resumeMode == "keep" || resumeMode == "all")
                {
                    AfficherEtatInterne(SetupScreenState.MaintenanceUninstallOptions);
                    SelectionnerOptionDesinstallation(resumeMode == "keep");
                }
            }
        }

        private static int CompareVersions(string a, string b)
        {
            Version va, vb;
            if (Version.TryParse(NormVersion(a), out va) && Version.TryParse(NormVersion(b), out vb)) return va.CompareTo(vb);
            return string.Compare(a, b, StringComparison.OrdinalIgnoreCase);
        }

        private static string NormVersion(string v)
        {
            v = (v ?? "").Trim();
            if (v.Length == 0) return "0.0";
            if (v.IndexOf('.') < 0) v += ".0";
            return v;
        }

        private void DetecterInstallationExistante()
        {
            RegistryKey[] hives = new RegistryKey[] { Registry.CurrentUser, Registry.LocalMachine };
            for (int h = 0; h < hives.Length; h++)
            {
                try
                {
                    using (RegistryKey key = hives[h].OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Uninstall\" + AppName))
                    {
                        if (key == null) continue;
                        object loc = key.GetValue("InstallLocation");
                        object ver = key.GetValue("DisplayVersion");
                        if (loc == null) continue;
                        string chemin = loc.ToString().Trim();
                        if (!string.IsNullOrEmpty(chemin) && File.Exists(Path.Combine(chemin, AppName + ".exe")))
                        {
                            existingInstallDir = chemin;
                            existingVersion = (ver != null) ? ver.ToString() : AppVersion;
                            return;
                        }
                    }
                }
                catch { }
            }

            string defaultDir = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "Programs",
                AppName
            );
            if (File.Exists(Path.Combine(defaultDir, AppName + ".exe")))
            {
                existingInstallDir = defaultDir;
                existingVersion = AppVersion;
            }
        }

        // ---------- Aides de construction ----------
        private Label SectionLabel(Control parent, string text, int x, int y, Color color)
        {
            Label l = new Label();
            l.Text = text;
            l.ForeColor = color;
            l.Font = new Font(Loc.FontName, 8.2f, FontStyle.Bold);
            l.AutoSize = true;
            l.Location = new Point(x, y);
            parent.Controls.Add(l);
            return l;
        }

        private TextBox BoxWithBorder(Control parent, int x, int y, int w, string text, bool readOnly)
        {
            Panel wrap = new Panel();
            wrap.Location = new Point(x, y);
            wrap.Size = new Size(w, 34);
            wrap.BackColor = Color.FromArgb(10, 13, 22);
            wrap.Paint += (s, e) =>
            {
                using (Pen p = new Pen(Theme.BorderSubtle, 1f))
                    e.Graphics.DrawRectangle(p, 0, 0, wrap.Width - 1, wrap.Height - 1);
            };
            parent.Controls.Add(wrap);

            TextBox tb = new TextBox();
            tb.Text = text;
            tb.BorderStyle = BorderStyle.None;
            tb.ReadOnly = readOnly;
            tb.BackColor = Color.FromArgb(10, 13, 22);
            tb.ForeColor = Theme.TextPrimary;
            tb.Font = new Font(Loc.FontName, 9.5f);
            tb.Location = new Point(10, 8);
            tb.Size = new Size(w - 20, 20);
            wrap.Controls.Add(tb);
            return tb;
        }

        private ModernButton NeutralButton(string text, int x, int y, int w, int h)
        {
            ModernButton b = new ModernButton(
                text,
                Color.FromArgb(26, 34, 54),
                Color.FromArgb(38, 50, 78),
                Color.FromArgb(82, 108, 158),
                Color.FromArgb(205, 224, 248)
            );
            b.Size = new Size(w, h);
            b.Location = new Point(x, y);
            return b;
        }

        private CheckBox MakeCheck(Control parent, string text, bool on, int x, int y)
        {
            CheckBox c = new CheckBox();
            c.Text = text;
            c.ForeColor = Theme.TextPrimary;
            c.Checked = on;
            c.AutoSize = true;
            c.Location = new Point(x, y);
            parent.Controls.Add(c);
            return c;
        }

        private RadioButton MakeRadio(Control parent, string text, bool on, int x, int y)
        {
            RadioButton r = new RadioButton();
            r.Text = text;
            r.ForeColor = Theme.TextPrimary;
            r.Checked = on;
            r.AutoSize = true;
            r.Location = new Point(x, y);
            parent.Controls.Add(r);
            return r;
        }

        private void ConstruireInterface()
        {
            barreTitre = new BackdropPanel();
            Panel titleBar = barreTitre;
            titleBar.Dock = DockStyle.Top;
            titleBar.Height = 38;
            titleBar.BackColor = Color.FromArgb(10, 13, 22);
            titleBar.MouseDown += TitleBar_MouseDown;
            Controls.Add(titleBar);

            lblWinTitle = new BackdropLabel();
            lblWinTitle.Text = AppName + " Setup \u2014 v" + AppVersion;
            lblWinTitle.ForeColor = Theme.TextMuted;
            lblWinTitle.Font = new Font(Loc.FontName, 8.8f, FontStyle.Bold);
            lblWinTitle.AutoSize = true;
            lblWinTitle.Location = new Point(16, 10);
            lblWinTitle.MouseDown += TitleBar_MouseDown;
            titleBar.Controls.Add(lblWinTitle);

            btnCloseWin = new BackdropLabel();
            btnCloseWin.Text = "\u2715";
            btnCloseWin.ForeColor = Theme.TextMuted;
            btnCloseWin.Font = new Font(Loc.FontName, 10f, FontStyle.Bold);
            btnCloseWin.TextAlign = ContentAlignment.MiddleCenter;
            btnCloseWin.Size = new Size(40, 38);
            btnCloseWin.Location = new Point(Width - 40, 0);
            btnCloseWin.Cursor = Cursors.Hand;
            btnCloseWin.MouseEnter += (s, e) => { btnCloseWin.BackColor = Theme.Danger; btnCloseWin.ForeColor = Color.White; };
            btnCloseWin.MouseLeave += (s, e) => { btnCloseWin.BackColor = Color.Transparent; btnCloseWin.ForeColor = Theme.TextMuted; };
            btnCloseWin.Click += (s, e) => { if (!worker.IsBusy && !lancementEnCours) Close(); };
            titleBar.Controls.Add(btnCloseWin);

            btnLang = new BackdropLabel();
            btnLang.Text = Loc.Names[Loc.Index] + " \u25BE";
            btnLang.ForeColor = Theme.BlueAccent;
            btnLang.Font = new Font(Loc.FontName, 9f, FontStyle.Bold);
            btnLang.TextAlign = ContentAlignment.MiddleRight;
            btnLang.Size = new Size(150, 38);
            btnLang.Location = new Point(Width - 40 - 150 - 6, 0);
            btnLang.Cursor = Cursors.Hand;
            btnLang.MouseEnter += (s, e) => { btnLang.ForeColor = Theme.GoldBright; };
            btnLang.MouseLeave += (s, e) => { btnLang.ForeColor = Theme.BlueAccent; };
            btnLang.Click += (s, e) => ShowLanguageMenu();
            titleBar.Controls.Add(btnLang);

            entete = new BackdropPanel();
            Panel header = entete;
            header.Location = new Point(1, 38);
            header.Size = new Size(Width - 2, 96);
            header.BackColor = Theme.BgHeader;
            header.MouseDown += TitleBar_MouseDown;
            Controls.Add(header);

            PictureBox picLogo = new BackdropPictureBox();
            picLogo.Size = new Size(52, 52);
            picLogo.Location = new Point(26, 22);
            picLogo.SizeMode = PictureBoxSizeMode.Zoom;
            if (Icon != null) picLogo.Image = Icon.ToBitmap();
            header.Controls.Add(picLogo);

            lblHeaderBadge = new FadingLabel();
            lblHeaderBadge.Text = Loc.T("hdr_fresh");
            lblHeaderBadge.ForeColor = Theme.Gold;
            lblHeaderBadge.Font = new Font(Loc.FontName, 7.8f, FontStyle.Bold);
            lblHeaderBadge.Size = new Size(410, 16);
            lblHeaderBadge.Location = new Point(94, 14);
            header.Controls.Add(lblHeaderBadge);

            lblHeaderTitle = new FadingLabel();
            lblHeaderTitle.Text = Loc.T("t_install", AppName);
            lblHeaderTitle.ForeColor = Theme.GoldBright;
            lblHeaderTitle.Font = new Font(Loc.FontName, 15f, FontStyle.Bold);
            lblHeaderTitle.Size = new Size(410, 30);
            lblHeaderTitle.Location = new Point(92, 31);
            header.Controls.Add(lblHeaderTitle);

            lblHeaderSub = new FadingLabel();
            lblHeaderSub.Text = Loc.T("sub_ver", AppVersion, AppPublisher);
            lblHeaderSub.ForeColor = Theme.TextMuted;
            lblHeaderSub.Font = new Font(Loc.FontName, 9f);
            lblHeaderSub.AutoSize = false;
            lblHeaderSub.Size = new Size(410, 22);
            lblHeaderSub.AutoEllipsis = true;
            lblHeaderSub.Location = new Point(94, 62);
            header.Controls.Add(lblHeaderSub);

            lblVersionPill = new BackdropLabel();
            lblVersionPill.Text = "v" + AppVersion;
            lblVersionPill.ForeColor = Theme.Gold;
            lblVersionPill.Font = new Font(Loc.FontName, 11f, FontStyle.Bold);
            lblVersionPill.TextAlign = ContentAlignment.MiddleRight;
            lblVersionPill.Size = new Size(110, 22);
            lblVersionPill.Location = new Point(514, 12);
            header.Controls.Add(lblVersionPill);

            btnNotes = NeutralButton(Loc.T("btn_notes"), 514, 42, 110, 30);
            btnNotes.Font = new Font(Loc.FontName, 8.8f, FontStyle.Bold);
            btnNotes.Visible = !IsUninstallerBuild;
            btnNotes.Click += (s, e) => ThemedDialog.ShowInfo(this, Loc.T("d_notes_t", AppVersion), Loc.T("notes_body"), DlgIcon.Info);
            header.Controls.Add(btnNotes);

            // ===== PAGE 1 : EMPLACEMENTS ET PROFILS =====
            pnlInstallView = new Panel();
            pnlInstallView.Location = new Point(28, 148);
            pnlInstallView.Size = new Size(594, 275);
            pnlInstallView.BackColor = Color.Transparent;
            Controls.Add(pnlInstallView);

            string defaultDir = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "Programs",
                AppName
            );

            SectionLabel(pnlInstallView, Loc.T("l_dir"), 0, 0, Theme.Gold);
            txtPath = BoxWithBorder(pnlInstallView, 0, 20, 472, defaultDir, false);
            btnBrowse = NeutralButton(Loc.T("b_browse"), 482, 20, 112, 34);
            btnBrowse.Click += BtnBrowse_Click;
            pnlInstallView.Controls.Add(btnBrowse);

            SectionLabel(pnlInstallView, Loc.T("l_saves"), 0, 66, Theme.Gold);
            txtSaves = BoxWithBorder(pnlInstallView, 0, 86, 358, activeSavesDir, true);
            btnSavesDefault = NeutralButton(Loc.T("b_default"), 366, 86, 106, 34);
            btnSavesDefault.Click += (s, e) => { txtSaves.Text = defaultSavesDir; };
            pnlInstallView.Controls.Add(btnSavesDefault);
            btnSavesBrowse = NeutralButton(Loc.T("b_browse"), 482, 86, 112, 34);
            btnSavesBrowse.Click += BtnSavesBrowse_Click;
            pnlInstallView.Controls.Add(btnSavesBrowse);

            SectionLabel(pnlInstallView, Loc.T("l_scope"), 0, 134, Theme.Gold);
            radScopeCurrent = MakeRadio(pnlInstallView, Loc.T("s_current"), true, 2, 156);
            radScopeAll = MakeRadio(pnlInstallView, Loc.T("s_all"), false, 2, 184);
            radScopeSome = MakeRadio(pnlInstallView, Loc.T("s_some"), false, 2, 212);
            radScopeSome.CheckedChanged += (s, e) => MettreAJourProfils();
            radScopeAll.CheckedChanged += (s, e) => MettreAJourProfils();
            radScopeCurrent.CheckedChanged += (s, e) => MettreAJourProfils();

            btnChooseProfiles = NeutralButton(Loc.T("b_choose"), 470, 208, 124, 30);
            btnChooseProfiles.Font = new Font(Loc.FontName, 8.8f, FontStyle.Bold);
            btnChooseProfiles.Click += (s, e) => ChoisirProfils();
            pnlInstallView.Controls.Add(btnChooseProfiles);

            lblProfilesCount = new Label();
            lblProfilesCount.ForeColor = Theme.TextMuted;
            lblProfilesCount.Font = new Font(Loc.FontName, 8.4f);
            lblProfilesCount.AutoSize = false;
            lblProfilesCount.Size = new Size(570, 18);
            lblProfilesCount.Location = new Point(24, 240);
            pnlInstallView.Controls.Add(lblProfilesCount);
            MettreAJourProfils();

            // ===== PAGE 2 : OPTIONS =====
            pnlOptionsView = new Panel();
            pnlOptionsView.Location = new Point(28, 148);
            pnlOptionsView.Size = new Size(594, 275);
            pnlOptionsView.BackColor = Color.Transparent;
            pnlOptionsView.Visible = false;
            Controls.Add(pnlOptionsView);

            int yOffset = 0;
            if (preservedBackupCount > 0)
            {
                Panel bannerRestore = new Panel();
                bannerRestore.Location = new Point(0, 0);
                bannerRestore.Size = new Size(594, 36);
                bannerRestore.BackColor = Color.FromArgb(20, 46, 38);
                bannerRestore.Paint += (s, e) =>
                {
                    using (Pen p = new Pen(Theme.Emerald, 1f))
                        e.Graphics.DrawRectangle(p, 0, 0, bannerRestore.Width - 1, bannerRestore.Height - 1);
                };
                pnlOptionsView.Controls.Add(bannerRestore);

                Label lblRestoreInfo = new Label();
                lblRestoreInfo.Text = Loc.T("banner", preservedBackupCount);
                lblRestoreInfo.ForeColor = Theme.Emerald;
                lblRestoreInfo.Font = new Font(Loc.FontName, 8.5f, FontStyle.Bold);
                lblRestoreInfo.AutoSize = false;
                lblRestoreInfo.AutoEllipsis = true;
                lblRestoreInfo.Size = new Size(570, 18);
                lblRestoreInfo.Location = new Point(12, 9);
                bannerRestore.Controls.Add(lblRestoreInfo);
                yOffset = 46;
            }

            SectionLabel(pnlOptionsView, Loc.T("hdr_options"), 0, yOffset, Theme.Gold);
            chkDesktop = MakeCheck(pnlOptionsView, Loc.T("o_desktop"), true, 2, yOffset + 24);
            chkStartMenu = MakeCheck(pnlOptionsView, Loc.T("o_start"), true, 2, yOffset + 52);
            chkTaskbar = MakeCheck(pnlOptionsView, Loc.T("o_taskbar"), false, 2, yOffset + 80);
            chkStartPin = MakeCheck(pnlOptionsView, Loc.T("o_startpin"), false, 2, yOffset + 108);
            chkOpenFolder = MakeCheck(pnlOptionsView, Loc.T("o_open"), false, 2, yOffset + 136);

            Label lblPinNote = new Label();
            lblPinNote.Text = Loc.T("o_pin_note");
            lblPinNote.ForeColor = Theme.TextMuted;
            lblPinNote.Font = new Font(Loc.FontName, 8.2f);
            lblPinNote.AutoSize = false;
            lblPinNote.Size = new Size(590, 34);
            lblPinNote.Location = new Point(2, yOffset + 170);
            pnlOptionsView.Controls.Add(lblPinNote);

            // ===== MODE MAINTENANCE =====
            pnlMaintenanceView = new Panel();
            pnlMaintenanceView.Location = new Point(28, 148);
            pnlMaintenanceView.Size = new Size(594, 275);
            pnlMaintenanceView.BackColor = Color.Transparent;
            pnlMaintenanceView.Visible = false;
            Controls.Add(pnlMaintenanceView);

            SectionLabel(pnlMaintenanceView, Loc.T("m_label", AppName.ToUpper()), 0, 2, Theme.BlueAccent);

            cardRepair = new OptionCard(
                updateMode ? Loc.T("c_update_t", AppName) : Loc.T("c_repair_t", AppName),
                updateMode ? Loc.T("c_update_d", AppVersion, existingVersion) : Loc.T("c_repair_d"),
                updateMode ? Loc.T("c_update_b", existingVersion, AppVersion) : Loc.T("c_repair_b"),
                "\uD83D\uDEE0",
                Theme.BlueAccent
            );
            cardRepair.Location = new Point(0, 28);
            cardRepair.Selected = true;
            cardRepair.Click += (s, e) => SelectionnerActionMaintenance(true);
            pnlMaintenanceView.Controls.Add(cardRepair);

            cardUninstall = new OptionCard(
                Loc.T("t_un", AppName),
                Loc.T("c_un_d", AppName),
                Loc.T("c_un_b"),
                "\uD83D\uDDD1",
                Theme.Danger
            );
            cardUninstall.Location = new Point(0, 142);
            cardUninstall.Selected = false;
            cardUninstall.Click += (s, e) => SelectionnerActionMaintenance(false);
            pnlMaintenanceView.Controls.Add(cardUninstall);

            // ===== OPTIONS DE DESINSTALLATION =====
            pnlUninstallOptionsView = new Panel();
            pnlUninstallOptionsView.Location = new Point(28, 148);
            pnlUninstallOptionsView.Size = new Size(594, 275);
            pnlUninstallOptionsView.BackColor = Color.Transparent;
            pnlUninstallOptionsView.Visible = false;
            Controls.Add(pnlUninstallOptionsView);

            int activeSaveCount = CompterSauvegardes(activeSavesDir, localStorageDir);
            string badgeKeep = activeSaveCount > 0 ? Loc.T("c_keep_b_n", activeSaveCount) : Loc.T("c_keep_b_0");

            SectionLabel(pnlUninstallOptionsView, Loc.T("u_section"), 0, 2, Theme.Gold);

            cardKeepSaves = new OptionCard(
                Loc.T("c_keep_t"),
                Loc.T("c_keep_d"),
                badgeKeep,
                "\uD83D\uDCBE",
                Theme.Emerald
            );
            cardKeepSaves.Location = new Point(0, 28);
            cardKeepSaves.Selected = true;
            cardKeepSaves.Click += (s, e) => SelectionnerOptionDesinstallation(true);
            pnlUninstallOptionsView.Controls.Add(cardKeepSaves);

            cardDeleteAll = new OptionCard(
                Loc.T("c_all_t"),
                Loc.T("c_all_d"),
                Loc.T("c_all_b"),
                "\uD83D\uDDD1",
                Theme.Danger
            );
            cardDeleteAll.Location = new Point(0, 142);
            cardDeleteAll.Selected = false;
            cardDeleteAll.Click += (s, e) => SelectionnerOptionDesinstallation(false);
            pnlUninstallOptionsView.Controls.Add(cardDeleteAll);

            // ===== BAS DE FENETRE =====
            lblStatus = new FadingLabel();
            lblStatus.Text = "";
            lblStatus.ForeColor = Theme.TextMuted;
            lblStatus.Font = new Font(Loc.FontName, 8.6f);
            lblStatus.AutoSize = false;
            lblStatus.Size = new Size(594, 38);
            lblStatus.AutoEllipsis = true;
            lblStatus.Location = new Point(28, 430);
            Controls.Add(lblStatus);

            progressBar = new ModernProgressBar();
            progressBar.Location = new Point(28, 482);
            progressBar.Size = new Size(310, 24);
            progressBar.Visible = false;
            Controls.Add(progressBar);

            btnSecondary = NeutralButton(Loc.T("b_cancel"), 354, 476, 116, 38);
            btnSecondary.Click += BtnSecondary_Click;
            Controls.Add(btnSecondary);

            btnPrimary = new ModernButton(
                Loc.T("b_next"),
                Color.FromArgb(68, 42, 24),
                Color.FromArgb(95, 58, 32),
                Theme.Gold,
                Theme.GoldBright
            );
            btnPrimary.Size = new Size(142, 38);
            btnPrimary.Location = new Point(480, 476);
            btnPrimary.Click += BtnPrimary_Click;
            Controls.Add(btnPrimary);

            worker = new BackgroundWorker();
            worker.WorkerReportsProgress = true;
            worker.DoWork += Worker_DoWork;
            worker.ProgressChanged += (s, e) =>
            {
                progressBar.Value = e.ProgressPercentage;
                ProgressInfo info = e.UserState as ProgressInfo;
                if (info != null)
                {
                    lblStatus.Text = info.Message;
                    if (progressAnimPanel != null)
                    {
                        progressAnimPanel.SetStage(info.Stage, info.Message, e.ProgressPercentage, info.CurrentItem, info.TotalItems);
                    }
                }
                else if (e.UserState != null)
                {
                    lblStatus.Text = e.UserState.ToString();
                }
            };
            worker.RunWorkerCompleted += Worker_RunWorkerCompleted;

            animationTimer = new FrameTimer();
            animationTimer.Tick += AnimationTimer_Tick;
        }

        // ---------- Langue ----------
        private void ShowLanguageMenu()
        {
            if (worker.IsBusy || lancementEnCours || operationCompleted) return;
            ContextMenuStrip menu = new ContextMenuStrip();
            menu.Renderer = new ToolStripProfessionalRenderer(new DarkMenuColors());
            menu.ForeColor = Theme.TextPrimary;
            menu.BackColor = Color.FromArgb(20, 25, 42);
            menu.Font = new Font(Loc.FontName, 10f);
            menu.ShowImageMargin = false;
            menu.ShowCheckMargin = true;
            for (int i = 0; i < Loc.Names.Length; i++)
            {
                int idx = i;
                ToolStripMenuItem it = new ToolStripMenuItem(Loc.Names[i]);
                it.Checked = (i == Loc.Index);
                it.ForeColor = Theme.TextPrimary;
                it.Click += (s, e) => ChangerLangue(idx);
                menu.Items.Add(it);
            }
            menu.Show(btnLang, new Point(btnLang.Width - 170, btnLang.Height));
        }

        private void ChangerLangue(int idx)
        {
            if (idx == Loc.Index) return;
            SaveCarry();
            Loc.Index = idx;
            Carry.LangChosen = true;
            Carry.Restart = true;
            Close();
        }

        private void SaveCarry()
        {
            Dictionary<string, string> b = Carry.Bag;
            b.Clear();
            b["path"] = txtPath.Text;
            b["saves"] = txtSaves.Text;
            b["scope"] = radScopeAll.Checked ? "1" : (radScopeSome.Checked ? "2" : "0");
            b["profiles"] = string.Join("|", selectedProfiles.ToArray());
            b["desktop"] = chkDesktop.Checked ? "1" : "0";
            b["startmenu"] = chkStartMenu.Checked ? "1" : "0";
            b["taskbar"] = chkTaskbar.Checked ? "1" : "0";
            b["startpin"] = chkStartPin.Checked ? "1" : "0";
            b["open"] = chkOpenFolder.Checked ? "1" : "0";
            b["state"] = ((int)currentState).ToString();
            b["rep"] = maintenanceRepairSelected ? "1" : "0";
            b["keep"] = uninstallKeepSavesSelected ? "1" : "0";
        }

        private void RestoreCarry()
        {
            Dictionary<string, string> b = Carry.Bag;
            if (b.Count == 0) return;
            try
            {
                txtPath.Text = b["path"];
                txtSaves.Text = b["saves"];
                string sc = b["scope"];
                radScopeAll.Checked = (sc == "1");
                radScopeSome.Checked = (sc == "2");
                radScopeCurrent.Checked = (sc == "0");
                selectedProfiles = new List<string>();
                foreach (string p in b["profiles"].Split('|')) if (p.Length > 0) selectedProfiles.Add(p);
                chkDesktop.Checked = b["desktop"] == "1";
                chkStartMenu.Checked = b["startmenu"] == "1";
                chkTaskbar.Checked = b["taskbar"] == "1";
                chkStartPin.Checked = b["startpin"] == "1";
                chkOpenFolder.Checked = b["open"] == "1";
                maintenanceRepairSelected = b["rep"] == "1";
                uninstallKeepSavesSelected = b["keep"] == "1";
                MettreAJourProfils();
                int st = int.Parse(b["state"]);
                SetupScreenState target = (SetupScreenState)st;
                if (target != currentState && !(IsUninstallerBuild)) AfficherEtatInterne(target);
                cardRepair.Selected = maintenanceRepairSelected;
                cardUninstall.Selected = !maintenanceRepairSelected;
                cardKeepSaves.Selected = uninstallKeepSavesSelected;
                cardDeleteAll.Selected = !uninstallKeepSavesSelected;
            }
            catch { }
            b.Clear();
        }

        // ---------- Profils ----------
        private void MettreAJourProfils()
        {
            bool some = radScopeSome.Checked;
            btnChooseProfiles.Visible = some;
            if (some)
                lblProfilesCount.Text = Loc.T("n_profiles", selectedProfiles.Count);
            else if (radScopeAll.Checked)
                lblProfilesCount.Text = "";
            else
                lblProfilesCount.Text = "";
        }

        private void ChoisirProfils()
        {
            if (allProfiles == null) allProfiles = ProfileUtil.Enumerate();
            List<string> res = ThemedDialog.PickProfiles(this, Loc.T("d_profiles_t"), Loc.T("d_profiles_d", AppName), allProfiles, selectedProfiles);
            if (res != null) selectedProfiles = res;
            MettreAJourProfils();
        }

        // ---------- Parametres transmis a l'instance elevee ----------
        private static Dictionary<string, string> ReadParamFile(string file)
        {
            Dictionary<string, string> d = new Dictionary<string, string>();
            try
            {
                foreach (string line in File.ReadAllLines(file))
                {
                    int eq = line.IndexOf('=');
                    if (eq > 0) d[line.Substring(0, eq).Trim().ToLowerInvariant()] = line.Substring(eq + 1);
                }
                try { File.Delete(file); } catch { }
            }
            catch { }
            return d;
        }

        private string WriteParamFile()
        {
            string file = Path.Combine(Path.GetTempPath(), "lansam_setup_" + Guid.NewGuid().ToString("N") + ".ini");
            List<string> lines = new List<string>();
            lines.Add("lang=" + Loc.Index);
            lines.Add("origprofile=" + origProfilePath);
            lines.Add("path=" + pendingTargetDir);
            lines.Add("saves=" + txtSaves.Text);
            lines.Add("scope=" + (radScopeAll.Checked ? "1" : (radScopeSome.Checked ? "2" : "0")));
            lines.Add("profiles=" + string.Join("|", selectedProfiles.ToArray()));
            lines.Add("desktop=" + (chkDesktop.Checked ? "1" : "0"));
            lines.Add("startmenu=" + (chkStartMenu.Checked ? "1" : "0"));
            lines.Add("taskbar=" + (chkTaskbar.Checked ? "1" : "0"));
            lines.Add("startpin=" + (chkStartPin.Checked ? "1" : "0"));
            lines.Add("open=" + (chkOpenFolder.Checked ? "1" : "0"));
            File.WriteAllLines(file, lines.ToArray(), new System.Text.UTF8Encoding(false));
            return file;
        }

        private void ApplyParams(Dictionary<string, string> p)
        {
            if (p.ContainsKey("path")) { txtPath.Text = p["path"]; pendingTargetDir = p["path"]; }
            if (p.ContainsKey("saves") && p["saves"].Length > 0) txtSaves.Text = p["saves"];
            string sc = p.ContainsKey("scope") ? p["scope"] : "0";
            radScopeAll.Checked = (sc == "1");
            radScopeSome.Checked = (sc == "2");
            radScopeCurrent.Checked = (sc == "0");
            selectedProfiles = new List<string>();
            if (p.ContainsKey("profiles"))
                foreach (string x in p["profiles"].Split('|')) if (x.Length > 0) selectedProfiles.Add(x);
            if (p.ContainsKey("desktop")) chkDesktop.Checked = p["desktop"] == "1";
            if (p.ContainsKey("startmenu")) chkStartMenu.Checked = p["startmenu"] == "1";
            if (p.ContainsKey("taskbar")) chkTaskbar.Checked = p["taskbar"] == "1";
            if (p.ContainsKey("startpin")) chkStartPin.Checked = p["startpin"] == "1";
            if (p.ContainsKey("open")) chkOpenFolder.Checked = p["open"] == "1";
            MettreAJourProfils();
        }


        private Rectangle ZoneScene()
        {
            return new Rectangle(1, 1, ClientSize.Width - 2, ClientSize.Height - 2);
        }

        private Rectangle ZoneContenu(Rectangle ancienne)
        {
            return new Rectangle(ancienne.X - 1, ancienne.Y - 1, ancienne.Width, ancienne.Height);
        }

        // Image de la fenetre sans les controles qui resteront au premier plan (evite les doublons)

        private Bitmap CapturerScene()
        {
            Rectangle zone = ZoneScene();
            Bitmap bmp = ScreenFade.CaptureRegion(this, zone);
            if (bmp == null) return null;
            using (Graphics g = Graphics.FromImage(bmp))
            {
                Control[] flottants = new Control[] { barreTitre, entete, lblStatus, progressBar, btnSecondary, btnPrimary };
                foreach (Control c in flottants)
                {
                    if (!c.Visible) continue;
                    Rectangle r = c.Bounds;
                    r.Offset(-zone.X, -zone.Y);
                    using (SolidBrush fond = new SolidBrush(c.BackColor))
                        g.FillRectangle(fond, r);
                }
            }
            return bmp;
        }

        private void PoserScene(AnimatedPanel scene)
        {
            scene.Location = ZoneScene().Location;
            scene.MouseDown += TitleBar_MouseDown;
            Controls.Add(scene);
            scene.BringToFront();
            Control[] flottants = new Control[] { barreTitre, entete, lblStatus, progressBar, btnSecondary, btnPrimary };
            foreach (Control c in flottants) c.BringToFront();
            scene.Present();
        }

        protected override bool ProcessCmdKey(ref Message msg, Keys keyData)
        {
            if (keyData == Keys.Escape && !worker.IsBusy)
            {
                Close();
                return true;
            }
            return base.ProcessCmdKey(ref msg, keyData);
        }

        private static bool EstDossierDuJeu(string dossier)
        {
            return File.Exists(Path.Combine(dossier, AppName + ".exe"))
                || File.Exists(Path.Combine(dossier, "resources", "app.asar"));
        }

        // Valide le dossier choisi : toujours un sous-dossier "Lansam", vide ou contenant deja le jeu

        private void TitleBar_MouseDown(object sender, MouseEventArgs e)
        {
            if (e.Button == MouseButtons.Left)
            {
                ReleaseCapture();
                SendMessage(Handle, 0xA1, 0x2, 0);
            }
        }

        private void AnimationTimer_Tick(float dt)
        {
            if (progressAnimPanel != null && progressAnimPanel.Visible)
            {
                progressAnimPanel.UpdateAnimation(dt);
                return;
            }

            if (animationPanel == null || !animationPanel.Visible)
            {
                animationTimer.Stop();
                return;
            }

            animationPanel.UpdateAnimation(dt);
        }

        protected override void OnShown(EventArgs e)
        {
            base.OnShown(e);
            Opacity = 0d;
            openT = 0f;
            openTimer = new FrameTimer();
            openTimer.Tick += OpenTimer_Tick;
            openTimer.Start();
            if (autoStartInstall) PlusTard(0.55f, delegate { DemarrerInstallation(); });
        }

        private void OpenTimer_Tick(float dt)
        {
            if (IsDisposed)
            {
                if (openTimer != null) { openTimer.Stop(); openTimer.Dispose(); openTimer = null; }
                return;
            }
            openT += dt / 0.30f;
            if (openT >= 1f)
            {
                Opacity = 1d;
                if (openTimer != null) { openTimer.Stop(); openTimer.Dispose(); openTimer = null; }
                return;
            }
            Opacity = Anim.EaseOutCubic(openT);
        }

        private void PlusTard(float seconds, Action action)
        {
            System.Windows.Forms.Timer tm = new System.Windows.Forms.Timer();
            tm.Interval = Math.Max(1, (int)(seconds * 1000f));
            tm.Tick += (s, ev) =>
            {
                tm.Stop();
                tm.Dispose();
                if (!IsDisposed) action();
            };
            tm.Start();
        }

        private void DemarrerAnimationProgression(ProgressStage initialStage, string initialText)
        {
            Bitmap fromSnap = _snapAvantVerrou;
            _snapAvantVerrou = null;

            pnlInstallView.Visible = false;
            pnlOptionsView.Visible = false;
            pnlMaintenanceView.Visible = false;
            pnlUninstallOptionsView.Visible = false;

            if (animationPanel != null)
            {
                Controls.Remove(animationPanel);
                animationPanel.Dispose();
                animationPanel = null;
            }

            if (progressAnimPanel != null)
            {
                Controls.Remove(progressAnimPanel);
                progressAnimPanel.Dispose();
                progressAnimPanel = null;
            }

            progressAnimPanel = new ProgressAnimationPanel(ZoneScene().Size, ZoneContenu(pnlInstallView.Bounds));
            progressAnimPanel.SetInitialStage(initialStage, initialText, 5);
            progressAnimPanel.BeginTransition(fromSnap, 0.5f);
            PoserScene(progressAnimPanel);

            animationTimer.Start();
        }

        private void AfficherAnimation(CompletionAnimationPanel.AnimationType type, string title, string subtitle)
        {
            Bitmap oldFrame = null;

            pnlInstallView.Visible = false;
            pnlOptionsView.Visible = false;
            pnlMaintenanceView.Visible = false;
            pnlUninstallOptionsView.Visible = false;
            progressBar.HideSmoothly();

            if (progressAnimPanel != null)
            {
                try { oldFrame = progressAnimPanel.CaptureFrame(); } catch { oldFrame = null; }
                Controls.Remove(progressAnimPanel);
                progressAnimPanel.Dispose();
                progressAnimPanel = null;
            }

            if (animationPanel != null)
            {
                Controls.Remove(animationPanel);
                animationPanel.Dispose();
                animationPanel = null;
            }

            animationPanel = new CompletionAnimationPanel(type, title, subtitle, ZoneScene().Size, ZoneContenu(pnlInstallView.Bounds));
            animationPanel.BeginTransition(oldFrame, 0.6f);
            PoserScene(animationPanel);

            animationTimer.Start();
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            base.OnPaint(e);
            using (Pen borderPen = new Pen(Color.FromArgb(95, Theme.Gold), 1.2f))
                e.Graphics.DrawRectangle(borderPen, 0, 0, Width - 1, Height - 1);
        }

        protected override void OnFormClosing(FormClosingEventArgs e)
        {
            if (animationTimer != null)
            {
                animationTimer.Stop();
                animationTimer.Dispose();
                animationTimer = null;
            }
            if (progressAnimPanel != null)
            {
                progressAnimPanel.Dispose();
                progressAnimPanel = null;
            }
            if (animationPanel != null)
            {
                animationPanel.Dispose();
                animationPanel = null;
            }
            base.OnFormClosing(e);
        }

        private void AfficherEtat(SetupScreenState state)
        {
            if (!IsHandleCreated || !Visible)
            {
                AfficherEtatInterne(state);
                return;
            }
            ScreenFade.Play(this, pnlInstallView.Bounds, delegate { AfficherEtatInterne(state); }, 0.28f);
        }

        private void SelectionnerOptionDesinstallation(bool keepSaves)
        {
            if (worker.IsBusy || operationCompleted) return;
            uninstallKeepSavesSelected = keepSaves;
            cardKeepSaves.Selected = keepSaves;
            cardDeleteAll.Selected = !keepSaves;
        }

        private static int CompterFichiers(string dossier)
        {
            try
            {
                if (!Directory.Exists(dossier)) return 0;
                int total = 0;
                foreach (string f in Directory.GetFiles(dossier, "*", SearchOption.AllDirectories))
                {
                    if (!f.EndsWith(".bak", StringComparison.OrdinalIgnoreCase) && !f.EndsWith(".tmp", StringComparison.OrdinalIgnoreCase)) total++;
                }
                return total;
            }
            catch { return 0; }
        }

        // La sauvegarde automatique du jeu vit aussi dans le localStorage d'Electron (base LevelDB "Local Storage")
        private static bool ContientSauvegardeAuto(string dossier)
        {
            try
            {
                if (!Directory.Exists(dossier)) return false;
                System.Text.Encoding latin1 = System.Text.Encoding.GetEncoding(28591);
                foreach (string f in Directory.GetFiles(dossier, "*", SearchOption.AllDirectories))
                {
                    if (!f.EndsWith(".log", StringComparison.OrdinalIgnoreCase) && !f.EndsWith(".ldb", StringComparison.OrdinalIgnoreCase)) continue;
                    using (FileStream flux = new FileStream(f, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
                    using (StreamReader lecteur = new StreamReader(flux, latin1, false))
                    {
                        if (lecteur.ReadToEnd().IndexOf("lansam_sauvegarde", StringComparison.Ordinal) >= 0) return true;
                    }
                }
            }
            catch { }
            return false;
        }

        private static int CompterSauvegardes(string dossierSaves, string dossierLocalStorage)
        {
            int total = CompterFichiers(dossierSaves);
            if (total > 0) return total;
            return ContientSauvegardeAuto(dossierLocalStorage) ? 1 : 0;
        }

        private static void CopierDossierRecursif(string sourceDir, string destDir)
        {
            Directory.CreateDirectory(destDir);
            string[] fichiers = Directory.GetFiles(sourceDir);
            for (int i = 0; i < fichiers.Length; i++)
            {
                string nom = Path.GetFileName(fichiers[i]);
                File.Copy(fichiers[i], Path.Combine(destDir, nom), true);
            }
            string[] sousDossiers = Directory.GetDirectories(sourceDir);
            for (int i = 0; i < sousDossiers.Length; i++)
            {
                string nomDossier = Path.GetFileName(sousDossiers[i]);
                CopierDossierRecursif(sousDossiers[i], Path.Combine(destDir, nomDossier));
            }
        }

        private static void ExtraireFichierSecurise(ZipArchiveEntry entry, string destPath, string quarantineDir)
        {
            string parentDir = Path.GetDirectoryName(destPath);
            if (!string.IsNullOrEmpty(parentDir)) Directory.CreateDirectory(parentDir);

            Exception lastEx = null;
            for (int attempt = 0; attempt < 12; attempt++)
            {
                try
                {
                    if (File.Exists(destPath))
                    {
                        try
                        {
                            File.SetAttributes(destPath, FileAttributes.Normal);
                            File.Delete(destPath);
                        }
                        catch
                        {
                            Directory.CreateDirectory(quarantineDir);
                            string movedPath = Path.Combine(quarantineDir, Guid.NewGuid().ToString("N") + ".old");
                            File.Move(destPath, movedPath);
                        }
                    }
                    entry.ExtractToFile(destPath, true);
                    return;
                }
                catch (Exception ex)
                {
                    lastEx = ex;
                    Thread.Sleep(200);
                }
            }
            if (lastEx != null) throw lastEx;
        }

        private static void NettoyerQuarantaine(string quarantineDir)
        {
            if (!Directory.Exists(quarantineDir)) return;
            // En cas de fichier encore verrouille, le dossier sera nettoye a la prochaine reparation
            try { Directory.Delete(quarantineDir, true); }
            catch { }
        }

        private static void VerifierEspaceDisque(string dossier, ZipArchive archive)
        {
            long requis = 50L * 1024 * 1024;
            foreach (ZipArchiveEntry entry in archive.Entries) requis += entry.Length;

            long libre;
            try { libre = new DriveInfo(Path.GetPathRoot(dossier)).AvailableFreeSpace; }
            catch (ArgumentException) { return; } // chemin reseau : verification impossible

            if (libre < requis)
                throw new IOException(Loc.T("e_space", requis / (1024 * 1024)));
        }

        private sealed class InstallRequest
        {
            public WorkerOperation Op;
            public string TargetDir;
            public bool Desktop;
            public bool StartMenu;
            public bool Taskbar;
            public bool StartPin;
            public bool OpenFolder;
            public int Scope;
            public List<string> Profiles = new List<string>();
            public string SavesDir;
            public string OrigProfile;
            public bool IsUpdate;
        }

        private void AfficherEtatInterne(SetupScreenState state)
        {
            currentState = state;
            pnlInstallView.Visible = (state == SetupScreenState.FreshInstall);
            pnlOptionsView.Visible = (state == SetupScreenState.FreshInstallOptions);
            pnlMaintenanceView.Visible = (state == SetupScreenState.MaintenanceMenu);
            pnlUninstallOptionsView.Visible = (state == SetupScreenState.MaintenanceUninstallOptions);

            if (progressAnimPanel != null)
            {
                animationTimer.Stop();
                Controls.Remove(progressAnimPanel);
                progressAnimPanel.Dispose();
                progressAnimPanel = null;
            }

            if (animationPanel != null)
            {
                animationTimer.Stop();
                Controls.Remove(animationPanel);
                animationPanel.Dispose();
                animationPanel = null;
            }

            if (state == SetupScreenState.FreshInstall || state == SetupScreenState.FreshInstallOptions)
            {
                bool page1 = (state == SetupScreenState.FreshInstall);
                lblHeaderBadge.Text = page1 ? Loc.T("hdr_fresh") : Loc.T("hdr_options");
                lblHeaderBadge.ForeColor = Theme.Gold;
                lblHeaderTitle.Text = Loc.T("t_install", AppName);
                lblHeaderSub.Text = Loc.T("sub_ver", AppVersion, AppPublisher);
                lblStatus.Text = page1 ? Loc.T("st_ready", AppName) : Loc.T("st_options");
                btnSecondary.Text = page1 ? Loc.T("b_cancel") : Loc.T("b_back");
                btnPrimary.Text = page1 ? Loc.T("b_next") : Loc.T("b_install");
                btnPrimary.SetColors(Color.FromArgb(68, 42, 24), Color.FromArgb(95, 58, 32), Theme.Gold, Theme.GoldBright);
            }
            else if (state == SetupScreenState.MaintenanceMenu)
            {
                lblHeaderBadge.Text = updateMode ? Loc.T("hdr_update") : Loc.T("hdr_maint");
                lblHeaderBadge.ForeColor = updateMode ? Theme.Emerald : Theme.BlueAccent;
                lblHeaderTitle.Text = Loc.T("t_maint", AppName);
                lblHeaderSub.Text = Loc.T("sub_installed", existingVersion, existingInstallDir);
                btnSecondary.Text = Loc.T("b_cancel");
                SelectionnerActionMaintenance(maintenanceRepairSelected);
            }
            else if (state == SetupScreenState.MaintenanceUninstallOptions)
            {
                lblHeaderBadge.Text = Loc.T("hdr_un");
                lblHeaderBadge.ForeColor = Theme.Danger;
                lblHeaderTitle.Text = Loc.T("t_un", AppName);
                lblHeaderSub.Text = Loc.T("sub_target", existingInstallDir);
                lblStatus.Text = Loc.T("st_saves_choice");
                btnSecondary.Text = IsUninstallerBuild ? Loc.T("b_cancel") : Loc.T("b_back");
                btnPrimary.Text = Loc.T("b_uninstall");
                btnPrimary.SetColors(Color.FromArgb(135, 32, 32), Color.FromArgb(175, 42, 42), Theme.Danger, Color.White);
            }
        }

        private void SelectionnerActionMaintenance(bool repair)
        {
            if (worker.IsBusy || operationCompleted) return;
            maintenanceRepairSelected = repair;
            cardRepair.Selected = repair;
            cardUninstall.Selected = !repair;

            if (repair)
            {
                lblStatus.Text = updateMode ? Loc.T("st_update", existingVersion, AppVersion, existingInstallDir) : Loc.T("st_repair", existingInstallDir);
                btnPrimary.Text = updateMode ? Loc.T("b_update") : Loc.T("b_repair");
                btnPrimary.SetColors(Color.FromArgb(29, 60, 99), Color.FromArgb(39, 79, 130), Theme.BlueAccent, Color.White);
            }
            else
            {
                lblStatus.Text = Loc.T("st_un_next");
                btnPrimary.Text = Loc.T("b_next");
                btnPrimary.SetColors(Color.FromArgb(135, 32, 32), Color.FromArgb(175, 42, 42), Theme.Danger, Color.White);
            }
        }

        private void BtnBrowse_Click(object sender, EventArgs e)
        {
            try
            {
                string picked = FolderPicker.Pick(this, Loc.T("d_pick_dir", AppName), txtPath.Text);
                if (string.IsNullOrEmpty(picked)) return;
                if (picked.Length > 3) picked = picked.TrimEnd('\\');
                if (!string.Equals(Path.GetFileName(picked), AppName, StringComparison.OrdinalIgnoreCase))
                    picked = Path.Combine(picked, AppName);
                txtPath.Text = picked;
            }
            catch (Exception ex)
            {
                ThemedDialog.ShowInfo(this, AppName, Loc.T("d_err", ex.Message), DlgIcon.Error);
            }
        }

        private void BtnSavesBrowse_Click(object sender, EventArgs e)
        {
            try
            {
                string picked = FolderPicker.Pick(this, Loc.T("d_pick_saves"), txtSaves.Text);
                if (string.IsNullOrEmpty(picked)) return;
                if (picked.Length > 3) picked = picked.TrimEnd('\\');
                string name = Path.GetFileName(picked);
                string suffix = AppName + " Saves";
                if (!string.Equals(name, suffix, StringComparison.OrdinalIgnoreCase) && !string.Equals(name, "saves", StringComparison.OrdinalIgnoreCase))
                    picked = Path.Combine(picked, suffix);
                txtSaves.Text = picked;
            }
            catch (Exception ex)
            {
                ThemedDialog.ShowInfo(this, AppName, Loc.T("d_err", ex.Message), DlgIcon.Error);
            }
        }

        private void BtnSecondary_Click(object sender, EventArgs e)
        {
            if (worker.IsBusy || lancementEnCours) return;
            if (operationCompleted) { Close(); return; }
            if (currentState == SetupScreenState.MaintenanceUninstallOptions)
            {
                if (IsUninstallerBuild) Close();
                else AfficherEtat(SetupScreenState.MaintenanceMenu);
                return;
            }
            if (currentState == SetupScreenState.FreshInstallOptions)
            {
                AfficherEtat(SetupScreenState.FreshInstall);
                return;
            }
            Close();
        }

        private bool ValiderPage1()
        {
            string target;
            if (!PreparerDossierCible(txtPath.Text, out target)) return false;

            string prereqMsg;
            if (!Prereq.DiskOk(target, out prereqMsg))
            {
                ThemedDialog.ShowInfo(this, Loc.T("d_prereq_t"), prereqMsg, DlgIcon.Warning);
                return false;
            }

            string saves = txtSaves.Text.Trim();
            if (saves.Length == 0 || !PathUtil.CanWriteTo(saves))
            {
                ThemedDialog.ShowInfo(this, AppName, Loc.T("d_saves_noaccess"), DlgIcon.Warning);
                return false;
            }

            if (radScopeSome.Checked && selectedProfiles.Count == 0)
            {
                ChoisirProfils();
                if (selectedProfiles.Count == 0) return false;
            }

            pendingTargetDir = target;
            return true;
        }

        private void BtnPrimary_Click(object sender, EventArgs e)
        {
            if (worker.IsBusy || lancementEnCours) return;

            if (operationCompleted)
            {
                if (!string.IsNullOrEmpty(completedGameExe) && File.Exists(completedGameExe))
                    LancerJeuPuisFermer(completedGameExe);
                else
                    Close();
                return;
            }

            if (currentState == SetupScreenState.FreshInstall)
            {
                if (ValiderPage1()) AfficherEtat(SetupScreenState.FreshInstallOptions);
            }
            else if (currentState == SetupScreenState.FreshInstallOptions)
            {
                DemarrerInstallation();
            }
            else if (currentState == SetupScreenState.MaintenanceMenu)
            {
                if (maintenanceRepairSelected)
                    DemarrerMaintenance(WorkerOperation.Repair);
                else
                    AfficherEtat(SetupScreenState.MaintenanceUninstallOptions);
            }
            else if (currentState == SetupScreenState.MaintenanceUninstallOptions)
            {
                DemarrerMaintenance(uninstallKeepSavesSelected ? WorkerOperation.UninstallKeepSaves : WorkerOperation.UninstallDeleteAll);
            }
        }

        // Valide le dossier choisi : toujours un sous-dossier "Lansam", vide, avec restes de l'ancienne installation, ou deja le jeu
        private bool PreparerDossierCible(string saisi, out string dossier)
        {
            dossier = null;
            try
            {
                saisi = Environment.ExpandEnvironmentVariables((saisi ?? "").Trim().Trim('"'));
                if (saisi.Length > 0 && Path.IsPathRooted(saisi))
                {
                    string complet = Path.GetFullPath(saisi);
                    if (!string.Equals(complet, Path.GetPathRoot(complet), StringComparison.OrdinalIgnoreCase))
                        complet = complet.TrimEnd('\\');
                    if (!string.Equals(Path.GetFileName(complet), AppName, StringComparison.OrdinalIgnoreCase))
                        complet = Path.Combine(complet, AppName);

                    if (Directory.Exists(complet) && !EstDossierDuJeu(complet))
                    {
                        bool etranger = false;
                        foreach (string entree in Directory.GetFileSystemEntries(complet))
                        {
                            string n = Path.GetFileName(entree);
                            if (n.Equals("Uninstall.exe", StringComparison.OrdinalIgnoreCase) ||
                                n.Equals("install-info.ini", StringComparison.OrdinalIgnoreCase) ||
                                n.Equals("_repair_old", StringComparison.OrdinalIgnoreCase)) continue;
                            etranger = true;
                            break;
                        }
                        if (etranger && !ThemedDialog.Ask(this, AppName, Loc.T("d_notempty", complet, AppName), DlgIcon.Warning))
                            return false;
                    }

                    dossier = complet;
                    txtPath.Text = complet;
                    return true;
                }
            }
            catch (Exception) { }

            ThemedDialog.ShowInfo(this, AppName, Loc.T("d_invalid"), DlgIcon.Warning);
            return false;
        }

        private void DemarrerInstallation()
        {
            if (worker.IsBusy || operationCompleted) return;

            string target = pendingTargetDir;
            if (string.IsNullOrEmpty(target))
            {
                if (!PreparerDossierCible(txtPath.Text, out target)) return;
                pendingTargetDir = target;
            }

            string prereqMsg2;
            if (!Prereq.DiskOk(target, out prereqMsg2))
            {
                ThemedDialog.ShowInfo(this, Loc.T("d_prereq_t"), prereqMsg2, DlgIcon.Warning);
                return;
            }

            int scope = radScopeAll.Checked ? 1 : (radScopeSome.Checked ? 2 : 0);
            bool besoinAdmin = (scope != 0) || !PathUtil.CanWriteTo(target);

            if (besoinAdmin && !Elevation.IsAdmin())
            {
                if (!ThemedDialog.Ask(this, AppName, Loc.T("d_needadmin"), DlgIcon.Question)) return;
                string pf = null;
                try
                {
                    pf = WriteParamFile();
                    if (Elevation.Relaunch(Application.ExecutablePath, "--lang " + Loc.Index + " --auto \"" + pf + "\""))
                    {
                        Carry.Restart = false;
                        Close();
                        return;
                    }
                }
                catch { }
                try { if (pf != null) File.Delete(pf); } catch { }
                ThemedDialog.ShowInfo(this, AppName, Loc.T("d_admin_refused"), DlgIcon.Warning);
                return;
            }

            if (!FermerJeuSiEnCours(target)) return;

            InstallRequest req = new InstallRequest();
            req.Op = WorkerOperation.Install;
            req.TargetDir = target;
            req.Desktop = chkDesktop.Checked;
            req.StartMenu = chkStartMenu.Checked;
            req.Taskbar = chkTaskbar.Checked;
            req.StartPin = chkStartPin.Checked;
            req.OpenFolder = chkOpenFolder.Checked;
            req.Scope = scope;
            req.SavesDir = txtSaves.Text.Trim();
            req.OrigProfile = origProfilePath;
            if (scope == 0) req.Profiles.Add(origProfilePath);
            else if (scope == 1)
            {
                foreach (ProfileInfo p in ProfileUtil.Enumerate()) req.Profiles.Add(p.Path);
            }
            else req.Profiles.AddRange(selectedProfiles);

            VerrouillerControles();
            progressBar.AccentColor = Theme.Gold;
            progressBar.Visible = true;
            progressBar.Value = 5;
            DemarrerAnimationProgression(ProgressStage.Prepare, Loc.T("w_prep_install"));
            worker.RunWorkerAsync(req);
        }

        private void DemarrerMaintenance(WorkerOperation op)
        {
            if (op == WorkerOperation.Repair && downgradeMode &&
                !ThemedDialog.Ask(this, AppName, Loc.T("d_downgrade", existingVersion, AppVersion), DlgIcon.Warning))
                return;

            InstallInfo info = InstallInfo.Read(existingInstallDir);
            if (info.Scope != 0 && !Elevation.IsAdmin())
            {
                if (!ThemedDialog.Ask(this, AppName, Loc.T("d_needadmin"), DlgIcon.Question)) return;
                string argsAdmin = "--lang " + Loc.Index + " --resume " +
                    (op == WorkerOperation.Repair ? "repair" : (op == WorkerOperation.UninstallKeepSaves ? "keep" : "all"));
                if (fromTempInstallDir != null) argsAdmin = "--from-temp \"" + fromTempInstallDir + "\" " + argsAdmin;
                if (Elevation.Relaunch(Application.ExecutablePath, argsAdmin))
                {
                    Carry.Restart = false;
                    Close();
                }
                else ThemedDialog.ShowInfo(this, AppName, Loc.T("d_admin_refused"), DlgIcon.Warning);
                return;
            }

            if (!FermerJeuSiEnCours(existingInstallDir)) return;

            InstallRequest req = new InstallRequest();
            req.Op = op;
            req.TargetDir = existingInstallDir;
            req.Desktop = true;
            req.StartMenu = true;
            req.Scope = info.Scope;
            req.Profiles.AddRange(info.Profiles);
            if (req.Profiles.Count == 0) req.Profiles.Add(origProfilePath);
            req.SavesDir = activeSavesDir;
            req.OrigProfile = origProfilePath;
            req.IsUpdate = (op == WorkerOperation.Repair && updateMode);
            lastWasUpdate = req.IsUpdate;

            VerrouillerControles();
            ProgressStage start;
            string msg;
            if (op == WorkerOperation.Repair)
            {
                progressBar.AccentColor = Theme.BlueAccent;
                start = ProgressStage.Prepare;
                msg = Loc.T(req.IsUpdate ? "w_prep_update" : "w_prep_repair", AppName);
            }
            else
            {
                progressBar.AccentColor = (op == WorkerOperation.UninstallKeepSaves) ? Theme.Emerald : Theme.Danger;
                start = (op == WorkerOperation.UninstallKeepSaves) ? ProgressStage.BackupSaves : ProgressStage.DeleteSaves;
                msg = (op == WorkerOperation.UninstallKeepSaves) ? Loc.T("w_un_backup") : Loc.T("w_un_delsaves");
            }
            progressBar.Visible = true;
            progressBar.Value = 5;
            DemarrerAnimationProgression(start, msg);
            worker.RunWorkerAsync(req);
        }

        private void VerrouillerControles()
        {
            _snapAvantVerrou = CapturerScene();
            txtPath.Enabled = false;
            btnBrowse.Enabled = false;
            txtSaves.Enabled = false;
            btnSavesBrowse.Enabled = false;
            btnSavesDefault.Enabled = false;
            radScopeCurrent.Enabled = false;
            radScopeAll.Enabled = false;
            radScopeSome.Enabled = false;
            btnChooseProfiles.Enabled = false;
            chkDesktop.Enabled = false;
            chkStartMenu.Enabled = false;
            chkTaskbar.Enabled = false;
            chkStartPin.Enabled = false;
            chkOpenFolder.Enabled = false;
            cardRepair.Enabled = false;
            cardUninstall.Enabled = false;
            cardKeepSaves.Enabled = false;
            cardDeleteAll.Enabled = false;
            btnLang.Enabled = false;
            btnNotes.Enabled = false;
            btnSecondary.Enabled = false;
            btnPrimary.Enabled = false;
        }

        // ---------- Lancement du jeu avec animation jusqu'a son ouverture ----------
        private void LancerJeuPuisFermer(string exe)
        {
            lancementEnCours = true;
            btnPrimary.Enabled = false;
            btnSecondary.Enabled = false;
            btnPrimary.Text = Loc.T("b_launching");
            lblStatus.ForeColor = Theme.TextMuted;
            lblStatus.Text = Loc.T("st_launching", AppName);

            Bitmap logo = null;
            try { if (Icon != null) logo = Icon.ToBitmap(); } catch { }
            launchOverlay = new LaunchOverlay(logo, Loc.T("st_waiting", AppName));
            launchOverlay.Bounds = new Rectangle(1, 134, ClientSize.Width - 2, 292);
            Controls.Add(launchOverlay);
            launchOverlay.BringToFront();
            Control[] flottants = new Control[] { barreTitre, entete, lblStatus, progressBar, btnSecondary, btnPrimary };
            foreach (Control c in flottants) c.BringToFront();
            launchOverlay.Begin();

            string flag = Path.Combine(Path.GetTempPath(), "lansam_ready_" + Guid.NewGuid().ToString("N") + ".flag");

            Thread lanceur = new Thread(delegate()
            {
                string erreur = null;
                try
                {
                    ProcessStartInfo psi = new ProcessStartInfo();
                    psi.FileName = exe;
                    psi.WorkingDirectory = Path.GetDirectoryName(exe);
                    psi.Arguments = "--lansam-ready-file=\"" + flag + "\"";
                    using (Process jeu = Process.Start(psi))
                    {
                        // Attend que le jeu signale qu'il est affiche (90 s au maximum) ou qu'il se ferme
                        for (int i = 0; jeu != null && i < 900; i++)
                        {
                            if (File.Exists(flag)) break;
                            if (jeu.HasExited) break;
                            Thread.Sleep(100);
                        }
                    }
                    Thread.Sleep(350);
                }
                catch (Exception ex) { erreur = ex.Message; }
                try { if (File.Exists(flag)) File.Delete(flag); } catch { }

                try
                {
                    BeginInvoke(new Action(delegate
                    {
                        if (erreur == null) { Close(); return; }
                        lancementEnCours = false;
                        if (launchOverlay != null)
                        {
                            launchOverlay.End();
                            Controls.Remove(launchOverlay);
                            launchOverlay.Dispose();
                            launchOverlay = null;
                        }
                        lblStatus.ForeColor = Theme.Danger;
                        lblStatus.Text = Loc.T("st_launch_fail", erreur);
                        btnPrimary.Text = Loc.T("b_launch", AppName);
                        btnPrimary.Enabled = true;
                        btnSecondary.Enabled = true;
                    }));
                }
                catch (InvalidOperationException) { }
            });
            lanceur.SetApartmentState(ApartmentState.STA);
            lanceur.IsBackground = true;
            lanceur.Start();
        }

        // ---------- Jeu en cours d'execution ----------
        private bool FermerJeuSiEnCours(string targetDir)
        {
            List<Process> aFermer = new List<Process>();
            List<Process> tous = new List<Process>(Process.GetProcessesByName(AppName));
            tous.AddRange(Process.GetProcessesByName("Uninstall"));
            string normTarget = string.IsNullOrEmpty(targetDir) ? "" : targetDir.TrimEnd('\\') + "\\";
            string myPath = "";
            try { myPath = Application.ExecutablePath; } catch { }

            for (int i = 0; i < tous.Count; i++)
            {
                Process p = tous[i];
                try
                {
                    if (p.Id == Process.GetCurrentProcess().Id) continue;
                    bool matchNom = string.Equals(p.ProcessName, AppName, StringComparison.OrdinalIgnoreCase);
                    bool matchChemin = false;
                    if (!string.IsNullOrEmpty(normTarget))
                    {
                        try
                        {
                            if (p.MainModule != null && !string.IsNullOrEmpty(p.MainModule.FileName))
                                matchChemin = p.MainModule.FileName.StartsWith(normTarget, StringComparison.OrdinalIgnoreCase);
                        }
                        catch { }
                    }
                    if (matchNom || matchChemin) aFermer.Add(p);
                }
                catch { }
            }

            if (aFermer.Count == 0) return true;

            if (!ThemedDialog.Ask(this, Loc.T("d_running_t", AppName), Loc.T("d_running", AppName), DlgIcon.Warning)) return false;

            for (int i = 0; i < aFermer.Count; i++)
            {
                try
                {
                    if (!aFermer[i].HasExited)
                    {
                        aFermer[i].Kill();
                        aFermer[i].WaitForExit(5000);
                    }
                }
                catch { }
            }
            Thread.Sleep(500);
            return true;
        }

        private static void DeleteDirectoryRobust(string dir)
        {
            for (int i = 0; i < 12; i++)
            {
                try
                {
                    if (!Directory.Exists(dir)) return;
                    foreach (string f in Directory.GetFiles(dir, "*", SearchOption.AllDirectories))
                    {
                        try { File.SetAttributes(f, FileAttributes.Normal); } catch { }
                    }
                    Directory.Delete(dir, true);
                    return;
                }
                catch { Thread.Sleep(400); }
            }
        }

        private static void SupprimerFichiersSauvegarde(string dir)
        {
            try
            {
                if (!Directory.Exists(dir)) return;
                foreach (string f in Directory.GetFiles(dir))
                {
                    string ext = Path.GetExtension(f).ToLowerInvariant();
                    if (ext == ".json" || ext == ".bak" || ext == ".tmp")
                    {
                        try { File.SetAttributes(f, FileAttributes.Normal); File.Delete(f); } catch { }
                    }
                }
                if (Directory.GetFileSystemEntries(dir).Length == 0) Directory.Delete(dir, false);
            }
            catch { }
        }

        // Dossiers de raccourcis concernes selon la portee de l'installation
        private static void CollecterDossiersRaccourcis(int scope, List<string> profiles, List<string> desktopDirs, List<string> startDirs)
        {
            if (scope == 1)
            {
                desktopDirs.Add(Environment.GetFolderPath(Environment.SpecialFolder.CommonDesktopDirectory));
                startDirs.Add(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonPrograms), AppName));
            }
            else
            {
                for (int i = 0; i < profiles.Count; i++)
                {
                    desktopDirs.AddRange(ProfileUtil.DesktopDirsOf(profiles[i]));
                    startDirs.Add(Path.Combine(ProfileUtil.StartProgramsOf(profiles[i]), AppName));
                }
            }
        }

        private void Worker_DoWork(object sender, DoWorkEventArgs e)
        {
            InstallRequest req = (InstallRequest)e.Argument;
            e.Result = ExecuteOperation(req, delegate(int p, ProgressInfo pi) { worker.ReportProgress(p, pi); });
        }

        private object[] ExecuteOperation(InstallRequest req, Action<int, ProgressInfo> report)
        {
            WorkerOperation op = req.Op;
            string targetDir = req.TargetDir;

            if (op == WorkerOperation.Install || op == WorkerOperation.Repair)
            {
                bool isRepair = (op == WorkerOperation.Repair);
                bool isUpdate = req.IsUpdate;
                string prepMsg = isUpdate ? Loc.T("w_prep_update", AppName) : (isRepair ? Loc.T("w_prep_repair", AppName) : Loc.T("w_prep_install"));
                report(5, new ProgressInfo(ProgressStage.Prepare, prepMsg));

                try { Directory.CreateDirectory(targetDir); }
                catch (UnauthorizedAccessException) { throw new Exception(Loc.T("e_access", targetDir)); }
                try { Directory.CreateDirectory(req.SavesDir); }
                catch (UnauthorizedAccessException) { throw new Exception(Loc.T("e_access", req.SavesDir)); }

                string quarantineDir = Path.Combine(targetDir, "_repair_old");
                NettoyerQuarantaine(quarantineDir);
                Thread.Sleep(450);

                if (CompterSauvegardes(backupSavesDir, backupLocalStorageDir) > 0)
                {
                    report(10, new ProgressInfo(ProgressStage.RestoreSaves, Loc.T("w_restore")));
                    try
                    {
                        if (CompterFichiers(backupSavesDir) > 0) CopierDossierRecursif(backupSavesDir, req.SavesDir);
                        if (ContientSauvegardeAuto(backupLocalStorageDir) && !ContientSauvegardeAuto(localStorageDir))
                        {
                            if (Directory.Exists(localStorageDir)) Directory.Delete(localStorageDir, true);
                            CopierDossierRecursif(backupLocalStorageDir, localStorageDir);
                        }
                        if (Directory.Exists(backupRootDir)) Directory.Delete(backupRootDir, true);
                    }
                    catch { }
                    Thread.Sleep(650);
                }

                long totalBytes = 0;
                Assembly asm = Assembly.GetExecutingAssembly();
                ProgressStage fileStage = isRepair ? ProgressStage.RepairFiles : ProgressStage.InstallFiles;
                Dictionary<string, string> manifest = ChargerManifeste();

                using (Stream resStream = asm.GetManifestResourceStream("Lansam.game.zip"))
                {
                    if (resStream == null) throw new Exception(Loc.T("e_archive"));

                    using (ZipArchive archive = new ZipArchive(resStream, ZipArchiveMode.Read))
                    {
                        if (!isRepair) VerifierEspaceDisque(targetDir, archive);
                        if (manifest != null) VerifierSource(archive, manifest, report);
                        int totalEntries = Math.Max(1, archive.Entries.Count);
                        int current = 0;

                        foreach (ZipArchiveEntry entry in archive.Entries)
                        {
                            current++;
                            string destPath = Path.Combine(targetDir, entry.FullName.Replace('/', '\\'));

                            if (string.IsNullOrEmpty(entry.Name))
                                Directory.CreateDirectory(destPath);
                            else
                            {
                                ExtraireFichierSecurise(entry, destPath, quarantineDir);
                                totalBytes += entry.Length;
                            }

                            if (current % 4 == 0 || current == totalEntries)
                            {
                                int pct = 14 + (int)((current * 72.0) / totalEntries);
                                string msg = Loc.T(isUpdate ? "w_files_update" : (isRepair ? "w_files_repair" : "w_files_install"), current, totalEntries);
                                report(pct, new ProgressInfo(fileStage, msg, current, totalEntries));
                            }
                        }
                    }
                }

                NettoyerQuarantaine(quarantineDir);

                if (manifest != null) VerifierInstallation(targetDir, manifest, report);

                string gameExe = Path.Combine(targetDir, AppName + ".exe");
                string uninstallExe = Path.Combine(targetDir, "Uninstall.exe");

                // Informations d'installation (profils concernes, langue...) lues par le desinstallateur
                bool savesPerso = !ProfileUtil.SamePath(req.SavesDir, defaultSavesDir);
                InstallInfo info = new InstallInfo();
                info.Scope = req.Scope;
                info.Profiles = new List<string>(req.Profiles);
                info.Lang = Loc.Index;
                info.SavesDir = savesPerso ? req.SavesDir : "";
                info.OrigProfile = req.OrigProfile;
                info.Write(targetDir);
                if (!isRepair) GameConfig.WriteSavesDir(ProfileUtil.AppDataOf(req.OrigProfile), savesPerso ? req.SavesDir : null);

                report(90, new ProgressInfo(ProgressStage.UpdateShortcuts, Loc.T("w_shortcuts")));
                List<string> desktopDirs = new List<string>();
                List<string> startDirs = new List<string>();
                CollecterDossiersRaccourcis(req.Scope, req.Profiles, desktopDirs, startDirs);

                for (int i = 0; i < desktopDirs.Count; i++)
                {
                    try
                    {
                        string lnk = Path.Combine(desktopDirs[i], AppName + ".lnk");
                        if (req.Desktop || (isRepair && File.Exists(lnk)))
                            CreerRaccourci(lnk, gameExe, targetDir, Loc.T("b_launch", AppName));
                    }
                    catch { }
                }
                for (int i = 0; i < startDirs.Count; i++)
                {
                    try
                    {
                        if (req.StartMenu || (isRepair && Directory.Exists(startDirs[i])))
                        {
                            Directory.CreateDirectory(startDirs[i]);
                            CreerRaccourci(Path.Combine(startDirs[i], AppName + ".lnk"), gameExe, targetDir, Loc.T("b_launch", AppName));
                            CreerRaccourci(Path.Combine(startDirs[i], Loc.T("t_un", AppName) + ".lnk"), uninstallExe, targetDir, Loc.T("t_un", AppName));
                        }
                    }
                    catch { }
                }

                // Epinglage : uniquement pour l'utilisateur qui a lance l'installation
                if (!isRepair && ProfileUtil.SamePath(ProfileUtil.CurrentPath(), req.OrigProfile))
                {
                    if (req.Taskbar) PinUtil.PinToTaskbar(gameExe);
                    if (req.StartPin) PinUtil.PinToStart(gameExe);
                }
                Thread.Sleep(750);

                report(96, new ProgressInfo(ProgressStage.RegisterWindows, Loc.T("w_register")));
                RegistryKey hive = (req.Scope == 0) ? Registry.CurrentUser : Registry.LocalMachine;
                RegistryKey autre = (req.Scope == 0) ? Registry.LocalMachine : Registry.CurrentUser;
                try { autre.DeleteSubKeyTree(@"Software\Microsoft\Windows\CurrentVersion\Uninstall\" + AppName, false); } catch { }
                using (RegistryKey key = hive.CreateSubKey(@"Software\Microsoft\Windows\CurrentVersion\Uninstall\" + AppName))
                {
                    if (key != null)
                    {
                        key.SetValue("DisplayName", AppName, RegistryValueKind.String);
                        key.SetValue("DisplayVersion", AppVersion, RegistryValueKind.String);
                        key.SetValue("Publisher", AppPublisher, RegistryValueKind.String);
                        key.SetValue("InstallLocation", targetDir, RegistryValueKind.String);
                        key.SetValue("DisplayIcon", gameExe, RegistryValueKind.String);
                        key.SetValue("UninstallString", "\"" + uninstallExe + "\"", RegistryValueKind.String);
                        key.SetValue("NoModify", 0, RegistryValueKind.DWord);
                        key.SetValue("NoRepair", 0, RegistryValueKind.DWord);
                        key.SetValue("EstimatedSize", (int)Math.Max(1, totalBytes / 1024), RegistryValueKind.DWord);
                    }
                }
                Thread.Sleep(600);

                report(100, new ProgressInfo(ProgressStage.RegisterWindows, Loc.T(isUpdate ? "done_update" : (isRepair ? "done_repair" : "done_install"))));
                return new object[] { op, gameExe, req.OpenFolder, targetDir };
            }
            else
            {
                bool keepSaves = (op == WorkerOperation.UninstallKeepSaves);
                try { Environment.CurrentDirectory = Path.GetTempPath(); } catch { }
                InstallInfo info = InstallInfo.Read(targetDir);
                bool savesPerso = !ProfileUtil.SamePath(activeSavesDir, defaultSavesDir);

                if (keepSaves)
                {
                    report(15, new ProgressInfo(ProgressStage.BackupSaves, Loc.T("w_un_backup")));
                    try
                    {
                        bool copierFichiers = !savesPerso && CompterFichiers(activeSavesDir) > 0;
                        bool copierAuto = ContientSauvegardeAuto(localStorageDir);
                        if (copierFichiers || copierAuto)
                        {
                            if (Directory.Exists(backupRootDir)) Directory.Delete(backupRootDir, true);
                            Directory.CreateDirectory(backupRootDir);
                            if (copierFichiers) CopierDossierRecursif(activeSavesDir, backupSavesDir);
                            if (copierAuto) CopierDossierRecursif(localStorageDir, backupLocalStorageDir);
                            File.WriteAllText(
                                Path.Combine(backupRootDir, "backup_info.txt"),
                                "Sauvegarde conservee lors de la desinstallation le " + DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss")
                            );
                        }
                        if (Directory.Exists(activeAppDataDir)) Directory.Delete(activeAppDataDir, true);
                    }
                    catch { }
                    Thread.Sleep(650);
                }
                else
                {
                    report(15, new ProgressInfo(ProgressStage.DeleteSaves, Loc.T("w_un_delsaves")));
                    if (savesPerso) SupprimerFichiersSauvegarde(activeSavesDir);
                    try { if (Directory.Exists(activeAppDataDir)) Directory.Delete(activeAppDataDir, true); } catch { }
                    try { if (Directory.Exists(backupRootDir)) Directory.Delete(backupRootDir, true); } catch { }

                    // Autres profils concernes par l'installation
                    try
                    {
                        List<string> autres = new List<string>(info.Profiles);
                        if (info.Scope == 1) foreach (ProfileInfo pi in ProfileUtil.Enumerate()) autres.Add(pi.Path);
                        for (int i = 0; i < autres.Count; i++)
                        {
                            if (ProfileUtil.SamePath(autres[i], req.OrigProfile)) continue;
                            string d = Path.Combine(ProfileUtil.AppDataOf(autres[i]), AppName);
                            if (Directory.Exists(d)) { try { Directory.Delete(d, true); } catch { } }
                        }
                    }
                    catch { }
                    Thread.Sleep(550);
                }

                report(45, new ProgressInfo(ProgressStage.DeleteFiles, Loc.T("w_un_files")));
                if (!string.IsNullOrEmpty(targetDir) && Directory.Exists(targetDir) &&
                    (EstDossierDuJeu(targetDir) || File.Exists(Path.Combine(targetDir, "install-info.ini"))))
                {
                    DeleteDirectoryRobust(targetDir);
                }
                Thread.Sleep(550);

                report(70, new ProgressInfo(ProgressStage.DeleteShortcuts, Loc.T("w_un_shortcuts")));
                List<string> dDirs = new List<string>();
                List<string> sDirs = new List<string>();
                List<string> profs = new List<string>(info.Profiles);
                if (!profs.Contains(req.OrigProfile)) profs.Add(req.OrigProfile);
                CollecterDossiersRaccourcis(info.Scope, profs, dDirs, sDirs);
                CollecterDossiersRaccourcis(0, new List<string>(new string[] { req.OrigProfile }), dDirs, sDirs);
                for (int i = 0; i < dDirs.Count; i++)
                {
                    try { string l = Path.Combine(dDirs[i], AppName + ".lnk"); if (File.Exists(l)) File.Delete(l); } catch { }
                }
                for (int i = 0; i < sDirs.Count; i++)
                {
                    try { if (Directory.Exists(sDirs[i])) Directory.Delete(sDirs[i], true); } catch { }
                }
                Thread.Sleep(500);

                report(90, new ProgressInfo(ProgressStage.CleanRegistry, Loc.T("w_un_registry")));
                try { Registry.CurrentUser.DeleteSubKeyTree(@"Software\Microsoft\Windows\CurrentVersion\Uninstall\" + AppName, false); } catch { }
                try { Registry.LocalMachine.DeleteSubKeyTree(@"Software\Microsoft\Windows\CurrentVersion\Uninstall\" + AppName, false); } catch { }
                Thread.Sleep(500);

                report(100, new ProgressInfo(ProgressStage.CleanRegistry, Loc.T(keepSaves ? "done_keep" : "done_all")));
                return new object[] { op, null, false, targetDir };
            }
        }


        // ---------- Integrite SHA-256 ----------
        private static string Sha256Hex(Stream s)
        {
            using (System.Security.Cryptography.SHA256 sha = System.Security.Cryptography.SHA256.Create())
            {
                byte[] h = sha.ComputeHash(s);
                System.Text.StringBuilder sb = new System.Text.StringBuilder(64);
                for (int i = 0; i < h.Length; i++) sb.Append(h[i].ToString("x2"));
                return sb.ToString();
            }
        }

        private static Dictionary<string, string> ChargerManifeste()
        {
            try
            {
                using (Stream s = Assembly.GetExecutingAssembly().GetManifestResourceStream("Lansam.manifest.txt"))
                {
                    if (s == null) return null;
                    Dictionary<string, string> d = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
                    using (StreamReader r = new StreamReader(s, new System.Text.UTF8Encoding(false)))
                    {
                        string line;
                        while ((line = r.ReadLine()) != null)
                        {
                            line = line.Trim();
                            if (line.Length < 67 || line[64] != ' ' || line[65] != ' ') continue;
                            d[line.Substring(66).Replace('\\', '/')] = line.Substring(0, 64).ToLowerInvariant();
                        }
                    }
                    return d.Count > 0 ? d : null;
                }
            }
            catch { return null; }
        }

        // Avant l'installation : verifie que les fichiers embarques dans l'installateur ne sont pas corrompus
        private static void VerifierSource(ZipArchive archive, Dictionary<string, string> manifest, Action<int, ProgressInfo> report)
        {
            int total = Math.Max(1, archive.Entries.Count);
            int i = 0;
            foreach (ZipArchiveEntry entry in archive.Entries)
            {
                i++;
                if (string.IsNullOrEmpty(entry.Name)) continue;
                string key = entry.FullName.Replace('\\', '/');
                string expected;
                if (manifest.TryGetValue(key, out expected))
                {
                    string actual;
                    using (Stream es = entry.Open()) actual = Sha256Hex(es);
                    if (!string.Equals(actual, expected, StringComparison.OrdinalIgnoreCase))
                        throw new IntegrityException(Loc.T("e_integrity_src", key));
                }
                if (i % 8 == 0 || i == total)
                    report(11 + (int)((i * 2.0) / total), new ProgressInfo(ProgressStage.Prepare, Loc.T("w_verify_before"), i, total));
            }
        }

        // Apres l'installation : verifie chaque fichier ecrit sur le disque
        private static void VerifierInstallation(string targetDir, Dictionary<string, string> manifest, Action<int, ProgressInfo> report)
        {
            int total = Math.Max(1, manifest.Count);
            int i = 0;
            foreach (KeyValuePair<string, string> kv in manifest)
            {
                i++;
                string file = Path.Combine(targetDir, kv.Key.Replace('/', '\\'));
                string actual = null;
                try
                {
                    using (FileStream fs = new FileStream(file, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
                        actual = Sha256Hex(fs);
                }
                catch { }
                if (actual == null || !string.Equals(actual, kv.Value, StringComparison.OrdinalIgnoreCase))
                    throw new IntegrityException(Loc.T("e_integrity_dst", kv.Key));
                if (i % 8 == 0 || i == total)
                    report(87 + (int)((i * 3.0) / total), new ProgressInfo(ProgressStage.RepairFiles, Loc.T("w_verify_after"), i, total));
            }
        }

        private void Worker_RunWorkerCompleted(object sender, RunWorkerCompletedEventArgs e)
        {
            if (e.Error != null)
            {
                if (progressAnimPanel != null)
                {
                    animationTimer.Stop();
                    Controls.Remove(progressAnimPanel);
                    progressAnimPanel.Dispose();
                    progressAnimPanel = null;
                    Invalidate(true);
                }
                lblStatus.ForeColor = Theme.Danger;
                lblStatus.Text = Loc.T("st_error", e.Error.Message);
                btnSecondary.Text = Loc.T("b_close");
                btnSecondary.Enabled = true;
                operationCompleted = true;
                ThemedDialog.ShowInfo(this, Loc.T("d_err_t", AppName), Loc.T("d_err", e.Error.Message), DlgIcon.Error);
                return;
            }

            object[] res = (object[])e.Result;
            WorkerOperation op = (WorkerOperation)res[0];
            string gameExe = res[1] as string;
            completedOpenFolder = (bool)res[2];
            completedTargetDir = res[3] as string;

            operationCompleted = true;
            progressBar.Value = 100;

            PlusTard(0.9f, delegate { FinaliserOperation(op, gameExe); });
        }

        private void FinaliserOperation(WorkerOperation op, string gameExe)
        {
            lblStatus.ForeColor = Theme.Emerald;

            bool successInstallOrRepair = (op == WorkerOperation.Install || op == WorkerOperation.Repair)
                && !string.IsNullOrEmpty(gameExe) && File.Exists(gameExe);

            if (successInstallOrRepair)
            {
                completedGameExe = gameExe;
                btnSecondary.Text = Loc.T("b_close");
                btnSecondary.Enabled = true;
                btnSecondary.Visible = true;
                btnPrimary.Text = Loc.T("b_launch", AppName);
                btnPrimary.SetColors(Color.FromArgb(68, 42, 24), Color.FromArgb(95, 58, 32), Theme.Gold, Theme.GoldBright);
                btnPrimary.Enabled = true;
                btnPrimary.Visible = true;

                if (completedOpenFolder && !string.IsNullOrEmpty(completedTargetDir))
                {
                    try { Process.Start("explorer.exe", "\"" + completedTargetDir + "\""); } catch { }
                }
            }
            else
            {
                completedGameExe = null;
                btnSecondary.Visible = false;
                btnSecondary.Enabled = false;
                btnPrimary.Text = Loc.T("b_finish");
                btnPrimary.SetColors(Color.FromArgb(68, 42, 24), Color.FromArgb(95, 58, 32), Theme.Gold, Theme.GoldBright);
                btnPrimary.Enabled = true;
                btnPrimary.Visible = true;
            }

            string animTitle;
            string animSubtitle;
            CompletionAnimationPanel.AnimationType animType;

            switch (op)
            {
                case WorkerOperation.Install:
                    animType = CompletionAnimationPanel.AnimationType.Install;
                    animTitle = Loc.T("a_install_t");
                    animSubtitle = Loc.T("a_install_s", AppName);
                    lblStatus.Text = Loc.T("done_install");
                    break;
                case WorkerOperation.Repair:
                    animType = CompletionAnimationPanel.AnimationType.Repair;
                    animTitle = Loc.T(lastWasUpdate ? "a_update_t" : "a_repair_t");
                    animSubtitle = lastWasUpdate ? Loc.T("a_update_s", AppName, AppVersion) : Loc.T("a_repair_s");
                    lblStatus.Text = Loc.T(lastWasUpdate ? "done_update" : "done_repair");
                    break;
                case WorkerOperation.UninstallKeepSaves:
                    animType = CompletionAnimationPanel.AnimationType.Uninstall;
                    animTitle = Loc.T("a_un_t");
                    animSubtitle = Loc.T("a_un_keep_s");
                    lblStatus.Text = Loc.T("done_keep");
                    break;
                default:
                    animType = CompletionAnimationPanel.AnimationType.Uninstall;
                    animTitle = Loc.T("a_un_t");
                    animSubtitle = Loc.T("a_un_all_s");
                    lblStatus.Text = Loc.T("done_all");
                    break;
            }

            AfficherAnimation(animType, animTitle, animSubtitle);
        }

        // L'exe de desinstallation tourne depuis un dossier temporaire : il se supprime apres sa fermeture
        protected override void OnFormClosed(FormClosedEventArgs e)
        {
            base.OnFormClosed(e);
            if (launchOverlay != null) { launchOverlay.End(); }
            PlanifierAutoSuppression();
        }

        private void PlanifierAutoSuppression()
        {
            if (IsUninstallerBuild && fromTempInstallDir != null && !string.IsNullOrEmpty(selfTempDir) &&
                selfTempDir.IndexOf("LansamUninstall_", StringComparison.OrdinalIgnoreCase) >= 0)
            {
                try
                {
                    string exe = Application.ExecutablePath;
                    ProcessStartInfo psi = new ProcessStartInfo("cmd.exe",
                        "/c ping 127.0.0.1 -n 4 >nul & del /f /q \"" + exe + "\" & rmdir /q \"" + selfTempDir + "\"");
                    psi.CreateNoWindow = true;
                    psi.UseShellExecute = false;
                    psi.WindowStyle = ProcessWindowStyle.Hidden;
                    Process.Start(psi);
                }
                catch { }
            }
        }

        private static int RelancerDepuisTemp(SilentOptions so)
        {
            try
            {
                string self = Application.ExecutablePath;
                string dir = Path.GetDirectoryName(self);
                InstallInfo info = InstallInfo.Read(dir);
                string tmp = Path.Combine(Path.GetTempPath(), "LansamUninstall_" + Guid.NewGuid().ToString("N"));
                Directory.CreateDirectory(tmp);
                string copie = Path.Combine(tmp, "Uninstall.exe");
                File.Copy(self, copie, true);

                string args = "--from-temp \"" + dir + "\"";
                if (so.Silent)
                {
                    args += " /S";
                    if (so.DeleteSaves) args += " /deletesaves";
                    if (!string.IsNullOrEmpty(so.Log)) args += " \"/log=" + so.Log + "\"";
                    if (!string.IsNullOrEmpty(so.Lang)) args += " /lang=" + so.Lang;
                }

                ProcessStartInfo psi = new ProcessStartInfo(copie, args);
                psi.UseShellExecute = true;
                psi.WorkingDirectory = tmp;
                if (so.Silent) psi.WindowStyle = ProcessWindowStyle.Hidden;
                if (info.Scope != 0 && !Elevation.IsAdmin()) psi.Verb = "runas";
                try
                {
                    Process p = Process.Start(psi);
                    if (so.Silent && p != null)
                    {
                        p.WaitForExit();
                        return p.ExitCode;
                    }
                }
                catch (Win32Exception)
                {
                    try { File.Delete(copie); Directory.Delete(tmp); } catch { }
                    return 740;
                }
            }
            catch { return 1; }
            return 0;
        }

        private static void CreerRaccourci(string shortcutPath, string targetExe, string workDir, string description)
        {
            Exception erreur = null;
            Thread t = new Thread(delegate()
            {
                object lien = null;
                try
                {
                    lien = new ShellLinkObject();
                    IShellLinkW raccourci = (IShellLinkW)lien;
                    raccourci.SetPath(targetExe);
                    raccourci.SetWorkingDirectory(workDir);
                    raccourci.SetIconLocation(targetExe, 0);
                    raccourci.SetDescription(description);
                    ((System.Runtime.InteropServices.ComTypes.IPersistFile)lien).Save(shortcutPath, true);
                }
                catch (Exception ex) { erreur = ex; }
                finally { if (lien != null) Marshal.ReleaseComObject(lien); }
            });
            t.SetApartmentState(ApartmentState.STA);
            t.Start();
            t.Join();
            if (erreur != null) throw erreur;
        }

        // ---------- Mode silencieux ----------
        private void TuerJeuSilencieux(string targetDir)
        {
            try
            {
                List<Process> tous = new List<Process>(Process.GetProcessesByName(AppName));
                tous.AddRange(Process.GetProcessesByName("Uninstall"));
                int moi = Process.GetCurrentProcess().Id;
                for (int i = 0; i < tous.Count; i++)
                {
                    try
                    {
                        if (tous[i].Id == moi) continue;
                        if (!tous[i].HasExited) { tous[i].Kill(); tous[i].WaitForExit(5000); }
                    }
                    catch { }
                }
                Thread.Sleep(400);
            }
            catch { }
        }

        private int RunSilent(SilentOptions so, Action<string> say)
        {
            bool admin = Elevation.IsAdmin();
            InstallRequest req = new InstallRequest();
            req.OrigProfile = origProfilePath;

            if (IsUninstallerBuild || so.Uninstall)
            {
                if (string.IsNullOrEmpty(existingInstallDir)) { say("No installation found."); return 2; }
                InstallInfo info = InstallInfo.Read(existingInstallDir);
                if (info.Scope != 0 && !admin) { say("Administrator rights are required."); return 740; }
                req.Op = so.DeleteSaves ? WorkerOperation.UninstallDeleteAll : WorkerOperation.UninstallKeepSaves;
                req.TargetDir = existingInstallDir;
                req.Scope = info.Scope;
                req.Profiles.AddRange(info.Profiles);
                if (req.Profiles.Count == 0) req.Profiles.Add(origProfilePath);
                req.SavesDir = activeSavesDir;
            }
            else if (so.Repair)
            {
                if (string.IsNullOrEmpty(existingInstallDir)) { say("No installation found."); return 2; }
                InstallInfo info = InstallInfo.Read(existingInstallDir);
                if (info.Scope != 0 && !admin) { say("Administrator rights are required."); return 740; }
                req.Op = WorkerOperation.Repair;
                req.IsUpdate = updateMode;
                req.TargetDir = existingInstallDir;
                req.Desktop = true;
                req.StartMenu = true;
                req.Scope = info.Scope;
                req.Profiles.AddRange(info.Profiles);
                if (req.Profiles.Count == 0) req.Profiles.Add(origProfilePath);
                req.SavesDir = activeSavesDir;
            }
            else
            {
                string dir = so.Dir;
                if (string.IsNullOrEmpty(dir)) dir = !string.IsNullOrEmpty(existingInstallDir) ? existingInstallDir :
                    Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs", AppName);
                try { dir = Path.GetFullPath(Environment.ExpandEnvironmentVariables(dir)); if (dir.Length > 3) dir = dir.TrimEnd('\\'); }
                catch { say("Invalid folder: " + dir); return 2; }

                int scope = so.AllUsers ? 1 : 0;
                if ((scope != 0 || !PathUtil.CanWriteTo(dir)) && !admin) { say("Administrator rights are required."); return 740; }

                string pm;
                if (!Prereq.DiskOk(dir, out pm)) { say(pm.Replace("\n", " ")); return 3; }

                string saves = !string.IsNullOrEmpty(so.Saves) ? so.Saves : activeSavesDir;
                if (!PathUtil.CanWriteTo(saves)) { say("Cannot write to the saves folder: " + saves); return 2; }

                req.Op = WorkerOperation.Install;
                req.TargetDir = dir;
                req.Desktop = !so.NoDesktop;
                req.StartMenu = !so.NoStartMenu;
                req.Taskbar = so.Taskbar;
                req.StartPin = so.StartPin;
                req.Scope = scope;
                req.SavesDir = saves;
                if (scope == 1) { foreach (ProfileInfo p in ProfileUtil.Enumerate()) req.Profiles.Add(p.Path); }
                else req.Profiles.Add(origProfilePath);
            }

            TuerJeuSilencieux(req.TargetDir);
            say("Operation: " + req.Op + " -> " + req.TargetDir);
            int lastPct = -1;
            ExecuteOperation(req, delegate(int pct, ProgressInfo pi)
            {
                if (pi != null && pct != lastPct) { lastPct = pct; say(pct + "% " + pi.Message); }
            });
            say("Done.");
            PlanifierAutoSuppression();
            return 0;
        }

        private static int SilentRun(SilentOptions so)
        {
            TextWriter log = null;
            try { if (!string.IsNullOrEmpty(so.Log)) log = new StreamWriter(so.Log, true, new System.Text.UTF8Encoding(false)); } catch { }
            Action<string> say = delegate(string m)
            {
                string line = DateTime.Now.ToString("HH:mm:ss") + " " + m;
                ConsoleUtil.Write(line);
                if (log != null) { try { log.WriteLine(line); log.Flush(); } catch { } }
            };
            try
            {
                if (!string.IsNullOrEmpty(so.Lang))
                {
                    int li = Array.IndexOf(Loc.Codes, so.Lang.ToLowerInvariant());
                    if (li >= 0) { Loc.Index = li; Carry.LangChosen = true; }
                }
                using (SetupForm f = new SetupForm())
                {
                    return f.RunSilent(so, say);
                }
            }
            catch (IntegrityException ex) { say("INTEGRITY ERROR: " + ex.Message); return 4; }
            catch (Exception ex) { say("ERROR: " + ex.Message); return 1; }
            finally { if (log != null) log.Dispose(); }
        }

        [STAThread]
        private static int Main()
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            string[] cmd = Environment.GetCommandLineArgs();
            bool fromTemp = false;
            for (int i = 1; i < cmd.Length; i++) if (cmd[i] == "--from-temp") fromTemp = true;
            SilentOptions so = SilentOptions.Parse(cmd);

            if (so.Help)
            {
                ThemedDialog.ShowInfo(null, "__NOM_JEU__ Setup", SilentOptions.UsageText, DlgIcon.Info);
                return 0;
            }

            if (IsUninstallerBuild && !fromTemp)
            {
                return RelancerDepuisTemp(so);
            }

            if (!IsUninstallerBuild)
            {
                string erreurOs;
                if (!Prereq.OsSupported(out erreurOs))
                {
                    if (so.Silent) { ConsoleUtil.Write(erreurOs.Replace("\n", " ")); return 3; }
                    ThemedDialog.ShowInfo(null, Loc.T("d_prereq_t"), erreurOs, DlgIcon.Error);
                    return 3;
                }
            }

            bool premiere = false;
            Mutex verrou = new Mutex(false, @"Local\__NOM_JEU___Installation");
            try
            {
                try { premiere = verrou.WaitOne(so.Silent ? 0 : 8000, false); }
                catch (AbandonedMutexException) { premiere = true; }

                if (!premiere)
                {
                    if (so.Silent) { ConsoleUtil.Write("Another installation is already running."); return 1618; }
                    ThemedDialog.ShowInfo(null, "__NOM_JEU__", Loc.T("d_already"), DlgIcon.Info);
                    return 1618;
                }

                if (so.Silent) return SilentRun(so);

                do
                {
                    Carry.Restart = false;
                    Application.Run(new SetupForm());
                } while (Carry.Restart);
                return 0;
            }
            finally
            {
                if (premiere) { try { verrou.ReleaseMutex(); } catch { } }
                verrou.Dispose();
            }
        }
    }
}
'@.Replace("//__SHARED_UI__", $SharedUiCs).Replace("__NOM_JEU__", $NomJeu).Replace("__VERSION_JEU__", $VersionJeu).Replace("__EDITEUR_JEU__", $EditeurJeu)

$SetupCsPath = "$DossierBuild\Setup.cs"
$ExeSetupFinal = Join-Path $DossierRelease "${NomJeu}_Setup.exe"
[System.IO.File]::WriteAllText($SetupCsPath, $SetupCs, $Utf8AvecBom)

# 9. Desinstallateur (Uninstall.exe) : meme code que l'installateur, compile avec /define:UNINSTALLER.
#    Au lancement il se copie dans %TEMP% puis supprime tout le dossier du jeu, y compris lui-meme.
Write-Host "9. Generation du desinstallateur (Uninstall.exe)..." -ForegroundColor Cyan
$UninstallExePath = "$DossierUnpacked\Uninstall.exe"

& $CscPath /nologo /target:winexe /optimize+ /codepage:65001 /define:UNINSTALLER `
    /win32icon:"$LogoIcoFull" `
    /win32manifest:"$ManifestPath" `
    /reference:System.Windows.Forms.dll `
    /reference:System.Drawing.dll `
    /reference:System.IO.Compression.dll `
    /reference:System.IO.Compression.FileSystem.dll `
    /out:"$UninstallExePath" `
    "$SetupCsPath"

if ($LASTEXITCODE -ne 0) {
    throw "La compilation de Uninstall.exe a echoue (csc exit code : $LASTEXITCODE)."
}
if (-not (Test-Path $UninstallExePath)) {
    throw "Uninstall.exe est introuvable apres compilation."
}

Signer-Executable $UninstallExePath

# Manifeste SHA-256 de tous les fichiers du jeu (verifie par l'installateur avant et apres l'installation)
Write-Host "   Calcul des sommes de controle SHA-256..." -ForegroundColor Cyan
$ManifestHashes = Join-Path $DossierBuild "files.sha256"
$ShaAlgo = [System.Security.Cryptography.SHA256]::Create()
$LignesHash = New-Object System.Collections.Generic.List[string]
$RacineUnpacked = (Resolve-Path $DossierUnpacked).Path.TrimEnd('\')
foreach ($Fichier in Get-ChildItem -LiteralPath $RacineUnpacked -Recurse -File) {
    $Flux = [System.IO.File]::OpenRead($Fichier.FullName)
    try { $Hash = ([System.BitConverter]::ToString($ShaAlgo.ComputeHash($Flux))).Replace("-", "").ToLowerInvariant() }
    finally { $Flux.Dispose() }
    $Relatif = $Fichier.FullName.Substring($RacineUnpacked.Length + 1).Replace("\", "/")
    $LignesHash.Add("$Hash  $Relatif")
}
[System.IO.File]::WriteAllLines($ManifestHashes, $LignesHash, $Utf8SansBom)
$ShaAlgo.Dispose()

# 10. Creation de l'installateur graphique (Lansam_Setup.exe)
Write-Host "10. Creation de l'installateur Windows moderne (${NomJeu}_Setup.exe)..." -ForegroundColor Cyan
$ZipArchive = "$DossierBuild\game.zip"
Add-Type -AssemblyName System.IO.Compression.FileSystem
[System.IO.Compression.ZipFile]::CreateFromDirectory($DossierUnpacked, $ZipArchive, [System.IO.Compression.CompressionLevel]::Optimal, $false)

& $CscPath /nologo /target:winexe /optimize+ /codepage:65001 `
    /win32icon:"$LogoIcoFull" `
    /win32manifest:"$ManifestPath" `
    /resource:"$ZipArchive,Lansam.game.zip" `
    /resource:"$ManifestHashes,Lansam.manifest.txt" `
    /reference:System.Windows.Forms.dll `
    /reference:System.Drawing.dll `
    /reference:System.IO.Compression.dll `
    /reference:System.IO.Compression.FileSystem.dll `
    /out:"$ExeSetupFinal" `
    "$SetupCsPath"

if ($LASTEXITCODE -ne 0) {
    throw "La compilation de ${NomJeu}_Setup.exe a echoue (csc exit code : $LASTEXITCODE)."
}
if (-not (Test-Path $ExeSetupFinal)) {
    throw "${NomJeu}_Setup.exe est introuvable apres compilation."
}

# 11. Signature numérique Authenticode de l'installeur final
Write-Host "11. Signature numerique de ${NomJeu}_Setup.exe..." -ForegroundColor Cyan
Signer-Executable $ExeSetupFinal

# Nettoyage des fichiers temporaires
Supprimer-DossierLong $DossierBuild

Write-Host ("Duree totale : {0:mm\:ss}" -f $Chrono.Elapsed) -ForegroundColor DarkGray
Write-Host "Termine ! Ton installateur Windows signe est pret : .\Release_Windows\${NomJeu}_Setup.exe" -ForegroundColor Green