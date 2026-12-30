# Shared by read-pc.ps1 (looks) and change-pc.ps1 (changes), so that what is shown and what is changed follow the same rules.
# Needs native.cs for [Ros]::Gone, which is true only when Windows itself says that a file on a built-in drive is not there.

$CV = 'Software\Microsoft\Windows\CurrentVersion'
# The only places an entry may come from, or go back to
$PLACES = '^(HKLM|HKCU)\\Software\\(WOW6432Node\\)?(Microsoft\\Windows\\CurrentVersion\\(Uninstall\\[^\\]+|App Paths\\[^\\]+|Run|SharedDLLs)|(Google\\Chrome|Microsoft\\Edge|BraveSoftware\\Brave)\\Extensions\\[a-p]{32}|Policies\\(Google\\Chrome|Microsoft\\Edge|BraveSoftware\\Brave)\\ExtensionInstallForcelist|Classes\\Applications\\[^\\]+|Classes\\Local Settings\\Software\\Microsoft\\Windows\\Shell\\MuiCache|Microsoft\\Windows NT\\CurrentVersion\\AppCompatFlags\\Compatibility Assistant\\Store)$'
$UNDO = 'Software\Resource OS\Undo'

function Open-Hive([string]$short) { [Microsoft.Win32.RegistryKey]::OpenBaseKey($(if ($short -eq 'HKLM') { 'LocalMachine' } else { 'CurrentUser' }), 'Registry64') }
function Get-Exe([string]$cmd) { if ($cmd -match '^\s*"([A-Za-z]:\\[^"]+\.exe)"' -or $cmd -match '^\s*([A-Za-z]:\\[^"]+?\.exe)(\s|,|$)') { $Matches[1] } }
function Get-Mark([string]$key, [string]$value) { $h = [Security.Cryptography.SHA256]::Create(); -join ($h.ComputeHash([Text.Encoding]::UTF8.GetBytes(("$key|$value").ToLowerInvariant()))[0..7] | ForEach-Object { $_.ToString('x2') }) }
function New-Entry($group, $name, $path, $key, $value, $more) {
  $e = @{ id = (Get-Mark $key ([string]$value)); group = $group; name = $name; path = $path; key = $key; value = $value; all = $key.StartsWith('HKLM') }; if ($more) { foreach ($k in $more.Keys) { $e[$k] = $more[$k] } }; [pscustomobject]$e
}
# A company or school may look after this PC. Its rules are left alone.
function Test-Managed {
  $h = Open-Hive 'HKLM'; $d = $h.OpenSubKey('SYSTEM\CurrentControlSet\Services\Tcpip\Parameters'); if ($d -and [string]$d.GetValue('Domain')) { return $true }
  $e = $h.OpenSubKey('SOFTWARE\Microsoft\Enrollments'); if ($e) { foreach ($n in $e.GetSubKeyNames()) { $k = $e.OpenSubKey($n); if ($k -and [string]$k.GetValue('ProviderID') -and [string]$k.GetValue('UPN')) { return $true } } }
  $false
}

# Entries that point to a program or file that is gone
function Find-Dead {
  foreach ($side in 'HKLM', 'HKCU') {
    $hive = Open-Hive $side
    foreach ($w in 'Software', 'Software\WOW6432Node') {
      if ($side -eq 'HKCU' -and $w -ne 'Software') { continue }
      $base = "$w\Microsoft\Windows\CurrentVersion"
      # Installed programs whose uninstaller, folder and icon are all gone
      $u = $hive.OpenSubKey("$base\Uninstall")
      if ($u) { foreach ($n in $u.GetSubKeyNames()) {
        $k = $u.OpenSubKey($n); if (-not $k) { continue }; $title = [string]$k.GetValue('DisplayName'); if (-not $title -or $k.GetValue('SystemComponent') -eq 1 -or $k.GetValue('WindowsInstaller') -eq 1 -or $k.GetValue('ParentKeyName')) { continue }
        $exe = Get-Exe ([string]$k.GetValue('UninstallString')); if (-not $exe -or $exe -match '\\msiexec\.exe$' -or -not [Ros]::Gone($exe)) { continue }
        $dir = ([string]$k.GetValue('InstallLocation')).Trim('" '); if ($dir -and -not [Ros]::Gone($dir.TrimEnd('\'))) { continue }
        $pic = (([string]$k.GetValue('DisplayIcon')) -replace ',-?\d+$', '').Trim('" '); if ($pic -and -not [Ros]::Gone($pic)) { continue }
        New-Entry 'uninstall' $title $exe "$side\$base\Uninstall\$n" $null
      } }
      $a = $hive.OpenSubKey("$base\App Paths")
      if ($a) { foreach ($n in $a.GetSubKeyNames()) { $k = $a.OpenSubKey($n); if (-not $k) { continue }; $p = ([string]$k.GetValue('')).Trim('" '); if ($p -match '\.exe$' -and [Ros]::Gone($p)) { New-Entry 'apppath' $n $p "$side\$base\App Paths\$n" $null } } }
      $r = $hive.OpenSubKey("$base\Run")
      if ($r) { foreach ($n in $r.GetValueNames()) { if (-not $n) { continue }; $exe = Get-Exe ([string]$r.GetValue($n)); if ($exe -and [Ros]::Gone($exe)) { New-Entry 'run' $n $exe "$side\$base\Run" $n } } }
      if ($side -eq 'HKLM') { $s = $hive.OpenSubKey("$base\SharedDLLs"); if ($s) { foreach ($n in $s.GetValueNames()) { if ($n -match '^[A-Za-z]:\\' -and [Ros]::Gone($n)) { New-Entry 'shared' (Split-Path $n -Leaf) $n "$side\$base\SharedDLLs" $n } } } }
    }
  }
  $me = Open-Hive 'HKCU'
  $q = 'Software\Classes\Local Settings\Software\Microsoft\Windows\Shell\MuiCache'; $k = $me.OpenSubKey($q)
  if ($k) { foreach ($n in $k.GetValueNames()) { if ($n -match '^([A-Za-z]:\\.+\.exe)\.(FriendlyAppName|ApplicationCompany)$' -and [Ros]::Gone($Matches[1])) { New-Entry 'names' (Split-Path $Matches[1] -Leaf) $Matches[1] "HKCU\$q" $n } } }
  $q = 'Software\Microsoft\Windows NT\CurrentVersion\AppCompatFlags\Compatibility Assistant\Store'; $k = $me.OpenSubKey($q)
  if ($k) { foreach ($n in $k.GetValueNames()) { if ($n -match '^[A-Za-z]:\\.+\.exe$' -and [Ros]::Gone($n)) { New-Entry 'names' (Split-Path $n -Leaf) $n "HKCU\$q" $n } } }
  $q = 'Software\Classes\Applications'; $a = $me.OpenSubKey($q)
  if ($a) { foreach ($n in $a.GetSubKeyNames()) { $k = $a.OpenSubKey("$n\shell\open\command"); if (-not $k) { continue }; $exe = Get-Exe ([string]$k.GetValue('')); if ($exe -and [Ros]::Gone($exe)) { New-Entry 'openwith' $n $exe "HKCU\$q\$n" $null } } }
}

# Browser add-ons that something else than the person put there, by a rule or by an entry of another program
function Find-Forced {
  if (Test-Managed) { return }
  $who = @{ 'Google\Chrome' = 'chrome'; 'Microsoft\Edge' = 'edge'; 'BraveSoftware\Brave' = 'brave' }
  foreach ($side in 'HKLM', 'HKCU') { $hive = Open-Hive $side
    foreach ($b in $who.Keys) {
      $q = "Software\Policies\$b\ExtensionInstallForcelist"; $k = $hive.OpenSubKey($q)
      if ($k) { foreach ($n in $k.GetValueNames()) { if (([string]$k.GetValue($n)) -match '^([a-p]{32})(;|$)') { New-Entry 'policy' $Matches[1] '' "$side\$q" $n @{ browser = $who[$b]; addon = $Matches[1] } } } }
      foreach ($w in 'Software', 'Software\WOW6432Node') { $q = "$w\$b\Extensions"; $k = $hive.OpenSubKey($q); if ($k) { foreach ($n in $k.GetSubKeyNames()) { if ($n -match '^[a-p]{32}$') { New-Entry 'program' $n '' "$side\$q\$n" $null @{ browser = $who[$b]; addon = $n } } } } }
    } }
}

function Copy-Key($from, $to) {
  foreach ($n in $from.GetValueNames()) { $to.SetValue($n, $from.GetValue($n, $null, 'DoNotExpandEnvironmentNames'), $from.GetValueKind($n)) }
  foreach ($n in $from.GetSubKeyNames()) { $a = $from.OpenSubKey($n); $b = $to.CreateSubKey($n); Copy-Key $a $b; $a.Close(); $b.Close() }
}
# Takes entries out, each one only after its copy was written. The copies of entries for everyone lie where only an administrator can write.
function Remove-Entries($marks, [string]$stamp, [string]$side) {
  $hive = Open-Hive $side; $done = @(); $i = 0
  foreach ($e in @(Find-Dead) + @(Find-Forced)) {
    if (-not $e -or $e.id -notin $marks -or -not $e.key.StartsWith("$side\") -or $e.key -notmatch $PLACES) { continue }
    try {
      $q = $e.key.Substring(5); $keep = $hive.CreateSubKey("$UNDO\$stamp\$i"); $i++; $keep.SetValue('Key', $e.key)
      if ($null -ne $e.value) {
        $k = $hive.OpenSubKey($q, $true); $keep.SetValue('Value', $e.value); $keep.SetValue('Data', $k.GetValue($e.value, $null, 'DoNotExpandEnvironmentNames'), $k.GetValueKind($e.value)); $keep.Close(); $k.DeleteValue($e.value); $k.Close()
      } else { $k = $hive.OpenSubKey($q); $t = $keep.CreateSubKey('Tree'); Copy-Key $k $t; $t.Close(); $keep.Close(); $k.Close(); $hive.DeleteSubKeyTree($q) }
      $done += $e.id
    } catch { }
  }
  $done
}
function Restore-Entries([string]$stamp, [string]$side) {
  $hive = Open-Hive $side; $all = $hive.OpenSubKey("$UNDO\$stamp"); if (-not $all) { return -1 }; $left = 0
  foreach ($n in $all.GetSubKeyNames()) {
    try {
      $keep = $all.OpenSubKey($n); $key = [string]$keep.GetValue('Key'); if ($key -notmatch $PLACES -or -not $key.StartsWith("$side\")) { $left++; continue }; $q = $key.Substring(5); $names = $keep.GetValueNames()
      if ('Value' -in $names) { $k = $hive.CreateSubKey($q); $v = [string]$keep.GetValue('Value'); if ($v -notin $k.GetValueNames()) { $k.SetValue($v, $keep.GetValue('Data', $null, 'DoNotExpandEnvironmentNames'), $keep.GetValueKind('Data')) }; $k.Close() }
      else { $t = $keep.OpenSubKey('Tree'); $have = $hive.OpenSubKey($q); if ($t -and -not $have) { $k = $hive.CreateSubKey($q); Copy-Key $t $k; $k.Close() } }
    } catch { $left++ }
  }
  $all.Close(); if (-not $left) { $hive.DeleteSubKeyTree("$UNDO\$stamp") }; $left
}

# What Windows itself keeps for a while. Each group: the folder, only files older than this many days, and which names.
$DEEP = @{
  updates = @(, @("$env:SystemRoot\SoftwareDistribution\Download", 10, '*'))
  dumps = @(@("$env:SystemRoot\MEMORY.DMP", 0, ''), @("$env:SystemRoot\Minidump", 0, '*.dmp'), @("$env:SystemRoot\LiveKernelReports", 0, '*.dmp'))
  logs = @(@("$env:SystemRoot\Logs\CBS", 14, 'CbsPersist*'), @("$env:SystemRoot\Logs\DISM", 14, '*'), @("$env:SystemRoot\Logs\MoSetup", 14, '*'), @("$env:SystemRoot\Logs\WindowsUpdate", 14, '*'), @("$env:SystemRoot\Logs\waasmedic", 14, '*'))
}
# Walks through a folder without following links. With $drop it also deletes; files in use are left.
function Measure-Old([string]$path, [int]$days, [string]$names, [bool]$drop) {
  $r = @{ files = 0; bytes = [long]0; left = 0 }; $limit = [datetime]::UtcNow.AddDays(-$days)
  if (-not $names) { $f = New-Object IO.FileInfo $path; if ($f.Exists) { $n = $f.Length; if ($drop) { try { $f.Delete() } catch { $r.left++; return $r } }; $r.files++; $r.bytes += $n }; return $r }
  $todo = New-Object 'Collections.Generic.Stack[IO.DirectoryInfo]'; $top = New-Object IO.DirectoryInfo $path; if (-not $top.Exists -or ($top.Attributes -band 1024)) { return $r }; $todo.Push($top); $dirs = @()
  while ($todo.Count) { $d = $todo.Pop(); if ($d -ne $top) { $dirs += $d }
    try { $list = $d.GetFileSystemInfos() } catch { $r.left++; continue }
    foreach ($x in $list) {
      if ($x.Attributes -band 1024) { continue }; if ($x -is [IO.DirectoryInfo]) { $todo.Push($x); continue }
      if ($x.Name -notlike $names -or $x.LastWriteTimeUtc -gt $limit -or $x.CreationTimeUtc -gt $limit) { continue }; $n = $x.Length
      if ($drop) { try { $x.Delete() } catch { $r.left++; continue } }; $r.files++; $r.bytes += $n
    } }
  if ($drop) { [array]::Reverse($dirs); foreach ($d in $dirs) { try { if ($d.CreationTimeUtc -lt $limit) { $d.Delete() } } catch { } } }   # works only when it is empty
  $r
}
# 'ssd', 'hdd' or '' when the drive does not say, for one drive letter
function Get-Kind([string]$letter) {
  if ($env:GITHUB_ACTIONS -eq 'true' -and $env:ROS_KIND) { return $env:ROS_KIND }   # GitHub's PCs have no hard drive, so the test has to name one
  switch ([Ros]::Seeks($letter)) { 0 { 'ssd' } 1 { 'hdd' } default { '' } } }
# Whether Windows keeps restore points for its own drive. $null when this Windows has none at all.
function Get-Guard {
  if (-not (Test-Path "$env:SystemRoot\System32\rstrui.exe")) { return $null }
  $k = (Open-Hive 'HKLM').OpenSubKey('SOFTWARE\Microsoft\Windows NT\CurrentVersion\SPP\Clients'); $v = if ($k) { @($k.GetValue('{09F7EDC5-294E-4180-AF6A-FB0E6A0E9513}')) } else { @() }
  @($v | Where-Object { [string]$_ -like "*:$($env:SystemDrive[0])%3A*" -or [string]$_ -like "*($($env:SystemDrive[0])%3A)*" -or [string]$_ -like "*($env:SystemDrive)*" }).Count -gt 0
}
