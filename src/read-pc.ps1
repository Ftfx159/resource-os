# Reads startup programs, installed programs and the Recycle Bin size. Changes nothing. Prints JSON.
param([ValidateSet('startup','apps','bin','builtin','health','busy','background','file','privacy','access','network','ready','memory','details','clock','graphics','batteries','wifi','drivers','driverupdates','measure','running')][string]$What, [string]$Path64)
# Load what is needed by its exact place. Letting PowerShell search for it took over 20 seconds on some PCs.
$PSModuleAutoLoadingPreference = 'None'
'Microsoft.PowerShell.Management', 'Microsoft.PowerShell.Utility' | ForEach-Object { Import-Module "$PSHOME\Modules\$_" }
if ($What -like '*builtin') { Import-Module "$PSHOME\Modules\Appx" }
if ($What -in 'health','background','ready','memory','details','clock','drivers','measure','running','wifi','batteries') { Import-Module "$PSHOME\Modules\CimCmdlets" }
if ($What -in 'file','network') { Import-Module "$PSHOME\Modules\Microsoft.PowerShell.Security" }
$ErrorActionPreference = 'SilentlyContinue'
if ($What -in 'details','wifi') { Add-Type -Path (Join-Path $PSScriptRoot 'native.cs') }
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
      ForEach-Object { [pscustomobject]@{ id = $_.PSPath -replace '^.*::', ''; name = [string]$_.DisplayName; by = [string]$_.Publisher; version = [string]$_.DisplayVersion; bytes = [long]$_.EstimatedSize * 1024; date = [string]$_.InstallDate; place = [string]$_.InstallLocation } } |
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
      $x = [xml](Get-Content -LiteralPath $f -Raw -Encoding UTF8); Remove-Item -LiteralPath $f; $w = @(Get-CimInstance Win32_Battery)[0]
      foreach ($b in @($x.BatteryReport.Batteries.Battery)[0]) { [pscustomobject]@{ maker = [string]$b.Manufacturer; kind = [string]$b.Chemistry; design = [long]$b.DesignCapacity; full = [long]$b.FullChargeCapacity; cycles = [int]$b.CycleCount; now = [int]$w.EstimatedChargeRemaining; plugged = [int]$w.BatteryStatus -ne 1; minutes = [int]$w.EstimatedRunTime
        history = @($x.BatteryReport.History.HistoryEntry | ForEach-Object { [pscustomobject]@{ day = ([string]$_.StartDate).Substring(0, 10); full = [long]$_.FullChargeCapacity; design = [long]$_.DesignCapacity; cycles = [int]$_.CycleCount } }) } }
    }
  }
  'wifi' { [pscustomobject]@{ wifi = @([Ros]::Wifi()); wired = @(Get-CimInstance Win32_NetworkAdapter -Filter 'PhysicalAdapter=1 AND NetConnectionStatus=2' | ForEach-Object { [pscustomobject]@{ name = [string]$_.Name; bits = [double]$_.Speed } }) } }
  'drivers' {
    $s = Get-CimInstance Win32_ComputerSystem; $v = @(Get-CimInstance Win32_VideoController | ForEach-Object { [string]$_.AdapterCompatibility }) + @([string]@(Get-CimInstance Win32_Processor)[0].Manufacturer)
    [pscustomobject]@{ pc = [string]$s.Manufacturer; model = [string]$s.Model; makers = $v
      list = @(Get-CimInstance Win32_PnPSignedDriver | Where-Object { $_.DeviceName -and $_.DriverProviderName -and $_.DriverProviderName -ne 'Microsoft' } | ForEach-Object { [pscustomobject]@{ name = [string]$_.DeviceName; kind = [string]$_.DeviceClass; by = [string]$_.DriverProviderName; version = [string]$_.DriverVersion; date = if ($_.DriverDate) { $_.DriverDate.ToUniversalTime().ToString('yyyy-MM-dd') } else { '' }; signed = [bool]$_.IsSigned } })
      problems = @(Get-CimInstance Win32_PnPEntity -Filter 'ConfigManagerErrorCode<>0' | ForEach-Object { [pscustomobject]@{ name = if ($_.Name) { [string]$_.Name } else { 'Unknown device' }; code = [int]$_.ConfigManagerErrorCode } }) }
  }
  'driverupdates' {
    # Asks Microsoft's Windows Update, the same way Windows Settings does. Nothing is downloaded or installed.
    try { $q = (New-Object -ComObject Microsoft.Update.Session).CreateUpdateSearcher().Search("IsInstalled=0 and Type='Driver' and IsHidden=0"); [pscustomobject]@{ ok = $q.ResultCode -in 2, 3; list = @(foreach ($d in $q.Updates) { [pscustomobject]@{ name = [string]$d.DriverModel; title = [string]$d.Title; by = [string]$d.DriverProvider; date = ([datetime]$d.DriverVerDate).ToString('yyyy-MM-dd') } }) } } catch { [pscustomobject]@{ ok = $false; list = @() } }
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
  'bin' {
    $n = 0; $size = 0
    foreach ($i in (New-Object -ComObject Shell.Application).Namespace(10).Items()) { $n++; $size += [long]$i.Size }
    [pscustomobject]@{ files = $n; bytes = $size }
  }
}
ConvertTo-Json -InputObject @($out) -Compress -Depth 5
