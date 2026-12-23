# ==========================================
# CONFIGURATION AUTOMATIQUE (meme dossier que ce script)
# ==========================================
$dossierScript = $PSScriptRoot
$dossierCible  = Join-Path $dossierScript "assets"
$cheminZip     = Join-Path $dossierScript "assets (version zip).zip"
$cheminZipTemp = Join-Path $env:TEMP "lansam_assets_temp.zip"
$delaiAttenteSecondes = 5
# ==========================================

# Arrete une eventuelle ancienne instance de ce script avant de demarrer
Get-CimInstance Win32_Process -Filter "Name = 'powershell.exe'" -ErrorAction SilentlyContinue |
    Where-Object { $_.ProcessId -ne $PID -and $_.CommandLine -like "*auto-zip.ps1*" } |
    ForEach-Object {
        Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
    }

if (-not (Test-Path -LiteralPath $dossierCible)) {
    exit 1
}

$watcher = New-Object System.IO.FileSystemWatcher
$watcher.Path = $dossierCible
$watcher.IncludeSubdirectories = $true
$watcher.InternalBufferSize = 65536
$watcher.EnableRaisingEvents = $true

Register-ObjectEvent $watcher "Changed" -SourceIdentifier "FS_Changed" | Out-Null
Register-ObjectEvent $watcher "Created" -SourceIdentifier "FS_Created" | Out-Null
Register-ObjectEvent $watcher "Deleted" -SourceIdentifier "FS_Deleted" | Out-Null
Register-ObjectEvent $watcher "Renamed" -SourceIdentifier "FS_Renamed" | Out-Null

$dernierChangement = Get-Date
$enAttenteDeZip = $false

try {
    while ($true) {
        $evt = Wait-Event -Timeout 1

        if ($null -ne $evt) {
            Remove-Event -EventIdentifier $evt.EventIdentifier -ErrorAction SilentlyContinue
            Get-Event -ErrorAction SilentlyContinue | Remove-Event -ErrorAction SilentlyContinue
            $dernierChangement = Get-Date
            $enAttenteDeZip = $true
        }

        if ($enAttenteDeZip -and ((Get-Date) - $dernierChangement).TotalSeconds -ge $delaiAttenteSecondes) {
            try {
                $fichiers = Get-ChildItem -LiteralPath $dossierCible -Force
                if ($fichiers.Count -eq 0) {
                    $enAttenteDeZip = $false
                    continue
                }

                if (Test-Path -LiteralPath $cheminZipTemp) {
                    Remove-Item -LiteralPath $cheminZipTemp -Force -ErrorAction Stop
                }

                Compress-Archive -Path "$dossierCible\*" -DestinationPath $cheminZipTemp -CompressionLevel Optimal -ErrorAction Stop
                Move-Item -LiteralPath $cheminZipTemp -Destination $cheminZip -Force -ErrorAction Stop

                $enAttenteDeZip = $false
            }
            catch {
                $dernierChangement = (Get-Date).AddSeconds(-($delaiAttenteSecondes - 2))
            }
        }
    }
}
finally {
    Unregister-Event -SourceIdentifier * -ErrorAction SilentlyContinue
    $watcher.Dispose()
}