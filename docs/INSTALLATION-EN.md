# RASTI BOOST 0.1.0 — Installation and Uninstall Guide

## 1. Prerequisites

- Windows 10 or Windows 11 x64
- Microsoft Edge WebView2 Evergreen Runtime (test machine: `159.0.4402.78`)
- Write access to the install path (`D:\RastiBoost` by default)
- Free space on drive `D:` for data and WebView2 cache (or set `RASTI_DATA_DIR`)

> The WebView2 runtime is not bundled. If it is missing on the target machine, install Microsoft's official Edge WebView2 Runtime before launching the app.

## 2. NSIS Setup

1. Run `RastiBoost-Setup-x64.exe`.
2. The default install directory is `D:\RastiBoost`; Desktop and Start Menu shortcuts are created.
3. Silent install from PowerShell:

```powershell
Start-Process -FilePath ".\RastiBoost-Setup-x64.exe" -ArgumentList "/S /D=D:\RastiBoost" -Wait
```

4. Verify:

```powershell
Get-ChildItem "D:\RastiBoost" | Select-Object Name, Length
# RastiBoost.exe, WebView2Loader.dll, icon.ico, Uninstall.exe, data
```

5. Silent uninstall:

```powershell
Start-Process -FilePath "D:\RastiBoost\Uninstall.exe" -ArgumentList "/S" -Wait
```

The uninstaller removes program files and shortcuts but preserves `D:\RastiBoost\data`.

## 3. MSI

The MSI is built with WiX 3.14.1 and is per-user/x64. Silent install:

```powershell
msiexec /i "RastiBoost-x64.msi" /qn ROOTDRIVE=D:\
```

- ProductCode of this build: `{E5B77C09-1442-477C-9409-C2BFF80B1C93}`
- Install directory: `D:\RastiBoost`
- Shortcuts: Desktop and Start Menu

Silent uninstall:

```powershell
msiexec /x "{E5B77C09-1442-477C-9409-C2BFF80B1C93}" /qn
```

MSI uninstall also preserves the user data directory. Rebuilding the MSI generates a new ProductCode; use the ProductCode registered in Windows for uninstalling the installed build.

## 4. Portable build

1. Extract `Portable/RastiBoost-Portable-x64.zip`.
2. Keep `RastiBoost.exe`, `WebView2Loader.dll`, `icon.ico`, `portable.flag`, and the `data` folder together.
3. Run `RastiBoost.exe`.

With `portable.flag` present, the SQLite database `rasti.db`, logs, and WebView2 cache are stored in `<app folder>\data`. Do not remove `portable.flag`, otherwise the app falls back to `D:\RastiBoost\data`.

## 5. Integrity check

Use the `Checksums` folder:

```powershell
Get-FileHash -Algorithm SHA256 ".\RastiBoost-Setup-x64.exe"
Get-Content ".\Checksums\SHA256SUMS.txt"
```

The computed hash must match the entry for the same file in `SHA256SUMS.txt`.

## 6. Troubleshooting

| Problem | Likely cause | Fix |
|---|---|---|
| `WebView2Loader.dll was not found` | DLL is missing beside the EXE | Use the full installer or `Application` folder; `WebView2Loader.dll` must sit next to `RastiBoost.exe`. |
| Blank window or connection error | A build without embedded UI assets | Use only the files in this release (release build with `custom-protocol`). |
| SmartScreen warning | Binaries are not Authenticode-signed | Verify SHA-256 against `SHA256SUMS.txt`, then choose Run anyway if the hash matches. |
| App does not start | WebView2 Runtime is not installed | Install Microsoft's official Edge WebView2 Runtime. |
| Path/access error | Drive `D:` is missing or read-only | Provide `D:` or set `RASTI_DATA_DIR` to another path (not tested on a machine without `D:`). |

## 7. Safety note

RASTI BOOST never applies `REALTIME` priority, never forcibly empties working sets, and writes the SQLite journal before applying any priority change. This is a `0.1.0` experimental tool; evaluate it in a test environment before relying on it on a production machine.
