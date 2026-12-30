# Reads startup programs, installed programs and the Recycle Bin size. Changes nothing. Prints JSON.
param([ValidateSet('startup','apps','bin','builtin','health','busy','background','file','privacy','access','network','ready')][string]$What, [string]$Path64)
# Load what is needed by its exact place. Letting PowerShell search for it took over 20 seconds on some PCs.
$PSModuleAutoLoadingPreference = 'None'
'Microsoft.PowerShell.Management', 'Microsoft.PowerShell.Utility' | ForEach-Object { Import-Module "$PSHOME\Modules\$_" }
if ($What -like '*builtin') { Import-Module "$PSHOME\Modules\Appx" }
if ($What -in 'health','background','ready') { Import-Module "$PSHOME\Modules\CimCmdlets" }
if ($What -in 'file','network') { Import-Module "$PSHOME\Modules\Microsoft.PowerShell.Security" }
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)

function Get-Approved($path) {
  $map = @{}; $k = Get-Item $path
  if ($k) { foreach ($n in $k.GetValueNames()) { $b = $k.GetValue($n); if ($b -is [byte[]] -and $b.Length) { $map[$n] = ($b[0] % 2) -eq 0 } } }
  $map
}

$out = switch ($What) {
  'startup' {
    $a = 'Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved'
    foreach ($s in @(
      @('HKCU:\Software\Microsoft\Windows\CurrentVersion\Run', "HKCU:\$a\Run", 'you'),
      @('HKLM:\Software\Microsoft\Windows\CurrentVersion\Run', "HKLM:\$a\Run", 'everyone'),
      @('HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Run', "HKLM:\$a\Run32", 'everyone'))) {
      $on = Get-Approved $s[1]; $k = Get-Item $s[0]
      if ($k) { foreach ($n in $k.GetValueNames()) { if ($n) { [pscustomobject]@{ id = "$($s[2])|$($s[1])|$n"; key = $n; name = $n; command = [string]$k.GetValue($n); who = $s[2]; enabled = if ($on.ContainsKey($n)) { $on[$n] } else { $true } } } } }
    }
    foreach ($s in @(@([Environment]::GetFolderPath('Startup'), "HKCU:\$a\StartupFolder", 'you'), @([Environment]::GetFolderPath('CommonStartup'), "HKLM:\$a\StartupFolder", 'everyone'))) {
      $on = Get-Approved $s[1]
      Get-ChildItem -LiteralPath $s[0] -File | Where-Object Name -ne 'desktop.ini' | ForEach-Object {
        [pscustomobject]@{ id = "$($s[2])|folder|$($_.Name)"; key = $_.Name; name = $_.BaseName; command = $_.FullName; who = $s[2]; enabled = if ($on.ContainsKey($_.Name)) { $on[$_.Name] } else { $true } }
      }
    }
  }
  'apps' {
    'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*', 'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*', 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*' |
      ForEach-Object { Get-ItemProperty $_ } |
      Where-Object { $_.DisplayName -and $_.UninstallString -and $_.SystemComponent -ne 1 -and -not $_.ParentKeyName } |
      ForEach-Object { [pscustomobject]@{ id = $_.PSPath -replace '^.*::', ''; name = [string]$_.DisplayName; by = [string]$_.Publisher; version = [string]$_.DisplayVersion; bytes = [long]$_.EstimatedSize * 1024; date = [string]$_.InstallDate } } |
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
    [pscustomobject]@{ antivirus = $av; firewall = $fw; updated = if ($up) { $up.InstalledOn.ToString('yyyy-MM-dd') } else { $null }; drives = $dr; battery = $bat }
  }
  'busy' {
    $first = @{}; Get-Process | ForEach-Object { if ($_.TotalProcessorTime) { $first[$_.Id] = $_.TotalProcessorTime.TotalSeconds } }
    $clock = [Diagnostics.Stopwatch]::StartNew(); Start-Sleep -Seconds 2; $sec = $clock.Elapsed.TotalSeconds * [Environment]::ProcessorCount
    $all = Get-Process | Where-Object { $_.Id -ne 0 -and $_.Id -ne $PID -and $_.Name -notin 'Memory Compression','Registry','System','Secure System' } | Group-Object ProcessName | ForEach-Object {
      $cpu = 0; foreach ($p in $_.Group) { if ($p.TotalProcessorTime -and $first.ContainsKey($p.Id)) { $cpu += $p.TotalProcessorTime.TotalSeconds - $first[$p.Id] } }
      $d = [string](@($_.Group | ForEach-Object { $_.Description } | Where-Object { $_ })[0])
      [pscustomobject]@{ name = if ($d.Trim()) { $d.Trim() } else { $_.Name }; bytes = [long]($_.Group | Measure-Object WorkingSet64 -Sum).Sum; cpu = [Math]::Round(100 * $cpu / $sec, 1) }
    }
    [pscustomobject]@{ memory = @($all | Sort-Object bytes -Descending | Select-Object -First 5); cpu = @($all | Where-Object { $_.cpu -ge 1 } | Sort-Object cpu -Descending | Select-Object -First 5) }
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
    foreach ($g in ($use.Keys | ForEach-Object { $p = Get-Process -Id $_; if ($p) { [pscustomobject]@{ id = $_; proc = $p; path = [string]$p.Path; key = if ($p.Path) { $p.Path } else { $p.Name } } } } | Group-Object key)) {
      $x = $g.Group[0]; $d = [string]$x.proc.Description; $to = @($g.Group | ForEach-Object { $use[$_.id] })
      $a = if ($x.path) { Get-AuthenticodeSignature -LiteralPath $x.path } else { $null }
      [pscustomobject]@{ name = if ($d.Trim()) { $d.Trim() } else { $x.proc.Name }; path = $x.path; count = $to.Count; to = @($to | Select-Object -Unique | Select-Object -First 4); sign = if ($a) { [string]$a.Status } else { '' }; signer = if ($a -and $a.SignerCertificate) { $a.SignerCertificate.GetNameInfo('SimpleName', $false) } else { '' } }
    }
  }
  'ready' {
    # MSFT0101 is the hardware name of every TPM 2.0 chip, PNP0C31 of the older 1.2
    $ids = @(Get-CimInstance Win32_PnPEntity -Filter "DeviceID LIKE '%MSFT0101%' OR DeviceID LIKE '%PNP0C31%'" | ForEach-Object { [string]$_.DeviceID })
    $s = Get-Item 'HKLM:\SYSTEM\CurrentControlSet\Control\SecureBoot\State'; $on = if ($s) { $s.GetValue('UEFISecureBootEnabled') } else { $null }
    [pscustomobject]@{ tpm = if ($ids -match 'MSFT0101') { 2 } elseif ($ids) { 1 } else { 0 }; uefi = ($env:firmware_type -eq 'UEFI') -or ($null -ne $on); secure = $on -eq 1; mhz = [int](@(Get-CimInstance Win32_Processor)[0].MaxClockSpeed) }
  }
  'bin' {
    $n = 0; $size = 0
    foreach ($i in (New-Object -ComObject Shell.Application).Namespace(10).Items()) { $n++; $size += [long]$i.Size }
    [pscustomobject]@{ files = $n; bytes = $size }
  }
}
ConvertTo-Json -InputObject @($out) -Compress -Depth 5
