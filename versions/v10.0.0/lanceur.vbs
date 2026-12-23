Set fso = CreateObject("Scripting.FileSystemObject")
Set WshShell = CreateObject("WScript.Shell")

dossier = fso.GetParentFolderName(WScript.ScriptFullName)
scriptPS = dossier & "\auto-zip.ps1"

If Not fso.FileExists(scriptPS) Then
    MsgBox "Fichier introuvable : " & scriptPS, vbCritical, "Erreur Auto-Zip"
    WScript.Quit 1
End If

commande = "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File """ & scriptPS & """"
WshShell.Run commande, 0, False