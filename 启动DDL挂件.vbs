Set WshShell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
electronExe = scriptDir & "\node_modules\electron\dist\electron.exe"

If Not fso.FileExists(electronExe) Then
  MsgBox "Electron runtime not found. Please run npm install in " & scriptDir & " first.", vbExclamation, "DDL Widget"
  WScript.Quit 1
End If

If Not fso.FileExists(scriptDir & "\dist-electron\main.cjs") Or Not fso.FileExists(scriptDir & "\dist\index.html") Then
  MsgBox "Please run npm run build in " & scriptDir & " first.", vbExclamation, "DDL Widget"
  WScript.Quit 1
End If

WshShell.CurrentDirectory = scriptDir
WshShell.Run """" & electronExe & """ .", 0, False
