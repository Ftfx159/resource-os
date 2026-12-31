# The only script that changes something on the PC. Each run does one thing the user asked for. Prints JSON.
param(
  [ValidateSet('startup','emptybin','uninstall','removebuiltin','restorebuiltin','privacy','trim','standby','combine','hold','flushdns','driver','restartdevice','enabledevice','chkdsk','repair','component','block','unblock','close','regclean','regback','traceclean','points','pointmake','pointdrop','pointon','pointroom','deep','sleepoff','sleepon','fraglook','fragrun','endquiet','disk','admin')][string]$What,
  [string]$Name64, [ValidateSet('on','off')][string]$To, [string]$Key64, [ValidatePattern('^[A-Za-z0-9.]+_[a-z0-9]{13}$')][string]$Family,
  [ValidatePattern('^[a-z]+=(\d{1,9}|x)(,(\d{1,9}|x))*(;[a-z]+=(\d{1,9}|x)(,(\d{1,9}|x))*)*$')][string]$Set,   # adid=0;start=0,x where x = not set
  [ValidatePattern('^\d{1,9}-\d{15,20}(,\d{1,9}-\d{15,20})*$')][string]$Ids,   # process number and the moment it started
  [ValidatePattern('^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}(,[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}){0,39}$')][string]$Update,   # numbers of driver updates
  [ValidatePattern('^[0-9a-f]{16}(,[0-9a-f]{16}){0,399}$')][string]$Marks, [ValidatePattern('^\d{13}$')][string]$Stamp, [ValidateSet('HKLM','HKCU')][string]$Side,   # entries of the registry
  [ValidatePattern('^\d{1,9}(,\d{1,9}){0,199}$')][string]$Seq, [ValidatePattern('^[a-z]+(,[a-z]+){0,9}$')][string]$Groups, [ValidatePattern('^[A-Z]:$')][string]$Drive, [ValidateSet('best','deep')][string]$Mode,
  [ValidatePattern('^ros-[0-9a-f]{32}$')][string]$Pipe,   # the way back from the part with administrator rights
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
if ($env:ROS_SPLIT -eq '1' -and -not $Raised) { $admin = $false }   # for tests: take the way over the permission question even when the rights are there

# Says something while the work is going on. If nobody listens any more, this throws and the work ends.
$script:way = $null
function Tell($o) { $l = ConvertTo-Json $o -Compress -Depth 6; if ($script:way) { $script:way.WriteLine($l) } else { [Console]::Out.WriteLine($l); [Console]::Out.Flush() } }
# Work that answers with more than a number. Every part gives back a table with `code` and what it found.
$talk = @{
  # The order comes as JSON. disks.ps1 looks everything up again before it changes anything.
  disk = { Invoke-Disk (From64 $Name64 | ConvertFrom-Json) }
  admin = { Invoke-Admin (From64 $Name64 | ConvertFrom-Json) }
  points = { Get-Points }
  pointmake = {
    if ((Get-Guard) -eq 'off') { return @{ code = 21 } }; $was0 = Get-Points; if ($was0.code) { return $was0 }; $old = @($was0.list | ForEach-Object { $_.seq }); $text = ((From64 $Name64) -replace '[\x00-\x1f"]', '').Trim(); if ($text.Length -gt 60) { $text = $text.Substring(0, 60) }
    # Windows makes at most one a day unless this value says otherwise. What was there before comes back.
    $k = (Open-Hive 'HKLM').OpenSubKey('SOFTWARE\Microsoft\Windows NT\CurrentVersion\SystemRestore', $true); $n = 'SystemRestorePointCreationFrequency'; $was = $k.GetValue($n)
    try { $k.SetValue($n, 0, 'DWord'); $r = Invoke-CimMethod -Namespace root/default -ClassName SystemRestore -MethodName CreateRestorePoint -Arguments @{ Description = $text; RestorePointType = [uint32]12; EventType = [uint32]100 } }
    finally { if ($null -eq $was) { $k.DeleteValue($n, $false) } else { $k.SetValue($n, $was, 'DWord') }; $k.Close() }
    # Windows puts it on its list a little later
    for ($i = 0; $i -lt 20; $i++) { $now = Get-Points; $new = @($now.list | Where-Object { $_.seq -notin $old }).Count; if ($new -or $r.ReturnValue -ne 0) { break }; Start-Sleep -Seconds 2 }
    if (-not $new) { $now.code = 8 }; $now
  }
  pointdrop = {
    $now = Get-Points; if ($now.code) { return $now }; $have = @($now.list | ForEach-Object { [int]$_.seq }); if (-not $have.Count) { return @{ code = 6 } }; $newest = ($have | Measure-Object -Maximum).Maximum; $bad = 0   # the newest always stays
    foreach ($n in $Seq -split ',') { $n = [int]$n; if ($n -eq $newest -or $n -notin $have) { $bad++; continue }; if ([Ros]::DropPoint($n) -ne 0) { $bad++ } }
    $now = Get-Points; $now.kept = $bad; $now
  }
  # More room for them, never less: with less, Windows would delete points
  pointroom = {
    $now = Get-Points; if ($now.code) { return $now }; if (-not $now.on) { return @{ code = 21 } }; if ($now.max -ge $now.total * 0.095) { return $now }
    & "$env:SystemRoot\System32\vssadmin.exe" resize shadowstorage "/for=$env:SystemDrive" "/on=$env:SystemDrive" /maxsize=10% | Out-Null; $was = $now.max; $now = Get-Points; if (-not $now.code -and $now.max -le $was) { $now.code = 8 }; $now
  }
  pointon = {
    if ((Get-Guard) -eq 'on') { $now = Get-Points; $now.same = $true; return $now }   # it was on all the time
    $p = (Open-Hive 'HKLM').OpenSubKey('SOFTWARE\Policies\Microsoft\Windows NT\SystemRestore'); if ($p -and $p.GetValue('DisableSR') -eq 1) { return @{ code = 22 } }
    [void](Invoke-CimMethod -Namespace root/default -ClassName SystemRestore -MethodName Enable -Arguments @{ Drive = "$env:SystemDrive\" })
    for ($i = 0; $i -lt 10 -and (Get-Guard) -ne 'on'; $i++) { Start-Sleep -Seconds 1 }   # Windows notes it a moment later
    $now = Get-Points; if (-not $now.on) { $now.code = 8 }; if ($now.code) { return $now }
    if ($now.max -ge 0 -and $now.max -lt $now.total * 0.02) { & "$env:SystemRoot\System32\vssadmin.exe" resize shadowstorage "/for=$env:SystemDrive" "/on=$env:SystemDrive" /maxsize=5% | Out-Null; $now = Get-Points }; $now
  }
  regclean = { @{ code = 0; done = @(Remove-Entries ($Marks -split ',') $Stamp $Side) } }
  traceclean = { @{ code = 0; done = @(Remove-Entries ($Marks -split ',') $Stamp $Side (From64 $Name64 | ConvertFrom-Json)) } }
  regback = { $n = [int]@(Restore-Entries $Stamp $Side)[-1]; if ($n -lt 0) { @{ code = 6 } } else { @{ code = 0; left = $n } } }
  deep = {
    $all = @{}; $wait = Test-Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\Auto Update\RebootRequired'; $want = @($Groups -split ',')
    foreach ($g in $want) { Tell @{ at = $g }; $sum = @{ files = 0; bytes = [long]0; left = 0 }
      if ($g -eq 'delivery') {
        try { Import-Module "$PSHOME\Modules\DeliveryOptimization"; $sum.bytes = [long](Get-DeliveryOptimizationStatus | Measure-Object FileSizeInCache -Sum).Sum; Delete-DeliveryOptimizationCache -Force | Out-Null; $sum.bytes -= [long](Get-DeliveryOptimizationStatus | Measure-Object FileSizeInCache -Sum).Sum; if ($sum.bytes -lt 0) { $sum.bytes = 0 } } catch { $sum.left = 1; $sum.bytes = 0 }
      } elseif ($g -eq 'updates' -and $wait) { $sum.wait = $true }   # an update waits for a restart and may still need its files
      elseif ($DEEP.ContainsKey($g)) { foreach ($x in $DEEP[$g]) { $r = Measure-Old $x[0] $x[1] $x[2] $true; foreach ($k in 'files', 'bytes', 'left') { $sum[$k] += $r[$k] } } }
      $all[$g] = $sum }
    @{ code = 0; groups = $all }
  }
  sleepoff = { & "$env:SystemRoot\System32\powercfg.exe" /hibernate off | Out-Null; @{ code = $(if ($LASTEXITCODE) { 8 } else { 0 }) } }
  sleepon = { & "$env:SystemRoot\System32\powercfg.exe" /hibernate on | Out-Null; @{ code = $(if ($LASTEXITCODE) { 8 } else { 0 }) } }
  fraglook = { Get-Frag }
  fragrun = {
    $kind = Get-Kind $Drive[0]; if ($Mode -eq 'deep' -and $kind -eq 'ssd') { return @{ code = 23 } }; $a = if ($kind -eq 'ssd') { $null } else { Get-Frag }
    $jobs = if ($kind -eq 'ssd') { , '/L' } elseif ($Mode -eq 'deep') { '/D', '/X' } else { , '/O' }; $n = 0
    foreach ($j in $jobs) { $n++; $i = New-Object Diagnostics.ProcessStartInfo "$env:SystemRoot\System32\defrag.exe", "$Drive $j /U"; $i.UseShellExecute = $false; $i.CreateNoWindow = $true; $i.RedirectStandardOutput = $true; $i.StandardOutputEncoding = [Text.Encoding]::UTF8
      $p = [Diagnostics.Process]::Start($i); $buf = New-Object char[] 2048; $tail = ''; $pc = -1
      try {
        $t = $p.StandardOutput.ReadAsync($buf, 0, 2048)
        while ($true) {
          if ($t.Wait(1000)) { $c = $t.Result; if ($c -le 0) { break }; $tail += (-join $buf[0..($c - 1)]).Replace([string][char]0, ''); $m = [regex]::Matches($tail, '(\d{1,3})\s?%'); if ($m.Count) { $pc = [Math]::Min(100, [int]$m[$m.Count - 1].Groups[1].Value) }; if ($tail.Length -gt 40) { $tail = $tail.Substring($tail.Length - 12) }; $t = $p.StandardOutput.ReadAsync($buf, 0, 2048) }
          Tell @{ step = $n; steps = @($jobs).Count; percent = $pc }
        }
        $p.WaitForExit()
      } finally { if (-not $p.HasExited) { try { $p.Kill() } catch { } } }   # nobody listens any more: Windows' tool may be ended at any time, files stay whole
      if ($p.ExitCode -ne 0) { return @{ code = 8 } }
    }
    @{ code = 0; kind = $kind; before = $a; after = $(if ($a) { Get-Frag } else { $null }) }
  }
}
function Get-Points {
  $r = @{ code = 0; list = @(); on = $false; used = -1; max = -1; total = [long]0; free = [long]0 }; $g = Get-Guard; if ($g -eq 'none') { $r.code = 20; return $r }; $r.on = $g -eq 'on'
  # A list that cannot be read is not an empty list
  $all = $null; for ($i = 0; $i -lt 3 -and $null -eq $all; $i++) { try { $all = @(Get-CimInstance -Namespace root/default -ClassName SystemRestore) } catch { if (-not $r.on) { $all = @() } else { Start-Sleep -Seconds 1 } } }
  if ($null -eq $all) { $r.code = 24; return $r }
  $r.list = @($all | Sort-Object { [int]$_.SequenceNumber } -Descending | ForEach-Object {
    $at = 0; try { $at = [DateTimeOffset]::new([datetime]::ParseExact(([string]$_.CreationTime).Substring(0, 14), 'yyyyMMddHHmmss', [Globalization.CultureInfo]::InvariantCulture, 'AssumeUniversal, AdjustToUniversal')).ToUnixTimeMilliseconds() } catch { }   # one odd date must not hide the whole list
    @{ seq = [int]$_.SequenceNumber; name = [string]$_.Description; type = [int]$_.RestorePointType; when = $at } })
  try { $v = Get-CimInstance Win32_Volume -Filter "DriveLetter='$env:SystemDrive'"; $r.total = [long]$v.Capacity; $r.free = [long]$v.FreeSpace; foreach ($s in Get-CimInstance Win32_ShadowStorage) { if ($s.Volume.DeviceID -eq $v.DeviceID) { $r.used = [long]$s.UsedSpace; $r.max = if ($s.MaxSpace -gt [long]::MaxValue) { [long]$v.Capacity } else { [long]$s.MaxSpace } } } } catch { }
  $r
}
function Get-Frag {
  $v = Get-CimInstance Win32_Volume -Filter "DriveLetter='$Drive'" | Where-Object DriveType -eq 3; if (-not $v) { return @{ code = 6 } }
  $r = Invoke-CimMethod -InputObject $v -MethodName DefragAnalysis; if ($r.ReturnValue -ne 0 -or -not $r.DefragAnalysis) { return @{ code = 8 } }; $d = $r.DefragAnalysis
  @{ code = 0; files = [int]$d.FilePercentFragmentation; free = [int]$d.FreeSpacePercentFragmentation; total = [int]$d.TotalPercentFragmentation; pieces = [double]$d.AverageFragmentsPerFile; broken = [long]$d.TotalFragmentedFiles; advice = [bool]$r.DefragRecommended }
}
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
  if ($talk.ContainsKey($What)) { . (Join-Path $PSScriptRoot 'care.ps1'); Import-Module "$PSHOME\Modules\CimCmdlets" }
  if ($What -in 'disk','admin') { . (Join-Path $PSScriptRoot 'disks.ps1') }
  if ($What -in 'trim','standby','combine','hold','regclean','traceclean','pointdrop','fragrun') { Add-Type -Path (Join-Path $PSScriptRoot 'native.cs') }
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
    { $talk.ContainsKey($_) } {
      $direct = $admin -or ($What -in 'regclean', 'regback', 'traceclean' -and $Side -eq 'HKCU')   # a person's own entries need no permission
      if ($direct) {
        if ($Raised) { $c = New-Object IO.Pipes.NamedPipeClientStream '.', $Pipe, 'Out'; $c.Connect(20000); $script:way = New-Object IO.StreamWriter $c, ([Text.UTF8Encoding]::new($false)); $script:way.AutoFlush = $true }
        $r = $null; try { $r = @(& $talk[$What])[-1] } catch { if ($Raised) { try { Tell @{ result = @{ code = 8 } } } catch { }; exit 0 }; throw }
        if ($Raised) { Tell @{ result = $r }; $script:way.Dispose(); exit 0 }; $more.data = $r
      } elseif ($Raised) { exit 3 }
      else {
        # The part with administrator rights answers through a pipe with a random name that only this run knows
        $name = 'ros-' + [guid]::NewGuid().ToString('N'); $srv = New-Object IO.Pipes.NamedPipeServerStream $name, 'In', 1, 'Byte', 'Asynchronous'; $pass = "-Pipe $name"
        foreach ($k in 'Marks', 'Stamp', 'Side', 'Seq', 'Groups', 'Drive', 'Mode') { $v = Get-Variable $k -ValueOnly; if ($v) { $pass += " -$k $v" } }; if ($Name64 -match '^[A-Za-z0-9+/=]+$') { $pass += " -Name64 $Name64" }   # all of these were checked at the top
        try { $p = Start-Process -FilePath "$PSHOME\powershell.exe" -ArgumentList "-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$PSCommandPath`" -What $What $pass -Raised" -Verb RunAs -WindowStyle Hidden -PassThru } catch { throw 'Permission was not given, so nothing was changed.' }
        $c = $srv.WaitForConnectionAsync(); while (-not $c.Wait(200)) { if ($p.HasExited -and -not $c.Wait(500)) { throw 'Windows did not allow this.' } }
        $in = New-Object IO.StreamReader $srv, ([Text.UTF8Encoding]::new($false))
        while ($null -ne ($l = $in.ReadLine())) { if ($l.StartsWith('{"result":')) { $more.data = (ConvertFrom-Json $l).result } else { [Console]::Out.WriteLine($l); [Console]::Out.Flush() } }
        if (-not $more.data) { throw 'Windows did not finish this change.' }
      }
      $more.code = [int]$more.data.code
    }
    'endquiet' {
      # A browser that has no window any more but goes on in the background. With a window it is never ended.
      $path = From64 $Key64; if ($path -notmatch '\\(chrome|msedge|brave|vivaldi|firefox)\.exe$') { throw 'That is not a browser.' }; $me = (Get-Process -Id $PID).SessionId
      $all = @(Get-Process | Where-Object { $_.SessionId -eq $me -and $_.Path -eq $path }); if (@($all | Where-Object { $_.MainWindowHandle -ne 0 }).Count) { throw 'The browser still has a window open.' }
      $all | Stop-Process -Force -ErrorAction SilentlyContinue; $more.count = $all.Count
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
      $from = [DateTime]::Now.AddSeconds(-1); $p = if ($rest) { Start-Process -FilePath $exe -ArgumentList $rest -PassThru } else { Start-Process -FilePath $exe -PassThru }
      # Many uninstallers copy themselves, start the copy and end at once. So everything they started is waited for, until the entry is gone.
      Import-Module "$PSHOME\Modules\CimCmdlets"; $known = @{}; if ($p) { $known[[int]$p.Id] = 1 }; $quiet = 0; $late = 0; $end = [DateTime]::Now.AddMinutes(10)
      while ([DateTime]::Now -lt $end) {
        $new = @(Get-CimInstance Win32_Process -Property ProcessId, ParentProcessId, CreationDate | Where-Object { $_.CreationDate -ge $from }); $alive = 0
        do { $more1 = $false; foreach ($x in $new) { if ($known[[int]$x.ParentProcessId] -and -not $known[[int]$x.ProcessId]) { $known[[int]$x.ProcessId] = 1; $more1 = $true } } } while ($more1)
        foreach ($x in $new) { if ($known[[int]$x.ProcessId]) { $alive++ } }
        if (-not $alive) { if (++$quiet -ge 4) { break } } else { $quiet = 0 }
        if (-not (Test-Path -LiteralPath "Registry::$key") -and (-not $alive -or ++$late -ge 40)) { break }   # some open a web page at the end; that is not waited for
        Start-Sleep -Milliseconds 700
      }
    }
  }
  ConvertTo-Json $more -Compress -Depth 7
} catch { if ($Raised) { exit 3 }; ConvertTo-Json @{ error = $_.Exception.Message } -Compress }
