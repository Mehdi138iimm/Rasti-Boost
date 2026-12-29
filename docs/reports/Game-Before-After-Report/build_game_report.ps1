param(
  [string]$Csv = "D:\rustiboost\RASTI-BOOST-RELEASE\Testing\Performance-Benchmark.csv",
  [string]$OutDir = "D:\rustiboost\RASTI-BOOST-RELEASE\Testing\Game-Before-After-Report",
  [string]$IdleJson = "D:\rustiboost\RASTI-BOOST-RELEASE\Testing\App-Idle-Overhead.json"
)

$ErrorActionPreference = "Stop"
New-Item -ItemType Directory -Path $OutDir -Force | Out-Null
New-Item -ItemType Directory -Path (Join-Path $OutDir "Charts") -Force | Out-Null

$rows = Import-Csv -Path $Csv
$before = @($rows | Where-Object { $_.Phase -eq "GAME_BEFORE" })
$after  = @($rows | Where-Object { $_.Phase -eq "GAME_AFTER" })
$idle   = Get-Content -Path $IdleJson -Raw -Encoding UTF8 | ConvertFrom-Json

function Avg($rows, [string]$col) {
  $vals = @($rows | ForEach-Object { [double]$_.$col })
  return [math]::Round((($vals | Measure-Object -Average).Average), 2)
}
function Fmt([double]$v, [string]$fmt = "0.00") { return $v.ToString($fmt, [System.Globalization.CultureInfo]::InvariantCulture) }
function Signed([double]$v, [string]$fmt = "0.00") {
  $s = [math]::Abs($v).ToString($fmt, [System.Globalization.CultureInfo]::InvariantCulture)
  if ($v -lt 0) { return "−$s" } else { return "+$s" }
}
function RAvg([string]$phase, [string]$round, [string]$col) {
  $r = @($rows | Where-Object { $_.Phase -eq $phase -and $_.Round -eq $round })
  return Avg $r $col
}

# ---------- aggregates ----------
$b = @{
  Perf = Avg $before "CpuPerfPct"; Cpu = Avg $before "TotalCpuPct"; Free = Avg $before "FreeRamMB";
  Used = Avg $before "UsedRamMB"; Ws = Avg $before "GameWsMB"; Proc = Avg $before "ProcessCount"
}
$a = @{
  Perf = Avg $after "CpuPerfPct"; Cpu = Avg $after "TotalCpuPct"; Free = Avg $after "FreeRamMB";
  Used = Avg $after "UsedRamMB"; Ws = Avg $after "GameWsMB"; Proc = Avg $after "ProcessCount"
}
$deltaPerf = [math]::Round($a.Perf - $b.Perf, 2)
$deltaPerfRel = [math]::Round((($a.Perf - $b.Perf) / $b.Perf) * 100, 2)
$deltaCpu = [math]::Round($a.Cpu - $b.Cpu, 2)
$deltaFree = [math]::Round($a.Free - $b.Free, 2)
$deltaWsPct = [math]::Round((($a.Ws - $b.Ws) / $b.Ws) * 100, 2)
$deltaProc = [math]::Round($a.Proc - $b.Proc, 2)

$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

# ---------- SVG line panel ----------
function New-LinePanel([string]$title, [string]$unit, $beforeVals, $afterVals, [int]$decimals = 1, [string]$colorBefore = "#2563eb", [string]$colorAfter = "#ea580c") {
  $all = @($beforeVals + $afterVals) | ForEach-Object { [double]$_ }
  $min = ($all | Measure-Object -Minimum).Minimum
  $max = ($all | Measure-Object -Maximum).Maximum
  $span = [math]::Max(($max - $min), 0.0001)
  $pad = $span * 0.10
  $lo = $min - $pad; $hi = $max + $pad
  $W = 980; $H = 230; $L = 68; $R = 16; $T = 16; $B = 34
  $plotW = $W - $L - $R; $plotH = $H - $T - $B
  $n = $beforeVals.Count + $afterVals.Count
  $vals = @($beforeVals + $afterVals)
  $X = { param($i) [math]::Round($L + ($i * ($plotW / ($n - 1))), 1) }
  $Y = { param($v) [math]::Round($T + ($hi - [double]$v) / ($hi - $lo) * $plotH, 1) }
  $sb = New-Object System.Text.StringBuilder
  [void]$sb.AppendLine('<div class="panel">')
  [void]$sb.AppendLine("<div class=`"panel-head`"><span class=`"panel-title`">$title</span><span class=`"panel-unit`">$unit</span></div>")
  [void]$sb.AppendLine('<svg dir="ltr" viewBox="0 0 980 230" width="100%" role="img">')
  # grid + y labels
  for ($g = 0; $g -le 4; $g++) {
    $gv = $hi - ($hi - $lo) * $g / 4
    $gy = & $Y $gv
    [void]$sb.AppendLine("<line x1=`"$L`" y1=`"$gy`" x2=`"$($W - $R)`" y2=`"$gy`" stroke=`"#e2e8f0`" stroke-width=`"1`"/>")
    [void]$sb.AppendLine("<text x=`"$($L - 8)`" y=`"$([math]::Round($gy + 4, 1))`" text-anchor=`"end`" font-size=`"11`" fill=`"#64748b`">$([math]::Round($gv, $decimals).ToString([System.Globalization.CultureInfo]::InvariantCulture))</text>")
  }
  # round separators (every 6 samples)
  for ($i = 0; $i -lt $n; $i += 6) {
    $rx = & $X $i
    [void]$sb.AppendLine("<line x1=`"$rx`" y1=`"$T`" x2=`"$rx`" y2=`"$($H - $B)`" stroke=`"#cbd5e1`" stroke-width=`"1`" stroke-dasharray=`"3 4`"/>")
  }
  # phase separator at index 18
  $sx = & $X $beforeVals.Count
  [void]$sb.AppendLine("<line x1=`"$sx`" y1=`"$T`" x2=`"$sx`" y2=`"$($H - $B)`" stroke=`"#0f172a`" stroke-width=`"1.5`" stroke-dasharray=`"6 4`"/>")
  # before polyline
  $pb = @(); for ($i = 0; $i -lt $beforeVals.Count; $i++) { $pb += "$(& $X $i),$(& $Y $beforeVals[$i])" }
  [void]$sb.AppendLine("<polyline fill=`"none`" stroke=`"$colorBefore`" stroke-width=`"2.4`" stroke-linejoin=`"round`" stroke-linecap=`"round`" points=`"$($pb -join ' ')`"/>")
  # after polyline
  $pa = @(); for ($i = 0; $i -lt $afterVals.Count; $i++) { $pa += "$(& $X ($i + $beforeVals.Count)),$(& $Y $afterVals[$i])" }
  [void]$sb.AppendLine("<polyline fill=`"none`" stroke=`"$colorAfter`" stroke-width=`"2.4`" stroke-linejoin=`"round`" stroke-linecap=`"round`" points=`"$($pa -join ' ')`"/>")
  # points
  for ($i = 0; $i -lt $beforeVals.Count; $i++) {
    [void]$sb.AppendLine("<circle cx=`"$(& $X $i)`" cy=`"$(& $Y $beforeVals[$i])`" r=`"2.4`" fill=`"$colorBefore`"/>")
  }
  for ($i = 0; $i -lt $afterVals.Count; $i++) {
    [void]$sb.AppendLine("<circle cx=`"$(& $X ($i + $beforeVals.Count))`" cy=`"$(& $Y $afterVals[$i])`" r=`"2.4`" fill=`"$colorAfter`"/>")
  }
  # x labels (round numbers)
  for ($r = 0; $r -lt 6; $r++) {
    $mid = & $X ($r * 6 + 2.5)
    $lab = if ($r -lt 3) { "قبل — نوبت $($r + 1)" } else { "بعد — نوبت $($r - 2)" }
    [void]$sb.AppendLine("<text x=`"$mid`" y=`"$($H - 12)`" text-anchor=`"middle`" font-size=`"11`" fill=`"#475569`">$lab</text>")
  }
  [void]$sb.AppendLine('</svg>')
  [void]$sb.AppendLine('</div>')
  return $sb.ToString()
}

$wsBefore = @($before | ForEach-Object { [double]$_.GameWsMB })
$wsAfter  = @($after  | ForEach-Object { [double]$_.GameWsMB })
$frBefore = @($before | ForEach-Object { [double]$_.FreeRamMB })
$frAfter  = @($after  | ForEach-Object { [double]$_.FreeRamMB })
$pfBefore = @($before | ForEach-Object { [double]$_.CpuPerfPct })
$pfAfter  = @($after  | ForEach-Object { [double]$_.CpuPerfPct })

# ---------- CSS ----------
$css = @"
@page { size: A4; margin: 12mm 10mm 12mm 10mm; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: #ffffff; }
body { font-family: Tahoma, "Segoe UI", sans-serif; color: #1e293b; font-size: 10.5pt; line-height: 1.9; }
.page { max-width: 1040px; margin: 0 auto; padding: 22px 26px 30px 26px; }
.num { direction: ltr; unicode-bidi: isolate; font-variant-numeric: tabular-nums; white-space: nowrap; }
.hero { background: linear-gradient(135deg, #0f2a4a 0%, #1e3a5f 60%, #2b5a8c 100%); color: #ffffff; border-radius: 14px; padding: 22px 26px 20px 26px; margin-bottom: 14px; }
.hero .badge { display: inline-block; background: rgba(255,255,255,.16); border: 1px solid rgba(255,255,255,.28); border-radius: 999px; padding: 2px 12px; font-size: 9pt; margin-bottom: 8px; }
.hero h1 { margin: 0 0 6px 0; font-size: 21pt; line-height: 1.55; font-weight: bold; }
.hero .sub { margin: 0; font-size: 10pt; color: #dbeafe; }
.meta-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 16px; }
.meta { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 8px 10px; }
.meta .k { font-size: 8.5pt; color: #64748b; }
.meta .v { font-size: 9.5pt; font-weight: bold; color: #0f172a; line-height: 1.6; }
h2.sec { font-size: 14pt; color: #1e3a5f; margin: 20px 0 9px 0; padding-bottom: 4px; border-bottom: 2px solid #cbd5e1; page-break-after: avoid; }
h2.sec .n { display: inline-block; background: #1e3a5f; color: #fff; font-size: 9pt; width: 22px; height: 22px; line-height: 22px; text-align: center; border-radius: 6px; margin-left: 6px; }
.cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: 9px; }
.kpi { border: 1px solid #e2e8f0; border-radius: 12px; padding: 10px 12px 9px 12px; background: #ffffff; box-shadow: 0 1px 2px rgba(15,23,42,.05); page-break-inside: avoid; }
.kpi .t { font-size: 9.2pt; font-weight: bold; color: #334155; margin-bottom: 5px; min-height: 30px; }
.kpi .vals { display: flex; align-items: center; justify-content: space-between; gap: 4px; background: #f8fafc; border-radius: 8px; padding: 5px 8px; }
.kpi .kv { display: flex; flex-direction: column; align-items: center; flex: 1; }
.kpi .kv .l { font-size: 8pt; color: #64748b; }
.kpi .kv b { font-size: 12.5pt; color: #0f172a; }
.kpi .arrow { color: #94a3b8; font-size: 12pt; font-weight: bold; }
.kpi .delta { display: inline-block; margin-top: 6px; font-size: 9pt; font-weight: bold; border-radius: 999px; padding: 1px 10px; }
.delta.neutral { background: #e0f2fe; color: #075985; }
.delta.bad { background: #fee2e2; color: #991b1b; }
.delta.gray { background: #e2e8f0; color: #334155; }
.kpi .note { font-size: 8.3pt; color: #64748b; margin-top: 5px; line-height: 1.7; }
.cmp { border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px 14px 8px 14px; background: #ffffff; }
.cmp-row { margin-bottom: 9px; page-break-inside: avoid; }
.cmp-label { font-size: 9.3pt; font-weight: bold; color: #334155; margin-bottom: 3px; }
.cmp-label .unit { font-weight: normal; color: #64748b; font-size: 8.3pt; }
.bar-line { display: flex; align-items: center; gap: 7px; margin-bottom: 2px; }
.bar-tag { width: 28px; font-size: 8.4pt; color: #64748b; text-align: left; flex: none; }
.bar-track { flex: 1; height: 13px; background: #eef2f7; border-radius: 4px; overflow: hidden; }
.bar { height: 100%; border-radius: 4px; }
.bar.b { background: #3b82f6; }
.bar.a { background: #f97316; }
.bar-val { width: 78px; font-size: 8.8pt; font-weight: bold; color: #0f172a; flex: none; }
.legend { font-size: 8.6pt; color: #64748b; margin-top: 2px; }
.legend i { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-left: 4px; vertical-align: -1px; }
.panel { border: 1px solid #e2e8f0; border-radius: 12px; padding: 8px 10px 4px 10px; margin-bottom: 9px; background: #ffffff; page-break-inside: avoid; }
.panel-head { display: flex; justify-content: space-between; align-items: baseline; padding: 0 4px 2px 4px; }
.panel-title { font-size: 9.8pt; font-weight: bold; color: #1e3a5f; }
.panel-unit { font-size: 8.4pt; color: #64748b; }
table.rounds { width: 100%; border-collapse: collapse; font-size: 8.8pt; line-height: 1.7; page-break-inside: avoid; }
table.rounds th { background: #1e3a5f; color: #fff; padding: 4px 5px; border: 1px solid #94a3b8; }
table.rounds td { padding: 3px 5px; border: 1px solid #cbd5e1; text-align: center; }
table.rounds tr.grp td { font-weight: bold; text-align: right; padding: 3px 8px; }
table.rounds tr.grp.b td { background: #dbeafe; color: #1e40af; }
table.rounds tr.grp.a td { background: #ffedd5; color: #9a3412; }
table.rounds tbody tr:nth-child(odd) td { background: #ffffff; }
.plan-grid { display: grid; grid-template-columns: 1fr 1.25fr; gap: 9px; }
.plan-card { border: 1px solid #e2e8f0; border-radius: 12px; padding: 10px 12px; background: #f8fafc; page-break-inside: avoid; }
.plan-card .tag { font-size: 9pt; font-weight: bold; color: #334155; margin-bottom: 5px; }
.pill { display: inline-block; border-radius: 999px; padding: 1px 12px; font-size: 9pt; font-weight: bold; margin: 2px 0; }
.pill.bal { background: #e2e8f0; color: #334155; }
.pill.hp { background: #dcfce7; color: #166534; }
.pill.ok { background: #bbf7d0; color: #14532d; }
.plan-note { font-size: 8.5pt; color: #64748b; line-height: 1.75; }
.flow { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; font-size: 8.7pt; }
.flow .fa-arrow { color: #64748b; }
.oh-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 9px; }
.oh { border: 1px solid #e2e8f0; border-radius: 12px; padding: 9px 11px; background: #ffffff; page-break-inside: avoid; }
.oh .t { font-size: 9pt; font-weight: bold; color: #334155; margin-bottom: 4px; }
.oh .big { font-size: 14pt; font-weight: bold; color: #0f172a; }
.oh .row { display: flex; justify-content: space-between; font-size: 8.6pt; color: #475569; border-top: 1px dashed #e2e8f0; padding-top: 3px; margin-top: 3px; }
.oh .row b { color: #0f172a; }
.shot { border: 1px solid #e2e8f0; border-radius: 12px; padding: 8px; background: #f8fafc; page-break-inside: avoid; }
.shot img { width: 100%; border-radius: 8px; border: 1px solid #cbd5e1; display: block; }
.cap { font-size: 8.6pt; color: #64748b; margin: 6px 4px 2px 4px; line-height: 1.75; }
.verdict { display: grid; grid-template-columns: 1fr 1fr; gap: 9px; }
.vbox { border-radius: 12px; padding: 9px 12px; page-break-inside: avoid; border: 1px solid #e2e8f0; }
.vbox h3 { margin: 0 0 4px 0; font-size: 9.6pt; }
.vbox ul { margin: 0; padding-right: 16px; font-size: 8.8pt; line-height: 1.85; }
.vbox.ok { background: #f0fdf4; border-color: #bbf7d0; } .vbox.ok h3 { color: #166534; }
.vbox.no { background: #fef2f2; border-color: #fecaca; } .vbox.no h3 { color: #991b1b; }
.vbox.nt { background: #f8fafc; border-color: #e2e8f0; } .vbox.nt h3 { color: #334155; }
.vbox.mix { background: #eff6ff; border-color: #bfdbfe; } .vbox.mix h3 { color: #1e40af; }
.foot { margin-top: 16px; border-top: 1px solid #cbd5e1; padding-top: 7px; font-size: 8.2pt; color: #64748b; line-height: 1.8; }
.callout { background: #fff7ed; border-right: 4px solid #f97316; border-radius: 8px; padding: 7px 11px; font-size: 9.2pt; color: #7c2d12; margin-top: 8px; }
"@

# ---------- sections ----------
$h = New-Object System.Text.StringBuilder

# Hero
[void]$h.AppendLine(@"
<header class="hero">
  <div class="badge">گزارش آزمون واقعی • RASTI BOOST 0.1.0 • ۲۵ دسامبر ۲۰۲۶</div>
  <h1>SCRAPSCRAP: قبل و بعد از RASTI BOOST</h1>
  <p class="sub">گزارش تصویری بنچمارک سه‌نوبته روی بازی $((Get-Content 'D:\rustiboost\RASTI-BOOST-RELEASE\Testing\Performance-Benchmark.json' -Raw -Encoding UTF8 | ConvertFrom-Json).Game.Name) — همهٔ اعداد از فایل خام <span class="num">Performance-Benchmark.csv</span> (۴۴ ردیف) استخراج شده‌اند.</p>
</header>
"@)

[void]$h.AppendLine(@"
<div class="meta-grid">
  <div class="meta"><div class="k">سیستم آزمون</div><div class="v">Core i5-6500 (4C/4T) • 15.96 GiB RAM • Radeon RX 580</div></div>
  <div class="meta"><div class="k">سیستم‌عامل</div><div class="v">Windows 11 Pro x64 (10.0.26300)</div></div>
  <div class="meta"><div class="k">بازی هدف</div><div class="v"><span class="num">D:\Game\SCRAPSCRAP\scrapscrap.exe</span></div></div>
  <div class="meta"><div class="k">پیکربندی آزمون</div><div class="v">پیش‌فرض: Balanced • auto_optimize=false • require_approval=true</div></div>
</div>
"@)

# KPI cards
$kpis = @(
  @{ t = "کارایی پردازنده (<span class=`"num`">% Processor Performance</span>)"; b = "$(Fmt $b.Perf)%"; a = "$(Fmt $a.Perf)%"; d = "<span class=`"num`">+$deltaPerf</span> واحد درصد (≈ <span class=`"num`">+$deltaPerfRel%</span> نسبی)"; cls = "neutral"; n = "افزایش کوچک و در محدودهٔ نوسان بار کاری؛ بدون FPS قابل تفسیر به‌عنوان بهبود عملکرد نیست." },
  @{ t = "بار CPU کل سیستم"; b = "$(Fmt $b.Cpu)%"; a = "$(Fmt $a.Cpu)%"; d = "<span class=`"num`">$(Signed $deltaCpu)</span> واحد درصد"; cls = "neutral"; n = "کاهش بار CPU به‌تنهایی نشانهٔ بهبود بازی نیست و می‌تواند از تفاوت بار کاری بیاید." },
  @{ t = "RAM آزاد"; b = "$(Fmt $b.Free) MB"; a = "$(Fmt $a.Free) MB"; d = "<span class=`"num`">$(Signed $deltaFree) MB</span>"; cls = "bad"; n = "RAM آزاد کمتر شد؛ هیچ کاهشی در مصرف RAM مشاهده نشد." },
  @{ t = "Working Set بازی (SCRAPSCRAP)"; b = "$(Fmt $b.Ws) MB"; a = "$(Fmt $a.Ws) MB"; d = "<span class=`"num`">+$deltaWsPct%</span>"; cls = "bad"; n = "مصرف حافظهٔ بازی در فاز «بعد» بیشتر بود." },
  @{ t = "تعداد پردازش‌های سیستم"; b = "$(Fmt $b.Proc)"; a = "$(Fmt $a.Proc)"; d = "<span class=`"num`">+$deltaProc</span> پردازش"; cls = "neutral"; n = "افزایش عمدتاً ناشی از ۷ پردازش خود RASTI BOOST (ریشه و WebView2) است." },
  @{ t = "FPS میانگین، <span class=`"num`">1% Low</span> و <span class=`"num`">Frame Time</span>"; b = "—"; a = "—"; d = "NOT TESTED"; cls = "gray"; n = "منبع ضبط فریم (PresentMon/ETW) متصل نبود؛ هیچ عددی گزارش نمی‌شود." }
)
[void]$h.AppendLine('<h2 class="sec"><span class="n">۱</span>خلاصهٔ تصویری</h2>')
[void]$h.AppendLine('<div class="cards">')
foreach ($k in $kpis) {
  [void]$h.AppendLine("<div class=`"kpi`"><div class=`"t`">$($k.t)</div><div class=`"vals`"><div class=`"kv`"><span class=`"l`">قبل</span><b class=`"num`">$($k.b)</b></div><span class=`"arrow`">←</span><div class=`"kv`"><span class=`"l`">بعد</span><b class=`"num`">$($k.a)</b></div></div><span class=`"delta $($k.cls)`">$($k.d)</span><div class=`"note`">$($k.n)</div></div>")
}
[void]$h.AppendLine('</div>')

# Comparison bars
$barDefs = @(
  @{ label = "RAM آزاد"; unit = "MB"; bv = $b.Free; av = $a.Free; f = "0.00" },
  @{ label = "Working Set بازی"; unit = "MB"; bv = $b.Ws; av = $a.Ws; f = "0.00" },
  @{ label = "کارایی پردازنده — <span class=`"num`">% Processor Performance</span>"; unit = ""; bv = $b.Perf; av = $a.Perf; f = "0.00"; fmt = "%" },
  @{ label = "بار CPU کل"; unit = "%"; bv = $b.Cpu; av = $a.Cpu; f = "0.00"; fmt = "%" },
  @{ label = "تعداد پردازش‌های سیستم"; unit = ""; bv = $b.Proc; av = $a.Proc; f = "0.00" }
)
[void]$h.AppendLine('<h2 class="sec"><span class="n">۲</span>مقایسهٔ شاخص‌ها: قبل در برابر بعد</h2>')
[void]$h.AppendLine('<div class="cmp">')
foreach ($d in $barDefs) {
  $mx = [math]::Max($d.bv, $d.av)
  $wb = [math]::Round($d.bv / $mx * 100, 1); $wa = [math]::Round($d.av / $mx * 100, 1)
  $suf = if ($d.ContainsKey("fmt")) { $d.fmt } else { "" }
  [void]$h.AppendLine("<div class=`"cmp-row`"><div class=`"cmp-label`">$($d.label) <span class=`"unit`">$($d.unit)</span></div><div class=`"bar-line`"><span class=`"bar-tag`">قبل</span><div class=`"bar-track`"><div class=`"bar b`" style=`"width:$wb%`"></div></div><span class=`"bar-val num`">$(Fmt $d.bv $d.f)$suf</span></div><div class=`"bar-line`"><span class=`"bar-tag`">بعد</span><div class=`"bar-track`"><div class=`"bar a`" style=`"width:$wa%`"></div></div><span class=`"bar-val num`">$(Fmt $d.av $d.f)$suf</span></div></div>")
}
[void]$h.AppendLine('<div class="legend"><i style="background:#3b82f6"></i>قبل از RASTI BOOST &nbsp;&nbsp; <i style="background:#f97316"></i>بعد از RASTI BOOST — هر میله نسبت به بزرگ‌ترین مقدار همان شاخص مقیاس شده است.</div>')
[void]$h.AppendLine('</div>')
[void]$h.AppendLine('<div class="callout"><b>نکتهٔ کلیدی:</b> تنها شاخصی که در جهت مثبت تغییر کرد، کارایی پردازنده با <span class="num">+1.27</span> واحد درصد بود؛ RAM آزاد <span class="num">587.07 MB</span> کمتر شد و Working Set بازی <span class="num">24.20%</span> بیشتر شد.</div>')

# Power plan section
[void]$h.AppendLine('<h2 class="sec"><span class="n">۳</span>طرح انرژی ویندوز: تأییدشده در هر ۳ نوبت</h2>')
[void]$h.AppendLine(@"
<div class="plan-grid">
  <div class="plan-card">
    <div class="tag">قبل از RASTI BOOST — هر ۳ نوبت</div>
    <div class="flow"><span class="pill bal">Balanced</span><span class="plan-note">در تمام ۱۸ نمونهٔ فاز «قبل» فعال بود.</span></div>
  </div>
  <div class="plan-card">
    <div class="tag">بعد از RASTI BOOST — هر ۳ نوبت</div>
    <div class="flow"><span class="pill hp">High performance</span><span class="fa-arrow">←</span><span class="plan-note">حین اجرای بازی، در هر ۳ نوبت تأیید شد.</span></div>
    <div class="flow" style="margin-top:3px"><span class="plan-note">پس از خروج بازی:</span><span class="pill ok">Balanced</span><span class="plan-note">بازگردانی خودکار در هر ۳ نوبت تأیید شد.</span></div>
  </div>
</div>
"@)

# Timeline panels
[void]$h.AppendLine('<h2 class="sec"><span class="n">۴</span>روند در ۳۶ نمونهٔ بازی (۳ نوبت قبل + ۳ نوبت بعد)</h2>')
[void]$h.AppendLine((New-LinePanel "Working Set بازی SCRAPSCRAP" "MB — هر نوبت ۶ نمونه با فاصلهٔ ~۲.۷ ثانیه" $wsBefore $wsAfter 0))
[void]$h.AppendLine((New-LinePanel "RAM آزاد سیستم" "MB" $frBefore $frAfter 0))
[void]$h.AppendLine((New-LinePanel "کارایی پردازنده" "<span dir=`"ltr`">% Processor Performance</span>" $pfBefore $pfAfter 1))
[void]$h.AppendLine('<div class="callout">در هر دو فاز، Working Set بازی درون هر نوبت از حدود <span class="num">1400–1650 MB</span> شروع و تا حدود <span class="num">2400–2570 MB</span> بالا می‌رود؛ الگوی صعود درون‌نوبتی مشابه است، اما سطح «بعد» به‌طور میانگین بالاتر است.</div>')

# Rounds table
[void]$h.AppendLine('<h2 class="sec"><span class="n">۵</span>جزئیات نوبت‌به‌نوبت</h2>')
[void]$h.AppendLine('<table class="rounds"><thead><tr><th>نوبت</th><th>طرح انرژی</th><th>کارایی CPU</th><th>بار CPU کل</th><th>RAM آزاد (MB)</th><th>Working Set بازی (MB)</th><th>پردازش‌ها</th><th>WS درخت برنامه (MB)</th></tr></thead><tbody>')
[void]$h.AppendLine('<tr class="grp b"><td colspan="8">فاز قبل از RASTI BOOST (۱۸ نمونه)</td></tr>')
foreach ($rn in 1..3) {
  $r = @($before | Where-Object { $_.Round -eq "$rn" })
  $plan = ($r | Select-Object -ExpandProperty PowerPlan -Unique) -join " / "
  [void]$h.AppendLine("<tr><td>نوبت $rn</td><td><span class=`"pill bal`">$plan</span></td><td class=`"num`">$(Fmt (Avg $r 'CpuPerfPct'))%</td><td class=`"num`">$(Fmt (Avg $r 'TotalCpuPct'))%</td><td class=`"num`">$(Fmt (Avg $r 'FreeRamMB'))</td><td class=`"num`">$(Fmt (Avg $r 'GameWsMB'))</td><td class=`"num`">$(Fmt (Avg $r 'ProcessCount'))</td><td class=`"num`">—</td></tr>")
}
[void]$h.AppendLine('<tr class="grp a"><td colspan="8">فاز بعد از RASTI BOOST (۱۸ نمونه)</td></tr>')
foreach ($rn in 1..3) {
  $r = @($after | Where-Object { $_.Round -eq "$rn" })
  $plan = ($r | Select-Object -ExpandProperty PowerPlan -Unique) -join " / "
  [void]$h.AppendLine("<tr><td>نوبت $rn</td><td><span class=`"pill hp`">$plan</span></td><td class=`"num`">$(Fmt (Avg $r 'CpuPerfPct'))%</td><td class=`"num`">$(Fmt (Avg $r 'TotalCpuPct'))%</td><td class=`"num`">$(Fmt (Avg $r 'FreeRamMB'))</td><td class=`"num`">$(Fmt (Avg $r 'GameWsMB'))</td><td class=`"num`">$(Fmt (Avg $r 'ProcessCount'))</td><td class=`"num`">$(Fmt (Avg $r 'AppTreeWsMB'))</td></tr>")
}
[void]$h.AppendLine('</tbody></table>')

# Overhead
[void]$h.AppendLine('<h2 class="sec"><span class="n">۶</span>سربار خود RASTI BOOST در جریان آزمون</h2>')
[void]$h.AppendLine('<div class="oh-grid">')
[void]$h.AppendLine('<div class="oh"><div class="t">بیکار گرم (اندازه‌گیری جدا، ۱۴ ثانیه پس از اجرا)</div><div class="big num">403.4 MB <span style="font-size:8.5pt;font-weight:normal;color:#64748b">Working Set درخت پردازش</span></div><div class="row"><span>سهم درخت برنامه از کل CPU سیستم</span><b class="num">8.59%</b></div><div class="row"><span>Working Set فقط ریشهٔ RastiBoost.exe</span><b class="num">37.2 MB</b></div><div class="row"><span>تعداد پردازش‌های درخت</span><b class="num">7</b></div></div>')
[void]$h.AppendLine('<div class="oh"><div class="t">باز با برنامه در بنچمارک (~۶ ثانیه پس از اجرا)</div><div class="big num">392.24 MB <span style="font-size:8.5pt;font-weight:normal;color:#64748b">Working Set درخت پردازش</span></div><div class="row"><span>سهم درخت برنامه از کل CPU سیستم</span><b class="num">12.5%</b></div><div class="row"><span>کل پردازش‌های سیستم</span><b class="num">234</b></div><div class="row"><span>تعداد پردازش‌های درخت</span><b class="num">7</b></div></div>')
[void]$h.AppendLine('<div class="oh"><div class="t">حین اجرای بازی (میانگین ۳ نوبت)</div><div class="big num">420.87 MB <span style="font-size:8.5pt;font-weight:normal;color:#64748b">Working Set درخت پردازش</span></div><div class="row"><span>سهم درخت برنامه از کل CPU سیستم</span><b class="num">8.42%</b></div><div class="row"><span>تعداد پردازش‌های درخت</span><b class="num">7</b></div><div class="row"><span>افزایش نسبت به بیکار گرم</span><b class="num">+17.47 MB (+4.33%)</b></div></div>')
[void]$h.AppendLine('</div>')
[void]$h.AppendLine('<p class="cap">عدد <span class="num">8.59%</span> از کل CPU یک پردازندهٔ ۴ رشته‌ای تقریباً معادل <span class="num">34%</span> یک هستهٔ منطقی است. این سربار بخشی از حساب «بهینه‌سازی» است و در تفسیر نتایج لحاظ می‌شود.</p>')

# Screenshot
[void]$h.AppendLine('<h2 class="sec"><span class="n">۷</span>تصویر واقعی داشبورد برنامه (نسخهٔ Release)</h2>')
[void]$h.AppendLine('<div class="shot"><img src="../Screenshots/Dashboard-Offline.png" alt="داشبورد فارسی RASTI BOOST در نسخه Release"/><div class="cap"><b>توضیح تصویر:</b> اسکرین‌شات واقعی از رابط کاربری فارسی RASTI BOOST نسخهٔ <span class="num">0.1.0</span> (اجرای نصب‌شده، بارگذاری UI از دارایی‌های جاسازی‌شده و بدون سرور <span class="num">127.0.0.1</span>). در جلسهٔ بنچمارک، هیچ اسکرین‌شات درون‌بازی ثبت نشد و FPS یا فریم‌تایم نیز اندازه‌گیری نشد؛ داده‌های این گزارش از نمونه‌برداری عددی همان جلسه به‌دست آمده‌اند.</div></div>')

# Verdict
[void]$h.AppendLine('<h2 class="sec"><span class="n">۸</span>جمع‌بندی صادقانه</h2>')
[void]$h.AppendLine(@"
<div class="verdict">
  <div class="vbox ok"><h3>تأییدشده</h3><ul>
    <li>تشخیص خودکار بازی <b>SCRAPSCRAP</b> در هر ۳ نوبت فاز بعد.</li>
    <li>سوئیچ طرح انرژی به <b>High performance</b> حین بازی (۳ از ۳ نوبت).</li>
    <li>بازگردانی خودکار به <b>Balanced</b> پس از خروج بازی (۳ از ۳ نوبت).</li>
    <li>اجرای بدون پنجرهٔ CMD و بدون سرور محلی با UI جاسازی‌شده.</li>
  </ul></div>
  <div class="vbox no"><h3>مشاهده‌نشده (نتیجهٔ منفی)</h3><ul>
    <li>هیچ کاهشی در مصرف RAM دیده نشد؛ RAM آزاد <span class="num">587.07 MB</span> کمتر شد.</li>
    <li>Working Set بازی <span class="num">24.20%</span> بیشتر شد (<span class="num">1858.82 → 2308.74 MB</span>).</li>
    <li>تعداد پردازش‌ها <span class="num">5.38</span> واحد بیشتر شد.</li>
    <li>بار CPU کل <span class="num">8.62</span> واحد درصد کمتر شد؛ این را نمی‌توان بهبود بازی نامید.</li>
  </ul></div>
  <div class="vbox nt"><h3>اندازه‌گیری‌نشده</h3><ul>
    <li>FPS میانگین، 1% Low FPS و Frame Time (نبود منبع ضبط فریم).</li>
    <li>حالت‌های Safe و Advanced و اعمال خودکار اولویت پردازش‌ها.</li>
    <li>بار پس‌زمینهٔ سنگین (مرورگر، پیام‌رسان، به‌روزرسان) و بازی‌های دیگر.</li>
  </ul></div>
  <div class="vbox mix"><h3>نتیجهٔ کلی</h3><ul>
    <li>افزایش کارایی پردازنده فقط <b><span class="num">+1.27</span> واحد درصد</b> (<span class="num">102.54% → 103.81%</span>) بود و با توجه به نبود کنترل صحنه و نبود FPS، شاهد کافی برای ادعای بهبود عملکرد بازی نیست.</li>
    <li>ارزش نسخهٔ <span class="num">0.1.0</span> در <b>مدیریت قابل بازگشت و شفاف</b> (طرح انرژی، ژورنال، حفاظت پردازش‌ها) است، نه افزایش اثبات‌شدهٔ FPS یا کاهش RAM.</li>
  </ul></div>
</div>
"@)

[void]$h.AppendLine(@"
<div class="foot">
  <b>منابع داده:</b> <span class="num">Testing/Performance-Benchmark.csv</span> (۴۴ ردیف خام) • <span class="num">Testing/Performance-Benchmark.json</span> • <span class="num">Testing/App-Idle-Overhead.json</span> • <span class="num">Testing/Application-Test-Report.txt</span> • <span class="num">Testing/Hardware-Report.txt</span><br/>
  <b>زمان اجرای بنچمارک:</b> <span class="num">2026-12-25T17:20:45.7740366+03:30</span> (بازهٔ نمونه‌برداری: ۱۷:۱۷ تا ۱۷:۲۰) — ۳ نوبت × ۶ نمونه برای هر فاز، ۴ نمونه بیکار با برنامه بسته، ۴ نمونه بیکار با برنامه باز.<br/>
  <b>توجه:</b> ترتیب فازها تصادفی نبود، صحنهٔ داخل بازی کنترل نشد و اندازهٔ نمونه برای استنباط آماری قوی کافی نیست؛ نتایج ماهیت اکتشافی دارند. این گزارش از داده‌های واقعی همین آزمون ساخته شده و هیچ عددی حدس زده یا جای‌گذاری نشده است.
</div>
"@)

function Wrap-Html([string]$bodyHtml, [string]$title) {
  return @"
<!DOCTYPE html>
<html dir="rtl" lang="fa">
<head>
<meta charset="utf-8"/>
<title>$title</title>
<style>
$css
</style>
</head>
<body>
<div class="page">
$bodyHtml
</div>
</body>
</html>
"@
}

$reportPath = Join-Path $OutDir "SCRAPSCRAP-Before-After-Report.html"
[System.IO.File]::WriteAllText($reportPath, (Wrap-Html $h.ToString() "گزارش قبل و بعد SCRAPSCRAP — RASTI BOOST"), $utf8NoBom)

# ---------- summary-only fragment (for PNG) ----------
$sum = New-Object System.Text.StringBuilder
$sumHtmlFull = $h.ToString()
# build smaller fragment fresh: hero + meta + cards + bars + callout + power
$sumSb = New-Object System.Text.StringBuilder
[void]$sumSb.AppendLine(@"
<header class="hero">
  <div class="badge">گزارش آزمون واقعی • RASTI BOOST 0.1.0 • ۲۵ دسامبر ۲۰۲۶</div>
  <h1>SCRAPSCRAP: قبل و بعد از RASTI BOOST</h1>
  <p class="sub">خلاصهٔ تصویری بنچمارک سه‌نوبته — همهٔ اعداد از داده‌های خام همان جلسه</p>
</header>
"@)
$sumSb.AppendLine('<div class="cards">')
foreach ($k in $kpis) {
  [void]$sumSb.AppendLine("<div class=`"kpi`"><div class=`"t`">$($k.t)</div><div class=`"vals`"><div class=`"kv`"><span class=`"l`">قبل</span><b class=`"num`">$($k.b)</b></div><span class=`"arrow`">←</span><div class=`"kv`"><span class=`"l`">بعد</span><b class=`"num`">$($k.a)</b></div></div><span class=`"delta $($k.cls)`">$($k.d)</span><div class=`"note`">$($k.n)</div></div>")
}
[void]$sumSb.AppendLine('</div>')
[void]$sumSb.AppendLine('<div class="cmp" style="margin-top:9px">')
foreach ($d in $barDefs) {
  $mx = [math]::Max($d.bv, $d.av)
  $wb = [math]::Round($d.bv / $mx * 100, 1); $wa = [math]::Round($d.av / $mx * 100, 1)
  $suf = if ($d.ContainsKey("fmt")) { $d.fmt } else { "" }
  [void]$sumSb.AppendLine("<div class=`"cmp-row`"><div class=`"cmp-label`">$($d.label) <span class=`"unit`">$($d.unit)</span></div><div class=`"bar-line`"><span class=`"bar-tag`">قبل</span><div class=`"bar-track`"><div class=`"bar b`" style=`"width:$wb%`"></div></div><span class=`"bar-val num`">$(Fmt $d.bv $d.f)$suf</span></div><div class=`"bar-line`"><span class=`"bar-tag`">بعد</span><div class=`"bar-track`"><div class=`"bar a`" style=`"width:$wa%`"></div></div><span class=`"bar-val num`">$(Fmt $d.av $d.f)$suf</span></div></div>")
}
[void]$sumSb.AppendLine('<div class="legend"><i style="background:#3b82f6"></i>قبل از RASTI BOOST &nbsp;&nbsp; <i style="background:#f97316"></i>بعد از RASTI BOOST — هر میله نسبت به بزرگ‌ترین مقدار همان شاخص مقیاس شده است.</div>')
[void]$sumSb.AppendLine('</div>')
[void]$sumSb.AppendLine('<div class="callout"><b>نکتهٔ کلیدی:</b> تنها شاخصی که در جهت مثبت تغییر کرد، کارایی پردازنده با <span class="num">+1.27</span> واحد درصد بود؛ RAM آزاد <span class="num">587.07 MB</span> کمتر شد و Working Set بازی <span class="num">24.20%</span> بیشتر شد. FPS و Frame Time اندازه‌گیری نشدند.</div>')
$sumPath = Join-Path $OutDir "Charts\_summary.html"
[System.IO.File]::WriteAllText($sumPath, (Wrap-Html $sumSb.ToString() "خلاصه قبل و بعد"), $utf8NoBom)

# ---------- timeline-only fragment (for PNG) ----------
$tlSb = New-Object System.Text.StringBuilder
[void]$tlSb.AppendLine('<div style="background:linear-gradient(135deg,#0f2a4a,#1e3a5f);color:#fff;border-radius:14px;padding:14px 20px;margin-bottom:10px"><div style="font-size:15pt;font-weight:bold">روند در ۳۶ نمونهٔ بازی — SCRAPSCRAP</div><div style="font-size:9pt;color:#dbeafe">۳ نوبت قبل (آبی) و ۳ نوبت بعد (نارنجی) • هر نوبت ۶ نمونه • هر نمونه از دادهٔ خام CSV</div></div>')
[void]$tlSb.AppendLine((New-LinePanel "Working Set بازی SCRAPSCRAP" "MB — هر نوبت ۶ نمونه با فاصلهٔ ~۲.۷ ثانیه" $wsBefore $wsAfter 0))
[void]$tlSb.AppendLine((New-LinePanel "RAM آزاد سیستم" "MB" $frBefore $frAfter 0))
[void]$tlSb.AppendLine((New-LinePanel "کارایی پردازنده" "<span dir=`"ltr`">% Processor Performance</span>" $pfBefore $pfAfter 1))
[void]$tlSb.AppendLine('<div class="callout">در هر دو فاز، Working Set بازی درون هر نوبت از حدود <span class="num">1400–1650 MB</span> شروع و تا حدود <span class="num">2400–2570 MB</span> بالا می‌رود؛ الگوی صعود درون‌نوبتی مشابه است، اما سطح «بعد» به‌طور میانگین بالاتر است.</div>')
$tlPath = Join-Path $OutDir "Charts\_timeline.html"
[System.IO.File]::WriteAllText($tlPath, (Wrap-Html $tlSb.ToString() "روند ۳۶ نمونه"), $utf8NoBom)

Write-Host "HTML report: $reportPath"
Write-Host "Summary fragment: $sumPath"
Write-Host "Timeline fragment: $tlPath"
Write-Host ("Averages -> Before: Perf={0} Cpu={1} Free={2} Ws={3} Proc={4}" -f $b.Perf, $b.Cpu, $b.Free, $b.Ws, $b.Proc)
Write-Host ("Averages -> After:  Perf={0} Cpu={1} Free={2} Ws={3} Proc={4}" -f $a.Perf, $a.Cpu, $a.Free, $a.Ws, $a.Proc)
