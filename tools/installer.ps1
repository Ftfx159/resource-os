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
# the scripts must also work from inside the installed app
$d = & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path (Split-Path $exe.FullName) 'resources\app.asar.unpacked\src\read-pc.ps1') -What details | ConvertFrom-Json
if (-not $d[0].cpu.parts) { throw 'The installed app cannot read the PC details.' }; "Reads the PC: $($d[0].cpu.name)"
# as if quiet watch was on: uninstalling must take its startup entry away
$run = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'; if (-not (Test-Path $run)) { New-Item $run -Force | Out-Null }; Set-ItemProperty $run 'Resource OS' "`"$($exe.FullName)`" --quiet"
$cmd = $u.UninstallString -replace '^"([^"]+)".*$', '$1'; Start-Process $cmd '/currentuser /S' -Wait
for ($i = 0; $i -lt 30 -and (Test-Path $exe.FullName); $i++) { Start-Sleep 1 }
if (Test-Path $exe.FullName) { throw 'The app is still there after uninstalling.' }; 
if ((Get-Item $run).GetValue('Resource OS')) { throw 'The startup entry is still there after uninstalling.' }; 'Uninstalled cleanly'
"SHA-256 $((Get-FileHash $setup).Hash.ToLower())"
