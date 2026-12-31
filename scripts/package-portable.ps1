param(
  [string]$Version = "0.2.1"
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$rel = Join-Path $root "target\x86_64-pc-windows-msvc\release"
$out = Join-Path $root "target\installer"
$exe = Join-Path $rel "rasti-boost.exe"
if (-not (Test-Path $exe)) {
  throw "Release executable not found: $exe"
}
New-Item -ItemType Directory -Force -Path $out | Out-Null
$portableDir = Join-Path $out "RastiBoost-Portable-x64"
if (Test-Path $portableDir) { Remove-Item -Recurse -Force $portableDir }
New-Item -ItemType Directory -Force -Path $portableDir | Out-Null

Copy-Item $exe (Join-Path $portableDir "RastiBoost.exe")
$dll = Join-Path $rel "WebView2Loader.dll"
if (Test-Path $dll) { Copy-Item $dll (Join-Path $portableDir "WebView2Loader.dll") }
Copy-Item (Join-Path $root "src-tauri\icons\icon.ico") (Join-Path $portableDir "icon.ico")
New-Item -ItemType File -Force -Path (Join-Path $portableDir "portable.flag") | Out-Null
Set-Content -Path (Join-Path $portableDir "README.txt") -Value "RASTI BOOST $Version portable`r`nData is stored in the 'data' folder next to RastiBoost.exe.`r`nRun as administrator to measure FPS." -Encoding UTF8

$zip = Join-Path $out "RastiBoost-Portable-x64.zip"
if (Test-Path $zip) { Remove-Item -Force $zip }
Compress-Archive -Path (Join-Path $portableDir "*") -DestinationPath $zip -CompressionLevel Optimal
Write-Output "Portable package: $zip"
