# راهنمای نصب و حذف RASTI BOOST 0.1.0

## ۱. پیش‌نیازها

- Windows 10 یا Windows 11 نسخه ۶۴ بیتی
- Microsoft Edge WebView2 Evergreen Runtime (در سیستم آزمون: `159.0.4402.78`)
- دسترسی نوشتن به مسیر نصب (`D:\RastiBoost` به‌صورت پیش‌فرض)
- درایو `D:` آزاد برای داده‌ها و کش WebView2 (یا تنظیم `RASTI_DATA_DIR`)

> Runtime وب‌ویو۲ در این بسته نیست. اگر روی سیستم مقصد نصب نباشد، برنامه اجرا نمی‌شود و باید Runtime رسمی Microsoft Edge WebView2 نصب شود.

## ۲. نصب با NSIS Setup

1. فایل `RastiBoost-Setup-x64.exe` را اجرا کنید.
2. مسیر پیش‌فرض `D:\RastiBoost` است. پس از نصب، شورتکات‌های دسکتاپ و منوی Start ساخته می‌شوند.
3. برای نصب بی‌صدا در PowerShell:

```powershell
Start-Process -FilePath ".\RastiBoost-Setup-x64.exe" -ArgumentList "/S /D=D:\RastiBoost" -Wait
```

4. بررسی نصب:

```powershell
Get-ChildItem "D:\RastiBoost" | Select-Object Name, Length
# RastiBoost.exe, WebView2Loader.dll, icon.ico, Uninstall.exe, data
```

5. حذف نصب:

```powershell
Start-Process -FilePath "D:\RastiBoost\Uninstall.exe" -ArgumentList "/S" -Wait
```

پس از حذف، پوشه `D:\RastiBoost\data` حفظ می‌شود.

## ۳. نصب با MSI

MSI این نسخه با WiX 3.14.1 ساخته شده و per-user/x64 است. نصب پیش‌فرض:

```powershell
msiexec /i "RastiBoost-x64.msi" /qn ROOTDRIVE=D:\
```

- ProductCode این بیلد: `{E5B77C09-1442-477C-9409-C2BFF80B1C93}`
- مسیر نصب: `D:\RastiBoost`
- شورتکات‌ها: دسکتاپ و Start Menu

حذف نصب:

```powershell
msiexec /x "{E5B77C09-1442-477C-9409-C2BFF80B1C93}" /qn
```

MSI نیز پوشه داده کاربر را حفظ می‌کند. اگر MSI را بازسازی کنید، ProductCode جدید تولید می‌شود؛ برای حذف نسخه نصب‌شده از همان ProductCode ثبت‌شده در ویندوز استفاده کنید.

## ۴. نسخه پرتابل

1. فایل `Portable/RastiBoost-Portable-x64.zip` را استخراج کنید.
2. پوشه حاصل شامل `RastiBoost.exe`، `WebView2Loader.dll`، `icon.ico`، `portable.flag` و پوشه `data` است.
3. `RastiBoost.exe` را اجرا کنید.

در حالت پرتابل، پایگاه داده `rasti.db`، لاگ‌ها و کش WebView2 در `<پوشه برنامه>\data` ساخته می‌شوند. فایل `portable.flag` را حذف نکنید، وگرنه برنامه به مسیر پیش‌فرض `D:\RastiBoost\data` برمی‌گردد.

## ۵. بررسی سلامت فایل‌ها

از پوشه `Checksums` استفاده کنید:

```powershell
Get-FileHash -Algorithm SHA256 ".\RastiBoost-Setup-x64.exe"
Get-Content ".\Checksums\SHA256SUMS.txt"
```

هش محاسبه‌شده باید با ردیف همان فایل در `SHA256SUMS.txt` یکسان باشد.

## ۶. عیب‌یابی

| مشکل | علت محتمل | راه‌حل |
|---|---|---|
| خطای `WebView2Loader.dll was not found` | فایل کنار EXE نیست | از پوشه `Application` یا نصب‌کننده کامل استفاده کنید؛ `WebView2Loader.dll` باید کنار `RastiBoost.exe` باشد. |
| پنجره سفید یا خطای اتصال | اجرای نسخه‌ای بدون UI جاسازی‌شده | فقط فایل‌های همین بسته (بیلد Release با ویژگی `custom-protocol`) را اجرا کنید. |
| هشدار SmartScreen | فایل‌ها امضای Authenticode ندارند | با مقایسه SHA-256 از سالم بودن فایل مطمئن شوید و سپس Run anyway را انتخاب کنید. |
| اجرا نشدن برنامه | WebView2 Runtime نصب نیست | Runtime رسمی Microsoft Edge WebView2 را نصب کنید. |
| خطای دسترسی یا مسیر | درایو `D:` وجود ندارد یا قابل نوشتن نیست | درایو `D:` را فراهم کنید یا `RASTI_DATA_DIR` را به مسیر دیگر تنظیم کنید (این حالت آزمون نشده است). |

## ۷. نکته امنیتی

RASTI BOOST هرگز اولویت `REALTIME` اعمال نمی‌کند، Working Set را به‌صورت اجباری خالی نمی‌کند و پیش از هر تغییر اولویت، رکورد ژورنال را در SQLite ثبت می‌کند. با این حال، این نرم‌افزار یک ابزار آزمایشی نسخه `0.1.0` است و باید پیش از استفاده روی سیستم تولیدی، در محیط آزمایشی ارزیابی شود.
