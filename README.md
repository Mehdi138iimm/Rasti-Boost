# ⚡ RASTI BOOST

**بهینه‌ساز هوشمند منابع گیمینگ برای ویندوز ۱۰/۱۱** — ساخته‌شده با Tauri 2 + Rust + React

![Version](https://img.shields.io/badge/version-0.3.0-blue) ![Platform](https://img.shields.io/badge/platform-Windows%2010%2F11%20x64-0078D6) ![Tauri](https://img.shields.io/badge/Tauri-2-24C8DB) ![Rust](https://img.shields.io/badge/Rust-stable-orange) ![Tests](https://img.shields.io/badge/tests-62%20passed-success) ![License](https://img.shields.io/badge/license-MIT-green)

RASTI BOOST یک برنامهٔ دسکتاپ واقعی ویندوز است (نه اسکریپت و نه شبیه‌ساز) که هنگام بازی منابع سیستم را پایش می‌کند، توضیح می‌دهد چه چیزی با بازی رقابت می‌کند و فقط **تغییرات کوچک، قابل‌بازگشت و صادقانه** اعمال می‌کند. رابط کاربری کاملاً فارسی (RTL) و انگلیسی (LTR) است، درون خود برنامه جاسازی شده و از دارایی‌های محلی بارگذاری می‌شود.

> **نسخهٔ 0.3.0 — رابط کاربری Premium، تم‌ها، صدا و نسخهٔ کریسمس.** تازه‌ها: ۱۰ تم آماده + تم فصلی کریسمس، استودیو تم با تم‌های سفارشی و ورود/خروجی JSON، سیستم صوتی اختیاری با ۵ بستهٔ داخلی و بسته‌های سفارشی، کنترل انیمیشن‌ها، حالت فوق‌سبک (Ultra Lightweight)، پوستهٔ بازطراحی‌شده با نوار کناری جمع‌شونده و مرکز تنظیمات با ۱۱ بخش. جزئیات در [CHANGELOG.md](CHANGELOG.md) و اندازه‌گیری‌ها در [docs/reports/UI-Redesign-Report.md](docs/reports/UI-Redesign-Report.md). **توجه:** این نسخه یک ابزار پژوهشی/آزمایشی است؛ پیش از استفاده روی سیستم اصلی، آن را در محیط آزمایشی ارزیابی کنید. فهرست کامل موارد تأییدشده، ناموفق و اندازه‌گیری‌نشده در بخش [وضعیت راستی‌آزمایی](#وضعیت-راستیآزمایی-و-محدودیتها) آمده است.

![داشبورد RASTI BOOST — نسخهٔ Release با UI جاسازی‌شده](docs/screenshots/dashboard.png)

## 📥 دانلود و نصب

همهٔ فایل‌های نسخهٔ 0.3.0 در صفحهٔ [Releases](https://github.com/Mehdi138iimm/Rasti-Boost/releases/tag/v0.3.0) قرار دارند (فایل‌های باینری در تاریخچهٔ Git نیستند):

| فایل | توضیح |
|---|---|
| [RastiBoost-Setup-x64.exe](https://github.com/Mehdi138iimm/Rasti-Boost/releases/download/v0.3.0/RastiBoost-Setup-x64.exe) | نصب‌کنندهٔ NSIS نسخهٔ 0.3.0 |
| [RastiBoost-Portable-x64.zip](https://github.com/Mehdi138iimm/Rasti-Boost/releases/download/v0.3.0/RastiBoost-Portable-x64.zip) | نسخهٔ پرتابل — داده‌ها در `<پوشه>\data` کنار برنامه |
| [SHA256SUMS.txt](https://github.com/Mehdi138iimm/Rasti-Boost/releases/download/v0.3.0/SHA256SUMS.txt) | هش SHA-256 فایل‌های بسته |

فایل‌های مستندات و مقالهٔ نسخهٔ 0.1.0 در [صفحهٔ نسخهٔ 0.1.0](https://github.com/Mehdi138iimm/Rasti-Boost/releases/tag/v0.1.0) باقی مانده‌اند.

**نکتهٔ FPS:** موتور FPS داخلی از رویدادهای Present ویندوز می‌خواند و برای کار کردن به دسترسی ادمین نیاز دارد. دمای GPU و سرعت فن از حسگرهای درایور NVIDIA (`nvml.dll`) خوانده می‌شود؛ روی کارت‌های دیگر این ردیف‌ها N/A نمایش داده می‌شوند.

```powershell
# نصب بی‌صدا (NSIS)
Start-Process -FilePath ".\RastiBoost-Setup-x64.exe" -ArgumentList "/S /D=D:\RastiBoost" -Wait

# یا نصب MSI (ProductCode این بیلد: {E5B77C09-1442-477C-9409-C2BFF80B1C93})
msiexec /i "RastiBoost-x64.msi" /qn ROOTDRIVE=D:\
```

- **پیش‌نیاز:** Windows 10/11 64-bit و **Microsoft Edge WebView2 Evergreen Runtime** (روی ویندوز ۱۱ از پیش نصب است؛ در بستهٔ RASTI BOOST قرار داده نشده).
- **حذف نصب:** فایل‌ها و شورتکات‌ها حذف می‌شوند اما پوشهٔ `data` و پایگاه دادهٔ `rasti.db` **حفظ** می‌شوند.
- **SmartScreen:** فایل‌های اجرایی امضای Authenticode ندارند؛ ممکن است هشدار نمایش داده شود. هش فایل را با `SHA256SUMS.txt` بررسی کنید.
- راهنمای کامل: [docs/INSTALLATION-FA.md](docs/INSTALLATION-FA.md) · [English](docs/INSTALLATION-EN.md)

## 🛠 چه کاری انجام می‌دهد

| حوزه | رفتار پیاده‌سازی‌شده |
|---|---|
| **مدیریت پردازش‌ها** | شمارش زنده با ToolHelp32، مصرف CPU هر پردازش از اختلاف زمان کرنل/کاربر، Working Set و Private Bytes، تعداد Thread، Parent PID، ناشر و امضای Authenticode (WinVerifyTrust)، تشخیص پنجره/پیش‌زمینه |
| **دسته‌بندی و محافظت** | هر پردازش دسته‌بندی می‌شود (ویندوز حیاتی، سرویس سیستم، برنامهٔ کاربر، بازی، اورلی، برنامهٔ پس‌زمینه، ناشناخته) و با قواعد محافظتی محافظه‌کارانه بررسی می‌شود: کرنل، امنیت، صدا، شبکه، آنتی‌چیت، لانچرها، پوشهٔ Windows، اجزای امضاشدهٔ مایکروسافت و فهرست مجاز شخصی |
| **بهینه‌ساز CPU** | کاهش اولویت (`BELOW_NORMAL`) برنامه‌های پس‌زمینهٔ **تأییدشده** و اورلی‌های انتخابی هنگام بازی. اولویت فقط یک راهنمای زمان‌بندی است نه سقف مصرف — در خود UI توضیح داده می‌شود. `REALTIME` در همهٔ لایه‌ها رد می‌شود |
| **مدیریت RAM** | اندازه‌گیری حافظه، نمایش Swap/Commit، ردیابی رشد حافظهٔ هر پردازش در یک پنجرهٔ لغزان و علامت‌گذاری **نشت احتمالی** (پنجره ≥ ۴۵ ثانیه، رشد ≥ ۶۴ مگابایت، ≥ ۱۵٪ و عمدتاً یکنواخت). هیچ «پاک‌سازی» Working Set انجام نمی‌شود و دلیلش در UI توضیح داده شده |
| **مدیریت اورلی‌ها** | تشخیص ۱۰ اورلی شناخته‌شده (Discord، Steam، Xbox Game Bar، NVIDIA، AMD، MSI Afterburner، RTSS، OBS، Overwolf، TeamSpeak) با تنظیمات جداگانه برای هر اورلی، میان‌بر تنظیمات سازنده و فهرست صادقانهٔ محدودیت‌ها |
| **تشخیص بازی** | کتابخانهٔ ثبت‌شده، حدود ۱۵۰ فایل اجرایی شناخته‌شده و heuristic مسیر (`\steamapps\common\`، `\epic games\` و …). بازی فعال را دنبال و وضعیت Session را جلو می‌برد |
| **طرح انرژی ویندوز** | هنگام شروع Session بازی (در هر حالتی جز `Safe`) طرح انرژی قبلی ذخیره و به `High performance` سوئیچ می‌شود؛ پس از خروج بازی (یا در اجرای بعدی پس از کرش) طرح قبلی بازگردانده می‌شود. `powercfg.exe` بدون پنجرهٔ کنسول اجرا می‌شود |
| **حالت‌های بهینه‌سازی** | `Safe` (فقط پایش)، `Balanced` (برنامه‌های پس‌زمینهٔ تأییدشده + اورلی‌های انتخابی)، `Advanced` (همان + کنترل دستی و بستن اورلی) |
| **پایش عملکرد** | CPU (کل، هر هسته، فرکانس)، حافظه، مصرف/حافظهٔ GPU از طریق PDH (`GPU Engine`، `GPU Adapter Memory`)، دمای Thermal Zone، نرخ دیسک و شبکه. هر چیزی که ویندوز ارائه نکند **N/A** نمایش داده می‌شود — هرگز عدد ساختگی |
| **بنچمارک** | نمونه‌برداری هنگام بازی (CPU، RAM، GPU، تعداد پردازش‌های پس‌زمینه)، ذخیرهٔ اجراها، مقایسهٔ Baseline با Candidate و صدور حکم (بهبود/افت/بی‌تفاوت/دادهٔ ناکافی) |
| **موتور بازگردانی** | هر تغییر **قبل از اعمال** در ژورنال SQLite با PID **و** زمان ساخت پردازش ثبت می‌شود. بازگردانی ابتدا هویت پردازش را بررسی می‌کند (محافظت در برابر استفادهٔ مجدد از PID)، سپس بررسی می‌کند مقدار از بیرون تغییر نکرده باشد و بعد مقدار اصلی را برمی‌گرداند. تغییرات معلق هنگام خروج بازی، خروج برنامه و اجرای بعدی پس از کرش بازگردانده می‌شوند |
| **ذخیره‌سازی** | SQLite (حالت WAL): تنظیمات، پروفایل‌ها، بازی‌ها، Sessionها، ژورنال تغییرات، لاگ‌ها، بنچمارک‌ها |
| **رابط کاربری** | ۱۰ صفحه، ۱۰ تم آماده + تم فصلی کریسمس (برف و تزئینات قابل خاموش کردن)، استودیو تم با تم‌های سفارشی و ورود/خروجی JSON، پوستهٔ بازطراحی‌شده با نوار کناری جمع‌شونده، کاملاً فارسی (RTL) و انگلیسی (LTR)، آیکون سینی سیستم، بستن به سینی |
| **صدا و افکت‌ها** | اختیاری و پیش‌فرض خاموش: ۱۴ رویداد، ۵ بستهٔ ساخته‌شده با WebAudio (بدون فایل صوتی همراه)، بسته‌های سفارشی با فایل WAV/OGG/MP3 (حداکثر ۱٫۵ مگابایت)، صدای کل، قطع خودکار در جلسهٔ بازی |
| **انیمیشن و حالت فوق‌سبک** | خاموش کردن انیمیشن‌ها؛ حالت فوق‌سبک همهٔ تزئینات، برف، انیمیشن‌ها و صداهای رابط را خاموش می‌کند، blur/سایه‌ها را حذف می‌کند و نقاط نمودار را کم می‌کند؛ هماهنگ با «کاهش حرکت» ویندوز |
| **مصرف خود برنامه** | مصرف CPU/RAM خود برنامه در داشبورد و هدر نمایش داده می‌شود تا بتوانید سبک بودن آن را بررسی کنید |

### آنچه عمداً انجام نمی‌دهد

- **پاک‌سازی تقلبی RAM:** خالی‌کردن Working Set یا Standby List باعث خواندن مجدد از دیسک و معمولاً بدتر شدن Stutter می‌شود.
- **سقف سخت CPU روی پردازش‌های موجود:** `Job Object CpuRate` فقط روی پردازش‌هایی قابل اعمال است که خود برنامه اجرا کرده باشد.
- **تعلیق پردازش، تزریق DLL، غیرفعال‌سازی سرویس‌ها، ترفندهای رجیستری، دستکاری Timer Resolution.**
- **دست‌زدن به پردازش‌های محافظت‌شده:** کرنل، امنیت، صدا، شبکه، آنتی‌چیت، لانچرها و اجزای ویندوز. UI دلیل محافظت و جایگزین امن را نشان می‌دهد.
- **FPS ساختگی:** معیارهای نرخ فریم تا وقتی منبع ضبط فریم (PresentMon) تنظیم نشود `N/A` می‌مانند.

## 🎮 نتیجهٔ واقعی روی بازی SCRAPSCRAP

آزمون روی سیستم آزمون (بخش [سخت‌افزار](#سختافزار-آزمون) را ببینید) با ۳ نوبت «قبل» و ۳ نوبت «بعد»، هر نوبت ۶ نمونه (در مجموع ۴۴ ردیف خام در `Performance-Benchmark.csv`):

| شاخص | قبل از RASTI BOOST | بعد از RASTI BOOST | تغییر |
|---|---|---|---|
| طرح انرژی حین بازی | Balanced | High performance (۳ از ۳ نوبت) | سوئیچ خودکار تأیید شد |
| طرح انرژی پس از خروج بازی | — | Balanced (۳ از ۳ نوبت) | بازگردانی خودکار تأیید شد |
| `% Processor Performance` | 102.54% | 103.81% | **+1.27** واحد درصد (+1.24% نسبی) |
| بار CPU کل | 72.93% | 64.31% | −8.62 واحد درصد |
| RAM آزاد | 6745.81 MB | 6158.74 MB | **−587.07 MB** |
| RAM مصرفی | 9596.59 MB | 10183.66 MB | +587.07 MB |
| Working Set بازی | 1858.82 MB | 2308.74 MB | **+24.20%** |
| تعداد پردازش‌ها | 231.06 | 236.44 | +5.38 |
| FPS میانگین / 1% Low / Frame Time | — | — | **NOT TESTED** |

![خلاصهٔ تصویری قبل و بعد SCRAPSCRAP](docs/reports/Game-Before-After-Report/Charts/Summary-Before-After.png "width=760")

**جمع‌بندی صادقانه:**

- ✅ **تأییدشده:** تشخیص خودکار `SCRAPSCRAP` در هر ۳ نوبت، سوئیچ خودکار طرح انرژی به `High performance` حین بازی و بازگشت خودکار به `Balanced` پس از خروج در هر ۳ نوبت.
- ❌ **نتیجهٔ منفی:** **هیچ کاهشی در مصرف RAM مشاهده نشد** (RAM آزاد ۵۸۷٫۰۷ مگابایت کمتر شد)، Working Set بازی ۲۴٫۲۰٪ بیشتر شد و تعداد پردازش‌ها ۵٫۳۸ واحد افزایش یافت.
- ⚠️ **ادعای بهبود عملکرد نه:** افزایش ۱٫۲۷ واحد درصدی کارایی پردازنده با توجه به کنترل‌نشدن صحنهٔ بازی و نبود اندازه‌گیری FPS برای ادعای بهبود بازی کافی نیست. کاهش بار CPU نیز می‌تواند از تفاوت بار کاری بیاید.
- ℹ️ در این آزمون `auto_optimize=false` بود (پیش‌فرض)؛ بنابراین فقط سوئیچ طرح انرژی به‌صورت خودکار اجرا شد و کاهش اولویت پردازش‌ها در بازی واقعی آزمایش نشد.
- ℹ️ صحنهٔ بازی کنترل نشد، ترتیب فازها تصادفی نبود، فقط یک بازی آزمون شد و تعداد نمونه‌ها برای استنباط آماری قوی کافی نیست.

گزارش کامل: [PDF](docs/reports/Game-Before-After-Report/SCRAPSCRAP-Before-After-Report.pdf) · [HTML](docs/reports/Game-Before-After-Report/SCRAPSCRAP-Before-After-Report.html) · [نمودار روند ۳۶ نمونه](docs/reports/Game-Before-After-Report/Charts/Timeline-36-Samples.png) · داده‌های خام: [CSV](docs/reports/Performance-Benchmark.csv) · [JSON](docs/reports/Performance-Benchmark.json)

## <a id="وضعیت-راستی‌آزمایی-و-محدودیت‌ها"></a>✅ وضعیت راستی‌آزمایی و محدودیت‌ها

| موضوع | وضعیت |
|---|---|
| بیلد Release با UI جاسازی‌شده (بدون سرور محلی `127.0.0.1` و بدون مرورگر خارجی) | ✅ تأییدشده |
| بدون پنجرهٔ کنسول (PE Subsystem = `WINDOWS_GUI`) | ✅ تأییدشده |
| نصب و حذف NSIS و MSI با حفظ `data\rasti.db` | ✅ تأییدشده |
| اجرای نسخهٔ پرتابل و ذخیرهٔ داده‌ها کنار برنامه | ✅ تأییدشده |
| تشخیص خودکار SCRAPSCRAP + سوئیچ و بازگردانی طرح انرژی (۳ از ۳ نوبت) | ✅ تأییدشده |
| آزمون‌های واحد Rust (`cargo test -p rasti-core`) | ✅ ۵۳ قبول، ۰ ناموفق |
| ساخت رابط کاربری (`npm run build`: `tsc --noEmit` + `vite build`) | ✅ موفق |
| **«صفر اتصال شبکه‌ای» برای WebView2** | ❌ **ناموفق** — ۲ اتصال HTTPS پایدار به Endpointهای Microsoft Azure پس از حدود ۹ ثانیه |
| FPS، 1% Low FPS و Frame Time | ⚪ اندازه‌گیری‌نشده (NOT TESTED) — منبع ضبط فریم متصل نبود |
| کاهش اولویت خودکار پردازش‌ها در بازی واقعی | ⚪ اندازه‌گیری‌نشده — در آزمون `auto_optimize=false` بود |
| حالت‌های Safe / Advanced و اقدامات دستی UI | ⚪ اندازه‌گیری‌نشده |
| بازیابی پس از کرش در اجرای واقعی | ⚪ اندازه‌گیری‌نشده (منطق و آزمون واحد موجود است) |
| اجرا با شبکهٔ غیرفعال / Firewall | ⚪ اندازه‌گیری‌نشده |
| بازی‌های دیگر، ویندوز ۱۰، سخت‌افزار دیگر | ⚪ اندازه‌گیری‌نشده — فقط `SCRAPSCRAP` روی یک سیستم آزمایش شد |
| امضای Authenticode | ❌ انجام نشده — فایل‌ها امضا نشده‌اند |
| Runtime ثابت WebView2 همراه بسته + قاعدهٔ Firewall | ❌ پیاده‌سازی نشده (کار آینده) |
| پاک‌سازی اجباری RAM، سقف سخت CPU، `REALTIME`، تزریق DLL، تعلیق پردازش، تغییر سرویس/رجیستری | ❌ عمداً پشتیبانی نمی‌شود |

### محدودیت شبکهٔ WebView2 (مهم)

رابط کاربری از دارایی‌های جاسازی‌شده در خود برنامه و پروتکل داخلی Tauri بارگذاری می‌شود و کد برنامه هیچ اتصال اینترنتی ندارد؛ حساب آنلاین، سرویس ابری، CDN یا فونت از راه دور هم استفاده نمی‌شود. اما در پایش بلندمدت بیلد نهایی، پردازش اصلی Runtime وب‌ویو۲ حدود ۹ ثانیه پس از اجرا **۲ اتصال HTTPS پایدار** به Endpointهای Microsoft Azure (`40.98.16.134:443` و در اجرای دوم `40.104.62.162:443`، متعلق به AS8075 Microsoft) برقرار کرد. این اتصال‌ها با فلگ‌های `--disable-background-networking`، `--disable-component-update`، `--disable-domain-reliability`، `--disable-sync`، `--no-pings`، `--disable-breakpad` و `--host-resolver-rules` متوقف نشدند و با رفتار مستندشدهٔ جمع‌آوری داده‌های تشخیصی خود WebView2 هم‌خوانی دارند که از پشتهٔ شبکهٔ Chromium عبور نمی‌کند.

بنابراین این نسخه **«صفر اتصال شبکه» را ادعا نمی‌کند**؛ این ادعا در 0.1.0 **ناموفق** است. اجرای کاملاً بدون بستهٔ شبکه نیازمند Runtime ثابت WebView2 همراه با قاعدهٔ Firewall (یا رندرر دیگر) است که پیاده‌سازی نشده است. جزئیات: [docs/reports/Offline-Test-Report.txt](docs/reports/Offline-Test-Report.txt)

### <a id="سربار-خود-برنامه"></a>سربار خود برنامه

| اندازه‌گیری | نتیجه |
|---|---|
| درخت پردازش برنامه در بیکاری گرم (پیش‌فرض، ۷ پردازش؛ ریشه ۳۷٫۲ مگابایت) | **۴۰۳٫۴ مگابایت** Working Set، **۸٫۵۹٪** از کل CPU سیستم ۴ رشته‌ای |
| درخت برنامه در بیکاری با پنجرهٔ باز (فاز App-Open) | ۳۹۲٫۲۴ مگابایت، ۱۲٫۵٪ از کل CPU |
| درخت برنامه در طول بازی (میانگین ۳ نوبت) | ۴۲۰٫۸۷ مگابایت، ۸٫۴۲٪ از کل CPU |

این سربار باید در سیستم‌های کم‌حافظه لحاظ شود. منبع: [App-Idle-Overhead.json](docs/reports/App-Idle-Overhead.json) و [Performance-Benchmark.json](docs/reports/Performance-Benchmark.json)

### <a id="سختافزار-آزمون"></a>سخت‌افزار آزمون

- پردازنده: Intel Core i5-6500 (۴ هسته / ۴ رشته)
- حافظه: ۱۵٫۹۶ گیگابایت (Micron 16GB @ 2133)
- مادربورد: ASRock H110 Pro BTC+
- ذخیره‌سازی: Lexar SSD NS100 512GB
- سیستم‌عامل: Windows 11 Pro x64 (10.0.26300)
- کارت گرافیک: WMI آن را `Radeon RX 580 Series` با `AdapterRAM` برابر ۴٫۰۰ گیگابایت گزارش می‌کند، در حالی که `dxdiag` حافظهٔ اختصاصی ۸۱۷۰ مگابایت را نشان می‌دهد (کارت از ردهٔ ۸ گیگابایتی؛ شریک تجاری دقیق برد تأیید نشده). این اختلاف در گزارش‌ها صادقانه ذکر شده است.

گزارش کامل سخت‌افزار: [docs/reports/Hardware-Report.txt](docs/reports/Hardware-Report.txt)

## 💾 داده‌ها و حذف نصب

ترتیب انتخاب مسیر داده: `RASTI_DATA_DIR` ← `D:\RastiBoost\data` ← `%LOCALAPPDATA%\RastiBoost\data` ← `%USERPROFILE%\RastiBoost\data` (اولین مسیر قابل‌نوشتن انتخاب می‌شود). در حالت پرتابل (وجود فایل `portable.flag` کنار برنامه) داده‌ها در `<پوشهٔ برنامه>\data` ذخیره می‌شوند.

- `rasti.db` — پایگاه دادهٔ SQLite (تنظیمات، پروفایل‌ها، بازی‌ها، Sessionها، ژورنال تغییرات، لاگ‌ها، بنچمارک‌ها)
- `config.json` — نسخهٔ خوانای تنظیمات
- `power_plan.restore` — طرح انرژی قبلی در طول Session فعال بازی
- `logs/` — لاگ‌های Tracing
- `webview2\EBWebView` — کش و دادهٔ WebView2 (در نصب عادی: `D:\RastiBoost\data\webview2\EBWebView`)

هر دو نصب‌کننده هنگام حذف، فایل‌های برنامه و شورتکات‌ها را پاک می‌کنند اما پوشهٔ `data` و پایگاه دادهٔ کاربر را **حفظ** می‌کنند؛ حذف کامل داده‌ها باید آگاهانه و دستی انجام شود. برای حذف کامل، پس از Uninstall پوشهٔ `D:\RastiBoost\data` را خودتان پاک کنید.

## 🔨 ساخت از سورس

نیازمندی‌ها: Node.js 20+، Rust stable (1.80+)، یک Linker (توصیه‌شده: MSVC Build Tools) و WebView2 Runtime برای اجرا.

```powershell
npm install
npm run build                  # tsc --noEmit + vite build → dist/
cargo test -p rasti-core       # 53 unit tests
cargo build -p rasti-boost --release
```

- خروجی Cargo در `target\release\` (یا با پیکربندی gnullvm در `target\x86_64-pc-windows-gnullvm\release\`) با نام `rasti-boost.exe` ساخته می‌شود؛ نصب‌کننده‌ها آن را به‌صورت `RastiBoost.exe` همراه با `WebView2Loader.dll` بسته‌بندی می‌کنند. UI از `dist/` جاسازی‌شده بارگذاری می‌شود، بنابراین اول باید `npm run build` اجرا شود.
- **`custom-protocol`** در `src-tauri/Cargo.toml` به‌صورت Feature پیش‌فرض فعال است؛ بدون آن بیلد Release به‌جای UI جاسازی‌شده سراغ `http://127.0.0.1:5173` می‌رود.
- **پیکربندی `.cargo/config.toml` مخصوص همین سیستم است** (مسیرهای `D:/rustiboost/.tools/llvm-mingw`) و توسط Git نادیده گرفته می‌شود. برای ساخت با MSVC نیازی به آن نیست. اگر می‌خواهید با زنجیرهٔ ابزار پرتابل `llvm-mingw` و هدف `x86_64-pc-windows-gnullvm` بسازید، `.cargo/config.toml.example` را به `.cargo/config.toml` کپی و مسیرها را اصلاح کنید (`rustup target add x86_64-pc-windows-gnullvm`). هدف `x86_64-pc-windows-gnu` با این ابزار در زمان اجرا کرش می‌کرد و استفاده نمی‌شود.
- نصب‌کننده‌های 0.1.0 با `installer/RastiBoost.nsi` (makensis) و `installer/RastiBoost.wxs` (WiX 3.14.1) ساخته شدند. `cargo tauri build` (Tauri CLI) نیز گزینهٔ جایگزین برای ساخت بسته‌ها است.
- معماری، جریان‌های کد و چک‌لیست افزودن قابلیت: [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)

## 📁 ساختار مخزن

```
rasti-boost/
├─ crates/rasti-core/          # منطق سیستمی خالص Rust، بدون وابستگی به Tauri
│  ├─ src/winapi.rs            # اتصال خام به Windows API (windows-sys + link!)
│  ├─ src/process_manager.rs   # شمارش پردازش‌ها + محاسبهٔ CPU٪
│  ├─ src/process_classifier.rs / process_protection.rs
│  ├─ src/cpu_optimizer.rs     # ساخت Plan برای Safe/Balanced/Advanced
│  ├─ src/ram_manager.rs       # heuristic تشخیص نشت حافظه
│  ├─ src/overlay_detector.rs / game_detector.rs
│  ├─ src/restoration_engine.rs # ژورنال + بازگردانی امن
│  ├─ src/power_plan.rs        # سوئیچ و بازگردانی طرح انرژی ویندوز
│  ├─ src/telemetry.rs         # PDH + شمارنده‌های سیستم
│  ├─ src/database.rs          # SQLite
│  ├─ src/configuration.rs     # مسیر داده + config.json اتمیک
│  ├─ src/engine.rs            # هماهنگ‌کنندهٔ همه‌چیز
│  └─ src/security.rs          # اعتبارسنجی ورودی (PID، مسیر، اولویت)
├─ src-tauri/                  # پوستهٔ Tauri 2: فرمان‌ها، سینی سیستم، حلقهٔ پایش
├─ src/                        # رابط کاربری React 19 + TypeScript + Tailwind 4
│  ├─ pages/                   # ۱۰ صفحه
│  ├─ components/              # چیدمان + اجزای UI
│  ├─ i18n/                    # دیکشنری فارسی/انگلیسی
│  └─ services/                # پوشش تایپ‌دار IPC (+ Mock فقط برای مرورگر)
├─ installer/                  # RastiBoost.nsi (NSIS) و RastiBoost.wxs (WiX)
├─ examples/profiles/          # نمونهٔ پروفایل‌ها
├─ scripts/gen-icons.mjs       # تولیدکنندهٔ PNG/ICO بدون وابستگی
├─ docs/                       # مستندات، مقاله، گزارش‌ها و اسکرین‌شات
├─ .cargo/config.toml.example  # نمونهٔ پیکربندی llvm-mingw
└─ CHANGELOG.md
```

## 📚 مستندات، مقاله و گزارش‌ها

- **نصب:** [docs/INSTALLATION-FA.md](docs/INSTALLATION-FA.md) · [docs/INSTALLATION-EN.md](docs/INSTALLATION-EN.md)
- **توسعه:** [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)
- **آزمون‌ها:** [docs/TESTING.md](docs/TESTING.md) — ۵۳ آزمون واحد در ۱۲ ماژول (`process_protection`، `process_classifier`، `cpu_optimizer`، `power_plan`، `ram_manager`، `benchmark_engine`، `restoration_engine`، `database`، `configuration`، `security`، `overlay_detector`، `game_detector`)
- **تغییرات نسخه:** [CHANGELOG.md](CHANGELOG.md)
- **مقالهٔ علمی:** [docs/paper/RastiBoost-Academic-Paper.pdf](docs/paper/RastiBoost-Academic-Paper.pdf) · [Markdown](docs/paper/RastiBoost-Academic-Paper.md) — ۲۷ بخش، ۱۰ جدول و ۶ قطعه کد مبتنی بر کد واقعی و داده‌های اندازه‌گیری‌شده
- **گزارش‌ها:**
  - [گزارش سخت‌افزار](docs/reports/Hardware-Report.txt)
  - [گزارش آزمون برنامه و نصب‌کننده‌ها](docs/reports/Application-Test-Report.txt)
  - [گزارش UI محلی و مشاهدهٔ شبکه](docs/reports/Offline-Test-Report.txt)
  - [گزارش قبل/بعد بازی SCRAPSCRAP (PDF)](docs/reports/Game-Before-After-Report/SCRAPSCRAP-Before-After-Report.pdf)
  - [بنچمارک خام (CSV)](docs/reports/Performance-Benchmark.csv) · [خلاصهٔ بنچمارک (JSON)](docs/reports/Performance-Benchmark.json) · [سربار بیکاری](docs/reports/App-Idle-Overhead.json)
  - [اسکریپت تکرار بنچمارک](docs/reports/run_benchmark.ps1) · [اسکریپت بازتولید گزارش بازی](docs/reports/Game-Before-After-Report/build_game_report.ps1)

## 🇬🇧 English summary

**RASTI BOOST 0.1.0** is a standalone Windows desktop application (Tauri 2 + Rust + React 19/TypeScript, SQLite persistence) that monitors system resources while you play, explains which processes compete with the game, and makes small, reversible changes: lowering the priority of *approved* background apps/overlays during a game session and automatically switching the Windows power plan to *High performance* while playing and restoring it afterwards. Every priority change is journaled before it is applied and verified by PID + creation time on restore. It deliberately does **not** do fake RAM cleaning, hard CPU quotas, process suspension, DLL injection, service/registry tweaks or `REALTIME` priority.

- **Verified on Windows 11 Pro x64 (i5-6500, 16 GB RAM):** embedded-UI release build with no local dev server and no console window; NSIS and MSI install/uninstall preserving user data; portable launch; automatic detection of `SCRAPSCRAP`; automatic power-plan switch to `High performance` in 3/3 rounds and automatic restore to `Balanced` after each game exit; `cargo test -p rasti-core` → **53 passed, 0 failed**; `npm run build` passed.
- **Not achieved / not supported:** strict "zero network connections" for the WebView2-based UI — the WebView2 Runtime main process opens **2 persistent HTTPS connections to Microsoft Azure endpoints** about 9 s after launch even with Chromium background-networking flags; no Authenticode code signing; no bundled WebView2 runtime; no RAM cleaning, CPU quota, `REALTIME`, suspension or injection.
- **Not measured (NOT TESTED):** FPS, 1% Low FPS and frame time (no frame-capture source); automatic priority lowering in a live game session (`auto_optimize=false` by default); Safe/Advanced modes and manual UI actions; crash-recovery in a live run; other games, Windows 10 or other hardware; network-disabled/firewall-blocked runs.
- **SCRAPSCRAP benchmark (3 rounds × 6 samples before/after):** `% Processor Performance` 102.54% → 103.81% (+1.27 pp); total CPU load 72.93% → 64.31%; free RAM 6745.81 → 6158.74 MB (**−587.07 MB**); game working set 1858.82 → 2308.74 MB (**+24.20%**); processes 231.06 → 236.44. **No RAM reduction was observed**, and the small CPU performance change is not sufficient to claim a gaming performance improvement.
- **Own overhead (warm idle):** process tree ~403.4 MB working set and ~8.59% of total CPU on the 4-thread test machine (7 processes, root 37.2 MB); in-game tree average ~420.87 MB and 8.42% CPU.
- **Binaries** are attached to the [v0.1.0 release](https://github.com/Mehdi138iimm/Rasti-Boost/releases/tag/v0.1.0). Reports, raw benchmark data, the academic paper (Persian) and the before/after game report are in [`docs/`](docs/).

## 📄 مجوز و نویسنده

- **نویسنده:** مهدی ([Mehdi138iimm](https://github.com/Mehdi138iimm))
- **مجوز:** [MIT](LICENSE)

این نرم‌افزار «همان‌طور که هست» (AS IS) ارائه می‌شود، بدون هیچ ضمانت صریح یا ضمنی. RASTI BOOST هرگز اولویت `REALTIME` اعمال نمی‌کند، هرگز Working Set را به‌زور خالی نمی‌کند و پیش از هر تغییر اولویت، ژورنال SQLite را می‌نویسد. این ابزار در نسخهٔ `0.1.0` آزمایشی است.
