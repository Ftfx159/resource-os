# The only script that changes something on the PC. Each run does one thing the user asked for. Prints JSON.
param(
  [ValidateSet('startup','emptybin','uninstall','removebuiltin','restorebuiltin','privacy','trim','standby','combine','hold','flushdns','driver','restartdevice','enabledevice','chkdsk','repair','component','block','unblock','close')][string]$What,
  [string]$Name64, [ValidateSet('on','off')][string]$To, [string]$Key64, [ValidatePattern('^[A-Za-z0-9.]+_[a-z0-9]{13}$')][string]$Family,
  [ValidatePattern('^[a-z]+=(\d{1,9}|x)(,(\d{1,9}|x))*(;[a-z]+=(\d{1,9}|x)(,(\d{1,9}|x))*)*$')][string]$Set,   # adid=0;start=0,x where x = not set
  [ValidatePattern('^\d{1,9}-\d{15,20}(,\d{1,9}-\d{15,20})*$')][string]$Ids,   # process number and the moment it started
  [ValidatePattern('^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}(,[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}){0,39}$')][string]$Update,   # numbers of driver updates
  [switch]$Raised,
  [string]$Base = 'HKCU:\Software\Microsoft\Windows\CurrentVersion'   # another place, for tests
)
# Load what is needed by its exact place. Letting PowerShell search for it took over 20 seconds on some PCs.
$PSModuleAutoLoadingPreference = 'None'
'Microsoft.PowerShell.Management', 'Microsoft.PowerShell.Utility' | ForEach-Object { Import-Module "$PSHOME\Modules\$_" }
if ($What -like '*builtin') { Import-Module "$PSHOME\Modules\Appx" }
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
function From64($s) { [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($s)) }

$more = @{ ok = $true }
$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
# The work only an administrator may do. Each part answers with a number: 0 done, 10 done after a restart, the others say why not.
$work = @{
  # Drivers from Microsoft's Windows Update, chosen by their numbers. Windows itself checks who signed them.
  driver = {
    if (-not $Update) { return 6 }
    $s = New-Object -ComObject Microsoft.Update.Session; $c = New-Object -ComObject Microsoft.Update.UpdateColl; $want = $Update -split ','
    foreach ($x in $s.CreateUpdateSearcher().Search("IsInstalled=0 and Type='Driver' and IsHidden=0").Updates) { if ([string]$x.Identity.UpdateID -in $want) { if (-not $x.EulaAccepted) { $x.AcceptEula() }; [void]$c.Add($x) } }
    if (-not $c.Count) { return 6 }
    $d = $s.CreateUpdateDownloader(); $d.Updates = $c; if ([int]$d.Download().ResultCode -ne 2) { return 7 }
    $i = $s.CreateUpdateInstaller(); if ($i.IsBusy) { return 9 }; $i.Updates = $c; $r = $i.Install()
    if ([int]$r.ResultCode -eq 3) { return 14 }; if ([int]$r.ResultCode -ne 2) { return 8 }; if ($r.RebootRequired) { return 10 }; 0
  }
  restartdevice = { & $device '/restart-device' }
  enabledevice = { & $device '/enable-device' }
  # Looks at the file system while Windows runs, and repairs what can be repaired without a restart
  chkdsk = { & "$env:SystemRoot\System32\chkdsk.exe" $env:SystemDrive /scan | Out-Null; $n = $LASTEXITCODE; if ($n -eq 0) { return 0 }; if ($n -eq 1) { return 11 }
    # The other numbers can also mean "could not look", so Windows is asked whether the drive waits for a repair
    Import-Module "$PSHOME\Modules\CimCmdlets"; $v = $null; try { $v = Get-CimInstance -Namespace root/Microsoft/Windows/Storage -ClassName MSFT_Volume -ErrorAction Stop | Where-Object DriveLetter -eq $env:SystemDrive[0] } catch { $v = $null }
    if ($v.HealthStatus -in 2, 3) { 12 } else { 8 } }
  # Old copies that Windows keeps after an update. Windows' own tool decides what it no longer needs.
  component = { & "$env:SystemRoot\System32\Dism.exe" /Online /Cleanup-Image /StartComponentCleanup /Quiet /NoRestart | Out-Null; switch ($LASTEXITCODE) { 0 { 0 } 3010 { 10 } default { 8 } } }
  # One rule of Windows Firewall for one program. It never touches a part of Windows or a rule of someone else.
  block = { & $wall $true }
  unblock = { & $wall $false }
  # Windows checks its own files. If it cannot repair them, it fetches fresh ones from Windows Update and checks again.
  # What sfc did is read from Windows' own record, because its exit number does not say it.
  repair = {
    $sfc = {
      $from = (Get-Date).AddSeconds(-2); & "$env:SystemRoot\System32\sfc.exe" /scannow | Out-Null; $end = $LASTEXITCODE; $seen = $false; $fixed = $false; $left = $false
      foreach ($log in @(Get-ChildItem "$env:SystemRoot\Logs\CBS" -Filter '*.log' | Where-Object { $_.Name -eq 'CBS.log' -or $_.LastWriteTime -ge $from })) { # Windows keeps CBS.log open, so its shown time can be old
        $f = [IO.File]::Open($log.FullName, 'Open', 'Read', 'ReadWrite, Delete'); $t = New-Object IO.StreamReader $f
        try { while ($null -ne ($l = $t.ReadLine())) { if ($l.Contains('[SR]') -and $l.Length -gt 19 -and $l.Substring(0, 19) -ge $from.ToString('yyyy-MM-dd HH:mm:ss')) { $seen = $true; if ($l.Contains('Cannot repair member file')) { $left = $true } elseif ($l -match 'Repair(ing|ed) (corrupted )?file|Repairing [1-9]\d* component') { $fixed = $true } } } } finally { $t.Dispose() }
      }
      if (-not $seen) { if ($end -eq 0) { 15 } else { 8 } } elseif ($left) { 13 } elseif ($fixed) { 11 } else { 0 }
    }
    $n = @(& $sfc)[-1]; if ($n -ne 13) { return $n }
    & "$env:SystemRoot\System32\Dism.exe" /Online /Cleanup-Image /RestoreHealth /Quiet /NoRestart | Out-Null; $n = @(& $sfc)[-1]; if ($n -eq 0) { 11 } else { $n }
  }
}
$wall = {
  param($shut)
  $p = From64 $Key64; if ($p -notmatch '^[A-Za-z]:\\[^"|<>*?\r\n]+\.exe$' -or $p -like "$env:SystemRoot\*") { return 6 }; if ($shut -and -not (Test-Path -LiteralPath $p -PathType Leaf)) { return 6 }
  $h = [Security.Cryptography.SHA256]::Create(); $n = 'Resource OS block ' + (-join ($h.ComputeHash([Text.Encoding]::UTF8.GetBytes($p.ToLowerInvariant()))[0..7] | ForEach-Object { $_.ToString('x2') })); $netsh = "$env:SystemRoot\System32\netsh.exe"
  & $netsh advfirewall firewall delete rule "name=$n" | Out-Null; if (-not $shut) { if ($LASTEXITCODE -eq 0) { return 0 } else { return 6 } }
  foreach ($d in 'out', 'in') { & $netsh advfirewall firewall add rule "name=$n" "dir=$d" action=block "program=$p" enable=yes profile=any | Out-Null; if ($LASTEXITCODE -ne 0) { & $netsh advfirewall firewall delete rule "name=$n" | Out-Null; return 8 } }
  0
}
$device = {
  param($how)
  $id = From64 $Key64; Import-Module "$PSHOME\Modules\CimCmdlets"   # only a device that is really there
  if ($id -match '["\r\n]' -or -not (Get-CimInstance Win32_PnPEntity | Where-Object { $_.DeviceID -eq $id })) { return 6 }
  & "$env:SystemRoot\System32\pnputil.exe" $how $id | Out-Null; switch ($LASTEXITCODE) { 0 { 0 } 3010 { 10 } default { 8 } }
}
try {
  if ($What -in 'trim','standby','combine','hold') { Add-Type -Path (Join-Path $PSScriptRoot 'native.cs') }
  switch ($What) {
    'startup' {
      # The same switch Task Manager uses: the entry stays, Windows just skips it
      $name = From64 $Name64
      $run = Get-Item -LiteralPath "$Base\Run" -ErrorAction SilentlyContinue
      if ($run -and $run.GetValueNames() -contains $name) { $key = "$Base\Explorer\StartupApproved\Run" }
      elseif (Test-Path -LiteralPath (Join-Path ([Environment]::GetFolderPath('Startup')) $name)) { $key = "$Base\Explorer\StartupApproved\StartupFolder" }
      else { throw 'That program is no longer in the startup list.' }
      if (-not (Test-Path -LiteralPath $key)) { New-Item -Path $key -Force | Out-Null }
      $bytes = if ($To -eq 'on') { @(2,0,0,0,0,0,0,0,0,0,0,0) } else { @(3,0,0,0) + [BitConverter]::GetBytes([datetime]::Now.ToFileTime()) }
      [Microsoft.Win32.Registry]::SetValue((Get-Item -LiteralPath $key).Name, $name, [byte[]]$bytes, 'Binary')
    }
    'privacy' {
      $list = @(Get-Content -LiteralPath (Join-Path $PSScriptRoot 'privacy.json') -Raw -Encoding UTF8 | ConvertFrom-Json | ForEach-Object { $_ })
      $todo = foreach ($one in $Set -split ';') {   # check everything before changing anything
        $id, $v = $one -split '='; $new = @($v -split ','); $s = $list | Where-Object { $_.id -eq $id }
        if (-not $s -or @($s.set).Count -ne $new.Count) { throw 'That is not one of the switches.' }
        for ($i = 0; $i -lt $new.Count; $i++) { [pscustomobject]@{ key = "HKCU:\$($s.set[$i][0])"; name = $s.set[$i][1]; value = $new[$i] } }
      }
      foreach ($t in $todo) {   # if Windows protects one, the others still change; the app looks afterwards
        try {
          if ($t.value -eq 'x') { if (Test-Path -LiteralPath $t.key) { Remove-ItemProperty -LiteralPath $t.key -Name $t.name -ErrorAction SilentlyContinue }; continue }
          if (-not (Test-Path -LiteralPath $t.key)) { New-Item -Path $t.key -Force | Out-Null }
          New-ItemProperty -LiteralPath $t.key -Name $t.name -Value ([int]$t.value) -PropertyType DWord -Force | Out-Null
        } catch { }
      }
    }
    'removebuiltin' {
      # Only for this user, and never a part Windows marks as not removable
      $p = Get-AppxPackage | Where-Object { $_.PackageFamilyName -eq $Family -and -not $_.NonRemovable }
      if (-not $p) { throw 'That app is no longer installed.' }
      $p | Remove-AppxPackage
    }
    'restorebuiltin' {
      # Windows often keeps a copy of its own apps. If it did not, this fails and the Store page is used.
      Add-AppxPackage -RegisterByFamilyName -MainPackage $Family
    }
    'trim' {
      # Every program of this person hands back what it is not using. The one in front and Windows' own drawing are left alone.
      $me = (Get-Process -Id $PID).SessionId; $front = [Ros]::Front(); $n = 0
      foreach ($p in Get-Process) { if ($p.SessionId -eq $me -and $p.Id -notin $PID, $front -and $p.Name -notin 'dwm','csrss','winlogon','audiodg','fontdrvhost' -and $p.WorkingSet64 -gt 20MB -and [Ros]::Trim($p.Id)) { $n++ } }
      $more.programs = $n
    }
    { $_ -in 'standby','combine' } {
      # Only an administrator may do this, so Windows asks for permission first
      if ($admin) { $r = if ($What -eq 'standby') { [Ros]::ClearStandby() } else { [Ros]::Combine() }; if ($Raised) { if ($r -ge 0) { exit 0 } else { exit 3 } }; if ($r -lt 0) { throw 'Windows did not allow this.' } }
      elseif ($Raised) { exit 3 }
      else {
        try { $p = Start-Process -FilePath "$PSHOME\powershell.exe" -ArgumentList "-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$PSCommandPath`" -What $What -Raised" -Verb RunAs -WindowStyle Hidden -PassThru -Wait } catch { throw 'Permission was not given, so nothing was changed.' }
        if ($p.ExitCode -ne 0) { throw 'Windows did not allow this.' }
      }
    }
    { $work.ContainsKey($_) } {
      if ($admin) { $code = [int](@(& $work[$What])[-1]); if ($Raised) { exit $code } }
      elseif ($Raised) { exit 3 }
      else {
        # Only numbers and coded text are passed on, so nothing in them can become a command
        $pass = if ($Update) { "-Update $Update" } elseif ($Key64 -match '^[A-Za-z0-9+/=]+$') { "-Key64 $Key64" } else { '' }
        try { $p = Start-Process -FilePath "$PSHOME\powershell.exe" -ArgumentList "-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$PSCommandPath`" -What $What $pass -Raised" -Verb RunAs -WindowStyle Hidden -PassThru -Wait } catch { throw 'Permission was not given, so nothing was changed.' }
        $code = [int]$p.ExitCode
      }
      $more.code = $code
    }
    'flushdns' { & "$env:SystemRoot\System32\ipconfig.exe" /flushdns | Out-Null; if ($LASTEXITCODE -ne 0) { throw 'Windows did not allow this.' } }
    'hold' {
      # Only programs of this person, only if it is still the same program, and never a part of Windows
      $me = (Get-Process -Id $PID).SessionId; $done = @()
      foreach ($one in $Ids -split ',') { $id, $t = $one -split '-'; $p = Get-Process -Id $id -ErrorAction SilentlyContinue; if ($p -and $p.SessionId -eq $me -and "$($p.StartTime.Ticks)" -eq $t -and $p.Path -and $p.Path -notlike "$env:SystemRoot\*" -and $p.Id -ne $PID -and [Ros]::Hold($p.Id, $To -eq 'on')) { $done += $one } }
      $more.done = $done
    }
    'close' {
      # Asks a program to close, the same as its own X. It can still ask to save, and nothing is forced.
      $me = (Get-Process -Id $PID).SessionId; $done = @()
      foreach ($one in $Ids -split ',') { $id, $t = $one -split '-'; $p = Get-Process -Id $id -ErrorAction SilentlyContinue; if ($p -and $p.SessionId -eq $me -and "$($p.StartTime.Ticks)" -eq $t -and $p.Path -and $p.Path -notlike "$env:SystemRoot\*" -and $p.CloseMainWindow()) { $done += $one } }
      $more.done = $done
    }
    'emptybin' { Clear-RecycleBin -Force -Confirm:$false -ErrorAction SilentlyContinue }
    'uninstall' {
      $key = From64 $Key64
      if ($key -notmatch '^HKEY_(LOCAL_MACHINE|CURRENT_USER)\\Software\\(WOW6432Node\\)?Microsoft\\Windows\\CurrentVersion\\Uninstall\\[^\\]+$') { throw 'That is not an installed app.' }
      $cmd = [string](Get-ItemProperty -LiteralPath "Registry::$key").UninstallString
      if ($cmd -match '^\s*"([^"]+)"\s*(.*)$' -or $cmd -match '^\s*(.+?\.exe)\s*(.*)$') { $exe = $Matches[1]; $rest = $Matches[2] } else { throw 'This app did not give a way to uninstall it.' }
      if ($exe -match '(^|\\)msiexec(\.exe)?$') { $exe = "$env:SystemRoot\System32\msiexec.exe"; $rest = $rest -replace '/I\s*\{', '/X{' }
      elseif (-not (Test-Path -LiteralPath $exe)) { throw 'The uninstaller of this app is missing.' }
      $p = if ($rest) { Start-Process -FilePath $exe -ArgumentList $rest -PassThru } else { Start-Process -FilePath $exe -PassThru }
      if ($p) { $p.WaitForExit(600000) | Out-Null }
    }
  }
  ConvertTo-Json $more -Compress
} catch { if ($Raised) { exit 3 }; ConvertTo-Json @{ error = $_.Exception.Message } -Compress }
