# Installs the finished .exe, opens the app, then uninstalls it. Only on a throwaway PC.
if ($env:GITHUB_ACTIONS -ne 'true') { throw 'This test installs software, so it runs only on GitHub.' }
$ErrorActionPreference = 'Stop'
$setup = @(Get-ChildItem dist\*.exe)[0]; "Installer: $($setup.Name) $([Math]::Round($setup.Length / 1MB, 1)) MB"
Start-Process $setup.FullName '/S' -Wait
$u = Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*' | Where-Object DisplayName -like 'Resource OS*'
if (-not $u) { throw 'It is not in the installed apps list.' }; "Installed: $($u.DisplayName) by $($u.Publisher)"
$exe = Get-ChildItem "$env:LOCALAPPDATA\Programs" -Recurse -Filter 'Resource OS.exe' | Select-Object -First 1
$p = Start-Process $exe.FullName -PassThru; Start-Sleep 8
if (-not (Get-Process -Id $p.Id -ErrorAction Ignore)) { throw 'The installed app closed by itself.' }; 'The installed app opens and stays open'
Get-Process 'Resource OS' | Stop-Process -Force; Start-Sleep 2
$cmd = $u.UninstallString -replace '^"([^"]+)".*$', '$1'; Start-Process $cmd '/currentuser /S' -Wait
for ($i = 0; $i -lt 30 -and (Test-Path $exe.FullName); $i++) { Start-Sleep 1 }
if (Test-Path $exe.FullName) { throw 'The app is still there after uninstalling.' }; 'Uninstalled cleanly'
"SHA-256 $((Get-FileHash $setup).Hash.ToLower())"
