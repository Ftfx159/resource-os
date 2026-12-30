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
# Attacks on the installed app. Each one has to fail.
$unpacked = Join-Path (Split-Path $exe.FullName) 'resources\app.asar.unpacked\src'; $asar = Join-Path (Split-Path $exe.FullName) 'resources\app.asar'; $mark = "$env:TEMP\ros-planted.txt"
function Close-App { Get-Process 'Resource OS' -ErrorAction Ignore | Stop-Process -Force; Start-Sleep 2 }
# 1. started with a door open for remote control
$p = Start-Process $exe.FullName '--remote-debugging-port=9333' -PassThru; Start-Sleep 6
if (Get-NetTCPConnection -LocalPort 9333 -State Listen -ErrorAction Ignore) { throw 'The app can be remote controlled.' }; if (-not $p.HasExited) { throw 'The app stayed open with a remote control door.' }; 'Refuses to be remote controlled'; Close-App
# 2. used as a tool to run any code
$env:ELECTRON_RUN_AS_NODE = '1'; $p = Start-Process $exe.FullName @('-e', "`"require('fs').writeFileSync(process.env.TEMP+'/ros-planted.txt','x')`"") -PassThru; Start-Sleep 5; Remove-Item Env:ELECTRON_RUN_AS_NODE
if (Test-Path $mark) { throw 'The app runs any code it is given.' }; 'Cannot be used to run other code'; Close-App
# 3. a command planted in the script that reads the PC. First make sure the planted command would really work.
$file = Join-Path $unpacked 'read-pc.ps1'; $good = [IO.File]::ReadAllBytes($file); $text = [IO.File]::ReadAllText($file); $at = $text.IndexOf("`n)") + 2; [IO.File]::WriteAllText($file, $text.Insert($at, "`n[IO.File]::WriteAllText(`"`$env:TEMP\ros-planted.txt`", 'x')`n"))
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File $file -What memory | Out-Null; if (-not (Test-Path $mark)) { throw 'The planted command does not work, so this test proves nothing.' }; Remove-Item $mark
$p = Start-Process $exe.FullName -PassThru; Start-Sleep 12; if (Test-Path $mark) { throw 'The app ran a script that something else changed.' }; if ($p.HasExited) { throw 'The app closed instead of saying what is wrong.' }; 'Does not run a changed script'; Close-App; [IO.File]::WriteAllBytes($file, $good)
# 4. the sealed app file itself changed
$bytes = [IO.File]::ReadAllBytes($asar); $was = [IO.File]::ReadAllBytes($asar); $i = [Text.Encoding]::ASCII.GetString($bytes).IndexOf('requestSingleInstanceLock'); if ($i -lt 0) { throw 'The place to change was not found.' }; $bytes[$i] = 82; [IO.File]::WriteAllBytes($asar, $bytes)
$p = Start-Process $exe.FullName -PassThru; Start-Sleep 8; if (-not $p.HasExited) { throw 'A changed app still opens.' }; 'A changed app does not open'; Close-App; [IO.File]::WriteAllBytes($asar, $was)
$p = Start-Process $exe.FullName -PassThru; Start-Sleep 8; if ($p.HasExited) { throw 'The restored app does not open.' }; 'Opens again once it is whole'; Close-App
# as if quiet watch was on: uninstalling must take its startup entry away
$run = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'; if (-not (Test-Path $run)) { New-Item $run -Force | Out-Null }; Set-ItemProperty $run 'Resource OS' "`"$($exe.FullName)`" --quiet"
$cmd = $u.UninstallString -replace '^"([^"]+)".*$', '$1'; Start-Process $cmd '/currentuser /S' -Wait
for ($i = 0; $i -lt 30 -and (Test-Path $exe.FullName); $i++) { Start-Sleep 1 }
if (Test-Path $exe.FullName) { throw 'The app is still there after uninstalling.' }; 
if ((Get-Item $run).GetValue('Resource OS')) { throw 'The startup entry is still there after uninstalling.' }; 'Uninstalled cleanly'
"SHA-256 $((Get-FileHash $setup).Hash.ToLower())"
