# Disks and partitions, services, tasks, accounts. Find-* only looks and needs no permission (read-pc.ps1).
# Invoke-* changes something and runs with administrator rights (change-pc.ps1). It never trusts what the page said: everything is looked up again first.

# Why a drive must not be erased, deleted or get another letter. Empty = nothing speaks against it.
function Get-Busy([string]$letter) {
  if ($letter -notmatch '^[A-Za-z]$') { return '' }; $l = "$($letter):\"
  if ($env:SystemRoot.StartsWith($l, 'OrdinalIgnoreCase')) { return 'windows' }
  foreach ($p in Get-CimInstance Win32_PageFileUsage) { if (([string]$p.Name).StartsWith($l, 'OrdinalIgnoreCase')) { return 'pagefile' } }
  if ($PSScriptRoot.StartsWith($l, 'OrdinalIgnoreCase')) { return 'app' }
  $h = [Microsoft.Win32.RegistryKey]::OpenBaseKey('LocalMachine', 'Registry64').OpenSubKey('SOFTWARE\Microsoft\Windows NT\CurrentVersion\ProfileList')
  if ($h) { foreach ($n in $h.GetSubKeyNames()) { $k = $h.OpenSubKey($n); if ($k -and ([string]$k.GetValue('ProfileImagePath')).StartsWith($l, 'OrdinalIgnoreCase')) { return 'folders' } } }
  # Documents, pictures and the like of everyone who is signed in
  foreach ($sid in [Microsoft.Win32.Registry]::Users.GetSubKeyNames()) { if ($sid -match '_Classes$') { continue }; try { $k = [Microsoft.Win32.Registry]::Users.OpenSubKey("$sid\Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders") } catch { continue }; if ($k) { foreach ($n in $k.GetValueNames()) { if (([string]$k.GetValue($n)).StartsWith($l, 'OrdinalIgnoreCase')) { return 'folders' } } } }
  ''
}
function Find-Disks {
  $of = @{}; foreach ($l in Get-CimInstance Win32_LogicalDiskToPartition) { $of[[string]$l.Antecedent.DeviceID] = [string]$l.Dependent.DeviceID }
  $vol = @{}; foreach ($v in Get-CimInstance Win32_LogicalDisk) { $vol[[string]$v.DeviceID] = $v }
  $used = @($vol.Keys | ForEach-Object { $_.Substring(0, 1) }); $net = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Network'); if ($net) { $used += $net.GetSubKeyNames() }
  $parts = @(Get-CimInstance Win32_DiskPartition)
  $disks = @(foreach ($d in Get-CimInstance Win32_DiskDrive | Where-Object { [long]$_.Size -gt 0 } | Sort-Object Index) {
    [pscustomobject]@{ n = [int]$d.Index; name = [string]$d.Model; bytes = [long]$d.Size; kind = [string]$d.MediaType; state = [string]$d.Status; more = [string][Ros]::Disk([int]$d.Index)
      parts = @(foreach ($p in $parts | Where-Object { $_.DiskIndex -eq $d.Index } | Sort-Object { [long]$_.StartingOffset }) {
        $id = $of[[string]$p.DeviceID]; $v = if ($id) { $vol[$id] }
        [pscustomobject]@{ offset = [long]$p.StartingOffset; bytes = [long]$p.Size; type = [string]$p.Type; start = [bool]$p.BootPartition; letter = $(if ($id) { $id.Substring(0, 1) } else { '' }); label = [string]$v.VolumeName; fs = [string]$v.FileSystem; total = [long]$v.Size; free = [long]$v.FreeSpace; busy = $(if ($id) { [string](Get-Busy $id.Substring(0, 1)) } else { '' }) } }) } })
  [pscustomobject]@{ disks = $disks; used = @($used | ForEach-Object { ([string]$_).ToUpperInvariant() } | Sort-Object -Unique) }
}

# Only plain data partitions may be changed. The starter, recovery, dynamic and foreign ones are left alone.
$PLAIN = '{ebd0a0a2-b9e5-4433-87c0-68b6b72699c7}'
function Test-Plain($p) { if ($p.GptType) { [string]$p.GptType -eq $PLAIN } else { [int]$p.MbrType -in 1, 4, 6, 7, 11, 12, 14 } }
function Get-Part([int]$disk, [long]$offset) { @(Get-Partition -DiskNumber $disk -ErrorAction SilentlyContinue | Where-Object { [long]$_.Offset -eq $offset })[0] }
function Get-Name([string]$s, [string]$fs) { $s = ($s -replace '[\x00-\x1f*?/\\|.,;:+=<>\[\]"]', '').Trim(); $most = if ($fs -eq 'NTFS') { 32 } else { 11 }; if ($s.Length -gt $most) { $s = $s.Substring(0, $most).Trim() }; $s }
function Test-Letter([string]$l) { $l -cmatch '^[D-Z]$' -and -not (Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='$($l):'") -and -not @(Get-Partition -ErrorAction SilentlyContinue | Where-Object { [string]$_.DriveLetter -eq $l }).Count }
# A new drive in a free place. It gets its letter only when it is ready, so Windows does not ask to format it. If anything fails, only the new partition goes away again.
function New-Drive($d, [long]$from, [long]$bytes, $j) {
  if (-not (Test-Letter $j.letter)) { return @{ code = 41 } }; $fs = if ($j.fs -eq 'exFAT') { 'exFAT' } else { 'NTFS' }
  $end = $from + $bytes; $end -= $end % 1MB; if ($from % 1MB) { $from += 1MB - $from % 1MB }; if ($end - $from -lt 100MB) { return @{ code = 42 } }
  $all = @(Get-Partition -DiskNumber $d.Number -ErrorAction SilentlyContinue)
  foreach ($p in $all) { if ($from -lt [long]$p.Offset + [long]$p.Size -and $end -gt [long]$p.Offset) { return @{ code = 30 } } }
  if ([string]$d.PartitionStyle -eq 'MBR') { if ($end -gt 2TB) { return @{ code = 40 } }; $first = @(Get-CimInstance Win32_DiskPartition -Filter "DiskIndex=$($d.Number)" | Where-Object { $_.PrimaryPartition -or $_.Type -like 'Ext*' }).Count; if ($first -ge 4) { return @{ code = 40 } } }
  $p = New-Partition -DiskNumber $d.Number -Offset $from -Size ($end - $from) -ErrorAction Stop; $at = [long]$p.Offset
  try {
    $p | Format-Volume -FileSystem $fs -NewFileSystemLabel (Get-Name $j.label $fs) -Confirm:$false -Force -ErrorAction Stop | Out-Null
    $p = Get-Part $d.Number $at; if ([string]$p.DriveLetter -ne $j.letter) { $p | Set-Partition -NewDriveLetter $j.letter -ErrorAction Stop }
  } catch { $e = $_; $p = Get-Part $d.Number $at; if ($p) { $p | Remove-Partition -Confirm:$false -ErrorAction SilentlyContinue }; throw $e }
  @{ code = 0; letter = [string]$j.letter; size = [long]$p.Size; offset = $at }
}
function Set-Size($d, $p, [long]$to) {
  $v = $p | Get-Volume -ErrorAction SilentlyContinue; $was = [long]$p.Size; $to -= $to % 1MB
  if (-not $v -or -not ([string]$v.FileSystem -eq 'NTFS' -or ([string]$v.FileSystem -eq 'ReFS' -and $to -gt $was))) { return @{ code = 36 } }; if ([string]$v.HealthStatus -ne 'Healthy') { return @{ code = 35 } }
  $s = Get-PartitionSupportedSize -DiskNumber $d.Number -PartitionNumber $p.PartitionNumber -ErrorAction Stop; $min = [long]$s.SizeMin; $max = [long]$s.SizeMax
  if ($p.IsBoot) { $min = [Math]::Max($min, [Math]::Min($was, [long]$v.Size - [long]$v.SizeRemaining + 10GB)) }   # Windows needs room for its updates
  if ($to -gt $max) { if ($to - $max -gt 16MB) { return @{ code = 38; max = $max } }; $to = $max }; if ($to -lt $min) { return @{ code = 31; min = $min } }
  if ([Math]::Abs($to - $was) -lt 1MB) { return @{ code = 44 } }
  Resize-Partition -DiskNumber $d.Number -PartitionNumber $p.PartitionNumber -Size $to -ErrorAction Stop
  $n = Get-Part $d.Number ([long]$p.Offset); if (-not $n -or [Math]::Abs([long]$n.Size - $to) -gt 8MB) { return @{ code = 8 } }; @{ code = 0; before = $was; size = [long]$n.Size }
}
function Invoke-Disk($j) {
  Import-Module "$PSHOME\Modules\Storage"
  try {
    $d = Get-Disk -Number ([int]$j.disk) -ErrorAction SilentlyContinue; if (-not $d -or [Math]::Abs([long]$d.Size - [long]$j.dsize) -gt 32MB) { return @{ code = 30 } }
    if ($d.IsReadOnly -and -not $d.IsOffline) { return @{ code = 34 } }
    $b = @(Get-CimInstance Win32_Battery)[0]; if ($b -and [int]$b.BatteryStatus -in 1, 4, 5 -and [int]$b.EstimatedChargeRemaining -lt 40) { return @{ code = 37 } }
    if ($j.do -eq 'init') {
      if ($d.IsBoot -or $d.IsSystem) { return @{ code = 32 } }
      if ($d.IsOffline) { Set-Disk -Number $d.Number -IsOffline $false -ErrorAction Stop; return @{ code = 0; online = $true } }   # it may hold files, so nothing else is done
      if ([string]$d.PartitionStyle -ne 'RAW' -or @(Get-Partition -DiskNumber $d.Number -ErrorAction SilentlyContinue).Count) { return @{ code = 30 } }; if (-not (Test-Letter $j.letter)) { return @{ code = 41 } }
      Initialize-Disk -Number $d.Number -PartitionStyle GPT -ErrorAction Stop; $d = Get-Disk -Number $d.Number; $from = [long]1MB; foreach ($p in @(Get-Partition -DiskNumber $d.Number -ErrorAction SilentlyContinue)) { $from = [Math]::Max($from, [long]$p.Offset + [long]$p.Size) }
      return New-Drive $d $from ([long]$d.Size - 2MB - $from) $j
    }
    if ($d.IsOffline) { return @{ code = 34 } }
    if ($j.do -eq 'create') { return New-Drive $d ([long]$j.offset) ([long]$j.bytes) $j }
    $p = Get-Part $d.Number ([long]$j.offset); if (-not $p -or [long]$p.Size -ne [long]$j.size) { return @{ code = 30 } }; if (-not (Test-Plain $p)) { return @{ code = 33 } }
    if ($j.do -eq 'resize') { return Set-Size $d $p ([long]$j.to) }
    if ($j.do -eq 'split') {
      if (-not (Test-Letter $j.letter)) { return @{ code = 41 } }; if ([long]$j.to -ge [long]$p.Size) { return @{ code = 44 } }; $end = [long]$p.Offset + [long]$p.Size; $r = Set-Size $d $p ([long]$j.to); if ($r.code) { return $r }
      Tell @{ step = 2 }; $from = [long]$p.Offset + $r.size; $n = $null; $e = $null; try { $n = New-Drive $d $from ($end - $from) $j } catch { $e = $_ }
      if ($n.code -eq 0) { $n.before = $r.before; $n.left = $r.size; return $n }
      $p = Get-Part $d.Number ([long]$p.Offset); try { Resize-Partition -DiskNumber $d.Number -PartitionNumber $p.PartitionNumber -Size $r.before -ErrorAction Stop } catch { }   # back to how it was
      if ($e) { throw $e }; return $n
    }
    if ($j.do -eq 'label') { $v = $p | Get-Volume; $n = Get-Name $j.label ([string]$v.FileSystem); $v | Set-Volume -NewFileSystemLabel $n -ErrorAction Stop; return @{ code = 0; label = $n } }
    # From here on Windows' own drive and every drive that is needed right now are out of reach
    if ($p.IsBoot -or $p.IsSystem -or ($d.IsBoot -and $p.IsActive)) { return @{ code = 32 } }; $l = if ([string]$p.DriveLetter -match '^[A-Z]$') { [string]$p.DriveLetter } else { '' }; if (Get-Busy $l) { return @{ code = 32 } }
    if ($j.do -eq 'letter') { if (-not (Test-Letter $j.letter)) { return @{ code = 41 } }; $p | Set-Partition -NewDriveLetter $j.letter -ErrorAction Stop; return @{ code = 0; letter = [string]$j.letter } }
    if (-not $l -or $l -cne [string]$j.word) { return @{ code = 30 } }   # what the person typed must be the letter of exactly this drive
    if ($j.do -eq 'format') { $fs = if ($j.fs -eq 'exFAT') { 'exFAT' } else { 'NTFS' }; $p | Format-Volume -FileSystem $fs -NewFileSystemLabel (Get-Name $j.label $fs) -Confirm:$false -Force -ErrorAction Stop | Out-Null; return @{ code = 0; letter = $l } }
    if ($j.do -eq 'delete') { $p | Remove-Partition -Confirm:$false -ErrorAction Stop; if (Get-Part $d.Number ([long]$j.offset)) { return @{ code = 8 } }; return @{ code = 0; letter = $l } }
    @{ code = 6 }
  } catch { @{ code = 39; why = ([string]$_.Exception.Message -replace '\s+', ' ').Trim() } }
}

# --- Admin console ---
# Windows does not work, or is not safe, without these. They are never stopped here.
$VITAL = 'RpcSs','RpcEptMapper','DcomLaunch','LSM','SamSs','EventLog','PlugPlay','Power','ProfSvc','Winmgmt','Schedule','BFE','mpssvc','WinDefend','WdNisSvc','MDCoreSvc','Sense','SecurityHealthService','wscsvc','wuauserv','UsoSvc','WaaSMedicSvc','CryptSvc','gpsvc','BrokerInfrastructure','SystemEventsBroker','StateRepository','CoreMessagingRegistrar','UserManager','Dhcp','Dnscache','nsi','netprofm','NlaSvc','KeyIso','VaultSvc','TrustedInstaller','msiserver','Appinfo','SgrmBroker','EventSystem','vds','VSS','swprv','BDESVC','EFS','AppXSvc','ClipSVC','WlanSvc','Wcmsvc','TermService','LanmanWorkstation'
function Get-Home([string]$cmd) { $c = [Environment]::ExpandEnvironmentVariables($cmd).Trim() -replace '^"?(\\\?\?\\)?', ''; if ($c -match '^([^"]+?\.(exe|sys|dll))("|\s|$)') { $Matches[1] } else { ($c -split '"')[0] } }
function Get-Guards { @(foreach ($c in 'AntiVirusProduct', 'FirewallProduct') { foreach ($a in Get-CimInstance -Namespace root/SecurityCenter2 -ClassName $c -ErrorAction SilentlyContinue) { $e = [Environment]::ExpandEnvironmentVariables([string]$a.pathToSignedProductExe); if ($e -match '^[A-Za-z]:\\.+\\') { [IO.Path]::GetDirectoryName($e) + '\' } } }) }
function New-Service2($s, $guards) {
  $f = Get-Home ([string]$s.PathName); $own = -not $f -or $f.StartsWith("$env:SystemRoot\", 'OrdinalIgnoreCase'); $safe = [string]$s.Name -in $VITAL -or [string]($s.Name -replace '_[0-9a-f]{4,}$', '') -in $VITAL -or @($guards | Where-Object { $f.StartsWith($_, 'OrdinalIgnoreCase') }).Count -gt 0
  [pscustomobject]@{ id = [string]$s.Name; name = [string]$s.DisplayName; text = [string]$s.Description; file = $f; mode = $(if ($s.StartMode -eq 'Auto' -and $s.DelayedAutoStart) { 'Later' } else { [string]$s.StartMode }); on = $s.State -eq 'Running'; state = [string]$s.State; end = [long]$s.ExitCode; windows = $own; safe = [bool]$safe; can = [bool]$s.AcceptStop }
}
function Find-Services { $g = @(Get-Guards); foreach ($s in Get-CimInstance Win32_Service) { New-Service2 $s $g } }
function Get-Folders { $t = New-Object -ComObject Schedule.Service; $t.Connect(); $q = New-Object Collections.Queue; $q.Enqueue($t.GetFolder('\')); while ($q.Count) { $f = $q.Dequeue(); if ($f.Path -like '\Microsoft*') { continue }; $f; foreach ($x in $f.GetFolders(0)) { $q.Enqueue($x) } } }
function Find-Tasks {
  $ms = { param($d) if ($d -is [datetime] -and $d.Year -gt 2000) { [DateTimeOffset]::new($d).ToUnixTimeMilliseconds() } else { 0 } }
  foreach ($f in Get-Folders) { foreach ($x in $f.GetTasks(1)) { $exe = ''; try { foreach ($a in $x.Definition.Actions) { if ($a.Type -eq 0) { $exe = [Environment]::ExpandEnvironmentVariables([string]$a.Path).Trim('"'); break } } } catch { }
    [pscustomobject]@{ id = [string]$x.Path; name = [string]$x.Name; on = [bool]$x.Enabled; file = $exe; last = (& $ms $x.LastRunTime); next = (& $ms $x.NextRunTime); end = [long]$x.LastTaskResult } } }
}
function Find-People {
  $full = @(); try { $g = [string](New-Object Security.Principal.SecurityIdentifier 'S-1-5-32-544').Translate([Security.Principal.NTAccount]).Value.Split('\')[-1]; $full = @(([ADSI]"WinNT://$env:COMPUTERNAME/$g,group").Invoke('Members') | ForEach-Object { ([string]$_.GetType().InvokeMember('AdsPath', 'GetProperty', $null, $_, $null)) -replace '^WinNT://', '' }) } catch { }
  $us = @(Get-CimInstance Win32_UserAccount -Filter 'LocalAccount=True' | ForEach-Object { $n = [string]$_.Name; $at = 0; try { $l = ([ADSI]"WinNT://$env:COMPUTERNAME/$n,user").LastLogin.Value; if ($l) { $at = [DateTimeOffset]::new([datetime]$l).ToUnixTimeMilliseconds() } } catch { }
    [pscustomobject]@{ name = $n; full = [string]$_.FullName; on = -not $_.Disabled; admin = [bool]@($full | Where-Object { ($_ -split '/')[-1] -eq $n -and $_ -like "*$env:COMPUTERNAME/$n" }).Count; last = $at; me = $n -eq $env:USERNAME; guest = ([string]$_.SID).EndsWith('-501') } })
  $sh = @(Get-CimInstance Win32_Share | ForEach-Object { [pscustomobject]@{ name = [string]$_.Name; path = [string]$_.Path; own = [bool]([long]$_.Type -band 2147483648); text = [string]$_.Description } })
  [pscustomobject]@{ people = $us; shares = $sh; known = $full.Count -gt 0 }
}
function Invoke-Admin($j) {
  try {
    if ($j.do -in 'taskon', 'taskoff') {
      foreach ($f in Get-Folders) { foreach ($x in $f.GetTasks(1)) { if ([string]$x.Path -ceq [string]$j.id) { $x.Enabled = $j.do -eq 'taskon'; return @{ code = $(if ([bool]$f.GetTask($x.Name).Enabled -eq ($j.do -eq 'taskon')) { 0 } else { 8 }) } } } }; return @{ code = 6 }
    }
    $get = { @(Get-CimInstance Win32_Service | Where-Object { [string]$_.Name -ceq [string]$j.id })[0] }; $w = & $get; if (-not $w) { return @{ code = 6 } }; $s = New-Service2 $w @(Get-Guards)
    if ($j.do -in 'Auto', 'Later', 'Manual', 'Disabled') {
      if ($s.windows -or ($s.safe -and $j.do -ne 'Auto')) { return @{ code = 45 } }
      & "$env:SystemRoot\System32\sc.exe" config $s.id start= $(switch ($j.do) { 'Auto' { 'auto' } 'Later' { 'delayed-auto' } 'Manual' { 'demand' } 'Disabled' { 'disabled' } }) | Out-Null; if ($LASTEXITCODE) { return @{ code = 3 } }
      return @{ code = $(if ((New-Service2 (& $get) @()).mode -eq $j.do) { 0 } else { 8 }) }
    }
    if ($j.do -in 'stop', 'restart') {
      if ($s.safe) { return @{ code = 45 } }; $c = Get-Service -Name $s.id; $need = @($c.DependentServices | Where-Object Status -eq 'Running'); if ($need.Count) { return @{ code = 43; why = ($need.DisplayName -join ', ') } }
      if ($c.Status -ne 'Stopped') { $c.Stop(); $c.WaitForStatus('Stopped', [TimeSpan]::FromSeconds(40)) }
    }
    if ($j.do -in 'start', 'restart') { $c = Get-Service -Name $s.id; if ($c.Status -ne 'Running') { $c.Start(); $c.WaitForStatus('Running', [TimeSpan]::FromSeconds(40)) } }
    @{ code = 0; on = (& $get).State -eq 'Running' }
  } catch { @{ code = 39; why = ([string]$(if ($_.Exception.InnerException.InnerException) { $_.Exception.InnerException.InnerException.Message } else { $_.Exception.Message }) -replace '\s+', ' ').Trim() } }
}
