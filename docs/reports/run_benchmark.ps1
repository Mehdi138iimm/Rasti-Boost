$ErrorActionPreference = "Continue"

$outDir = "D:\rustiboost\RASTI-BOOST-RELEASE\Testing"
New-Item -ItemType Directory -Path $outDir -Force | Out-Null

$gameExe = "D:\Game\SCRAPSCRAP\scrapscrap.exe"
$gameWork = "D:\Game\SCRAPSCRAP"
$appExe = "D:\RastiBoost\RastiBoost.exe"
$balancedGuid = "381b4222-f694-41f0-9685-ff5bb260df2e"
$highGuid = "8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c"
$logicalCpus = [Environment]::ProcessorCount

function Get-AppTree($rootPid) {
  $all = Get-CimInstance Win32_Process -ErrorAction SilentlyContinue
  $tree = New-Object System.Collections.Generic.List[int]
  $tree.Add([int]$rootPid)
  $changed = $true
  while ($changed) {
    $changed = $false
    foreach ($p in $all) {
      if ($tree -contains [int]$p.ParentProcessId -and -not ($tree -contains [int]$p.ProcessId)) {
        $tree.Add([int]$p.ProcessId); $changed = $true
      }
    }
  }
  return $tree.ToArray()
}

function Get-TreeStats($rootPid, [int]$windowMs = 1500) {
  $pids = Get-AppTree $rootPid
  $procs = @()
  foreach ($id in $pids) { $p = Get-Process -Id $id -ErrorAction SilentlyContinue; if ($p) { $procs += $p } }
  if ($procs.Count -eq 0) { return @{ WsMB = 0.0; CpuPct = 0.0; Procs = 0 } }
  $t1 = ($procs | ForEach-Object { try { $_.TotalProcessorTime.TotalMilliseconds } catch { 0 } } | Measure-Object -Sum).Sum
  Start-Sleep -Milliseconds $windowMs
  $t2 = 0.0; $ws = 0.0; $n = 0
  foreach ($p in $procs) {
    try {
      $p.Refresh()
      $t2 += $p.TotalProcessorTime.TotalMilliseconds
      $ws += $p.WorkingSet64
      $n++
    } catch {}
  }
  $cpuPct = (($t2 - $t1) / ($windowMs * $logicalCpus)) * 100.0
  return @{ WsMB = [math]::Round($ws / 1MB, 2); CpuPct = [math]::Round($cpuPct, 2); Procs = $n }
}

function Get-SchemeName {
  $s = (powercfg /getactivescheme) -replace '\s+', ' '
  $guid = ([regex]::Match($s, '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}')).Value.ToLower()
  if ($guid -eq $balancedGuid) { return "Balanced" }
  if ($guid -eq $highGuid) { return "High performance" }
  return "$s"
}

$rows = New-Object System.Collections.Generic.List[object]

function Sample-Phase([string]$phase, [int]$round, [int]$samples = 6, [int]$appPid = 0, [int]$gamePid = 0) {
  for ($i = 1; $i -le $samples; $i++) {
    $ts = (Get-Date).ToString("o")
    $os = Get-CimInstance Win32_OperatingSystem
    $freeMB = [math]::Round($os.FreePhysicalMemory / 1024, 1)
    $totalMB = [math]::Round($os.TotalVisibleMemorySize / 1024, 1)
    $usedMB = [math]::Round($totalMB - $freeMB, 1)
    $cpu = [math]::Round((Get-Counter '\Processor(_Total)\% Processor Time' -ErrorAction SilentlyContinue).CounterSamples[0].CookedValue, 2)
    $perf = [math]::Round((Get-Counter '\Processor Information(_Total)\% Processor Performance' -ErrorAction SilentlyContinue).CounterSamples[0].CookedValue, 2)
    $procCount = (Get-Process -ErrorAction SilentlyContinue).Count
    $gameWs = 0.0
    if ($gamePid -gt 0) {
      $gp = Get-Process -Id $gamePid -ErrorAction SilentlyContinue
      if ($gp) { $gameWs = [math]::Round($gp.WorkingSet64 / 1MB, 1) }
    }
    $appWs = 0.0
    if ($appPid -gt 0) {
      $pids = Get-AppTree $appPid
      foreach ($id in $pids) {
        $p = Get-Process -Id $id -ErrorAction SilentlyContinue
        if ($p) { $appWs += $p.WorkingSet64 }
      }
      $appWs = [math]::Round($appWs / 1MB, 1)
    }
    $row = [PSCustomObject]@{
      Timestamp = $ts
      Phase = $phase
      Round = $round
      PowerPlan = Get-SchemeName
      TotalCpuPct = $cpu
      CpuPerfPct = $perf
      TotalRamMB = $totalMB
      UsedRamMB = $usedMB
      FreeRamMB = $freeMB
      ProcessCount = $procCount
      GameWsMB = $gameWs
      AppTreeWsMB = $appWs
    }
    $rows.Add($row)
    Write-Host ("{0} r{1} [{2}] CPU={3}% Perf={4}% FreeRAM={5}MB GameWS={6}MB AppWS={7}MB Procs={8} Plan={9}" -f $phase,$round,$i,$cpu,$perf,$freeMB,$gameWs,$appWs,$procCount,$row.PowerPlan)
    Start-Sleep -Milliseconds 400
  }
}

# ---- Clean start ----
Get-Process -Name "rasti-boost","RastiBoost","scrapscrap" -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Seconds 2
powercfg /setactive $balancedGuid | Out-Null
Start-Sleep -Seconds 2

# 1) App closed idle
Sample-Phase "APP_CLOSED_IDLE" 0 4

# 2) App open idle
$rb = Start-Process -FilePath $appExe -PassThru
Start-Sleep -Seconds 6
$rb.Refresh()
$idleStats = Get-TreeStats $rb.Id 2000
Write-Host ("APP_OPEN_IDLE tree: WS={0}MB CPU={1}% Procs={2} Title='{3}'" -f $idleStats.WsMB,$idleStats.CpuPct,$idleStats.Procs,$rb.MainWindowTitle)
Sample-Phase "APP_OPEN_IDLE" 0 4 $rb.Id 0
$appIdleWs = $idleStats.WsMB
$appIdleCpu = $idleStats.CpuPct
Stop-Process -Id $rb.Id -Force -ErrorAction SilentlyContinue
Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe'" | Where-Object { $_.CommandLine -match "com\.rastiboost|rasti-boost|RastiBoost" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
Start-Sleep -Seconds 3
powercfg /setactive $balancedGuid | Out-Null

# 3) Game WITHOUT RASTI BOOST (3 rounds)
for ($r = 1; $r -le 3; $r++) {
  powercfg /setactive $balancedGuid | Out-Null
  $g = Start-Process -FilePath $gameExe -WorkingDirectory $gameWork -PassThru
  Start-Sleep -Seconds 7
  $g.Refresh()
  if ($g.HasExited) { Write-Host "Game exited early in BEFORE round $r"; continue }
  Sample-Phase "GAME_BEFORE" $r 6 0 $g.Id
  Stop-Process -Id $g.Id -Force -ErrorAction SilentlyContinue
  Start-Sleep -Seconds 4
}

# 4) Game WITH RASTI BOOST (3 rounds)
$rb = Start-Process -FilePath $appExe -PassThru
Start-Sleep -Seconds 6
$rb.Refresh()
$gameAppStats = @()
for ($r = 1; $r -le 3; $r++) {
  $g = Start-Process -FilePath $gameExe -WorkingDirectory $gameWork -PassThru
  Start-Sleep -Seconds 9
  $g.Refresh()
  if ($g.HasExited) { Write-Host "Game exited early in AFTER round $r"; continue }
  $planDuring = Get-SchemeName
  Write-Host "AFTER round $r game started; PowerPlan during game: $planDuring"
  $st = Get-TreeStats $rb.Id 1500
  $gameAppStats += $st
  Write-Host ("  App tree during game: WS={0}MB CPU={1}% Procs={2}" -f $st.WsMB,$st.CpuPct,$st.Procs)
  Sample-Phase "GAME_AFTER" $r 6 $rb.Id $g.Id
  Stop-Process -Id $g.Id -Force -ErrorAction SilentlyContinue
  Start-Sleep -Seconds 5
  Write-Host "AFTER round $r game closed; PowerPlan restored: $(Get-SchemeName)"
}

Stop-Process -Id $rb.Id -Force -ErrorAction SilentlyContinue
Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe'" | Where-Object { $_.CommandLine -match "com\.rastiboost|rasti-boost|RastiBoost" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
powercfg /setactive $balancedGuid | Out-Null

# Save raw CSV
$csvPath = Join-Path $outDir "Performance-Benchmark.csv"
$rows | Export-Csv -Path $csvPath -NoTypeInformation -Encoding UTF8

function Avg($list, $prop) {
  $vals = @($list | ForEach-Object { [double]$_.$prop })
  if ($vals.Count -eq 0) { return 0 }
  return [math]::Round(($vals | Measure-Object -Average).Average, 2)
}

$before = @($rows | Where-Object { $_.Phase -eq "GAME_BEFORE" })
$after = @($rows | Where-Object { $_.Phase -eq "GAME_AFTER" })
$closed = @($rows | Where-Object { $_.Phase -eq "APP_CLOSED_IDLE" })
$open = @($rows | Where-Object { $_.Phase -eq "APP_OPEN_IDLE" })

$summary = [ordered]@{
  Application = "RASTI BOOST"
  Version = "0.1.0"
  TestedAt = (Get-Date).ToString("o")
  Machine = @{
    CPU = "Intel(R) Core(TM) i5-6500 CPU @ 3.20GHz"
    Cores = 4
    LogicalProcessors = $logicalCpus
    RAM_GB = 15.96
    GPU_WMI = "Radeon RX 580 Series"
    OS = "Windows 11 Pro x64 (10.0.26300)"
  }
  Game = @{ Name = "SCRAPSCRAP"; Executable = $gameExe }
  Rounds = 3
  SamplesPerRound = 6
  FPS_Available = $false
  FPS_Note = "No frame-capture source (PresentMon/ETW/RTSS automation) is connected; FPS and 1% low FPS were not measured."
  AppClosedIdle = @{
    AvgTotalCpuPct = Avg $closed "TotalCpuPct"
    AvgFreeRamMB = Avg $closed "FreeRamMB"
    AvgCpuPerfPct = Avg $closed "CpuPerfPct"
    AvgProcessCount = Avg $closed "ProcessCount"
  }
  AppOpenIdle = @{
    AppTreeWsMB = $appIdleWs
    AppTreeCpuPct = $appIdleCpu
    AvgTotalCpuPct = Avg $open "TotalCpuPct"
    AvgFreeRamMB = Avg $open "FreeRamMB"
    AvgCpuPerfPct = Avg $open "CpuPerfPct"
    AvgProcessCount = Avg $open "ProcessCount"
  }
  GameBefore = @{
    AvgTotalCpuPct = Avg $before "TotalCpuPct"
    AvgCpuPerfPct = Avg $before "CpuPerfPct"
    AvgFreeRamMB = Avg $before "FreeRamMB"
    AvgUsedRamMB = Avg $before "UsedRamMB"
    AvgProcessCount = Avg $before "ProcessCount"
    AvgGameWsMB = Avg $before "GameWsMB"
  }
  GameAfter = @{
    AvgTotalCpuPct = Avg $after "TotalCpuPct"
    AvgCpuPerfPct = Avg $after "CpuPerfPct"
    AvgFreeRamMB = Avg $after "FreeRamMB"
    AvgUsedRamMB = Avg $after "UsedRamMB"
    AvgProcessCount = Avg $after "ProcessCount"
    AvgGameWsMB = Avg $after "GameWsMB"
    AvgAppTreeWsMB = Avg $after "AppTreeWsMB"
    AppTreeDuringGameWsMB = if ($gameAppStats.Count -gt 0) { [math]::Round((($gameAppStats | ForEach-Object { [double]$_['WsMB'] }) | Measure-Object -Average).Average, 2) } else { 0 }
    AppTreeDuringGameCpuPct = if ($gameAppStats.Count -gt 0) { [math]::Round((($gameAppStats | ForEach-Object { [double]$_['CpuPct'] }) | Measure-Object -Average).Average, 2) } else { 0 }
  }
  Delta = [ordered]@{
    CpuPerfPctChange = [math]::Round(((Avg $after "CpuPerfPct") - (Avg $before "CpuPerfPct")), 2)
    TotalCpuPctChange = [math]::Round(((Avg $after "TotalCpuPct") - (Avg $before "TotalCpuPct")), 2)
    FreeRamMBChange = [math]::Round(((Avg $after "FreeRamMB") - (Avg $before "FreeRamMB")), 2)
    GameWsMBChangePct = if ((Avg $before "GameWsMB") -gt 0) { [math]::Round((((Avg $after "GameWsMB") - (Avg $before "GameWsMB")) / (Avg $before "GameWsMB")) * 100, 2) } else { 0 }
    ProcessCountChange = [math]::Round(((Avg $after "ProcessCount") - (Avg $before "ProcessCount")), 2)
  }
}
$jsonPath = Join-Path $outDir "Performance-Benchmark.json"
$summary | ConvertTo-Json -Depth 8 | Set-Content -Path $jsonPath -Encoding UTF8
Write-Host "Saved $csvPath and $jsonPath"
Get-Content $jsonPath
