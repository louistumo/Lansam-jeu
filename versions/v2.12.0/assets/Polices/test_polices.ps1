Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

$dossierRacine = if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }
$nomFichierCredits = "Polices cr$([char]0x00E9)dits.txt" # "Polices crédits.txt"
$cheminCredits = Join-Path $dossierRacine $nomFichierCredits

# Recherche une correspondance dans "Polices crédits.txt" par ancien nom ou par nom Police_X
function Trouver-PoliceDepuisCredits {
    param(
        [string]$AncienNom,
        [string]$NomPoliceRecherche
    )
    if (-not (Test-Path $cheminCredits)) { return $null }

    $lignes = [System.IO.File]::ReadAllLines($cheminCredits, [System.Text.Encoding]::UTF8)
    foreach ($l in $lignes) {
        if ($l -match '^\s*-\s*(Police_\d+)\s*>\s*(.+?)\s*$') {
            $pNom = $Matches[1]
            $aNom = $Matches[2].Trim()
            if ($AncienNom -and ($aNom -eq $AncienNom)) {
                return @{ NomPolice = $pNom; AncienNom = $aNom }
            }
            if ($NomPoliceRecherche -and ($pNom -eq $NomPoliceRecherche)) {
                return @{ NomPolice = $pNom; AncienNom = $aNom }
            }
        }
    }
    return $null
}

# Fallback : retrouve le fichier Police_X.ttf identique dans Polices si absent de Polices crédits.txt
function Trouver-PoliceParFichier {
    param([System.IO.FileInfo]$FichierOriginal)
    try {
        $hashOrig = (Get-FileHash -Path $FichierOriginal.FullName -Algorithm MD5).Hash
        foreach ($candidat in (Get-ChildItem -Path $dossierRacine -Filter "Police_*.ttf" -File)) {
            if ($candidat.Length -eq $FichierOriginal.Length) {
                $hashCand = (Get-FileHash -Path $candidat.FullName -Algorithm MD5).Hash
                if ($hashCand -eq $hashOrig) {
                    return $candidat.BaseName
                }
            }
        }
    } catch {}
    return $null
}

# Fenêtre affichant les 3 blocs de code et leurs boutons Copier
function Afficher-FenetreCode {
    param(
        [string]$NomPolice,
        [string]$AncienNom,
        [bool]$DejaImportee = $false
    )

    $dlg = New-Object System.Windows.Forms.Form
    $prefixeTitre = if ($DejaImportee) {
        "Police d$([char]0x00E9)j$([char]0x00E0) import$([char]0x00E9)e"
    } else {
        "Police ajout$([char]0x00E9)e"
    }
    $dlg.Text = "$prefixeTitre : $NomPolice ($AncienNom)"
    $dlg.Size = New-Object System.Drawing.Size(660, 320)
    $dlg.StartPosition = "CenterParent"
    $dlg.FormBorderStyle = "FixedDialog"
    $dlg.MaximizeBox = $false
    $dlg.MinimizeBox = $false
    $dlg.BackColor = [System.Drawing.Color]::FromArgb(24, 24, 32)

    $snippets = @(
        @{
            Titre = "1. D$([char]0x00E9)claration de la variable :"
            Code  = "let $NomPolice = null;"
        },
        @{
            Titre = "2. Chargement de la police :"
            Code  = "$NomPolice = await loadFont(`"assets/Polices/$NomPolice.ttf`");"
        },
        @{
            Titre = "3. Utilisation de la police :"
            Code  = "textFont($NomPolice);"
        }
    )

    $y = 16
    foreach ($item in $snippets) {
        $lblTitre = New-Object System.Windows.Forms.Label
        $lblTitre.Text = $item.Titre
        $lblTitre.Font = New-Object System.Drawing.Font("Segoe UI", 9.5, [System.Drawing.FontStyle]::Bold)
        $lblTitre.ForeColor = [System.Drawing.Color]::FromArgb(255, 224, 115)
        $lblTitre.Location = New-Object System.Drawing.Point(18, $y)
        $lblTitre.AutoSize = $true
        $dlg.Controls.Add($lblTitre)

        $y += 22

        $txtCode = New-Object System.Windows.Forms.TextBox
        $txtCode.Text = $item.Code
        $txtCode.ReadOnly = $true
        $txtCode.Font = New-Object System.Drawing.Font("Consolas", 10.5)
        $txtCode.BackColor = [System.Drawing.Color]::FromArgb(38, 38, 48)
        $txtCode.ForeColor = [System.Drawing.Color]::White
        $txtCode.BorderStyle = "FixedSingle"
        $txtCode.Location = New-Object System.Drawing.Point(18, $y)
        $txtCode.Size = New-Object System.Drawing.Size(510, 28)
        $dlg.Controls.Add($txtCode)

        $btnCopier = New-Object System.Windows.Forms.Button
        $btnCopier.Text = "Copier"
        $btnCopier.Font = New-Object System.Drawing.Font("Segoe UI", 9, [System.Drawing.FontStyle]::Bold)
        $btnCopier.BackColor = [System.Drawing.Color]::FromArgb(65, 65, 82)
        $btnCopier.ForeColor = [System.Drawing.Color]::White
        $btnCopier.FlatStyle = "Flat"
        $btnCopier.Cursor = "Hand"
        $btnCopier.Location = New-Object System.Drawing.Point(538, ($y - 1))
        $btnCopier.Size = New-Object System.Drawing.Size(90, 28)
        $btnCopier.Tag = @{ Texte = $item.Code; Zone = $txtCode }

        $btnCopier.Add_Click({
            $info = $this.Tag
            [System.Windows.Forms.Clipboard]::SetText($info.Texte)
            $info.Zone.SelectAll()
            $this.Text = "Copi$([char]0x00E9) !"
            $this.BackColor = [System.Drawing.Color]::FromArgb(46, 139, 87)
        })

        $dlg.Controls.Add($btnCopier)
        $y += 46
    }

    $btnFermer = New-Object System.Windows.Forms.Button
    $btnFermer.Text = "Fermer"
    $btnFermer.Font = New-Object System.Drawing.Font("Segoe UI", 9.5)
    $btnFermer.BackColor = [System.Drawing.Color]::FromArgb(50, 50, 62)
    $btnFermer.ForeColor = [System.Drawing.Color]::White
    $btnFermer.FlatStyle = "Flat"
    $btnFermer.Location = New-Object System.Drawing.Point(538, ($y + 6))
    $btnFermer.Size = New-Object System.Drawing.Size(90, 30)
    $btnFermer.Add_Click({ $dlg.Close() })
    $dlg.Controls.Add($btnFermer)

    [void]$dlg.ShowDialog($form)
}

# Fenêtre principale
$form = New-Object System.Windows.Forms.Form
$form.Text = "Comparateur de polices (.ttf) - Cliquez sur une police pour l'importer ou copier son code"
$form.Size = New-Object System.Drawing.Size(940, 660)
$form.StartPosition = "CenterScreen"
$form.BackColor = [System.Drawing.Color]::FromArgb(20, 20, 26)

# Zone de saisie en haut
$txtSaisie = New-Object System.Windows.Forms.TextBox
$txtSaisie.Text = "LANSAM"
$txtSaisie.Font = New-Object System.Drawing.Font("Segoe UI", 14)
$txtSaisie.Dock = "Top"
$txtSaisie.BackColor = [System.Drawing.Color]::FromArgb(38, 38, 48)
$txtSaisie.ForeColor = [System.Drawing.Color]::White
$txtSaisie.BorderStyle = "FixedSingle"

# Zone défilante pour la liste des polices
$panelListe = New-Object System.Windows.Forms.FlowLayoutPanel
$panelListe.Dock = "Fill"
$panelListe.AutoScroll = $true
$panelListe.FlowDirection = "TopDown"
$panelListe.WrapContents = $false
$panelListe.Padding = New-Object System.Windows.Forms.Padding(12)

$form.Controls.Add($panelListe)
$form.Controls.Add($txtSaisie)

# Action déclenchée au clic sur un conteneur de police
$actionClicConteneur = {
    $data = $this.Tag
    $fichier = $data.Fichier
    $dossierPolice = $fichier.Directory.FullName

    # CAS 1 : Police déjà située directement à la racine du dossier Polices (ex: Police_1.ttf)
    if ($dossierPolice -eq $dossierRacine) {
        $nomPoliceRacine = $fichier.BaseName
        $infosCredit = Trouver-PoliceDepuisCredits -NomPoliceRecherche $nomPoliceRacine
        $ancienNomAffiche = if ($infosCredit) { $infosCredit.AncienNom } else { "Dossier Polices" }

        Afficher-FenetreCode -NomPolice $nomPoliceRacine -AncienNom $ancienNomAffiche -DejaImportee $true
        return
    }

    $cheminRelatif = $dossierPolice.Substring($dossierRacine.Length).TrimStart('\', '/')
    $ancienNom = ($cheminRelatif -split '[\\/]')[0]

    # CAS 2 : Le sous-dossier contient déjà un fichier FAIT / FAIT.txt -> ouverture directe des codes sans rien modifier
    $faitSansExt = Join-Path $dossierPolice "FAIT"
    $faitAvecExt = Join-Path $dossierPolice "FAIT.txt"
    if ((Test-Path $faitSansExt) -or (Test-Path $faitAvecExt)) {
        $infos = Trouver-PoliceDepuisCredits -AncienNom $ancienNom
        $nomExistant = if ($infos) { $infos.NomPolice } else { Trouver-PoliceParFichier -FichierOriginal $fichier }

        if ($nomExistant) {
            Afficher-FenetreCode -NomPolice $nomExistant -AncienNom $ancienNom -DejaImportee $true
        } else {
            [System.Windows.Forms.MessageBox]::Show(
                "Cette police est marqu$([char]0x00E9)e FAIT, mais aucun fichier Police_X.ttf correspondant n'a $([char]0x00E9)t$([char]0x00E9) trouv$([char]0x00E9) dans Polices.",
                "Correspondance introuvable",
                [System.Windows.Forms.MessageBoxButtons]::OK,
                [System.Windows.Forms.MessageBoxIcon]::Warning
            ) | Out-Null
        }
        return
    }

    # CAS 3 : Première importation de cette police
    $maxNumero = 0
    Get-ChildItem -Path $dossierRacine -Filter "Police_*.ttf" -File | ForEach-Object {
        if ($_.BaseName -match '^Police_(\d+)$') {
            $num = [int]$Matches[1]
            if ($num -gt $maxNumero) {
                $maxNumero = $num
            }
        }
    }
    $nouveauNom = "Police_$($maxNumero + 1)"
    $cheminDestination = Join-Path $dossierRacine "$nouveauNom.ttf"

    # Copie et renomme le fichier .ttf dans Polices (sans supprimer l'original)
    Copy-Item -Path $fichier.FullName -Destination $cheminDestination -Force

    # Crée le fichier texte vide nommé FAIT.txt dans le dossier de la police
    New-Item -Path $faitAvecExt -ItemType File -Force | Out-Null

    # Ajoute la ligne dans Polices crédits.txt
    $ligneCredit = "- $nouveauNom > $ancienNom"
    $contenuCredits = ""
    if (Test-Path $cheminCredits) {
        $contenuCredits = [System.IO.File]::ReadAllText($cheminCredits, [System.Text.Encoding]::UTF8)
        if ($contenuCredits.Length -gt 0 -and -not $contenuCredits.EndsWith("`n")) {
            $contenuCredits += "`r`n"
        }
    }
    $contenuCredits += "$ligneCredit`r`n"
    [System.IO.File]::WriteAllText($cheminCredits, $contenuCredits, [System.Text.UTF8Encoding]::new($false))

    # Met à jour visuellement la ligne dans la liste
    $data.Ligne.BackColor = [System.Drawing.Color]::FromArgb(26, 46, 34)
    $data.LblNom.Text = "$($fichier.Name)`n($ancienNom) [FAIT -> $nouveauNom]"
    $data.LblNom.ForeColor = [System.Drawing.Color]::LightGreen

    # Ouvre la fenêtre avec les extraits de code
    Afficher-FenetreCode -NomPolice $nouveauNom -AncienNom $ancienNom -DejaImportee $false
}

# Effets de survol sur les lignes
$actionSurvolEntree = {
    $ligne = $this.Tag.Ligne
    if ($ligne.BackColor.G -lt 40) {
        $ligne.BackColor = [System.Drawing.Color]::FromArgb(44, 44, 58)
    }
}
$actionSurvolSortie = {
    $ligne = $this.Tag.Ligne
    if ($ligne.BackColor.G -lt 40) {
        $ligne.BackColor = [System.Drawing.Color]::FromArgb(30, 30, 38)
    }
}

# Recherche récursive de tous les fichiers .ttf
$fichiersTTF = Get-ChildItem -Path $dossierRacine -Recurse -Filter *.ttf
$collections = @()
$labelsApercu = @()

foreach ($fichier in $fichiersTTF) {
    try {
        $pfc = New-Object System.Drawing.Text.PrivateFontCollection
        $pfc.AddFontFile($fichier.FullName)
        if ($pfc.Families.Count -eq 0) { continue }
        $collections += $pfc

        $famille = $pfc.Families[0]
        $style = [System.Drawing.FontStyle]::Regular
        if (-not $famille.IsStyleAvailable($style)) {
            foreach ($s in @([System.Drawing.FontStyle]::Bold, [System.Drawing.FontStyle]::Italic, [System.Drawing.FontStyle]::BoldItalic)) {
                if ($famille.IsStyleAvailable($s)) { $style = $s; break }
            }
        }
        $police = New-Object System.Drawing.Font($famille, 26, $style)

        $estRacine = ($fichier.Directory.FullName -eq $dossierRacine)
        $dejaFait = (-not $estRacine) -and (
            (Test-Path (Join-Path $fichier.Directory.FullName "FAIT")) -or
            (Test-Path (Join-Path $fichier.Directory.FullName "FAIT.txt"))
        )

        # Détermine le badge affiché à droite
        $badgeFait = ""
        if ($estRacine) {
            $badgeFait = " [Import$([char]0x00E9)e]"
        } elseif ($dejaFait) {
            $cheminRel = $fichier.Directory.FullName.Substring($dossierRacine.Length).TrimStart('\', '/')
            $nomDossierOrig = ($cheminRel -split '[\\/]')[0]
            $infoExistante = Trouver-PoliceDepuisCredits -AncienNom $nomDossierOrig
            $badgeFait = if ($infoExistante) { " [FAIT -> $($infoExistante.NomPolice)]" } else { " [FAIT]" }
        }

        # Conteneur de ligne
        $ligne = New-Object System.Windows.Forms.TableLayoutPanel
        $ligne.Width = 880
        $ligne.Height = 68
        $ligne.ColumnCount = 2
        $ligne.RowCount = 1
        [void]$ligne.ColumnStyles.Add((New-Object System.Windows.Forms.ColumnStyle([System.Windows.Forms.SizeType]::Percent, 66)))
        [void]$ligne.ColumnStyles.Add((New-Object System.Windows.Forms.ColumnStyle([System.Windows.Forms.SizeType]::Percent, 34)))
        $ligne.BackColor = if ($dejaFait -or $estRacine) { [System.Drawing.Color]::FromArgb(26, 46, 34) } else { [System.Drawing.Color]::FromArgb(30, 30, 38) }
        $ligne.Margin = New-Object System.Windows.Forms.Padding(0, 0, 0, 6)
        $ligne.Cursor = "Hand"

        # Texte rendu avec la police
        $lblTexte = New-Object System.Windows.Forms.Label
        $lblTexte.Text = $txtSaisie.Text
        $lblTexte.Font = $police
        $lblTexte.UseCompatibleTextRendering = $true
        $lblTexte.ForeColor = [System.Drawing.Color]::FromArgb(255, 224, 115)
        $lblTexte.Dock = "Fill"
        $lblTexte.TextAlign = "MiddleLeft"
        $lblTexte.Padding = New-Object System.Windows.Forms.Padding(12, 0, 0, 0)
        $lblTexte.Cursor = "Hand"

        # Nom du fichier et du dossier à droite
        $lblNom = New-Object System.Windows.Forms.Label
        $lblNom.Text = "$($fichier.Name)`n($($fichier.Directory.Name))$badgeFait"
        $lblNom.Font = New-Object System.Drawing.Font("Segoe UI", 9)
        $lblNom.ForeColor = if ($dejaFait -or $estRacine) { [System.Drawing.Color]::LightGreen } else { [System.Drawing.Color]::Silver }
        $lblNom.Dock = "Fill"
        $lblNom.TextAlign = "MiddleRight"
        $lblNom.Padding = New-Object System.Windows.Forms.Padding(0, 0, 12, 0)
        $lblNom.Cursor = "Hand"

        # Attache les données et les événements clic/survol au conteneur et à ses deux labels
        $meta = @{ Fichier = $fichier; Ligne = $ligne; LblNom = $lblNom }
        foreach ($ctrl in @($ligne, $lblTexte, $lblNom)) {
            $ctrl.Tag = $meta
            $ctrl.Add_Click($actionClicConteneur)
            $ctrl.Add_MouseEnter($actionSurvolEntree)
            $ctrl.Add_MouseLeave($actionSurvolSortie)
        }

        $ligne.Controls.Add($lblTexte, 0, 0)
        $ligne.Controls.Add($lblNom, 1, 0)
        $panelListe.Controls.Add($ligne)
        $labelsApercu += $lblTexte
    } catch {
        # Ignore un fichier .ttf invalide le cas échéant
    }
}

# Met à jour tous les aperçus en temps réel pendant la frappe
$txtSaisie.Add_TextChanged({
    foreach ($lbl in $labelsApercu) {
        $lbl.Text = $txtSaisie.Text
    }
})

# Adapte la largeur des lignes si la fenêtre est redimensionnée
$panelListe.Add_Resize({
    $largeur = [Math]::Max(400, $panelListe.ClientSize.Width - 30)
    foreach ($ctrl in $panelListe.Controls) {
        $ctrl.Width = $largeur
    }
})

[void]$form.ShowDialog()