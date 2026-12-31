# Reads startup programs, installed programs and the Recycle Bin size. Changes nothing. Prints JSON.
param([ValidateSet('startup','apps','bin','builtin','health','busy','background','file','privacy','access','network','ready','memory','details','clock','graphics','batteries','wifi','drivers','driverupdates','measure','running','signs','internet','lastused','procs','blocked','drives','stream','weigh','dead','forced','deep','volumes','guard','traces','disks','services','tasks','people')][string]$What, [string]$Path64, [int]$Parent)
# Load what is needed by its exact place. Letting PowerShell search for it took over 20 seconds on some PCs.
$PSModuleAutoLoadingPreference = 'None'
'Microsoft.PowerShell.Management', 'Microsoft.PowerShell.Utility' | ForEach-Object { Import-Module "$PSHOME\Modules\$_" }
if ($What -like '*builtin') { Import-Module "$PSHOME\Modules\Appx" }
if ($What -in 'health','background','ready','memory','details','clock','drivers','measure','running','wifi','batteries','busy','signs','internet','drives','stream','volumes','disks','services','tasks','people') { Import-Module "$PSHOME\Modules\CimCmdlets" }
if ($What -in 'file','network') { Import-Module "$PSHOME\Modules\Microsoft.PowerShell.Security" }
$ErrorActionPreference = 'SilentlyContinue'
if ($What -in 'signs','guard') { Import-Module "$PSHOME\Modules\Microsoft.PowerShell.Diagnostics" }
if ($What -in 'dead','forced','deep','volumes','guard','traces') { . (Join-Path $PSScriptRoot 'care.ps1') }
if ($What -in 'disks','services','tasks','people') { . (Join-Path $PSScriptRoot 'disks.ps1') }
if ($What -in 'details','wifi','signs','weigh','dead','volumes','disks') { Add-Type -Path (Join-Path $PSScriptRoot 'native.cs') }
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)

function Get-Approved($path) {
  $map = @{}; $k = Get-Item $path
  if ($k) { foreach ($n in $k.GetValueNames()) { $b = $k.GetValue($n); if ($b -is [byte[]] -and $b.Length) { $map[$n] = ($b[0] % 2) -eq 0 } } }
  $map
}

$out = switch ($What) {
  'dead' { Find-Dead }
  'disks' { Find-Disks }
  'services' { Find-Services }
  'tasks' { Find-Tasks }
  'people' { Find-People }
  'traces' {
    $j = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($Path64)) | ConvertFrom-Json; Find-Traces $j
    # Shortcuts that lead into its folders
    $homes = @(Get-Homes $j.homes); $sh = New-Object -ComObject WScript.Shell
    if ($homes.Count) { foreach ($d in 'Programs', 'CommonPrograms', 'DesktopDirectory', 'CommonDesktopDirectory', 'pins') {
      $top = if ($d -eq 'pins') { "$env:APPDATA\Microsoft\Internet Explorer\Quick Launch" } else { [Environment]::GetFolderPath($d) }; if (-not $top) { continue }
      foreach ($f in Get-ChildItem -LiteralPath $top -Filter '*.lnk' -File -Recurse:($d -notlike '*Desktop*') -Force) { $t = [string]$sh.CreateShortcut($f.FullName).TargetPath; if ($t -and @($homes | Where-Object { $t.StartsWith($_, 'OrdinalIgnoreCase') }).Count) { [pscustomobject]@{ id = $f.FullName; group = 'shortcut'; name = $f.BaseName; path = $f.FullName; bytes = $f.Length; files = 1 } } } } }
  }
  'forced' { @(Find-Forced) + [pscustomobject]@{ managed = [bool](Test-Managed) } }
  'guard' {
    # The list itself needs an administrator. Everyone may read when Windows last wrote down that it made one, and whether it is set to make them.
    $e = Get-WinEvent -LogName Application -MaxEvents 1 -FilterXPath "*[System[Provider[@Name='System Restore'] and EventID=8194]]"; $k = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\SystemRestore'
    [pscustomobject]@{ state = Get-Guard; set = $k.RPSessionInterval -eq 1; last = if ($e) { [DateTimeOffset]::new($e.TimeCreated).ToUnixTimeMilliseconds() } else { 0 } }
  }
  'deep' {
    foreach ($g in $DEEP.Keys) { $sum = @{ id = $g; files = 0; bytes = [long]0; shut = 0 }; foreach ($x in $DEEP[$g]) { $r = Measure-Old $x[0] $x[1] $x[2] $false; $sum.files += $r.files; $sum.bytes += $r.bytes; $sum.shut += $r.left }; [pscustomobject]$sum }
    $h = Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\Power'; $f = Get-ChildItem "$env:SystemDrive\" -Force -Filter 'hiberfil.sys' -File | Select-Object -First 1
    [pscustomobject]@{ id = 'sleepfile'; on = $h.HibernateEnabled -eq 1; bytes = [long]$f.Length }
    [pscustomobject]@{ id = 'before'; on = Test-Path "$env:SystemDrive\Windows.old" }
    [pscustomobject]@{ id = 'waits'; on = Test-Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\Auto Update\RebootRequired' }
  }
  'volumes' {
    # Built-in drives, what they are, and when Windows last looked after them
    foreach ($v in @(Get-CimInstance Win32_Volume -Filter 'DriveType=3' | Where-Object { $_.DriveLetter -and $_.Capacity })) {
      $s = $null; if ($v.DeviceID -match '(\{[0-9a-fA-F-]{36}\})') { $s = Get-ChildItem 'HKLM:\SOFTWARE\Microsoft\Dfrg\Statistics' | Where-Object { $_.PSChildName -like "*$($Matches[1])*" } | Select-Object -First 1 }
      [byte[]]$t = @(); if ($s) { $t = $s.GetValue('LastRunTime') }; $when = 0; $f = if ($t.Length -eq 16) { 0..7 | ForEach-Object { [BitConverter]::ToUInt16($t, $_ * 2) } }   # year, month, weekday, day, hour, minute, second in world time
      if ($f -and $f[0] -gt 2000) { $when = [DateTimeOffset]::new($f[0], $f[1], $f[3], $f[4], $f[5], $f[6], [TimeSpan]::Zero).ToUnixTimeMilliseconds() }
      [pscustomobject]@{ id = [string]$v.DriveLetter; name = [string]$v.Label; fs = [string]$v.FileSystem; total = [long]$v.Capacity; free = [long]$v.FreeSpace; kind = [string](Get-Kind $v.DriveLetter[0]); when = $when }
    }
  }
  'lastused' {
    # When this person last opened each program. Windows keeps this list for its own Start menu, with every letter moved by 13.
    $turn = { param($s) $c = $s.ToCharArray(); for ($i = 0; $i -lt $c.Length; $i++) { $n = [int]$c[$i]; if (($n -ge 65 -and $n -le 77) -or ($n -ge 97 -and $n -le 109)) { $c[$i] = [char]($n + 13) } elseif (($n -ge 78 -and $n -le 90) -or ($n -ge 110 -and $n -le 122)) { $c[$i] = [char]($n - 13) } }; [string]::new($c) }
    $places = @{ '{6D809377-6AF0-444B-8957-A3773F02200E}' = $env:ProgramW6432; '{7C5A40EF-A0FB-4BFC-874A-C0F2E0B9FA8E}' = ${env:ProgramFiles(x86)}; '{F38BF404-1D43-42F2-9305-67DE0B28FC23}' = $env:SystemRoot; '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}' = "$env:SystemRoot\System32"; '{D65231B0-B2F1-4857-A4CE-A8E7C6EA7D27}' = "$env:SystemRoot\SysWOW64" }
    foreach ($k in @(Get-ChildItem 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\UserAssist')) {
      $c = $k.OpenSubKey('Count'); if (-not $c) { continue }
      foreach ($n in $c.GetValueNames()) {
        $b = $c.GetValue($n); if ($b -isnot [byte[]] -or $b.Length -ne 72) { continue }; $t = [BitConverter]::ToInt64($b, 60); if ($t -le 0) { continue }
        $name = & $turn $n; if ($name -match '^(\{[0-9A-Fa-f-]{36}\})(.*)$' -and $places[$Matches[1]]) { $name = $places[$Matches[1]] + $Matches[2] }
        [pscustomobject]@{ name = $name; when = [DateTimeOffset]::FromFileTime($t).ToUnixTimeMilliseconds(); times = [BitConverter]::ToInt32($b, 4) }
      }
    }
  }
  'procs' {
    # Programs of this person that run now: how much memory and processor time they took since they started, and whether they have a window
    $me = (Get-Process -Id $PID).SessionId
    Get-Process | Where-Object { $_.SessionId -eq $me -and $_.Id -ne $PID -and $_.Path } | Group-Object Path | ForEach-Object {
      $d = [string](@($_.Group | ForEach-Object { $_.Description } | Where-Object { $_ })[0]); $cpu = 0; foreach ($p in $_.Group) { if ($p.TotalProcessorTime) { $cpu += $p.TotalProcessorTime.TotalSeconds } }
      [pscustomobject]@{ path = $_.Name; name = if ($d.Trim()) { $d.Trim() } else { $_.Group[0].Name }; bytes = [long]($_.Group | Measure-Object PrivateMemorySize64 -Sum).Sum; now = [long]($_.Group | Measure-Object WorkingSet64 -Sum).Sum; cpu = [Math]::Round($cpu, 1); open = @($_.Group | Where-Object { $_.MainWindowHandle -ne 0 } | ForEach-Object { "$($_.Id)-$($_.StartTime.Ticks)" }) }
    }
    # Programs with more rights do not tell where they are. They count too, without a place and without processor time.
    Get-Process | Where-Object { $_.SessionId -eq $me -and $_.Id -ne $PID -and -not $_.Path } | Group-Object Name | ForEach-Object { [pscustomobject]@{ path = ''; name = $_.Name; bytes = [long]($_.Group | Measure-Object PrivateMemorySize64 -Sum).Sum; now = [long]($_.Group | Measure-Object WorkingSet64 -Sum).Sum; cpu = $null; open = @() } }
  }
  'blocked' {
    # Only the rules this app made, and whether Windows Firewall is on at all
    $r = 'HKLM:\SYSTEM\CurrentControlSet\Services\SharedAccess\Parameters\FirewallPolicy'; $k = Get-Item "$r\FirewallRules"
    $on = @('DomainProfile','StandardProfile','PublicProfile' | Where-Object { (Get-ItemProperty "$r\$_").EnableFirewall -eq 1 }).Count -gt 0
    [pscustomobject]@{ on = $on; paths = @($k.GetValueNames() | ForEach-Object { $v = [string]$k.GetValue($_); if ($v -match '\|Name=Resource OS block ' -and $v -match '\|App=([^|]+)\|' ) { [Environment]::ExpandEnvironmentVariables($Matches[1]) } } | Select-Object -Unique) }
  }
  'drives' { Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3' | Where-Object { $_.Size } | ForEach-Object { [pscustomobject]@{ id = [string]$_.DeviceID; name = [string]$_.VolumeName; total = [long]$_.Size; free = [long]$_.FreeSpace } } }
  'weigh' { [Weigh]::Go([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($Path64))); exit }
  'stream' {
    # One line each second for the live graphs, until the app closes the page or is gone. Windows counts these numbers anyway.
    $old = @{}; $says = @{}; $turn = 0; $clock = [Diagnostics.Stopwatch]::StartNew(); $was = 0.0; $threads = [Environment]::ProcessorCount
    while (Get-Process -Id $Parent) {
      $d = Get-CimInstance Win32_PerfRawData_PerfDisk_PhysicalDisk -Filter "Name='_Total'"
      $line = @{ t = $clock.ElapsedMilliseconds; read = [double]$d.DiskReadBytesPerSec; write = [double]$d.DiskWriteBytesPerSec; idle = [double]$d.PercentIdleTime; stamp = [double]$d.Timestamp_Sys100NS
        net = @([Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces() | Where-Object { $_.OperationalStatus -eq 'Up' -and [string]$_.NetworkInterfaceType -notin 'Loopback', 'Tunnel' } | ForEach-Object { $s = $_.GetIPStatistics(); @{ id = $_.Id; down = $s.BytesReceived; up = $s.BytesSent } }) }
      if ($turn % 2 -eq 0) {
        $now = $clock.Elapsed.TotalSeconds; $span = ($now - $was) * $threads; $was = $now; $new = @{}; $sum = @{}
        foreach ($p in Get-Process) { if ($p.Id -in 0, 4, $PID) { continue }; $c = if ($p.TotalProcessorTime) { $p.TotalProcessorTime.TotalSeconds } else { 0 }; $new[$p.Id] = $c; $x = $sum[$p.Name]; if (-not $x) { $x = $sum[$p.Name] = @{ name = $p.Name; cpu = 0.0; bytes = [long]0; path = $p.Path } }; $x.bytes += $p.WorkingSet64; if ($old.ContainsKey($p.Id) -and $c -ge $old[$p.Id]) { $x.cpu += $c - $old[$p.Id] } }
        if ($old.Count -and $span -gt 0) {
          $busy = @($sum.Values | Where-Object { $_.name -notin 'Memory Compression', 'Registry', 'Secure System' }); $pick = [ordered]@{}
          foreach ($x in @($busy | Sort-Object { $_.cpu } -Descending | Select-Object -First 5) + @($busy | Sort-Object { $_.bytes } -Descending | Select-Object -First 4)) { $pick[$x.name] = $x }
          $line.top = @($pick.Values | ForEach-Object { if (-not $says.ContainsKey($_.name)) { $says[$_.name] = if ($_.path) { ([string][Diagnostics.FileVersionInfo]::GetVersionInfo($_.path).FileDescription).Trim() } else { '' } }; @{ name = if ($says[$_.name]) { $says[$_.name] } else { $_.name }; cpu = [Math]::Round(100 * $_.cpu / $span, 1); bytes = $_.bytes } })
        }
        $old = $new
      }
      $turn++; [Console]::Out.WriteLine((ConvertTo-Json $line -Compress -Depth 4)); [Console]::Out.Flush()
      $rest = 1000 - ($clock.ElapsedMilliseconds - $line.t); if ($rest -gt 0) { Start-Sleep -Milliseconds $rest }
    }
  }
  'startup' {
    $a = 'Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved'
    foreach ($s in @(
      @('HKCU:\Software\Microsoft\Windows\CurrentVersion\Run', "HKCU:\$a\Run", 'you'),
      @('HKLM:\Software\Microsoft\Windows\CurrentVersion\Run', "HKLM:\$a\Run", 'everyone'),
      @('HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Run', "HKLM:\$a\Run32", 'everyone'))) {
      $on = Get-Approved $s[1]; $k = Get-Item $s[0]
      if ($k) { foreach ($n in $k.GetValueNames()) { if ($n) { [pscustomobject]@{ target = ''; id = "$($s[2])|$($s[1])|$n"; key = $n; name = $n; command = [string]$k.GetValue($n); who = $s[2]; enabled = if ($on.ContainsKey($n)) { $on[$n] } else { $true } } } } }
    }
    foreach ($s in @(@([Environment]::GetFolderPath('Startup'), "HKCU:\$a\StartupFolder", 'you'), @([Environment]::GetFolderPath('CommonStartup'), "HKLM:\$a\StartupFolder", 'everyone'))) {
      $on = Get-Approved $s[1]
      Get-ChildItem -LiteralPath $s[0] -File | Where-Object Name -ne 'desktop.ini' | ForEach-Object {
        $to = ''; if ($_.Extension -eq '.lnk') { if (-not $wsh) { $wsh = New-Object -ComObject WScript.Shell }; $to = [string]$wsh.CreateShortcut($_.FullName).TargetPath }
        [pscustomobject]@{ target = $to; id = "$($s[2])|folder|$($_.Name)"; key = $_.Name; name = $_.BaseName; command = $_.FullName; who = $s[2]; enabled = if ($on.ContainsKey($_.Name)) { $on[$_.Name] } else { $true } }
      }
    }
  }
  'apps' {
    'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*', 'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*', 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*' |
      ForEach-Object { Get-ItemProperty $_ } |
      Where-Object { $_.DisplayName -and $_.UninstallString -and $_.SystemComponent -ne 1 -and -not $_.ParentKeyName } |
      ForEach-Object { [pscustomobject]@{ id = $_.PSPath -replace '^.*::', ''; name = [string]$_.DisplayName; by = [string]$_.Publisher; version = [string]$_.DisplayVersion; bytes = [long]$_.EstimatedSize * 1024; date = [string]$_.InstallDate; place = [string]$_.InstallLocation; near = @(@([string]$_.UninstallString, [string]$_.DisplayIcon) | ForEach-Object { if ($_ -match '^\s*"?([A-Za-z]:\\[^"]+?)\\[^\\"]+\.(exe|ico|dll)') { $Matches[1] } } | Select-Object -Unique) } } |
      Sort-Object name, version -Unique
  }
  'builtin' { Get-AppxPackage | Where-Object { -not $_.IsFramework -and -not $_.NonRemovable } | ForEach-Object { [pscustomobject]@{ id = $_.PackageFamilyName } } }
  'privacy' {
    foreach ($s in (Get-Content -LiteralPath (Join-Path $PSScriptRoot 'privacy.json') -Raw -Encoding UTF8 | ConvertFrom-Json)) {
      [pscustomobject]@{ id = $s.id; values = @(foreach ($v in $s.set) { $k = Get-Item -LiteralPath "HKCU:\$($v[0])"; if ($k) { $k.GetValue($v[1]) } else { $null } }) }
    }
  }
  'health' {
    $av = $null
    if ((Get-CimInstance Win32_OperatingSystem).ProductType -eq 1) {   # servers do not keep this list
      $av = @(Get-CimInstance -Namespace root/SecurityCenter2 -ClassName AntiVirusProduct | ForEach-Object { [pscustomobject]@{ name = [string]$_.displayName; on = [bool]($_.productState -band 0x1000); old = [bool]($_.productState -band 0x10) } })
    }
    $fw = @('DomainProfile','StandardProfile','PublicProfile' | ForEach-Object { $v = (Get-ItemProperty "HKLM:\SYSTEM\CurrentControlSet\Services\SharedAccess\Parameters\FirewallPolicy\$_").EnableFirewall; if ($null -ne $v) { $v -eq 1 } })
    $up = Get-CimInstance Win32_QuickFixEngineering | Where-Object InstalledOn | Sort-Object InstalledOn | Select-Object -Last 1
    $dr = @(Get-CimInstance Win32_DiskDrive | ForEach-Object { [pscustomobject]@{ name = [string]$_.Model; status = [string]$_.Status } })
    $bat = $null
    if (Get-CimInstance Win32_Battery) {
      $f = Join-Path ([IO.Path]::GetTempPath()) ("ros-battery-$PID.xml")
      & "$env:SystemRoot\System32\powercfg.exe" /batteryreport /xml /output $f | Out-Null
      $b = @(([xml](Get-Content -LiteralPath $f -Raw)).BatteryReport.Batteries.Battery)[0]
      if ($b) { $bat = [pscustomobject]@{ design = [long]$b.DesignCapacity; full = [long]$b.FullChargeCapacity; cycles = [int]$b.CycleCount } }
      Remove-Item -LiteralPath $f
    }
    $gp = Get-ItemProperty 'HKLM:\SOFTWARE\Policies\Microsoft\Windows Defender'; $rt = Get-ItemProperty 'HKLM:\SOFTWARE\Policies\Microsoft\Windows Defender\Real-Time Protection'
    [pscustomobject]@{ shut = $gp.DisableAntiSpyware -eq 1 -or $gp.DisableRealtimeMonitoring -eq 1 -or $rt.DisableRealtimeMonitoring -eq 1; antivirus = $av; firewall = $fw; updated = if ($up) { $up.InstalledOn.ToString('yyyy-MM-dd') } else { $null }; drives = $dr; battery = $bat }
  }
  'busy' {
    $first = @{}; Get-Process | ForEach-Object { if ($_.TotalProcessorTime) { $first[$_.Id] = $_.TotalProcessorTime.TotalSeconds } }
    $d1 = Get-CimInstance Win32_PerfRawData_PerfDisk_PhysicalDisk -Filter "Name='_Total'"; $clock = [Diagnostics.Stopwatch]::StartNew(); Start-Sleep -Seconds 2; $sec = $clock.Elapsed.TotalSeconds * [Environment]::ProcessorCount
    $d2 = Get-CimInstance Win32_PerfRawData_PerfDisk_PhysicalDisk -Filter "Name='_Total'"; $span = if ($d1 -and $d2) { [double]$d2.Timestamp_Sys100NS - [double]$d1.Timestamp_Sys100NS } else { 0 }
    $disk = if ($span -gt 0) { [int][Math]::Max(0, [Math]::Min(100, 100 - 100 * ([double]$d2.PercentIdleTime - [double]$d1.PercentIdleTime) / $span)) } else { $null }
    $all = Get-Process | Where-Object { $_.Id -ne 0 -and $_.Id -ne $PID -and $_.Name -notin 'Memory Compression','Registry','System','Secure System' } | Group-Object ProcessName | ForEach-Object {
      $cpu = 0; foreach ($p in $_.Group) { if ($p.TotalProcessorTime -and $first.ContainsKey($p.Id)) { $cpu += $p.TotalProcessorTime.TotalSeconds - $first[$p.Id] } }
      $d = [string](@($_.Group | ForEach-Object { $_.Description } | Where-Object { $_ })[0])
      [pscustomobject]@{ name = if ($d.Trim()) { $d.Trim() } else { $_.Name }; bytes = [long]($_.Group | Measure-Object WorkingSet64 -Sum).Sum; cpu = [Math]::Round(100 * $cpu / $sec, 1); since = [long]@($_.Group | Where-Object StartTime | ForEach-Object { [DateTimeOffset]::new($_.StartTime).ToUnixTimeMilliseconds() } | Sort-Object)[0] }
    }
    [pscustomobject]@{ memory = @($all | Sort-Object bytes -Descending | Select-Object -First 5); cpu = @($all | Where-Object { $_.cpu -ge 1 } | Sort-Object cpu -Descending | Select-Object -First 5); disk = $disk }
  }
  'background' {
    # Only what does not belong to Windows itself
    Get-CimInstance Win32_Service | Where-Object { $_.StartMode -eq 'Auto' -and $_.PathName -and $_.PathName -notmatch '^"?[a-z]:\\Windows\\' } | ForEach-Object { [pscustomobject]@{ kind = 'service'; key = $_.Name; name = [string]$_.DisplayName; command = [string]$_.PathName } }
    $s = New-Object -ComObject Schedule.Service; $s.Connect(); $dirs = New-Object System.Collections.Queue; $dirs.Enqueue($s.GetFolder('\'))
    while ($dirs.Count) {
      $d = $dirs.Dequeue()
      foreach ($c in $d.GetFolders(0)) { if ($c.Path -ne '\Microsoft') { $dirs.Enqueue($c) } }
      foreach ($t in $d.GetTasks(1)) {
        $cmd = @(foreach ($a in $t.Definition.Actions) { if ($a.Type -eq 0) { "$($a.Path) $($a.Arguments)".Trim() } }) -join '; '
        [pscustomobject]@{ kind = 'task'; key = $t.Path; name = $t.Name; command = $cmd }
      }
    }
  }
  'file' {
    $p = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($Path64))
    $g = Get-AuthenticodeSignature -LiteralPath $p
    $z = @(Get-Content -LiteralPath $p -Stream Zone.Identifier)
    $u = @($z | Where-Object { $_ -match '^(HostUrl|ReferrerUrl)=https?:' } | ForEach-Object { $_ -replace '^\w+=', '' })[0]
    [pscustomobject]@{ sign = [string]$g.Status; signer = if ($g.SignerCertificate) { $g.SignerCertificate.GetNameInfo('SimpleName', $false) } else { '' }; web = [bool]($z -match '^ZoneId=[34]'); from = [string]$u }
  }
  'access' {
    # The same notes Windows Settings shows: when each app last used the camera, microphone or location. A stop time of 0 means it is still in use.
    foreach ($c in 'webcam','microphone','location') {
      $b = "HKCU:\Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\$c"
      foreach ($k in @(Get-ChildItem -LiteralPath $b) + @(Get-ChildItem -LiteralPath "$b\NonPackaged")) {
        if (-not $k -or $k.PSChildName -eq 'NonPackaged') { continue }
        $s = [long]$k.GetValue('LastUsedTimeStart'); if ($s -le 0) { continue }; $e = [long]$k.GetValue('LastUsedTimeStop')
        $desk = $k.PSParentPath -like '*\NonPackaged'; $p = if ($desk) { $k.PSChildName -replace '#', '\' } else { '' }
        $d = if ($p -and (Test-Path -LiteralPath $p)) { [string](Get-Item -LiteralPath $p).VersionInfo.FileDescription } else { '' }
        [pscustomobject]@{ what = $c; app = $k.PSChildName; path = $p; name = $d.Trim(); start = [DateTimeOffset]::FromFileTime($s).ToUnixTimeMilliseconds(); stop = if ($e -gt 0) { [DateTimeOffset]::FromFileTime($e).ToUnixTimeMilliseconds() } else { 0 } }
      }
    }
  }
  'network' {
    # Programs with an open connection to another computer. Nothing is looked up or sent.
    $use = @{}
    foreach ($l in (& "$env:SystemRoot\System32\netstat.exe" -ano -p TCP) + (& "$env:SystemRoot\System32\netstat.exe" -ano -p TCPv6)) {
      $f = ([string]$l).Trim() -split '\s+'; if ($f.Count -ne 5 -or $f[0] -ne 'TCP') { continue }
      $to = $f[2] -replace ':\d+$', '' -replace '[\[\]]', '' -replace '%.*$', ''; if ($to -in '0.0.0.0','::','::1','*' -or $to -like '127.*' -or $f[4] -eq '0') { continue }
      $id = [int]$f[4]; if (-not $use.ContainsKey($id)) { $use[$id] = @() }; $use[$id] += $to
    }
    $all = @($use.Keys | ForEach-Object { $p = Get-Process -Id $_; if ($p) { [pscustomobject]@{ id = $_; proc = $p; path = [string]$p.Path; key = if ($p.Path) { $p.Path } else { $p.Name } } } } | Group-Object key)
    # A signature covers the whole file, and some programs are hundreds of megabytes. So four are checked at a time.
    $pool = [RunspaceFactory]::CreateRunspacePool(1, 4); $pool.Open(); $jobs = @{}
    foreach ($g in $all) { $f = $g.Group[0].path; if ($f) { $s = [PowerShell]::Create(); $s.RunspacePool = $pool; [void]$s.AddScript({ param($f, $m) Import-Module $m; Get-AuthenticodeSignature -LiteralPath $f }).AddArgument($f).AddArgument("$PSHOME\Modules\Microsoft.PowerShell.Security"); $jobs[$f] = @($s, $s.BeginInvoke()) } }
    foreach ($g in $all) {
      $x = $g.Group[0]; $d = [string]$x.proc.Description; $to = @($g.Group | ForEach-Object { $use[$_.id] })
      $a = if ($x.path) { try { @($jobs[$x.path][0].EndInvoke($jobs[$x.path][1]))[0] } catch { $null } } else { $null }
      [pscustomobject]@{ name = if ($d.Trim()) { $d.Trim() } else { $x.proc.Name }; path = $x.path; count = $to.Count; to = @($to | Select-Object -Unique | Select-Object -First 4); sign = if ($a) { [string]$a.Status } else { '' }; signer = if ($a -and $a.SignerCertificate) { $a.SignerCertificate.GetNameInfo('SimpleName', $false) } else { '' } }
    }
  }
  'ready' {
    # MSFT0101 is the hardware name of every TPM 2.0 chip, PNP0C31 of the older 1.2
    $ids = @(Get-CimInstance Win32_PnPEntity -Filter "DeviceID LIKE '%MSFT0101%' OR DeviceID LIKE '%PNP0C31%'" | ForEach-Object { [string]$_.DeviceID })
    $s = Get-Item 'HKLM:\SYSTEM\CurrentControlSet\Control\SecureBoot\State'; $on = if ($s) { $s.GetValue('UEFISecureBootEnabled') } else { $null }
    [pscustomobject]@{ tpm = if ($ids -match 'MSFT0101') { 2 } elseif ($ids) { 1 } else { 0 }; uefi = ($env:firmware_type -eq 'UEFI') -or ($null -ne $on); secure = $on -eq 1; mhz = [int](@(Get-CimInstance Win32_Processor)[0].MaxClockSpeed) }
  }
  'memory' {
    # The lists Windows keeps: standby = copies of files kept ready, given back at once when a program needs room
    $m = Get-CimInstance Win32_PerfRawData_PerfOS_Memory
    if ($m) { [pscustomobject]@{ standby = [long]$m.StandbyCacheCoreBytes + [long]$m.StandbyCacheNormalPriorityBytes + [long]$m.StandbyCacheReserveBytes; changed = [long]$m.ModifiedPageListBytes; free = [long]$m.FreeAndZeroPageListBytes; promised = [long]$m.CommittedBytes; limit = [long]$m.CommitLimit; kernel = [long]$m.PoolPagedBytes + [long]$m.PoolNonpagedBytes } }
  }
  'details' {
    $c = @(Get-CimInstance Win32_Processor); $k = Get-Item 'HKLM:\HARDWARE\DESCRIPTION\System\CentralProcessor\0'; $u = [byte[]]$k.GetValue('Update Revision'); $s = Get-CimInstance Win32_ComputerSystem; $o = Get-CimInstance Win32_OperatingSystem
    $f = @(); foreach ($p in @(@(6,'SSE'),@(10,'SSE2'),@(13,'SSE3'),@(36,'SSSE3'),@(37,'SSE4.1'),@(38,'SSE4.2'),@(39,'AVX'),@(40,'AVX2'),@(41,'AVX-512'),@(28,'RDRAND'),@(12,'NX'),@(20,'SLAT'),@(30,'ARM crypto'),@(31,'ARM CRC32'),@(34,'ARM atomics'),@(43,'ARM dot product'))) { if ([Ros]::IsProcessorFeaturePresent($p[0])) { $f += $p[1] } }
    $ver = Get-Item 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion'; $b = Get-CimInstance Win32_BIOS; $bb = @(Get-CimInstance Win32_BaseBoard)[0]
    $video = @{}; Get-ChildItem 'HKLM:\SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}' | Where-Object { $_.PSChildName -match '^\d{4}$' } | ForEach-Object { $q = $_.GetValue('HardwareInformation.qwMemorySize'); if ($q -is [long] -and $q -gt 0) { $video[[string]$_.GetValue('DriverDesc')] = $q } }
    $arr = @(Get-CimInstance Win32_PhysicalMemoryArray | Where-Object Use -eq 3)
    [pscustomobject]@{
      cpu = [pscustomobject]@{ name = [string]$c[0].Name; count = $c.Count; id = [string]$c[0].Caption; maker = [string]$c[0].Manufacturer; cores = [int]($c | Measure-Object NumberOfCores -Sum).Sum; threads = [int]($c | Measure-Object NumberOfLogicalProcessors -Sum).Sum; socket = [string]$c[0].SocketDesignation; mhz = [int]$c[0].MaxClockSpeed; arch = [int]$c[0].Architecture; bus = [int]$c[0].ExtClock; microcode = if ($u.Length -ge 4) { [long][BitConverter]::ToUInt32($u, $u.Length - 4) } else { $null }; parts = @([Ros]::Cpu()); features = $f; virtual = [Ros]::IsProcessorFeaturePresent(21); hyper = [bool]$s.HypervisorPresent }
      ram = [pscustomobject]@{ slots = [int]($arr | Measure-Object MemoryDevices -Sum).Sum; most = [long]($arr | ForEach-Object { if ($_.MaxCapacityEx) { $_.MaxCapacityEx } else { $_.MaxCapacity } } | Measure-Object -Sum).Sum * 1024; seen = [long]$s.TotalPhysicalMemory
        sticks = @(Get-CimInstance Win32_PhysicalMemory | ForEach-Object { [pscustomobject]@{ slot = [string]$_.DeviceLocator; bank = [string]$_.BankLabel; maker = [string]$_.Manufacturer; part = [string]$_.PartNumber; bytes = [long]$_.Capacity; speed = [int]$_.Speed; now = [int]$_.ConfiguredClockSpeed; type = [int]$_.SMBIOSMemoryType; form = [int]$_.FormFactor; volts = [int]$_.ConfiguredVoltage; width = [int]$_.DataWidth; total = [int]$_.TotalWidth } }) }
      board = [pscustomobject]@{ maker = [string]$bb.Manufacturer; model = [string]$bb.Product; version = [string]$bb.Version; pc = [string]$s.Manufacturer; pcModel = [string]$s.Model; family = [string]$s.SystemFamily; kind = [int]$s.PCSystemType; chassis = [int]@((Get-CimInstance Win32_SystemEnclosure).ChassisTypes)[0]; bios = [string]$b.SMBIOSBIOSVersion; biosMaker = [string]$b.Manufacturer; biosDate = if ($b.ReleaseDate) { $b.ReleaseDate.ToUniversalTime().ToString('yyyy-MM-dd') } else { '' }; smbios = "$($b.SMBIOSMajorVersion).$($b.SMBIOSMinorVersion)" }
      gpus = @(Get-CimInstance Win32_VideoController | ForEach-Object { [pscustomobject]@{ name = [string]$_.Name; maker = [string]$_.AdapterCompatibility; bytes = if ($video[[string]$_.Name]) { [long]$video[[string]$_.Name] } else { 0 }; driver = [string]$_.DriverVersion; date = if ($_.DriverDate) { $_.DriverDate.ToUniversalTime().ToString('yyyy-MM-dd') } else { '' }; wide = [int]$_.CurrentHorizontalResolution; high = [int]$_.CurrentVerticalResolution; hz = [int]$_.CurrentRefreshRate; id = ([string]$_.PNPDeviceID -replace '^PCI\\(VEN_\w+&DEV_\w+).*$', '$1'); state = [string]$_.Status } })
      disks = @(Get-CimInstance Win32_DiskDrive | Sort-Object Index | ForEach-Object { [pscustomobject]@{ n = [int]$_.Index; name = [string]$_.Model; bytes = [long]$_.Size; firmware = [string]$_.FirmwareRevision; state = [string]$_.Status; bus = [string]$_.InterfaceType; more = [Ros]::Disk([int]$_.Index) } })
      volumes = @(Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3' | ForEach-Object { [pscustomobject]@{ id = [string]$_.DeviceID; name = [string]$_.VolumeName; fs = [string]$_.FileSystem; bytes = [long]$_.Size; free = [long]$_.FreeSpace } })
      nets = @(Get-CimInstance Win32_NetworkAdapter -Filter 'PhysicalAdapter=1' | ForEach-Object { [pscustomobject]@{ name = [string]$_.Name; on = [int]$_.NetConnectionStatus -eq 2; bits = [double]$_.Speed; bus = ([string]$_.PNPDeviceID).Split('\')[0] } })
      sound = @(Get-CimInstance Win32_SoundDevice | ForEach-Object { [string]$_.Name })
      windows = [pscustomobject]@{ name = [string]$o.Caption; version = [string]$ver.GetValue('DisplayVersion'); build = "$($o.Version).$($ver.GetValue('UBR'))"; bits = [string]$o.OSArchitecture; installed = $o.InstallDate.ToString('yyyy-MM-dd'); started = [DateTimeOffset]::new($o.LastBootUpTime).ToUnixTimeMilliseconds(); server = [int]$o.ProductType -ne 1 }
    }
  }
  'clock' { $p = Get-CimInstance Win32_PerfFormattedData_Counters_ProcessorInformation -Filter "Name='_Total'"; if ($p) { [pscustomobject]@{ base = [int]$p.ProcessorFrequency; part = [int]$p.PercentProcessorPerformance } } }
  'graphics' {
    # NVIDIA's own tool, installed with its driver. Other makers have no such tool in Windows.
    $t = "$env:SystemRoot\System32\nvidia-smi.exe"
    if (Test-Path -LiteralPath $t) { foreach ($l in (& $t '--query-gpu=name,temperature.gpu,clocks.gr,clocks.mem,memory.used,memory.total,utilization.gpu,power.draw' '--format=csv,noheader,nounits')) { $v = ([string]$l) -split '\s*,\s*'; if ($v.Count -eq 8) { [pscustomobject]@{ name = $v[0]; heat = $v[1]; core = $v[2]; mem = $v[3]; used = $v[4]; total = $v[5]; busy = $v[6]; watts = $v[7] } } } }
  }
  'batteries' {
    if (Get-CimInstance Win32_Battery) {
      $f = Join-Path ([IO.Path]::GetTempPath()) ("ros-battery-$PID.xml"); & "$env:SystemRoot\System32\powercfg.exe" /batteryreport /xml /output $f | Out-Null
      $x = [xml](Get-Content -LiteralPath $f -Raw -Encoding UTF8); Remove-Item -LiteralPath $f; $w = @(Get-CimInstance Win32_Battery)[0]; $l = @(Get-CimInstance -Namespace root/wmi -ClassName BatteryStatus)[0]
      foreach ($b in @($x.BatteryReport.Batteries.Battery)[0]) { [pscustomobject]@{ maker = [string]$b.Manufacturer; kind = [string]$b.Chemistry; design = [long]$b.DesignCapacity; full = [long]$b.FullChargeCapacity; cycles = [int]$b.CycleCount; now = [int]$w.EstimatedChargeRemaining; plugged = [int]$w.BatteryStatus -ne 1; minutes = [int]$w.EstimatedRunTime
        live = if ($l) { [pscustomobject]@{ charging = [bool]$l.Charging; draining = [bool]$l.Discharging; online = [bool]$l.PowerOnline; in = [long]$l.ChargeRate; out = [long]$l.DischargeRate; left = [long]$l.RemainingCapacity } } else { $null }
        history = @($x.BatteryReport.History.HistoryEntry | ForEach-Object { [pscustomobject]@{ day = ([string]$_.StartDate).Substring(0, 10); full = [long]$_.FullChargeCapacity; design = [long]$_.DesignCapacity; cycles = [int]$_.CycleCount } }) } }
    }
  }
  'wifi' { [pscustomobject]@{ wifi = @([Ros]::Wifi()); wired = @(Get-CimInstance Win32_NetworkAdapter -Filter 'PhysicalAdapter=1 AND NetConnectionStatus=2' | ForEach-Object { [pscustomobject]@{ name = [string]$_.Name; bits = [double]$_.Speed } }) } }
  'drivers' {
    $s = Get-CimInstance Win32_ComputerSystem; $v = @(Get-CimInstance Win32_VideoController | ForEach-Object { [string]$_.AdapterCompatibility }) + @([string]@(Get-CimInstance Win32_Processor)[0].Manufacturer)
    [pscustomobject]@{ pc = [string]$s.Manufacturer; model = [string]$s.Model; makers = $v
      list = @(Get-CimInstance Win32_PnPSignedDriver | Where-Object { $_.DeviceName -and $_.DriverProviderName -and $_.DriverProviderName -ne 'Microsoft' } | ForEach-Object { [pscustomobject]@{ name = [string]$_.DeviceName; kind = [string]$_.DeviceClass; by = [string]$_.DriverProviderName; version = [string]$_.DriverVersion; date = if ($_.DriverDate) { $_.DriverDate.ToUniversalTime().ToString('yyyy-MM-dd') } else { '' }; signed = [bool]$_.IsSigned } })
      problems = @(Get-CimInstance Win32_PnPEntity -Filter 'ConfigManagerErrorCode<>0' | ForEach-Object { [pscustomobject]@{ name = if ($_.Name) { [string]$_.Name } else { 'Unknown device' }; code = [int]$_.ConfigManagerErrorCode; id = [string]$_.DeviceID; hw = @($_.HardwareID | Where-Object { $_ }) } }) }
  }
  'driverupdates' {
    # Asks Microsoft's Windows Update, the same way Windows Settings does. Nothing is downloaded or installed.
    try { $q = (New-Object -ComObject Microsoft.Update.Session).CreateUpdateSearcher().Search("IsInstalled=0 and Type='Driver' and IsHidden=0"); [pscustomobject]@{ ok = $q.ResultCode -in 2, 3; list = @(foreach ($d in $q.Updates) { [pscustomobject]@{ name = [string]$d.DriverModel; title = [string]$d.Title; by = [string]$d.DriverProvider; date = ([datetime]$d.DriverVerDate).ToString('yyyy-MM-dd'); id = [string]$d.Identity.UpdateID; hw = [string]$d.DriverHardwareID; kind = [string]$d.DriverClass; bytes = [long]$d.MaxDownloadSize } }) } } catch { [pscustomobject]@{ ok = $false; list = @() } }
  }
  'measure' {
    $me = (Get-Process -Id $PID).SessionId; $all = @(Get-Process | Where-Object SessionId -eq $me); $in = @($all | Where-Object { $_.Name -eq 'sihost' -and $_.StartTime } | Sort-Object StartTime)[0]
    $post = (Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager\Power').FwPOSTTime
    [pscustomobject]@{ signin = if ($in) { [DateTimeOffset]::new($in.StartTime).ToUnixTimeMilliseconds() } else { 0 }; bios = [int]$post
      programs = @($all | Where-Object { $_.Path -and $_.Path -notlike "$env:SystemRoot\*" -and $_.StartTime } | Group-Object Path | ForEach-Object { [pscustomobject]@{ path = $_.Name; start = [DateTimeOffset]::new(@($_.Group | Sort-Object StartTime)[0].StartTime).ToUnixTimeMilliseconds() } })
      services = @(Get-CimInstance Win32_Service -Filter "State='Running'" | Where-Object { $_.PathName -and $_.PathName -notmatch '^"?[a-z]:\\Windows\\' }).Count }
  }
  'running' {
    # Programs of this person that could wait while a game runs. Windows, its security and the programs that started this one are left out.
    $skip = @{}; $i = $PID; while ($i -and -not $skip.ContainsKey($i)) { $skip[$i] = 1; $i = [int](Get-CimInstance Win32_Process -Filter "ProcessId=$i").ParentProcessId }
    $me = (Get-Process -Id $PID).SessionId; $mine = @(Get-Process | Where-Object { $skip.ContainsKey($_.Id) } | ForEach-Object { $_.Path })
    Get-Process | Where-Object { $_.SessionId -eq $me -and $_.Path -and $_.StartTime -and $_.Path -notlike "$env:SystemRoot\*" -and $_.Path -notmatch '\\Windows Defender|\\WindowsApps\\Microsoft\.(SecHealthUI|Windows\.)|\\(Malwarebytes|Avast|AVG|Norton|McAfee|Kaspersky|ESET|Bitdefender|Sophos|Avira|Trend Micro)' -and $_.Path -notin $mine } | Group-Object Path | ForEach-Object {
      $d = [string]$_.Group[0].Description
      [pscustomobject]@{ path = $_.Name; name = if ($d.Trim()) { $d.Trim() } else { $_.Group[0].Name }; bytes = [long]($_.Group | Measure-Object WorkingSet64 -Sum).Sum; ids = @($_.Group | ForEach-Object { "$($_.Id)-$($_.StartTime.Ticks)" }) }
    } | Sort-Object bytes -Descending
  }
  'signs' {
    # What Windows wrote down about faults. Only counts and names are read, and nothing is sent anywhere.
    $data = { param($e) $h = @{}; foreach ($n in ([xml]$e.ToXml()).Event.EventData.Data) { if ($n.Name) { $h[$n.Name] = [string]$n.'#text' } }; $h }
    $sys = @(Get-WinEvent -LogName System -MaxEvents 1000 -FilterXPath "*[System[TimeCreated[timediff(@SystemTime) <= 2592000000] and ((Provider[@Name='disk'] and (EventID=7 or EventID=11 or EventID=51 or EventID=52 or EventID=153)) or (Provider[@Name='Ntfs' or @Name='Microsoft-Windows-Ntfs'] and EventID=55) or (Provider[@Name='Microsoft-Windows-Kernel-Power'] and EventID=41) or (Provider[@Name='Microsoft-Windows-WER-SystemErrorReporting'] and EventID=1001) or (Provider[@Name='Display'] and EventID=4101) or (Provider[@Name='Microsoft-Windows-WHEA-Logger'] and (Level=1 or Level=2)) or (Provider[@Name='Microsoft-Windows-Kernel-Processor-Power'] and EventID=37))]]")
    $n = @{ bad = 0; retry = 0; dying = 0; files = 0; off = 0; gpu = 0; hardware = 0; slow = 0 }; $stops = @()
    foreach ($e in $sys) {
      switch ("$($e.ProviderName) $($e.Id)") {
        'disk 7' { $n.bad++ } 'disk 52' { $n.dying++ } 'Display 4101' { $n.gpu++ }
        { $_ -in 'disk 11', 'disk 51', 'disk 153' } { $n.retry++ }
        { $_ -like '*Ntfs 55' } { $n.files++ }
        { $_ -like '*WHEA*' } { $n.hardware++ }
        { $_ -like '*Processor-Power 37' } { $n.slow++ }
        'Microsoft-Windows-Kernel-Power 41' { if ([string](& $data $e).BugcheckCode -in '0', '') { $n.off++ } }
        'Microsoft-Windows-WER-SystemErrorReporting 1001' { if ([string]$e.Properties[0].Value -match '^0x([0-9a-f]+)') { $stops += [pscustomobject]@{ code = [Convert]::ToInt64($Matches[1], 16); when = [DateTimeOffset]::new($e.TimeCreated).ToUnixTimeMilliseconds() } } }
      }
    }
    $apps = @(Get-WinEvent -LogName Application -MaxEvents 1000 -FilterXPath "*[System[((Provider[@Name='Application Error'] and EventID=1000) or (Provider[@Name='Application Hang'] and EventID=1002)) and TimeCreated[timediff(@SystemTime) <= 1209600000]]]" | ForEach-Object { [string]$_.Properties[0].Value } | Where-Object { $_ } | Group-Object | Sort-Object Count -Descending | Select-Object -First 5 | ForEach-Object { [pscustomobject]@{ name = $_.Name; count = $_.Count } })
    # Wi-Fi: only when the driver let go or could not join, never when a person chose to disconnect
    $wifi = 0; foreach ($e in @(Get-WinEvent -LogName 'Microsoft-Windows-WLAN-AutoConfig/Operational' -MaxEvents 500 -FilterXPath '*[System[(EventID=8002 or EventID=8003) and TimeCreated[timediff(@SystemTime) <= 604800000]]]')) { $c = [string](& $data $e).ReasonCode; if (($e.Id -eq 8003 -and $c -eq '0') -or ($e.Id -eq 8002 -and $c -eq '229378')) { $wifi++ } }
    $sysDisk = @(Get-CimInstance Win32_LogicalDiskToPartition | Where-Object { $_.Dependent.DeviceID -eq $env:SystemDrive } | ForEach-Object { if ($_.Antecedent.DeviceID -match '#(\d+),') { [int]$Matches[1] } })[0]
    $cv = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion'
    [pscustomobject]@{ counts = [pscustomobject]$n; stops = $stops; apps = $apps; wifi = $wifi
      restart = (Test-Path "$cv\WindowsUpdate\Auto Update\RebootRequired") -or (Test-Path "$cv\Component Based Servicing\RebootPending")
      plan = [string](Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\Power\User\PowerSchemes').ActivePowerScheme
      disk = if ($null -ne $sysDisk) { [string][Ros]::Disk($sysDisk) } else { '' }
      sticks = @(Get-CimInstance Win32_PhysicalMemory | ForEach-Object { [pscustomobject]@{ bytes = [long]$_.Capacity; speed = [int]$_.Speed; now = [int]$_.ConfiguredClockSpeed } }); slots = [int](Get-CimInstance Win32_PhysicalMemoryArray | Where-Object Use -eq 3 | Measure-Object MemoryDevices -Sum).Sum }
  }
  'internet' {
    # From this PC outwards: the adapter, the router, then two well-known addresses. A ping is a tiny "are you there".
    # All are asked at the same moment. Who stays silent three times in a row is not asked again: many networks never answer.
    $ask = { param([string[]]$to, $times)
      $all = @($to | ForEach-Object { @{ to = $_; ping = New-Object Net.NetworkInformation.Ping; sent = 0; ms = @(); quiet = 0; task = $null } })
      for ($i = 0; $i -lt $times; $i++) {
        $now = @($all | Where-Object { $_.quiet -lt 3 -or $_.ms.Count }); if (-not $now.Count) { break }
        foreach ($a in $now) { $a.sent++; try { $a.task = $a.ping.SendPingAsync($a.to, 1000) } catch { $a.task = $null } }
        foreach ($a in $now) { $ok = $false; try { if ($a.task) { $r = $a.task.GetAwaiter().GetResult(); if ($r.Status -eq 'Success') { $a.ms += [int]$r.RoundtripTime; $ok = $true } } } catch { }; if ($ok) { $a.quiet = 0 } else { $a.quiet++ } }
        Start-Sleep -Milliseconds 60
      }
      foreach ($a in $all) { $a.ping.Dispose(); [pscustomobject]@{ sent = $a.sent; back = $a.ms.Count; ms = $a.ms } }
    }
    $on = @([Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces() | Where-Object { $_.OperationalStatus -eq 'Up' -and [string]$_.NetworkInterfaceType -notin 'Loopback', 'Tunnel' })
    $cim = @(Get-CimInstance Win32_NetworkAdapter -Filter 'PhysicalAdapter=1')
    $list = @(foreach ($a in $on) {
      $ip = $a.GetIPProperties(); $v4 = @($ip.UnicastAddresses | Where-Object { $_.Address.AddressFamily -eq 'InterNetwork' } | ForEach-Object { [string]$_.Address }); $gw = @($ip.GatewayAddresses | Where-Object { $_.Address.AddressFamily -eq 'InterNetwork' -and [string]$_.Address -ne '0.0.0.0' } | ForEach-Object { [string]$_.Address })
      $c = $cim | Where-Object { $_.GUID -eq $a.Id } | Select-Object -First 1
      [pscustomobject]@{ name = $a.Description; wifi = [string]$a.NetworkInterfaceType -eq 'Wireless80211'; bits = [double]$a.Speed; lost = [bool]($v4 -like '169.254.*') -and -not @($v4 -notlike '169.254.*').Count; gateway = [string]$gw[0]; dns = @($ip.DnsAddresses).Count; real = [bool]$c; id = if ($c) { [string]$c.PNPDeviceID } else { '' } }
    })
    $main = @($list | Where-Object gateway)[0]
    $said = @(& $ask (@('1.1.1.1', '8.8.8.8') + @($main.gateway | Where-Object { $_ })) 12)
    $px = Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Internet Settings'
    [pscustomobject]@{ adapters = $list; off = @($cim | Where-Object { [int]$_.ConfigManagerErrorCode -eq 22 } | ForEach-Object { [string]$_.Name })
      router = if ($main) { $said[2] } else { $null }; far = @($said[0..1])
      proxy = if ($px.ProxyEnable -eq 1) { [string]$px.ProxyServer } else { '' }
      stopped = @(Get-CimInstance Win32_Service -Filter "Name='Dhcp' OR Name='Dnscache' OR Name='NlaSvc'" | Where-Object { $_.StartMode -eq 'Disabled' } | ForEach-Object { [string]$_.DisplayName }) }
  }
  'bin' {
    $n = 0; $size = 0
    foreach ($i in (New-Object -ComObject Shell.Application).Namespace(10).Items()) { $n++; $size += [long]$i.Size }
    [pscustomobject]@{ files = $n; bytes = $size }
  }
}
ConvertTo-Json -InputObject @($out) -Compress -Depth 5
