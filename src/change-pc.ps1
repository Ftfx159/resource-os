# The only script that changes something on the PC. Each run does one thing the user asked for. Prints JSON.
param(
  [ValidateSet('startup','emptybin','uninstall','removebuiltin','restorebuiltin','privacy','trim','standby','combine','hold')][string]$What,
  [string]$Name64, [ValidateSet('on','off')][string]$To, [string]$Key64, [ValidatePattern('^[A-Za-z0-9.]+_[a-z0-9]{13}$')][string]$Family,
  [ValidatePattern('^[a-z]+=(\d{1,9}|x)(,(\d{1,9}|x))*(;[a-z]+=(\d{1,9}|x)(,(\d{1,9}|x))*)*$')][string]$Set,   # adid=0;start=0,x where x = not set
  [ValidatePattern('^\d{1,9}-\d{15,20}(,\d{1,9}-\d{15,20})*$')][string]$Ids,   # process number and the moment it started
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
      $admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
      if ($admin) { $r = if ($What -eq 'standby') { [Ros]::ClearStandby() } else { [Ros]::Combine() }; if ($Raised) { if ($r -ge 0) { exit 0 } else { exit 3 } }; if ($r -lt 0) { throw 'Windows did not allow this.' } }
      elseif ($Raised) { exit 3 }
      else {
        try { $p = Start-Process -FilePath "$PSHOME\powershell.exe" -ArgumentList "-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$PSCommandPath`" -What $What -Raised" -Verb RunAs -WindowStyle Hidden -PassThru -Wait } catch { throw 'Permission was not given, so nothing was changed.' }
        if ($p.ExitCode -ne 0) { throw 'Windows did not allow this.' }
      }
    }
    'hold' {
      # Only programs of this person, only if it is still the same program, and never a part of Windows
      $me = (Get-Process -Id $PID).SessionId; $done = @()
      foreach ($one in $Ids -split ',') { $id, $t = $one -split '-'; $p = Get-Process -Id $id -ErrorAction SilentlyContinue; if ($p -and $p.SessionId -eq $me -and "$($p.StartTime.Ticks)" -eq $t -and $p.Path -and $p.Path -notlike "$env:SystemRoot\*" -and $p.Id -ne $PID -and [Ros]::Hold($p.Id, $To -eq 'on')) { $done += $one } }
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
} catch { ConvertTo-Json @{ error = $_.Exception.Message } -Compress }
