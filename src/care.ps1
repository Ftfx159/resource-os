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
      $a = if ($w -eq 'Software') { $hive.OpenSubKey("$base\App Paths") }   # Windows shows the same entries again below WOW6432Node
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

# What an uninstalled program left in Windows: services, tasks, firewall rules and entries of the registry.
# $j.homes = its own folders, noted before it was uninstalled. $j.name and $j.by = its name and its maker in plain letters, or empty when they are not sure enough.
$NOTMINE = 'classes', 'clients', 'policies', 'microsoft', 'windows', 'wow6432node', 'registeredapplications', 'odbc', 'software', 'google', 'intel', 'khronos', 'openssh', 'javasoft', 'python', 'gnupg'
$TRACES = '^((HKLM|HKCU)\\Software\\(WOW6432Node\\)?([^\\]+(\\[^\\]+)?|Microsoft\\Windows\\CurrentVersion\\RunOnce|Classes\\(WOW6432Node\\)?CLSID\\\{[0-9A-Fa-f-]{36}\}|Classes\\(\*|Directory|Directory\\Background|Folder|Drive)\\(shell|shellex\\ContextMenuHandlers)\\[^\\]+)|HKLM\\SYSTEM\\CurrentControlSet\\Services\\[^\\]+|HKLM\\SYSTEM\\CurrentControlSet\\Services\\SharedAccess\\Parameters\\FirewallPolicy\\FirewallRules|TASK\\.+)$'
function Get-Plain([string]$s) { $s = $s.ToLowerInvariant() -replace '\((x64|x86|64-bit|32-bit|user|current user)[^)]*\)|\b(x64|x86|64-bit|32-bit)\b', ' ' -replace '\b(version |v)?\d+(\.\d+)+\b.*$', ' '; $s -replace '[^\p{L}\p{N}]+', '' }
function Get-Homes($list) {
  # Checked again here, because this may run with administrator rights: below a usual place, and not a folder of a program that is still there
  $roots = @($env:ProgramFiles, [Environment]::GetEnvironmentVariable('ProgramFiles(x86)'), $env:ProgramW6432, $env:ProgramData, $env:LOCALAPPDATA, $env:APPDATA | Where-Object { $_ } | ForEach-Object { $_.TrimEnd('\') }); $used = @()
  foreach ($side in 'HKLM', 'HKCU') { foreach ($w in 'Software', 'Software\WOW6432Node') { $u = (Open-Hive $side).OpenSubKey("$w\Microsoft\Windows\CurrentVersion\Uninstall"); if ($u) { foreach ($n in $u.GetSubKeyNames()) { $k = $u.OpenSubKey($n); if ($k) { $p = ([string]$k.GetValue('InstallLocation')).Trim('" ').TrimEnd('\'); if ($p -match '^[A-Za-z]:\\.') { $used += $p } } } } } }
  $used = @($used | Where-Object { $u = $_; -not @($roots | Where-Object { "$_\".StartsWith("$u\", 'OrdinalIgnoreCase') }).Count })
  foreach ($h in $list) {
    $h = ([string]$h).TrimEnd('\'); if ($h -notmatch '^[A-Za-z]:\\[^"|<>*?\r\n]+$' -or $h -match '\\\.\.?(\\|$)') { continue }
    if (-not @($roots | Where-Object { $h.StartsWith("$_\", 'OrdinalIgnoreCase') }).Count -or @($roots | Where-Object { "$_\".StartsWith("$h\", 'OrdinalIgnoreCase') }).Count) { continue }
    if (@($used | Where-Object { "$_\".StartsWith("$h\", 'OrdinalIgnoreCase') -or "$h\".StartsWith("$_\", 'OrdinalIgnoreCase') }).Count) { continue }
    "$h\"
  }
}
function Find-Traces($j) {
  $homes = @(Get-Homes $j.homes); $name = [string]$j.name; $by = [string]$j.by; if ($name.Length -lt 4 -or $name -in $NOTMINE) { $name = '' }; if ($by.Length -lt 3) { $by = '' }
  # The part of a command that lies in one of the folders, or nothing
  $in = { param($c) $c = [Environment]::ExpandEnvironmentVariables([string]$c).Trim() -replace '^"?(\\\?\?\\)?', ''; foreach ($h in $homes) { if ($c.StartsWith($h, 'OrdinalIgnoreCase')) { if ($c -match '^([^"]+?\.(exe|dll|sys|ocx|com|bat|cmd))("|\s|,|$)') { return $Matches[1] }; return ($c -split '"')[0] } } }
  $names = @{}
  if ($homes.Count) {
    $s = (Open-Hive 'HKLM').OpenSubKey('SYSTEM\CurrentControlSet\Services')
    foreach ($n in $s.GetSubKeyNames()) { try { $k = $s.OpenSubKey($n) } catch { continue }; if (-not $k -or -not ([int]$k.GetValue('Type') -band 0x30)) { continue }; $p = & $in $k.GetValue('ImagePath'); if ($p) { $t = [string]$k.GetValue('DisplayName'); New-Entry 'service' $(if ($t -and $t[0] -ne '@') { $t } else { $n }) $p "HKLM\SYSTEM\CurrentControlSet\Services\$n" $null } }
    try { $ts = New-Object -ComObject Schedule.Service; $ts.Connect(); $todo = New-Object Collections.Queue; $todo.Enqueue($ts.GetFolder('\'))
      while ($todo.Count) { $f = $todo.Dequeue(); if ($f.Path -like '\Microsoft*') { continue }; foreach ($x in $f.GetFolders(0)) { $todo.Enqueue($x) }
        foreach ($x in $f.GetTasks(1)) { foreach ($a in $x.Definition.Actions) { if ($a.Type -eq 0) { $p = & $in $a.Path; if ($p) { New-Entry 'task' $x.Name $p "TASK$($x.Path)" $null @{ all = $true }; break } } } } } } catch { }
    $q = 'SYSTEM\CurrentControlSet\Services\SharedAccess\Parameters\FirewallPolicy\FirewallRules'; $k = (Open-Hive 'HKLM').OpenSubKey($q)
    if ($k) { foreach ($n in $k.GetValueNames()) { $v = [string]$k.GetValue($n); if ($v -match '\|App=([^|]+)\|') { $p = & $in $Matches[1]; if ($p) { New-Entry 'firewall' $(if ($v -match '\|Name=([^|@]+)\|') { $Matches[1] } else { Split-Path $p -Leaf }) $p "HKLM\$q" $n } } } }
  }
  foreach ($side in 'HKLM', 'HKCU') { $hive = Open-Hive $side
    foreach ($w in 'Software', 'Software\WOW6432Node') {
      $top = $hive.OpenSubKey($w); if (-not $top) { continue }
      if ($name) { foreach ($n in $top.GetSubKeyNames()) { $p = Get-Plain $n
        if ($p -in $NOTMINE) { continue }; if ($p -eq $name) { New-Entry 'software' $n '' "$side\$w\$n" $null }
        elseif ($by -and $p -eq $by) { $m = $top.OpenSubKey($n); if ($m) { foreach ($c in $m.GetSubKeyNames()) { if ((Get-Plain $c) -eq $name) { New-Entry 'software' "$n\$c" '' "$side\$w\$n\$c" $null } } } } } }
      if (-not $homes.Count) { continue }
      $b = "$w\Microsoft\Windows\CurrentVersion"; $a = if ($w -eq 'Software') { $hive.OpenSubKey("$b\App Paths") }   # the same entries appear again below WOW6432Node
      if ($a) { foreach ($n in $a.GetSubKeyNames()) { $k = $a.OpenSubKey($n); if ($k) { $p = & $in $k.GetValue(''); if ($p) { New-Entry 'apppath' $n $p "$side\$b\App Paths\$n" $null } } } }
      foreach ($r in 'Run', 'RunOnce') { $k = $hive.OpenSubKey("$b\$r"); if ($k) { foreach ($n in $k.GetValueNames()) { $p = & $in $k.GetValue($n); if ($n -and $p) { New-Entry 'run' $n $p "$side\$b\$r" $n } } } }
    }
    if (-not $homes.Count) { continue }
    $c = $hive.OpenSubKey('Software\Classes'); if (-not $c) { continue }; $mine = @{}
    foreach ($w in 'CLSID', 'WOW6432Node\CLSID') { $l = $c.OpenSubKey($w); if ($l) { foreach ($n in $l.GetSubKeyNames()) { if ($n[0] -ne '{') { continue }
      foreach ($x in 'InprocServer32', 'LocalServer32') { try { $k = $l.OpenSubKey("$n\$x") } catch { continue }; if (-not $k) { continue }; $p = & $in $k.GetValue(''); $k.Close(); if ($p) { $mine[$n] = $p; New-Entry 'class' (Split-Path $p -Leaf) $p "$side\Software\Classes\$w\$n" $null; break } } } } }
    # A kind of file or link of its own. Shared kinds such as http or txtfile stay, even when the program took them over.
    foreach ($n in $c.GetSubKeyNames()) { if ($n[0] -in '.', '*', '{' -or $n -in 'CLSID', 'WOW6432Node', 'Interface', 'TypeLib', 'Applications', 'Installer', 'Local Settings', 'http', 'https', 'mailto', 'ftp', 'file', 'Folder', 'Directory', 'Drive') { continue }
      try { $k = $c.OpenSubKey("$n\shell\open\command") } catch { continue }; if (-not $k) { continue }; $p = & $in $k.GetValue(''); $k.Close(); if (-not $p) { continue }
      $own = Get-Plain $n; $stem = Get-Plain ([IO.Path]::GetFileNameWithoutExtension($p)); if (($name -and $own.Contains($name)) -or ($stem.Length -ge 3 -and $own.Contains($stem))) { New-Entry 'class' $n $p "$side\Software\Classes\$n" $null } }
    $a = $c.OpenSubKey('Applications'); if ($a) { foreach ($n in $a.GetSubKeyNames()) { $k = $a.OpenSubKey("$n\shell\open\command"); if ($k) { $p = & $in $k.GetValue(''); if ($p) { New-Entry 'class' $n $p "$side\Software\Classes\Applications\$n" $null } } } }
    foreach ($o in '*', 'Directory', 'Directory\Background', 'Folder', 'Drive') {
      $m = $c.OpenSubKey("$o\shell"); if ($m) { foreach ($n in $m.GetSubKeyNames()) { $k = $m.OpenSubKey("$n\command"); if ($k) { $p = & $in $k.GetValue(''); if ($p) { New-Entry 'menu' $n $p "$side\Software\Classes\$o\shell\$n" $null } } } }
      $m = $c.OpenSubKey("$o\shellex\ContextMenuHandlers"); if ($m) { foreach ($n in $m.GetSubKeyNames()) { $k = $m.OpenSubKey($n); $v = if ($k) { [string]$k.GetValue('') }; $id = if ($v -and $mine[$v]) { $v } elseif ($mine[$n]) { $n }; if ($id) { New-Entry 'menu' $n $mine[$id] "$side\Software\Classes\$o\shellex\ContextMenuHandlers\$n" $null } } } }
  }
  if ($homes.Count) { $me = Open-Hive 'HKCU'
    foreach ($q in 'Software\Classes\Local Settings\Software\Microsoft\Windows\Shell\MuiCache', 'Software\Microsoft\Windows NT\CurrentVersion\AppCompatFlags\Compatibility Assistant\Store') { $k = $me.OpenSubKey($q); if ($k) { foreach ($n in $k.GetValueNames()) { $p = & $in $n; if ($p) { New-Entry 'names' (Split-Path ($n -replace '\.(FriendlyAppName|ApplicationCompany)$', '') -Leaf) $p "HKCU\$q" $n } } } } }
}

function Copy-Key($from, $to) {
  foreach ($n in $from.GetValueNames()) { $to.SetValue($n, $from.GetValue($n, $null, 'DoNotExpandEnvironmentNames'), $from.GetValueKind($n)) }
  foreach ($n in $from.GetSubKeyNames()) { $a = $from.OpenSubKey($n); $b = $to.CreateSubKey($n); Copy-Key $a $b; $a.Close(); $b.Close() }
}
# Takes entries out, each one only after its copy was written. The copies of entries for everyone lie where only an administrator can write.
function Remove-Entries($marks, [string]$stamp, [string]$side, $j) {
  $hive = Open-Hive $side; $done = @(); $i = 0
  foreach ($e in $(if ($j) { @(Find-Traces $j) } else { @(Find-Dead) + @(Find-Forced) })) {
    if (-not $e -or $e.id -notin $marks -or $e.id -in $done -or $(if ($e.group -eq 'task') { 'HKLM' } else { $e.key.Substring(0, 4) }) -ne $side -or ($e.key -notmatch $PLACES -and -not ($j -and $e.key -match $TRACES))) { continue }
    try {
      if ($e.group -eq 'task') {
        $ts = New-Object -ComObject Schedule.Service; $ts.Connect(); $q = $e.key.Substring(4); $dir = $q.Substring(0, [Math]::Max(1, $q.LastIndexOf('\'))); $f = $ts.GetFolder($dir); $x = $f.GetTask($e.name)
        $keep = $hive.CreateSubKey("$UNDO\$stamp\$i"); $i++; $keep.SetValue('Key', $e.key); $keep.SetValue('Task', [string]$x.Xml); $keep.Close(); try { $x.Stop(0) } catch { }; $f.DeleteTask($e.name, 0)
        if ($dir -ne '\') { try { $ts.GetFolder('\').DeleteFolder($dir.Substring(1), 0) } catch { } }; $done += $e.id; continue   # works only when the folder is empty
      }
      $q = $e.key.Substring(5); $keep = $hive.CreateSubKey("$UNDO\$stamp\$i"); $i++; $keep.SetValue('Key', $e.key)
      if ($null -ne $e.value) {
        $k = $hive.OpenSubKey($q, $true); $keep.SetValue('Value', $e.value); $keep.SetValue('Data', $k.GetValue($e.value, $null, 'DoNotExpandEnvironmentNames'), $k.GetValueKind($e.value)); $keep.Close()
        if ($e.group -eq 'firewall') { $k.Close(); Import-Module "$PSHOME\Modules\NetSecurity"; Remove-NetFirewallRule -Name $e.value -ErrorAction Stop } else { $k.DeleteValue($e.value); $k.Close() }
      } else { $k = $hive.OpenSubKey($q); $t = $keep.CreateSubKey('Tree'); Copy-Key $k $t; $t.Close(); $keep.Close(); $k.Close()
        if ($e.group -eq 'service') {   # Windows itself stops it and takes it off its list
          $n = Split-Path $q -Leaf; $s = Get-CimInstance Win32_Service | Where-Object Name -eq $n; if (-not $s) { throw 'gone' }
          if ($s.State -ne 'Stopped') { [void](Invoke-CimMethod -InputObject $s -MethodName StopService); for ($w = 0; $w -lt 20 -and (Get-CimInstance Win32_Service | Where-Object Name -eq $n).State -notin 'Stopped', $null; $w++) { Start-Sleep -Milliseconds 500 } }
          if ((Invoke-CimMethod -InputObject $s -MethodName Delete).ReturnValue -notin 0, 16) { throw 'refused' }
        } else { $hive.DeleteSubKeyTree($q) } }
      $done += $e.id
    } catch { }
  }
  $done
}
function Restore-Entries([string]$stamp, [string]$side) {
  $hive = Open-Hive $side; $all = $hive.OpenSubKey("$UNDO\$stamp"); if (-not $all) { return -1 }; $left = 0
  foreach ($n in $all.GetSubKeyNames()) {
    try {
      $keep = $all.OpenSubKey($n); $key = [string]$keep.GetValue('Key'); $names = $keep.GetValueNames(); if ($key -notmatch $PLACES -and $key -notmatch $TRACES) { $left++; continue }
      if ('Task' -in $names) {
        if ($side -ne 'HKLM') { $left++; continue }; $ts = New-Object -ComObject Schedule.Service; $ts.Connect(); $q = $key.Substring(4); $dir = $q.Substring(0, [Math]::Max(1, $q.LastIndexOf('\'))); try { $f = $ts.GetFolder($dir) } catch { $f = $ts.GetFolder('\').CreateFolder($dir.Substring(1)) }
        $n = $q.Substring($q.LastIndexOf('\') + 1); try { [void]$f.GetTask($n) } catch { $d = $ts.NewTask(0); $d.XmlText = [string]$keep.GetValue('Task'); [void]$f.RegisterTaskDefinition($n, $d, 6, $null, $null, $d.Principal.LogonType) }; continue
      }
      if (-not $key.StartsWith("$side\")) { $left++; continue }; $q = $key.Substring(5)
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
# Whether Windows keeps restore points for its own drive: 'on', 'off', or 'none' when this Windows has none at all.
# Without administrator rights Windows refuses to say. Then the answer is 'unknown', never 'off'.
function Get-Guard {
  if (-not (Test-Path "$env:SystemRoot\System32\rstrui.exe")) { return 'none' }
  try { $k = (Open-Hive 'HKLM').OpenSubKey('SOFTWARE\Microsoft\Windows NT\CurrentVersion\SPP\Clients'); $v = if ($k) { @($k.GetValue('{09F7EDC5-294E-4180-AF6A-FB0E6A0E9513}')) } else { @() }
    if (@($v | Where-Object { [string]$_ -like "*:$($env:SystemDrive[0])%3A*" -or [string]$_ -like "*($($env:SystemDrive[0])%3A)*" -or [string]$_ -like "*($env:SystemDrive)*" }).Count) { 'on' } else { 'off' } } catch { 'unknown' }
}
