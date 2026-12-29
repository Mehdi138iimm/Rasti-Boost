# طراحی، پیاده‌سازی و ارزیابی نرم‌افزار هوشمند مدیریت پردازش‌های پس‌زمینه با هدف بهینه‌سازی مصرف منابع سیستم هنگام اجرای بازی‌های ویدیویی (RASTI BOOST)

**عنوان انگلیسی:** *Design, Implementation, and Evaluation of an Intelligent Background Process Management Software for Optimizing System Resource Usage During Video Game Execution (RASTI BOOST)*

---

## ۱. صفحه عنوان و اطلاعات دانشجو

| مورد | مقدار |
|---|---|
| عنوان مقاله | طراحی، پیاده‌سازی و ارزیابی نرم‌افزار هوشمند مدیریت پردازش‌های پس‌زمینه با هدف بهینه‌سازی مصرف منابع سیستم هنگام اجرای بازی‌های ویدیویی (RASTI BOOST) |
| نام دانشجو | [نام و نام خانوادگی دانشجو] |
| شماره دانشجویی | [شماره دانشجویی] |
| دانشگاه | [نام دانشگاه] |
| دانشکده / گروه | [نام دانشکده یا گروه آموزشی] |
| نام درس | [نام درس] |
| نام استاد | [نام استاد] |
| تاریخ ارائه | [تاریخ] |
| نام نرم‌افزار | RASTI BOOST — Smart Gaming Resource Optimizer |
| نسخه مورد بررسی | 0.1.0 |
| تاریخ تدوین و آزمون | 2026-12-25 |
| نوع سند | مقاله علمی مبتنی بر سورس‌کد واقعی و اندازه‌گیری میدانی |

> **توجه:** اطلاعات هویتی دانشجو، دانشگاه، درس، استاد و تاریخ به‌صورت جای‌نگهدار `[...]` درج شده و باید توسط نویسنده تکمیل شود. هیچ‌یک از این اطلاعات به‌صورت حدسی پر نشده است.

---

## ۲. چکیده فارسی

اجرای بازی‌های ویدیویی روی رایانه‌های شخصی به تخصیص پایدار پردازنده، حافظه و دیسک وابسته است. در ویندوز، پردازش‌های پس‌زمینه، به‌روزرسان‌ها، مرورگرها و لایه‌های هم‌پوشان می‌توانند با بازی بر سر زمان‌بندی CPU رقابت کنند. بسیاری از ابزارهای تجاری «بهینه‌ساز» نیز با ادعاهایی مانند پاک‌سازی اجباری RAM یا افزایش تضمینی FPS، تغییراتی اعمال می‌کنند که ممکن است با ایجاد خطای صفحه (Page Fault) وضعیت را بدتر کنند. مسئله اصلی این پژوهش، ساخت و ارزیابی سامانه‌ای است که به‌جای دخالت کورکورانه، تغییرات را قابل توضیح، قابل ثبت و قابل بازگشت نگه دارد.

در این مقاله، نرم‌افزار **RASTI BOOST** نسخه `0.1.0` بر پایه سورس‌کد واقعی و داده‌های اندازه‌گیری‌شده بررسی می‌شود. این نرم‌افزار از یک هسته بومی Rust (`crates/rasti-core`)، پوسته دسکتاپ Tauri 2 و رابط کاربری React/TypeScript تشکیل شده است. سازوکارهای اصلی آن شامل فهرست‌برداری پردازش‌ها با ToolHelp32 و Win32، طبقه‌بندی و حفاظت از پردازش‌های حیاتی و ضدتقلب، کاهش اولویت قابل بازگشت با ژورنال SQLite، پایش نشت احتمالی RAM بدون EmptyWorkingSet، تشخیص خودکار بازی و سوئیچ خودکار طرح انرژی ویندوز است.

ارزیابی نهایی شامل ۵۳ تست واحد موفق، ساخت و آزمون نصب‌کننده NSIS، نصب‌کننده MSI ساخته‌شده با WiX، نسخه پرتابل، اجرای مستقل با UI جاسازی‌شده و یک بنچمارک واقعی سه‌نوبته روی بازی `SCRAPSCRAP` بود. در هر سه نوبت، تشخیص بازی، سوئیچ از `Balanced` به `High performance` و بازگشت خودکار به `Balanced` پس از خروج بازی مشاهده شد. میانگین شاخص `% Processor Performance` از `102.54%` به `103.81%` رسید (افزایش ۱٫۲۷ واحد درصدی) اما میانگین RAM آزاد از `6745.81 MB` به `6158.74 MB` کاهش یافت (۵۸۷٫۰۷ مگابایت کمتر) و هیچ کاهشی در مصرف RAM مشاهده نشد. مصرف درخت پردازش‌های خود برنامه در حالت آماده‌به‌کار حدود `403.4 MB` و `8.59%` از کل CPU یک سیستم چهاررشته‌ای بود. FPS، 1% Low FPS و Frame Time به دلیل نبود منبع ضبط فریم اندازه‌گیری نشدند و هیچ عدد فرضی برای آن‌ها گزارش نمی‌شود. همچنین مشخص شد Runtime وب‌ویو۲ پس از حدود ۹ ثانیه دو اتصال HTTPS پایدار به Endpointهای Microsoft Azure برقرار می‌کند؛ بنابراین ادعای «صفر اتصال شبکه» مطرح نمی‌شود. نتیجه کلی این است که سازوکارهای مهندسی و بازگشت‌پذیری با شواهد محدود تأیید شدند، اما نسخه `0.1.0` یک افزایش‌دهنده اثبات‌شده FPS یا کاهش‌دهنده RAM نیست و برای دستیابی به ارزیابی عملکردی کامل به ابزار اندازه‌گیری فریم و آزمون‌های کنترل‌شده‌تر نیاز دارد.

---

## ۳. کلمات کلیدی

- **کلمات کلیدی فارسی:** بهینه‌سازی منابع سیستم، مدیریت پردازش‌های پس‌زمینه، بازی‌های ویدیویی، ویندوز، طرح انرژی، اولویت زمان‌بندی پردازنده، مدیریت حافظه، Rust، Tauri، بازگردانی خودکار تغییرات.
- **English Keywords:** System Resource Optimization, Background Process Management, Video Games, Microsoft Windows, Power Plan, CPU Scheduling Priority, Memory Diagnostics, Rust, Tauri, Reversible System Optimization.

---

## ۴. مقدمه

پیچیده‌تر شدن موتورهای بازی‌سازی و افزایش کیفیت بافت‌ها، نورپردازی و محاسبات فیزیکی باعث شده است بازی‌های ویدیویی به‌طور فزاینده‌ای به دسترسی پایدار و کم‌تأخیر به پردازنده و حافظه نیاز داشته باشند. در همین حال، کاربران معمولاً هم‌زمان از مرورگر وب، برنامه‌های پیام‌رسان، کلاینت‌های توزیع بازی، ابزارهای ضبط تصویر و لایه‌های هم‌پوشان استفاده می‌کنند. هر یک از این برنامه‌ها ممکن است چندین پردازش، رشته اجرایی و حافظه رزروشده داشته باشند و حتی در حالت کمینه نیز بخشی از منابع را اشغال کنند.

از دیدگاه سیستم‌عامل، زمان‌بند ویندوز تصمیم می‌گیرد کدام رشته در هر لحظه اجرا شود. برنامه‌های کاربری به‌طور پیش‌فرض در اولویت `NORMAL_PRIORITY_CLASS` اجرا می‌شوند و برنامه‌های پس‌زمینه نیز می‌توانند در همین سطح با بازی رقابت کنند. ابزارهای «بهینه‌ساز» مختلفی برای حل این مسئله معرفی شده‌اند، اما بخشی از آن‌ها به دلایل زیر قابل اتکا نیستند: پایان دادن به پردازش‌های سیستمی، خالی کردن اجباری Working Set حافظه، اعمال اولویت `REALTIME`، تغییر تنظیمات رجیستری بدون ثبت مقدار قبلی، و ارائه وعده‌های غیرقابل اندازه‌گیری مانند «افزایش تضمینی FPS».

این مقاله نرم‌افزار **RASTI BOOST** را نه بر اساس ادعاهای تبلیغاتی، بلکه بر اساس سورس‌کد واقعی موجود، تست‌های واحد، بسته‌های نهایی و اندازه‌گیری میدانی روی یک سیستم واقعی تحلیل می‌کند. نوآوری اصلی مورد ادعا، ترکیب سه اصل است: **شفافیت** در تصمیم‌گیری، **حفاظت** از پردازش‌های حیاتی و **بازگشت‌پذیری** تغییرات. در ادامه ابتدا مسئله و مبانی نظری بیان می‌شود، سپس معماری، الگوریتم‌ها و بخش‌هایی از کد واقعی ارائه می‌گردد و در نهایت نتایج آزمایش، از جمله نتایج منفی و محدودیت‌ها، صادقانه گزارش می‌شود.

---

## ۵. بیان مسئله

مسئله محوری این پژوهش را می‌توان در چهار محور خلاصه کرد:

1. **رقابت پردازش‌های پس‌زمینه با بازی:** به‌روزرسان‌ها، لانچرها، مرورگرها و لایه‌های هم‌پوشان می‌توانند در بازه‌های اوج بار، زمان پردازنده را مصرف کنند و موجب افزایش Frame Time یا افت‌های لحظه‌ای شوند. این اثر در سیستم‌های چهار هسته‌ای و حافظه‌های محدودتر محسوس‌تر است.
2. **خطر مداخله در پردازش‌های حیاتی:** بستن یا کاهش اولویت سرویس‌های ویندوز، برنامه‌های امنیتی و سرویس‌های ضدتقلب می‌تواند به ناپایداری سیستم، از دست رفتن داده یا قطع شدن بازی منجر شود.
3. **نبود شفافیت و بازگردانی در ابزارهای رایج:** بسیاری از ابزارها تغییرات را بدون ثبت وضعیت اولیه اعمال می‌کنند و در صورت خروج غیرمنتظره، سیستم در وضعیت تغییریافته باقی می‌ماند. این مسئله به‌ویژه درباره تنظیمات انرژی و اولویت پردازش‌ها مهم است.
4. **اندازه‌گیری‌نشدن واقعی اثر:** ادعای بهبود عملکرد بدون اندازه‌گیری FPS، Frame Time، مصرف RAM و بار CPU ارزش علمی ندارد. مسئله این پژوهش، ارائه یک تحلیل مبتنی بر داده واقعی و تفکیک صریح «آنچه تأیید شد» از «آنچه تأیید نشد» است.

---

## ۶. اهمیت و ضرورت پژوهش

اهمیت این پروژه در سه سطح مهندسی، آموزشی و کاربری قابل بیان است:

- **سطح مهندسی:** پیاده‌سازی یک سامانه دسکتاپ با معماری لایه‌ای، هسته قابل تست، پایگاه داده محلی، ژورنال تغییرات و منطق بازگردانی نشان می‌دهد چگونه می‌توان ابزارهای سیستمی را بدون تکیه بر رفتارهای مخرب طراحی کرد.
- **سطح علمی:** تفکیک میان «کاهش اولویت» به‌عنوان یک راهنمای زمان‌بندی (Scheduling Hint) و «سهمیه سخت پردازنده» (Hard Quota) از نظر مستندات ویندوز اهمیت دارد. تغییر اولویت به‌تنهایی تضمین‌کننده افزایش FPS نیست و باید اثر آن به‌صورت تجربی و با ابزار مناسب سنجیده شود.
- **سطح کاربری:** شفافیت در داده‌ها، حفظ داده‌های کاربر هنگام حذف نصب، عدم استفاده از پاک‌سازی اجباری RAM و امکان بازگشت خودکار طرح انرژی، اعتماد کاربر را نسبت به ابزار افزایش می‌دهد. در مقابل، ادعای «صفر اتصال شبکه» یا «افزایش تضمینی FPS» بدون شواهد کافی مطرح نشده است.

---

## ۷. اهداف اصلی و فرعی

### هدف اصلی

طراحی، پیاده‌سازی و ارزیابی نرم‌افزاری برای مدیریت هوشمند و قابل بازگشت پردازش‌های پس‌زمینه و طرح انرژی ویندوز هنگام اجرای بازی‌های ویدیویی، با تأکید بر ایمنی، شفافیت و اندازه‌گیری واقعی.

### اهداف فرعی

- تحلیل معماری، الگوریتم‌ها و قابلیت‌های واقعی نسخه `0.1.0` بر اساس سورس‌کد.
- پیاده‌سازی و راستی‌آزمایی سازوکارهای تشخیص بازی، حفاظت از پردازش‌ها، ژورنال تغییرات و سوئیچ طرح انرژی.
- ساخت بسته‌های نهایی قابل نصب (NSIS و MSI) و نسخه پرتابل برای ویندوز ۶۴ بیتی.
- اجرای تست‌های واحد و آزمون‌های نصب، حذف نصب، اجرای مستقل و بنچمارک واقعی روی بازی نصب‌شده.
- گزارش صریح وضعیت هر قابلیت در قالب وضعیت‌های استاندارد: `COMPLETED AND VERIFIED`، `IMPLEMENTED BUT NOT VERIFIED`، `FAILED`، `NOT SUPPORTED` و `NOT TESTED`.
- ارائه کد واقعی استخراج‌شده از پروژه همراه با توضیح فنی و مستندسازی محدودیت‌ها.

---

## ۸. پرسش‌ها و فرضیه‌های پژوهش

### پرسش‌های پژوهش

1. آیا نرم‌افزار می‌تواند بازی در حال اجرا را به‌صورت خودکار تشخیص دهد و طرح انرژی ویندوز را در شروع و پایان جلسه به‌درستی تغییر دهد و بازگرداند؟
2. آیا اجرای نرم‌افزار در آزمون واقعی موجب کاهش مصرف RAM، کاهش تعداد پردازش‌ها یا کاهش بار CPU می‌شود؟
3. آیا شاخص‌های کارایی پردازنده بهبود معناداری نشان می‌دهند و آیا می‌توان ادعای افزایش FPS کرد؟
4. آیا نرم‌افزار مستقل از سرور توسعه و بدون نیاز به اینترنت اجرا می‌شود و آیا اتصال شبکه‌ای برقرار می‌کند؟
5. آیا تغییرات اعمال‌شده قابل ثبت، محافظت‌شده و قابل بازگشت هستند؟

### فرضیه‌ها یا انتظارهای اولیه

- **H1:** تشخیص خودکار بازی و سوئیچ/بازگردانی طرح انرژی در محیط واقعی کار می‌کند.
- **H2:** اجرای ابزار لزوماً مصرف کل RAM را کاهش نمی‌دهد؛ زیرا خود برنامه و Runtime رابط کاربری نیز حافظه و CPU مصرف می‌کنند.
- **H3:** کاهش اولویت پردازش‌ها یک راهنمای زمان‌بندی است و بدون اندازه‌گیری Frame Time نمی‌توان افزایش FPS را نتیجه گرفت.
- **H4:** رابط مبتنی بر WebView2 ممکن است مستقل از کد برنامه، اتصال‌های شبکه‌ای مختص Runtime خود ایجاد کند.

این انتظارها در بخش نتایج با داده‌های واقعی مقایسه می‌شوند. H1 تأیید شد؛ H2 در آزمون حاضر تأیید شد (RAM آزاد کاهش یافت)؛ H3 و H4 نیز با شواهد واقعی هم‌راستا بودند.

---

## ۹. مبانی نظری: مدیریت پردازش‌ها و زمان‌بندی در ویندوز

در ویندوز، هر برنامه در حال اجرا با یک **Process** نمایش داده می‌شود که مالک فضای آدرس مجازی، هندل‌های منابع و دست‌کم یک **Thread** است. زمان‌بند ویندوز از ۳۲ سطح اولویت (۰ تا ۳۱) استفاده می‌کند و برنامه‌های حالت کاربر عمدتاً از طریق کلاس‌های اولویت زیر کنترل می‌شوند:

- `IDLE_PRIORITY_CLASS`: اجرا فقط زمانی که سیستم بیکار است.
- `BELOW_NORMAL_PRIORITY_CLASS`: اولویت کمتر از برنامه‌های عادی؛ مناسب برای کارهای کمکی پس‌زمینه.
- `NORMAL_PRIORITY_CLASS`: اولویت پیش‌فرض اکثر برنامه‌ها.
- `ABOVE_NORMAL_PRIORITY_CLASS` و `HIGH_PRIORITY_CLASS`: اولویت‌های بالاتر.
- `REALTIME_PRIORITY_CLASS`: بالاترین سطح که می‌تواند با کارهای حیاتی سیستم رقابت کند و منجر به ناپایداری شود.

نکته کلیدی در مستندات مایکروسافت این است که **تغییر Priority Class یک راهنمای زمان‌بندی است، نه یک محدودیت سخت مصرف CPU**. اگر هیچ رشته با اولویت بالاتری نیاز به پردازنده نداشته باشد، یک پردازش `BELOW_NORMAL` نیز می‌تواند از ظرفیت آزاد استفاده کند؛ اما به محض نیاز بازی با اولویت بالاتر، زمان‌بند ویندوز حق اجرای بیشتری به آن می‌دهد. برای اعمال سهمیه سخت روی پردازش‌های از قبل موجود، باید از Job Object و کنترل `CpuRate` استفاده کرد که در این پروژه برای پردازش‌های شخص ثالث عمداً پیاده‌سازی نشده است.

طرح انرژی ویندوز (Power Plan) نیز بر سیاست‌های فرکانس پردازنده، پارک شدن هسته‌ها و تأخیر پاسخ‌دهی اثر می‌گذارد. طرح `Balanced` تعادل مصرف انرژی و کارایی را دنبال می‌کند، در حالی که `High performance` معمولاً اجازه می‌دهد پردازنده سریع‌تر به فرکانس‌های بالاتر برسد و هسته‌های پارک‌شده کمتری داشته باشد. اثر این تغییر به پردازنده، خنک‌کننده، بار کاری و سیاست‌های سیستم وابسته است و باید اندازه‌گیری شود.

---

## ۱۰. تأثیر پردازش‌های پس‌زمینه بر عملکرد بازی

پردازش‌های پس‌زمینه از چهار مسیر می‌توانند بر اجرای بازی اثر بگذارند:

1. **رقابت پردازنده (CPU Contention):** ایجاد وقفه‌های کوتاه در رشته‌های اصلی رندر یا منطق بازی که می‌تواند Frame Time را افزایش دهد و در شاخص 1% Low FPS ظاهر شود.
2. **فشار حافظه (Memory Pressure):** اشغال حافظه فیزیکی توسط برنامه‌های جانبی و کاهش فضای آزاد برای کش فایل‌ها و بافت‌های بازی که در صورت کمبود RAM به Paging روی SSD یا دیسک منجر می‌شود.
3. **ورودی/خروجی دیسک و شبکه:** به‌روزرسانی‌های پس‌زمینه، همگام‌سازی ابری یا دانلود مداوم می‌توانند پهنای باند دیسک و شبکه را مصرف کنند.
4. **لایه‌های هم‌پوشان (Overlays):** برنامه‌هایی که در خط لوله گرافیکی (DirectX/Vulkan) تزریق می‌شوند یا در حافظه بازی دخالت می‌کنند، می‌توانند سربار CPU/GPU و ریسک ناسازگاری با ضدتقلب ایجاد کنند.

با این حال، در سیستمی که RAM کافی و هسته‌های آزاد دارد، بستن یا کاهش اولویت چند پردازش کم‌مصرف لزوماً میانگین FPS را افزایش نمی‌دهد. بنابراین ارزیابی علمی باید شاخص‌های CPU، RAM، تعداد پردازش‌ها و در صورت امکان Frame Time را جداگانه اندازه‌گیری کند و از نتیجه‌گیری علّی شتاب‌زده پرهیز کند. علاوه بر این، خود ابزار بهینه‌ساز نیز بخشی از بار سیستم است و باید مصرف آن در تحلیل لحاظ شود.

---

## ۱۱. مدیریت حافظه RAM و پردازنده CPU

در RASTI BOOST برای هر پردازش، شاخص‌های حافظه از طریق Win32 و ساختار `PROCESS_MEMORY_COUNTERS` خوانده می‌شوند:

- **Working Set:** بخشی از صفحات حافظه مجازی که در حال حاضر در RAM فیزیکی قرار دارد.
- **Private Commit / Private Bytes:** حافظه‌ای که به‌صورت اختصاصی برای پردازش رزرو و متعهد شده و با سایر پردازش‌ها مشترک نیست.

در ماژول `ram_manager.rs` هیچ تابع «پاک‌سازی RAM» یا فراخوانی `EmptyWorkingSet` وجود ندارد. دلیل این تصمیم صریح است: تخلیه اجباری Working Set باعث می‌شود ویندوز هنگام نیاز مجدد برنامه، صفحات را با هزینه Page Fault از حافظه ثانویه بازیابی کند و ممکن است افت فریم لحظه‌ای ایجاد کند. در عوض، نرم‌افزار روند رشد حافظه را در بازه‌های حداقل ۴۵ ثانیه پایش می‌کند و در صورت رشد حداقل ۶۴ مگابایت و حداقل ۱۵ درصد، آن هم به‌صورت عمدتاً صعودی، هشدار «نشت احتمالی حافظه» (`leak_suspected`) صادر می‌کند. این قابلیت یک Heuristic است و ادعای تشخیص قطعی نشت را ندارد.

در بخش پردازنده، هدف اصلی کاهش اولویت پردازش‌های پس‌زمینه مجاز به `BELOW_NORMAL` است. اولویت `REALTIME` صریحاً رد می‌شود و بازی‌ها و پردازش‌های حیاتی هرگز هدف کاهش اولویت قرار نمی‌گیرند. همان‌طور که گفته شد، این تغییر یک راهنمای زمان‌بندی است. در آزمون واقعی این پژوهش نیز مشخص شد که سربار خود رابط کاربری می‌تواند قابل توجه باشد؛ بنابراین «بهینه‌سازی» بدون در نظر گرفتن هزینه خود ابزار ناقص است.

---

## ۱۲. معرفی نرم‌افزار RASTI BOOST

**RASTI BOOST** یک نرم‌افزار دسکتاپ ویندوز با عنوان *Smart Gaming Resource Optimizer* است که برای پایش بلادرنگ منابع، طبقه‌بندی پردازش‌ها، تشخیص خودکار بازی‌ها، مدیریت طرح انرژی و مدیریت قابل بازگشت پردازش‌های پس‌زمینه طراحی شده است. ویژگی‌های شاخص نسخه `0.1.0` عبارت‌اند از:

- رابط کاربری دوزبانه فارسی (راست‌به‌چپ) و انگلیسی با فونت محلی Vazirmatn.
- ذخیره‌سازی محلی داده‌ها و لاگ‌ها به‌صورت پیش‌فرض در `D:\RastiBoost\data`، قابل بازنویسی با `RASTI_DATA_DIR`.
- حالت پرتابل: وجود فایل `portable.flag` در کنار برنامه، مسیر داده و کش WebView2 را به `<پوشه برنامه>\data` منتقل می‌کند.
- سه حالت عملیاتی: `Safe` (صرفاً پایش)، `Balanced` و `Advanced`.
- تنظیمات پیش‌فرض: حالت `Balanced`، `auto_optimize = false` و `require_approval = true`. یعنی اعمال خودکار تغییر اولویت پردازش‌ها در حالت پیش‌فرض خاموش است و اقدامات حساس باید توسط کاربر تأیید شوند.
- خروجی‌های نصب: نصب‌کننده NSIS، نصب‌کننده MSI ساخته‌شده با WiX 3.14.1 و نسخه پرتابل ZIP.
- نبود کد شبکه‌ای در برنامه و بارگذاری UI از دارایی‌های جاسازی‌شده؛ با این حال Runtime وب‌ویو۲ دارای اتصال‌های تشخیصی مستقل است که در بخش نتایج گزارش شده است.

---

## ۱۳. فناوری‌ها و ابزارهای پیاده‌سازی

بر اساس فایل‌های `Cargo.toml`، `package.json`، `tauri.conf.json` و خروجی ساخت، فناوری‌های واقعی پروژه عبارت‌اند از:

| لایه | فناوری یا کتابخانه | نسخه یا محدوده | نقش در پروژه |
|---|---|---|---|
| هسته بومی | Rust (`crates/rasti-core`) | Edition 2021 | پایش، طبقه‌بندی، حفاظت، بهینه‌سازی، بازیابی |
| فراخوانی Win32 | `windows-sys` | 0.101 | ToolHelp32، PDH، Registry، WinTrust و Threading |
| تله‌متری سیستم | `sysinfo` | 0.40 | بار کلی CPU، RAM، دیسک و شبکه |
| پایگاه داده | `rusqlite` با `bundled` | 0.44 | SQLite برای تنظیمات، بازی‌ها، پروفایل‌ها، نشست‌ها، ژورنال |
| زمان‌بندی ناهمگام | `tokio` | 1 | پشتیبانی runtime در پوسته |
| سریال‌سازی | `serde` و `serde_json` | 1 | تبادل داده بین Rust و TypeScript |
| پوسته دسکتاپ | Tauri | 2 (در ساخت 2.13.1) | پنجره، دستورات IPC، Tray، Dialog |
| رابط کاربری | React و TypeScript | React 19 و TypeScript 5.7 | صفحات داشبورد و مدیریت |
| مدیریت وضعیت | Zustand | 5 | Snapshot، تاریخچه، تنظیمات و اعلان‌ها |
| نمودار و استایل | Recharts و Tailwind CSS | 3 و 4 | نمودار زنده و طراحی واکنش‌گرا |
| باندلینگ UI | Vite | 7 | Typecheck و ساخت خروجی `dist/` |
| نصب‌کننده ویندوز | NSIS و WiX | NSIS محلی و WiX 3.14.1 | ساخت Setup و MSI |
| زنجیره ساخت Rust | GNU gnullvm با `rust-lld` | stable | ساخت Release روی ویندوز |

نکته فنی مهم: برای جلوگیری از خطای لینک‌دهنده GNU در برخی مراحل ساخت، از `RUSTC_WRAPPER` مبتنی بر `rust-lld` استفاده شد. پروفایل Release روی `opt-level = 2`، `lto = false` و `strip = "debuginfo"` تنظیم شده است تا باینری روی هدف `x86_64-pc-windows-gnullvm` پایدار اجرا شود.

---

## ۱۴. معماری نرم‌افزار

معماری RASTI BOOST بر جداسازی منطق سیستمی از لایه نمایش استوار است:

- **`crates/rasti-core`:** کتابخانه مستقل Rust شامل تمام منطق سیستم، پایگاه داده، امنیت، پایش، بهینه‌سازی، طرح انرژی و بازیابی. این لایه به Tauri وابسته نیست و تست‌های واحد مستقل دارد.
- **`src-tauri`:** پوسته نازک Tauri شامل دستورات `#[tauri::command]`، اعتبارسنجی ورودی، حلقه پس‌زمینه ارسال رویدادهای `snapshot` و `game-event`، مدیریت Tray و فراخوانی `restore_all()` هنگام خروج. در تابع `run()` نیز متغیر `WEBVIEW2_USER_DATA_FOLDER` روی مسیر داده محلی تنظیم می‌شود.
- **`src/`:** رابط کاربری React در ۱۰ صفحه: `Dashboard`، `Processes`، `CpuOptimizer`، `RamManager`، `Overlays`، `GameLibrary`، `Profiles`، `Benchmark`، `HistoryPage` و `SettingsPage`.

```text
+------------------------------------------------------------------+
|  UI: React + TypeScript + Zustand (src/)                          |
|  Dashboard, Processes, CPU, RAM, Overlays, Games, Profiles, ...  |
|  src/services/api.ts  ---> invoke / listen                        |
+------------------------------+-----------------------------------+
                               |
+------------------------------v-----------------------------------+
|  Desktop Shell: src-tauri (Tauri 2)                               |
|  Tauri Commands, Validation, Monitor Loop, System Tray            |
|  WEBVIEW2_USER_DATA_FOLDER -> local data dir                      |
+------------------------------+-----------------------------------+
                               |
+------------------------------v-----------------------------------+
|  Native Core: crates/rasti-core (Rust)                            |
|  Engine (engine.rs)                                               |
|   +-- process_manager / process_classifier / process_protection   |
|   +-- telemetry (CPU, RAM, GPU, Disk, Net)                        |
|   +-- game_detector / overlay_detector                            |
|   +-- cpu_optimizer / ram_manager                                 |
|   +-- restoration_engine / power_plan                             |
|   +-- database (SQLite) / benchmark_engine / winapi               |
+------------------------------------------------------------------+
```

ماژول‌های اصلی هسته و مسئولیت آن‌ها:

| ماژول | مسئولیت |
|---|---|
| `engine.rs` | هماهنگی چرخه پایش، تشخیص بازی، ساخت طرح، اعمال و بازیابی |
| `process_manager.rs` | فهرست‌برداری پردازش‌ها و مشخصات آن‌ها |
| `process_classifier.rs` | طبقه‌بندی پردازش‌ها بر اساس نام، مسیر و ویژگی‌ها |
| `process_protection.rs` | حفاظت از پردازش‌های حیاتی، امنیتی و ضدتقلب |
| `cpu_optimizer.rs` | ساخت طرح کاهش اولویت و انتخاب اهداف مجاز |
| `ram_manager.rs` | پایش روند حافظه و هشدار نشت احتمالی |
| `game_detector.rs` | تشخیص بازی‌های در حال اجرا و انتخاب بازی فعال |
| `overlay_detector.rs` | شناسایی لایه‌های هم‌پوشان شناخته‌شده |
| `restoration_engine.rs` | ثبت ژورنال، اعمال تغییر اولویت و بازگردانی ایمن |
| `power_plan.rs` | سوئیچ و بازگردانی طرح انرژی ویندوز |
| `telemetry.rs` | جمع‌آوری شاخص‌های CPU، RAM، GPU، دیسک و شبکه |
| `database.rs` | migrations و عملیات CRUD روی SQLite |
| `benchmark_engine.rs` | ساختار نمونه‌های بنچمارک و آماده‌سازی خروجی |
| `security.rs` | اعتبارسنجی PID، نام پردازش و مسیر |
| `winapi.rs` | لایه FFI برای Win32 API |

---

## ۱۵. تشریح الگوریتم عملکرد برنامه

چرخه اصلی در `Engine::tick` اجرا می‌شود و پس از جمع‌آوری داده‌ها، `Engine::advance_game_state` وضعیت بازی را بررسی می‌کند. خلاصه جریان کنترل به‌صورت زیر است:

```text
[Engine::tick]
   |
   +--> فهرست‌برداری پردازش‌ها (ToolHelp32 + Process Accounting)
   +--> جمع‌آوری تله‌متری (CPU / RAM / GPU / Disk / Network / Thermal)
   +--> تشخیص اورلی‌های فعال و تحلیل روند رشد RAM
   +--> ذخیره Snapshot تازه در inner.processes
   |
   +--> [advance_game_state]
          |
          +--> تشخیص بازی‌های در حال اجرا (game_detector::detect_running_games)
          |
          +--> آیا بازی فعال قبلی بسته شده است؟
          |       بله --> restore_all_pending(db)
          |               power_plan::restore_previous()
          |               پایان نشست در SQLite + رویداد ended
          |
          +--> آیا بازی جدیدی شروع شده است؟
                  بله --> [begin_session]
                            انتخاب پروفایل و حالت
                            ساخت طرح با build_plan_inner
                            ثبت شروع نشست
                            اگر mode != Safe: سوئیچ به High performance
                            اگر auto_optimize && !require_approval:
                                اعمال آیتم‌های approved=true
                                نگه‌داشتن آیتم‌های حساس در pending_plan
```

مراحل کلیدی الگوریتم:

1. **فهرست‌برداری و تله‌متری:** پردازش‌ها با ToolHelp32 و APIهای Win32 فهرست می‌شوند و شاخص‌های کلی سیستم از `sysinfo` و در صورت پشتیبانی درایور از PDH خوانده می‌شوند.
2. **طبقه‌بندی و حفاظت:** هر پردازش بر اساس نام، مسیر و ویژگی‌ها طبقه‌بندی می‌شود و قواعد حفاظتی مشخص می‌کنند آیا هدف کاهش اولویت هست یا خیر.
3. **تشخیص بازی:** `game_detector` نام و مسیر پردازش‌های در حال اجرا را با بازی‌های شناخته‌شده مقایسه می‌کند و در صورت وجود چند کاندید، یک بازی فعال را انتخاب می‌کند.
4. **آغاز نشست:** `begin_session` پروفایل بازی یا پروفایل پیش‌فرض را بازیابی می‌کند، حالت و اهداف را تعیین می‌کند، نشست را در جدول `sessions` ثبت می‌کند و طرح بهینه‌سازی را با `build_plan_inner` می‌سازد.
5. **سوئیچ انرژی:** اگر حالت `Safe` نباشد، `power_plan::activate_high_performance()` فراخوانی می‌شود؛ این کار مستقل از مقدار `auto_optimize` انجام می‌شود.
6. **اعمال مشروط طرح:** تنها اگر `auto_optimize` روشن و `require_approval` خاموش باشد و حالت `Safe` نباشد، آیتم‌های `approved=true` اعمال می‌شوند. آیتم‌های حساس مانند بستن اورلی در `pending_plan` باقی می‌مانند.
7. **بازگردانی:** با بسته شدن بازی، همه تغییرات معلق با `restore_all_pending` بازگردانده می‌شوند و طرح انرژی قبلی با `power_plan::restore_previous()` برمی‌گردد. سپس میانگین و اوج شاخص‌های نشست در پایگاه داده ثبت و رویداد پایان برای UI ارسال می‌شود.
8. **بازیابی پس از کرش:** هنگام راه‌اندازی مجدد برنامه، اگر فایل `power_plan.restore` وجود داشته باشد، طرح انرژی ذخیره‌شده بازگردانده می‌شود.

---

## ۱۶. حفاظت، ژورنال تغییرات و بازگردانی ایمن

امنیت تغییرات در سه لایه پیاده‌سازی شده است:

**لایه اول — قواعد حفاظت:** ماژول `process_protection.rs` پردازش‌های حیاتی ویندوز، سرویس‌های امنیتی، برنامه‌های ضدتقلب و بازی‌ها را از اهداف کاهش اولویت کنار می‌گذارد. علاوه بر این، `apply_plan_inner` پیش از اعمال هر آیتم، با استفاده از تازه‌ترین Snapshot یک بررسی مجدد (Defense in Depth) انجام می‌دهد تا حتی اگر وضعیت پردازش بین ساخت طرح و اعمال تغییر عوض شده باشد، اقدام ناایمن انجام نشود.

**لایه دوم — ژورنال پیش از اعمال:** تابع `apply_priority_change` در `restoration_engine.rs` ابتدا اولویت `REALTIME` را رد می‌کند، اولویت فعلی را می‌خواند، رکورد تغییر را با `pid`، نام پردازش، مسیر، `process_start_time`، مقدار اولیه، مقدار جدید، دلیل و شناسه نشست در جدول `changes` می‌نویسد و سپس `SetPriorityClass` را فراخوانی می‌کند. اگر اعمال تغییر شکست بخورد، همان رکورد با وضعیت `failed` علامت‌گذاری می‌شود تا به‌صورت «در انتظار بازیابی» باقی نماند. بنابراین اگر برنامه در میانه اعمال تغییر از کار بیفتد، رکورد قابل بازیابی روی دیسک وجود دارد.

**لایه سوم — بازگردانی محافظت‌شده:** تابع `restore_change_inner` پیش از بازنویسی اولویت، سه شرط را بررسی می‌کند:

1. اگر پردازش دیگر وجود نداشته باشد، نتیجه `process_gone` ثبت می‌شود.
2. اگر `process_start_time` فعلی با مقدار ذخیره‌شده متفاوت باشد، یعنی PID توسط پردازش دیگری بازاستفاده شده است (PID Reuse)، تغییری اعمال نمی‌شود و نتیجه `identity_mismatch` ثبت می‌گردد.
3. اگر اولویت فعلی با مقداری که RASTI BOOST تنظیم کرده بود یکسان نباشد، یعنی برنامه یا کاربر دیگری آن را تغییر داده است، مقدار جدید بازنویسی نمی‌شود و نتیجه `changed_externally` ثبت می‌گردد.

تنها در صورت عبور از این سه شرط، مقدار اولیه با `SetPriorityClass` بازگردانده و نتیجه `restored` ثبت می‌شود. این منطق با تست‌های واحد شامل «پردازش مرده»، «PID Reuse» و «تغییر خارجی» پوشش داده شده است. با این حال، به دلیل خاموش بودن `auto_optimize` در تنظیمات پیش‌فرض، اعمال و بازگردانی اولویت در یک نشست واقعی بازی به‌صورت سرتاسری آزمون نشد و وضعیت آن `IMPLEMENTED BUT NOT VERIFIED` است.

---

## ۱۷. سوئیچ خودکار و قابل بازگشت طرح انرژی ویندوز

ماژول `power_plan.rs` برای مدیریت طرح انرژی اضافه شده است. ثابت `HIGH_PERFORMANCE_GUID` برابر با `8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c` است. توابع اصلی عبارت‌اند از:

- `active_guid()`: طرح فعال را با `powercfg /getactivescheme` می‌خواند و GUID را استخراج می‌کند.
- `has_high_performance()`: وجود طرح High performance را با `powercfg /list` بررسی می‌کند.
- `activate_high_performance()`: اگر طرح موجود و فعال نباشد، GUID طرح فعلی را یک‌بار در `data/power_plan.restore` ذخیره می‌کند و سپس `powercfg /setactive` را اجرا می‌کند. خروجی `Ok(Some(prev_guid))` به معنای انجام سوئیچ و `Ok(None)` به معنای فعال بودن قبلی یا نبود طرح است.
- `restore_previous()`: اگر فایل وضعیت وجود داشته باشد، آن را می‌خواند، اعتبار GUID را بررسی می‌کند، طرح قبلی را فعال می‌کند و فایل را حذف می‌کند.

تمام فراخوانی‌های `powercfg.exe` با فلگ `CREATE_NO_WINDOW` انجام می‌شوند تا پنجره کنسول باز نشود. ذخیره‌سازی GUID قبلی روی دیسک باعث می‌شود حتی پس از کرش یا خروج غیرمنتظره، در اجرای بعدی برنامه بتوان طرح انرژی کاربر را بازگرداند. دو تست واحد برای تجزیه GUID معتبر و رد GUID نامعتبر وجود دارد.

نکته طراحی مهم: در `begin_session`، سوئیچ به High performance برای هر حالتی به‌جز `Safe` انجام می‌شود، حتی اگر `auto_optimize` خاموش باشد. این رفتار در آزمون واقعی نیز مشاهده شد: بازی `SCRAPSCRAP` تشخیص داده شد، در هر سه نوبت پس از شروع بازی طرح فعال `High performance` بود و پس از بستن بازی به `Balanced` بازگشت. بازیابی پس از کرش واقعی (کشتن اجباری برنامه در میانه جلسه و اجرای مجدد) به‌صورت زنده آزمون نشد.

---

## ۱۸. قابلیت‌های پیاده‌سازی‌شده و وضعیت راستی‌آزمایی

وضعیت هر قابلیت بر اساس شواهد مستقیم در پنج دسته استاندارد گزارش می‌شود. این جدول مبنای نتیجه‌گیری مقاله است.

| قابلیت یا ادعا | شاهد اصلی | وضعیت |
|---|---|---|
| ساخت Release مستقل با UI جاسازی‌شده و بدون پنجره CMD | PE Subsystem = 2، اجرای موفق و رندر داشبورد | COMPLETED AND VERIFIED |
| تست‌های واحد هسته `rasti-core` | `cargo test -p rasti-core`: 53 passed، 0 failed | COMPLETED AND VERIFIED |
| نصب و حذف NSIS با حفظ داده | نصب بی‌صدا exit 0، حذف exit 0، حفظ `data\rasti.db` | COMPLETED AND VERIFIED |
| نصب، اجرا و حذف MSI با حفظ داده | WiX 3.14.1، ProductCode، شورتکات‌ها، حذف exit 0 | COMPLETED AND VERIFIED |
| نسخه پرتابل و مسیر داده محلی | استخراج ZIP، اجرای موفق، ساخت `data\webview2` در پوشه پرتابل | COMPLETED AND VERIFIED |
| تشخیص خودکار بازی و سوئیچ/بازگردانی طرح انرژی | ۳ نوبت `SCRAPSCRAP`، مشاهده `High performance` و بازگشت `Balanced` | COMPLETED AND VERIFIED |
| طبقه‌بندی، حفاظت، ساخت طرح و منطق ژورنال/بازگردانی | تست‌های واحد و بررسی کد | COMPLETED AND VERIFIED در سطح واحد |
| اعمال خودکار اولویت پردازش در بازی واقعی | `auto_optimize=false` پیش‌فرض؛ فقط منطق و تست واحد موجود است | IMPLEMENTED BUT NOT VERIFIED |
| بازیابی طرح انرژی پس از کرش واقعی | کد بازیابی در Startup موجود است؛ آزمون کشتن اجباری انجام نشد | IMPLEMENTED BUT NOT VERIFIED |
| مسیر System Tray و اقدامات دستی UI | کد موجود؛ آزمون مجزای نهایی انجام نشد | IMPLEMENTED BUT NOT VERIFIED |
| حالت‌های Safe و Advanced و تغییر دستی حالت‌ها | فقط حالت پیش‌فرض Balanced در بنچمارک استفاده شد | NOT TESTED |
| FPS، 1% Low FPS و Frame Time | منبع ضبط فریم متصل نبود | NOT TESTED |
| بازی‌های دیگر و بار پس‌زمینه سنگین | فقط `SCRAPSCRAP` بدون مرورگر سنگین آزمون شد | NOT TESTED |
| اجرا با آداپتور شبکه غیرفعال یا Firewall بسته | آزمون نشد | NOT TESTED |
| «صفر اتصال شبکه خارجی» | WebView2 پس از حدود ۹ ثانیه ۲ اتصال HTTPS به Azure ساخت | FAILED |
| پاک‌سازی اجباری RAM / EmptyWorkingSet | عمداً پیاده‌سازی نشده است | NOT SUPPORTED |
| سهمیه سخت CPU با Job Object برای پردازش‌های موجود | عمداً پیاده‌سازی نشده است | NOT SUPPORTED |
| خاموش/روشن کردن خودکار اورلی‌های شخص ثالث | API استاندارد سراسری وجود ندارد | NOT SUPPORTED |
| اولویت REALTIME | در `apply_priority_change` صریحاً رد می‌شود | NOT SUPPORTED |
| امضای دیجیتال Authenticode | گواهی در دسترس نبود | NOT SUPPORTED |
| همراه‌داشتن Runtime وب‌ویو۲ در بسته | Runtime پیش‌نیاز سیستم است | NOT SUPPORTED |
| Runtime ثابت WebView2 با قاعده Firewall برای شبکه صفر | پیاده‌سازی نشد | NOT SUPPORTED |

---

## ۱۹. نمونه کدهای واقعی استخراج‌شده از نرم‌افزار

در این بخش سه قطعه کد واقعی و بدون تغییر منطقی از سورس‌کد پروژه ارائه و تحلیل می‌شود. شماره خطوط بر اساس فایل‌های موجود در مخزن در تاریخ آزمون است.

### ۱۹-۱. تابع `Engine::begin_session`

- **فایل:** `crates/rasti-core/src/engine.rs`
- **تابع:** `Engine::begin_session`
- **خطوط:** 446 تا 551
- **هدف:** آغاز جلسه بهینه‌سازی پس از تشخیص بازی، انتخاب پروفایل، ثبت نشست، ساخت طرح، سوئیچ طرح انرژی و اعمال مشروط اقدامات تأییدشده.
- **ماژول‌های مرتبط:** `database`، `cpu_optimizer`، `overlay_detector`، `power_plan`، `restoration_engine` و ساختارهای `types`.

```rust
    fn begin_session(inner: &mut Inner, cfg: &AppConfig, cand: GameCandidate, db: &mut Arc<Database>) {
        let profile = match cand.game_id {
            Some(gid) => db
                .get_game(gid)
                .and_then(|g| g.profile_id)
                .and_then(|pid| db.get_profile(pid))
                .or_else(|| db.default_profile()),
            None => db.default_profile(),
        };

        let mode = profile.as_ref().map(|p| p.mode).unwrap_or(cfg.mode);
        let mut targets = profile
            .as_ref()
            .map(|p| p.targets.clone())
            .unwrap_or_default();
        if targets.is_empty() {
            targets = cfg.approved_targets.clone();
        }
        let overlay_ids: Vec<String> = profile
            .as_ref()
            .map(|p| p.overlays.clone())
            .unwrap_or_default();

        let session_id = db
            .start_session(cand.game_id, &cand.name, mode)
            .unwrap_or(0);
        if let Some(gid) = cand.game_id {
            let _ = db.note_game_launch(gid);
        }

        let plan = Self::build_plan_inner(mode, &inner.processes, &targets, &overlay_ids, &cfg.overlay_prefs);

        let active = ActiveGame {
            game_id: cand.game_id,
            name: cand.name.clone(),
            exe_name: cand.exe_name.clone(),
            exe_path: cand.exe_path.clone(),
            pid: cand.pid,
            detected_at: now_ts(),
            source: cand.source.clone(),
            profile_id: profile.as_ref().map(|p| p.id),
            profile_name: profile.as_ref().map(|p| p.name.clone()),
        };

        db.log(
            "session",
            &cand.name,
            &format!(
                "game detected ({}), mode={}, profile={}",
                cand.source,
                mode.key(),
                profile.as_ref().map(|p| p.name.as_str()).unwrap_or("default")
            ),
            "started",
        );
        inner.events.push(GameSessionEvent {
            kind: "started".into(),
            game_name: cand.name.clone(),
            message: format!("{} detected. Mode: {}.", cand.name, mode.key()),
        });

        inner.session = Some(SessionState {
            id: session_id,
            game_name: cand.name.clone(),
            mode,
            started_at: now_ts(),
            cpu_samples: Vec::new(),
            ram_samples: Vec::new(),
            gpu_samples: Vec::new(),
            actions_applied: 0,
            restored: 0,
        });
        inner.active_game = Some(active);
        inner.pending_plan = plan.clone();

        // Auto-apply only when the user allowed it and no manual approval is required.
        // Never auto-apply items marked `approved: false` (e.g. closing an overlay).
        if mode != OptimizationMode::Safe {
            match power_plan::activate_high_performance() {
                Ok(Some(prev)) => {
                    db.log(
                        "power_plan",
                        &cand.name,
                        &format!("switched power scheme from {prev} to High performance"),
                        "applied",
                    );
                }
                Ok(None) => {}
                Err(e) => {
                    db.log("power_plan", &cand.name, &e, "skipped");
                }
            }
        }
        if cfg.auto_optimize && !cfg.require_approval && mode != OptimizationMode::Safe {
            let (auto_items, deferred_items): (Vec<PlanItem>, Vec<PlanItem>) =
                plan.into_iter().partition(|p| p.approved);
            if !auto_items.is_empty() {
                let results = Self::apply_plan_inner(inner, &auto_items, session_id, db);
                let ok = results.iter().filter(|r| r.success).count();
                if let Some(s) = inner.session.as_mut() {
                    s.actions_applied = ok as i64;
                }
            }
            inner.pending_plan = deferred_items;
        }
    }
```

**تحلیل کد:** این تابع نقطه اتصال میان تشخیص بازی، برنامه‌ریزی و اعمال تغییرات است. ابتدا پروفایل اختصاصی بازی یا پروفایل پیش‌فرض بازیابی می‌شود و در صورت خالی بودن اهداف پروفایل، از اهداف تأییدشده پیکربندی استفاده می‌شود. سپس نشست در SQLite ثبت و طرح با `build_plan_inner` تولید می‌شود. بخش مهم، شرط `if mode != OptimizationMode::Safe` برای سوئیچ طرح انرژی است که مستقل از `auto_optimize` اجرا می‌شود؛ به همین دلیل در آزمون واقعی، حتی با خاموش بودن اعمال خودکار اولویت‌ها، تغییر طرح انرژی مشاهده شد. در ادامه، تنها آیتم‌های `approved=true` و آن هم در صورت روشن بودن `auto_optimize` و خاموش بودن `require_approval` اعمال می‌شوند و آیتم‌های حساس در `pending_plan` باقی می‌مانند. این جداسازی، جلوی اجرای خودکار اقدامات حساس مانند بستن اورلی را می‌گیرد.

### ۱۹-۲. ژورنال و بازگردانی اولویت

- **فایل:** `crates/rasti-core/src/restoration_engine.rs`
- **توابع:** `apply_priority_change` (خطوط 62 تا 115) و `restore_change_inner` (خطوط 130 تا 156)
- **هدف:** ثبت رکورد تغییر پیش از اعمال و بازگردانی ایمن با محافظت در برابر PID Reuse و تغییر خارجی.

```rust
pub fn apply_priority_change(
    db: &Database,
    pid: u32,
    process_name: &str,
    exe_path: Option<&str>,
    start_time: u64,
    new_class: PriorityClass,
    reason: &str,
    session_id: Option<i64>,
) -> Result<i64, String> {
    if new_class == PriorityClass::Realtime {
        return Err("REALTIME priority is never applied by RASTI BOOST.".into());
    }
    let original = winapi::get_priority(pid)
        .ok_or_else(|| "Cannot read the current priority (process gone or access denied).".to_string())?;
    if original == new_class {
        return Err(format!("Priority is already '{}'.", new_class.key()));
    }

    let record = ChangeRecord {
        id: 0,
        pid,
        process_name: process_name.to_string(),
        exe_path: exe_path.map(|s| s.to_string()),
        process_start_time: start_time,
        setting: "priority_class".into(),
        original_value: original.key().into(),
        new_value: new_class.key().into(),
        reason: reason.to_string(),
        session_id,
        applied_at: now_ts(),
        restored_at: None,
        restore_status: None,
    };
    let change_id = db.insert_change(&record)?;

    match winapi::set_priority(pid, new_class) {
        Ok(()) => {
            db.log(
                "optimize",
                process_name,
                &format!("priority {} -> {} ({})", original.key(), new_class.key(), reason),
                "ok",
            );
            Ok(change_id)
        }
        Err(e) => {
            // Roll the journal entry back so it does not linger as "pending".
            let _ = db.mark_change_restored(change_id, "failed");
            db.log("optimize", process_name, &format!("priority change failed: {e}"), "error");
            Err(e)
        }
    }
}

fn restore_change_inner(change: &ChangeRecord) -> RestoreOutcome {
    // 1. Does the process still exist with the same identity?
    let Some(actual_start) = winapi::creation_time(change.pid) else {
        return RestoreOutcome::ProcessGone;
    };
    if change.process_start_time != 0 && actual_start != change.process_start_time {
        return RestoreOutcome::IdentityMismatch;
    }

    // 2. Read the current value - did anyone else change it?
    let Some(current) = winapi::get_priority(change.pid) else {
        return RestoreOutcome::ProcessGone;
    };
    let expected = PriorityClass::from_key(&change.new_value).unwrap_or(PriorityClass::Normal);
    if current != expected {
        return RestoreOutcome::ChangedExternally(current.key().to_string());
    }

    // 3. Write the original value back.
    let Some(original) = PriorityClass::from_key(&change.original_value) else {
        return RestoreOutcome::Failed("unknown original priority value".into());
    };
    match winapi::set_priority(change.pid, original) {
        Ok(()) => RestoreOutcome::Restored,
        Err(e) => RestoreOutcome::Failed(e),
    }
}
```

**تحلیل کد:** در `apply_priority_change` ابتدا اولویت `Realtime` رد می‌شود و سپس رکورد تغییر با مقدار اولیه در پایگاه داده درج می‌شود. فقط پس از موفقیت درج ژورنال، `set_priority` فراخوانی می‌شود؛ در صورت خطا، وضعیت رکورد به `failed` تغییر می‌کند. در `restore_change_inner` سه شرط ایمنی به‌ترتیب بررسی می‌شوند: وجود پردازش و تطابق زمان ایجاد، یکسان بودن اولویت فعلی با مقدار اعمال‌شده، و در نهایت بازنویسی مقدار اولیه. این ساختار باعث می‌شود تغییرات خارجی کاربر یا برنامه دیگری بازنویسی نشود و PID بازاستفاده‌شده به پردازش اشتباهی آسیب نرساند.

### ۱۹-۳. سوئیچ طرح انرژی

- **فایل:** `crates/rasti-core/src/power_plan.rs`
- **تابع:** `activate_high_performance` (خطوط 96 تا 115)
- **هدف:** بررسی وجود طرح، ذخیره یک‌باره GUID طرح قبلی و سوئیچ به High performance بدون نمایش پنجره کنسول.

```rust
#[cfg(windows)]
pub fn activate_high_performance() -> Result<Option<String>, String> {
    if !has_high_performance() {
        return Ok(None);
    }
    let current = active_guid()?;
    if current.eq_ignore_ascii_case(HIGH_PERFORMANCE_GUID) {
        return Ok(None);
    }
    let path = state_path();
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    // Only record the original GUID once per active session.
    if !path.exists() {
        fs::write(&path, &current)
            .map_err(|e| format!("failed to persist previous power plan: {e}"))?;
    }
    run_powercfg(&["/setactive", HIGH_PERFORMANCE_GUID])?;
    Ok(Some(current))
}
```

**تحلیل کد:** این تابع نخست وجود طرح High performance را بررسی می‌کند و اگر طرح فعال از قبل همان باشد، بدون تغییر خارج می‌شود. در غیر این صورت، مسیر فایل وضعیت (`data/power_plan.restore`) را می‌سازد و تنها اگر فایل موجود نباشد، GUID طرح فعلی را در آن می‌نویسد؛ بنابراین اگر برنامه در یک نشست چند بار `begin_session` را فراخوانی کند، مقدار اصلی طرح کاربر از بین نمی‌رود. سپس `run_powercfg` با فلگ `CREATE_NO_WINDOW` طرح را عوض می‌کند. در خروج بازی یا راه‌اندازی بعدی، `restore_previous` همین GUID را بازمی‌گرداند. این مکانیزم در سه نوبت آزمون واقعی روی `SCRAPSCRAP` به‌درستی عمل کرد.

---

## ۲۰. روش‌شناسی آزمایش و اندازه‌گیری عملکرد

آزمون نهایی در تاریخ 2026-12-25 روی سیستم هدف انجام شد. هدف، مقایسه وضعیت اجرای بازی بدون RASTI BOOST و با RASTI BOOST، علاوه بر سنجش رفتار خود برنامه در حالت بیکار بود.

### طراحی آزمایش

1. **پاک‌سازی اولیه:** پردازش‌های RASTI BOOST و `scrapscrap.exe` بسته شدند و طرح انرژی به‌صورت دستی روی `Balanced` تنظیم شد.
2. **حالت بیکار با برنامه بسته:** ۴ نمونه از CPU کل، `% Processor Performance`، RAM آزاد، RAM مصرفی و تعداد پردازش‌ها ثبت شد.
3. **حالت بیکار با برنامه باز:** برنامه نصب‌شده `D:\RastiBoost\RastiBoost.exe` اجرا شد و پس از ۶ ثانیه، ۴ نمونه سیستم ثبت شد. همچنین Working Set و مصرف CPU کل درخت پردازش‌های برنامه اندازه‌گیری شد.
4. **فاز قبل از بهینه‌سازی:** در ۳ نوبت، بازی `SCRAPSCRAP` با طرح `Balanced` اجرا شد. پس از ۷ ثانیه انتظار، ۶ نمونه با فاصله حدود ۰.۴ ثانیه ثبت شد. سپس بازی بسته شد و ۴ ثانیه صبر شد.
5. **فاز بعد از بهینه‌سازی:** برنامه RASTI BOOST اجرا شد و در ۳ نوبت، بازی پس از ۹ ثانیه انتظار با نظارت برنامه اجرا شد. در هر نوبت طرح انرژی حین بازی و پس از خروج بازی ثبت شد. همچنین Working Set و CPU درخت پردازش‌های برنامه در حین بازی اندازه‌گیری شد.
6. **پاک‌سازی پایانی:** برنامه و بازی بسته شدند و طرح انرژی روی `Balanced` قرار گرفت. در تمام مدت، طرح فعال با `powercfg /getactivescheme` کنترل شد.

### ابزارهای اندازه‌گیری

- `Get-Counter '\Processor(_Total)\% Processor Time'` برای بار CPU کل.
- `Get-Counter '\Processor Information(_Total)\% Processor Performance'` برای شاخص کارایی فرکانس پردازنده.
- `Win32_OperatingSystem` برای RAM کل و آزاد.
- `Get-Process` و پیمایش درخت پردازش‌ها برای Working Set بازی و برنامه و تعداد پردازش‌ها.
- `powercfg /getactivescheme` برای طرح انرژی.
- `Get-NetTCPConnection` و `Win32_Process` برای بررسی اتصال‌های شبکه و مسیر داده WebView2.
- اسکریپت قابل تکرار `run_benchmark.ps1` برای تولید خروجی خام.

### فرمول‌ها

تغییر مطلق بر حسب واحد درصد (Percentage Point):

$$\Delta pp = After - Before$$

درصد تغییر نسبی:

$$\Delta\% = \frac{After - Before}{Before} \times 100$$

میانگین هر شاخص در هر فاز:

$$\bar{x} = \frac{1}{n}\sum_{i=1}^{n} x_i$$

### محدودیت‌های روش

- صحنه و وضعیت داخل بازی به‌صورت مصنوعی یکسان‌سازی نشد و بار بازی در طول نوبت‌ها تغییر کرد.
- FPS، 1% Low FPS و Frame Time با ابزار خارجی ثبت نشدند.
- ترتیب اجرای فازها تصادفی نبود (ابتدا همه قبل، سپس همه بعد).
- مرورگر سنگین، برنامه پیام‌رسان یا به‌روزرسان به‌صورت کنترل‌شده باز نگه داشته نشد.
- خود ابزار اندازه‌گیری بخشی از بار سیستم است، هرچند سربار آن در دو فاز مشابه است.
- تعداد نوبت‌ها (۳ نوبت شش‌نمونه‌ای) برای تحلیل آماری استنباطی قوی کافی نیست و نتایج ماهیت اکتشافی دارند.

---

## ۲۱. محیط آزمایش و مشخصات واقعی سیستم

| مؤلفه | مقدار واقعی اندازه‌گیری‌شده |
|---|---|
| سیستم‌عامل | Microsoft Windows 11 Pro، نسخه 10.0.26300، 64-bit |
| مادربرد | ASRock H110 Pro BTC+ |
| BIOS | American Megatrends P1.60، تاریخ 2018-03-23 |
| پردازنده | Intel Core i5-6500 @ 3.20GHz، ۴ هسته فیزیکی، ۴ پردازنده منطقی |
| حافظه | 15.96 GiB RAM قابل مشاهده، یک ماژول Micron 16GB با فرکانس 2133 MHz |
| کارت گرافیک در WMI | Radeon RX 580 Series، AdapterRAM برابر 4,293,918,720 بایت (4.00 GiB) |
| کارت گرافیک در dxdiag | Radeon RX 580 Series، Dedicated Memory برابر 8170 MB، Shared Memory برابر 8171 MB |
| درایور گرافیک | 31.0.21927.6001 |
| نمایشگر | 1920×1080، 32-bit، 60Hz |
| دیسک فیزیکی | Lexar SSD NS100 512GB، ظرفیت 512,105,932,800 بایت |
| پارتیشن‌ها | C حدود 100GB، D حدود 187.93GB، E حدود 187.93GB |
| Runtime وب‌ویو۲ | Evergreen نسخه 159.0.4402.78 |
| بازی هدف | SCRAPSCRAP در مسیر `D:\Game\SCRAPSCRAP\scrapscrap.exe` |
| برنامه تحت آزمون | `D:\RastiBoost\RastiBoost.exe` نسخه 0.1.0، حجم 15,796,224 بایت |

**توضیح تفاوت سخت‌افزاری:** فیلد `AdapterRAM` در WMI مقدار ۴ گیگابایت را گزارش می‌کند، در حالی که `dxdiag` حافظه اختصاصی کارت را `8170 MB` نشان می‌دهد. مقدار WMI با محدودیت شناخته‌شده فیلد ۳۲ بیتی `AdapterRAM` هم‌خوان است و شاهد قطعی برای ۴ گیگابایت بودن کارت نیست. گزارش dxdiag یک کارت RX 580 با ظرفیت ۸ گیگابایتی را تأیید می‌کند؛ اما برند دقیق برد (برای نمونه XFX) از طریق firmware یا بازرسی فیزیکی به‌طور مستقل تأیید نشد. در متن مقاله هرجا عدد ۴ گیگابایت آمده، مقدار خام WMI است، نه ادعای ظرفیت واقعی کارت.

---

## ۲۲. نتایج واقعی آزمایش‌ها

### ۲۲-۱. ساخت، تست واحد و بسته‌ها

| آزمون | نتیجه واقعی | وضعیت |
|---|---|---|
| `cargo test -p rasti-core` | 53 passed، 0 failed | COMPLETED AND VERIFIED |
| ساخت فرانت‌اند `npm run build` | `tsc --noEmit` و `vite build` موفق | COMPLETED AND VERIFIED |
| باینری Release | 15,796,224 بایت، PE Subsystem = 2 (WINDOWS_GUI) | COMPLETED AND VERIFIED |
| نصب‌کننده NSIS | 3,866,852 بایت؛ نصب بی‌صدا exit 0؛ حذف exit 0؛ حفظ `data\rasti.db` | COMPLETED AND VERIFIED |
| نصب‌کننده MSI | 5,259,264 بایت؛ نصب exit 0؛ شورتکات‌ها ساخته شد؛ اجرا موفق؛ حذف exit 0؛ حفظ داده | COMPLETED AND VERIFIED |
| نسخه پرتابل | ZIP حدود 4.91 MiB؛ اجرا با عنوان صحیح؛ داده و WebView2 در پوشه پرتابل | COMPLETED AND VERIFIED |
| امضای دیجیتال | گواهی موجود نبود؛ باینری‌ها و نصب‌کننده‌ها امضا نشده‌اند | NOT SUPPORTED |

### ۲۲-۲. مشاهده شبکه

در اجرای نهایی برنامه نصب‌شده و پایش درخت پردازش‌ها از طریق `Get-NetTCPConnection`، نتایج زیر مشاهده شد:

- در ثانیه‌های ۳ و ۶ پس از اجرا: تعداد اتصال‌های TCP برقرارشده برابر صفر بود.
- از ثانیه ۹ تا پایان پایش (۱۸ ثانیه در اجرای اول): **۲ اتصال TCP برقرارشده** روی پورت 443 به آدرس `40.98.16.134` متعلق به Microsoft Corporation (AS8075، Gävle، سوئد) دیده شد.
- در اجرای دوم با افزودن فهرست بلندتری از `--disable-features` از طریق متغیر محیطی، از ثانیه ۹ تا ۲۴ همچنان **۲ اتصال** به آدرس `40.104.62.162:443` (باز هم Microsoft، AS8075) مشاهده شد.
- صاحب هر دو اتصال، پردازش اصلی `msedgewebview2.exe` (بدون `--type=`) و فرزند `RastiBoost.exe` بود که پروفایل `D:\RastiBoost\data\webview2\EBWebView` را استفاده می‌کرد.

این یافته با گزارش‌های عمومی درباره اتصال‌های تشخیصی خود Runtime وب‌ویو۲ هم‌خوانی دارد؛ اتصال‌هایی که از پشته شبکه Chromium عبور نمی‌کنند و بنابراین با فلگ‌هایی مانند `--disable-background-networking` یا `--host-resolver-rules` متوقف نمی‌شوند. در این آزمون، نام میزبان دقیق سرویس از طریق ETW یا تحلیل بسته استخراج نشد؛ بنابراین فقط آدرس IP و شرکت مالک آن گزارش می‌شود. نتیجه‌گیری صادقانه این است که ادعای «صفر اتصال شبکه» برای نسخه `0.1.0` **رد می‌شود**؛ هرچند UI و داده‌های برنامه محلی هستند و کد برنامه اتصال شبکه‌ای برقرار نمی‌کند. اجرای برنامه با آداپتور شبکه غیرفعال نیز آزمون نشد.

### ۲۲-۳. نتایج بنچمارک عملکرد

زمان اجرای بنچمارک: `2026-12-25T17:20:45.7740366+03:30`. مجموعاً ۴۴ ردیف خام در CSV ثبت شد: ۴ نمونه بیکار با برنامه بسته، ۴ نمونه بیکار با برنامه باز، ۱۸ نمونه قبل از بهینه‌سازی (۳ نوبت × ۶) و ۱۸ نمونه بعد از بهینه‌سازی (۳ نوبت × ۶).

| شاخص | قبل از RASTI BOOST | بعد از RASTI BOOST | تغییر |
|---|---|---|---|
| طرح انرژی هنگام بازی | Balanced | High performance در هر ۳ نوبت | سوئیچ خودکار تأییدشده |
| طرح انرژی پس از خروج بازی | Balanced | Balanced در هر ۳ نوبت | بازگردانی خودکار تأییدشده |
| میانگین `% Processor Performance` | 102.54% | 103.81% | +1.27 واحد درصد (1.24% نسبی) |
| میانگین بار CPU کل | 72.93% | 64.31% | -8.62 واحد درصد |
| میانگین RAM آزاد | 6745.81 MB | 6158.74 MB | -587.07 MB |
| میانگین RAM مصرفی | 9596.59 MB | 10183.66 MB | +587.07 MB |
| میانگین Working Set بازی `SCRAPSCRAP` | 1858.82 MB | 2308.74 MB | +24.20% |
| میانگین تعداد پردازش‌ها | 231.06 | 236.44 | +5.38 |
| FPS میانگین | اندازه‌گیری‌نشده | اندازه‌گیری‌نشده | عددی گزارش نمی‌شود |
| 1% Low FPS | اندازه‌گیری‌نشده | اندازه‌گیری‌نشده | عددی گزارش نمی‌شود |
| Frame Time | اندازه‌گیری‌نشده | اندازه‌گیری‌نشده | عددی گزارش نمی‌شود |

**الگوی طرح انرژی:** در هر سه نوبت فاز بعد، پس از اجرای بازی و انتظار ۹ ثانیه‌ای، طرح فعال `High performance` بود. پس از بستن بازی و انتظار ۵ ثانیه‌ای، طرح فعال دوباره `Balanced` شد. در پایان اجرا نیز طرح سیستم `Balanced` بود.

### ۲۲-۴. سربار خود نرم‌افزار

| وضعیت | Working Set ریشه `RastiBoost.exe` | Working Set کل درخت پردازش | CPU کل درخت پردازش | تعداد پردازش درخت |
|---|---|---|---|---|
| بیکار با برنامه باز در بنچمارک (پس از حدود ۶ ثانیه) | اندازه‌گیری نشده در آن نمونه | 392.24 MB | 12.5% از کل CPU | 7 |
| بیکار گرم (پس از ۱۴ ثانیه، پنجره ۳ ثانیه‌ای) | 37.2 MB | 403.4 MB | 8.59% از کل CPU | 7 |
| حین بازی، نوبت ۱ | اندازه‌گیری نشده در آن نمونه | 405.64 MB | 8.85% از کل CPU | 7 |
| حین بازی، نوبت ۲ | اندازه‌گیری نشده در آن نمونه | 426.82 MB | 6.51% از کل CPU | 7 |
| حین بازی، نوبت ۳ | اندازه‌گیری نشده در آن نمونه | 430.16 MB | 9.90% از کل CPU | 7 |
| میانگین حین بازی | — | 420.87 MB | 8.42% از کل CPU | 7 |
| میانگین نمونه‌های `AppTreeWsMB` در فاز بعد | — | 425.53 MB | — | — |

CPU درخت پردازش بر حسب درصد کل ظرفیت سیستم گزارش شده است؛ بنابراین `8.59%` از کل CPU روی یک پردازنده با ۴ پردازنده منطقی تقریباً معادل ۳۴ درصد یک هسته منطقی است. این سربار در ارزیابی «بهینه‌سازی» باید لحاظ شود.

---

## ۲۳. تحلیل و بحث

### ۲۳-۱. پاسخ به پرسش اول: تشخیص بازی و مدیریت طرح انرژی

پرسش اول با شواهد میدانی تأیید شد. در هر سه نوبت فاز بعد، بازی `SCRAPSCRAP` به‌صورت خودکار تشخیص داده شد، طرح انرژی در حین اجرای بازی `High performance` بود و پس از بستن بازی به `Balanced` بازگشت. این نتیجه با منطق کد `begin_session` و `advance_game_state` هم‌خوان است. با این حال، این موفقیت فقط رفتار سوئیچ و بازگردانی طرح انرژی را نشان می‌دهد و درباره اثر آن بر FPS یا تجربه کاربری بازی چیزی اثبات نمی‌کند.

### ۲۳-۲. پاسخ به پرسش دوم: مصرف RAM و تعداد پردازش‌ها

پرسش دوم پاسخ منفی دارد. در آزمون واقعی، میانگین RAM آزاد از `6745.81 MB` به `6158.74 MB` کاهش یافت؛ یعنی نه‌تنها کاهش مصرف RAM مشاهده نشد، بلکه RAM آزاد حدود `587.07 MB` کمتر شد. بخشی از این تفاوت با سربار درخت پردازش برنامه (میانگین `425.53 MB` در فاز بعد) و بخشی با افزایش Working Set بازی از `1858.82 MB` به `2308.74 MB` (رشد ۲۴٫۲۰ درصدی) هم‌راستاست. در این آزمون، وضعیت صحنه بازی و کش‌ها به‌صورت مصنوعی یکسان نشد؛ بنابراین نمی‌توان سهم دقیق هر عامل را جدا کرد. اما نتیجه عملی روشن است: **RASTI BOOST در این آزمون مصرف RAM را کاهش نداد.** تعداد پردازش‌ها نیز به‌طور میانگین `5.38` واحد بیشتر شد که با افزوده شدن ۷ پردازش مربوط به خود برنامه (ریشه و WebView2) و نوسان طبیعی پردازش‌های سیستم قابل توضیح است.

### ۲۳-۳. پاسخ به پرسش سوم: کارایی پردازنده و FPS

میانگین `% Processor Performance` از `102.54%` به `103.81%` رسید؛ یعنی افزایش `1.27` واحد درصدی یا حدود `1.24%` نسبی. این تفاوت کوچک است و با توجه به تغییر بار بازی، نبود کنترل صحنه، تعداد کم نوبت‌ها و نبود اندازه‌گیری Frame Time نمی‌توان آن را «بهبود قطعی عملکرد بازی» نامید. بار CPU کل نیز در فاز بعد کمتر بود (`64.31%` در برابر `72.93%`)، اما کاهش بار CPU به‌تنهایی نشانه بهبود نیست؛ می‌تواند ناشی از تفاوت بار کاری بازی یا رفتار زمان‌بندی باشد. چون FPS و 1% Low FPS اندازه‌گیری نشدند، هیچ ادعایی درباره افزایش نرخ فریم مطرح نمی‌شود. پاسخ صادقانه به پرسش سوم این است که شاخص کارایی پردازنده اندکی بالاتر بود، اما شاهد کافی برای ادعای بهبود عملکرد بازی وجود ندارد.

### ۲۳-۴. پاسخ به پرسش چهارم: استقلال از سرور و وضعیت شبکه

UI از دارایی‌های جاسازی‌شده بارگذاری می‌شود و سرور توسعه `127.0.0.1` یا مرورگر خارجی در کار نیست. برنامه بدون پنجره CMD و با معماری `WINDOWS_GUI` اجرا می‌شود. اما پایش بلندمدت نشان داد Runtime وب‌ویو۲ پس از حدود ۹ ثانیه دو اتصال HTTPS پایدار به Endpointهای Microsoft Azure برقرار می‌کند. این اتصال‌ها از پردازش اصلی `msedgewebview2.exe` و خارج از پشته شبکه Chromium هستند و با فلگ‌های اعمال‌شده متوقف نشدند. بنابراین «اجرای مستقل از سرور محلی» تأیید می‌شود، اما «صفر بودن اتصال‌های شبکه» رد می‌شود. برای محیط‌هایی که واقعاً به شبکه صفر نیاز دارند، باید Runtime ثابت وب‌ویو۲ در یک پوشه خصوصی همراه برنامه توزیع شود و با یک قاعده Firewall اختصاصی مسدود گردد؛ این راهکار در نسخه `0.1.0` پیاده‌سازی نشده است.

### ۲۳-۵. پاسخ به پرسش پنجم: ایمنی و بازگشت‌پذیری

منطق ژورنال پیش از اعمال، رد کردن `REALTIME`، بررسی PID Reuse و تغییر خارجی با تست‌های واحد پوشش داده شده و از نظر طراحی قابل اتکاست. سوئیچ و بازگردانی طرح انرژی نیز در سه نوبت واقعی تأیید شد. با این حال، تغییر اولویت پردازش‌ها در یک نشست واقعی بازی اعمال نشد، زیرا تنظیمات پیش‌فرض `auto_optimize=false` و `require_approval=true` است. همچنین بازیابی پس از کرش واقعی و مسیر خروج از System Tray در آزمون نهایی به‌صورت زنده بررسی نشد. بنابراین پاسخ دقیق این است: «بازگشت‌پذیری طرح انرژی تأیید شد؛ بازگشت‌پذیری تغییر اولویت‌ها در سطح واحد و کد تأیید شده اما در میدان بازی تأیید نشده است.»

### ۲۳-۶. جمع‌بندی فرضیه‌ها

| فرضیه | نتیجه آزمون |
|---|---|
| H1: تشخیص خودکار بازی و سوئیچ/بازگردانی طرح انرژی کار می‌کند | تأیید شد: ۳ نوبت موفق |
| H2: اجرای ابزار لزوماً RAM کل را کاهش نمی‌دهد | تأیید شد: RAM آزاد ۵۸۷٫۰۷ مگابایت کمتر شد |
| H3: کاهش اولویت راهنمای زمان‌بندی است و بدون Frame Time نمی‌توان افزایش FPS را نتیجه گرفت | تأیید شد: FPS اندازه‌گیری نشد و افزایش کارایی اندک بود |
| H4: WebView2 ممکن است مستقل از کد برنامه اتصال شبکه بسازد | تأیید شد: ۲ اتصال HTTPS به Azure پس از حدود ۹ ثانیه |

### ۲۳-۷. بحث درباره سربار برنامه

سربار اندازه‌گیری‌شده برنامه قابل توجه است: در حالت بیکار گرم، کل درخت پردازش‌ها حدود `403.4 MB` حافظه و `8.59%` از کل CPU یک پردازنده چهاررشته‌ای را مصرف کرد. این مقدار شامل ۷ پردازش (برنامه اصلی، فرآیندهای WebView2، GPU، Renderer، Utilityها و Crashpad) است. بخش بزرگی از این سربار به Runtime وب‌ویو۲ مربوط است، اما از دید کاربر، مصرف کل درخت پردازش‌ها معیار است. روی یک سیستم ۱۶ گیگابایتی، `403 MB` حدود ۲٫۵ درصد کل RAM است و `8.59%` از کل CPU می‌تواند در سیستم‌های چهار هسته‌ای با بازی‌های سنگین رقابت ایجاد کند. بنابراین بهینه‌سازی مصرف منابع رابط کاربری (کاهش فرکانس پایش، سبک‌سازی داشبورد، استفاده از رندرر سبک‌تر یا حالت حداقلی در حین بازی) یک اولویت واقعی برای نسخه‌های بعدی است. این یافته یکی از مهم‌ترین نتایج منفی و در عین حال آموزنده این پژوهش است.

### ۲۳-۸. اعتبار درونی و بیرونی

اعتبار درونی آزمون به دلیل نبود کنترل صحنه بازی، ترتیب غیرتصادفی فازها و مدت کوتاه هر نوبت محدود است. اعتبار بیرونی نیز به دلیل آزمون روی یک سیستم (i5-6500، ۱۶ گیگابایت، RX 580) و یک بازی محدود است. نتایج ممکن است روی سیستم‌های قوی‌تر یا بازی‌های سنگین‌تر متفاوت باشد. با این حال، داده‌های خام و اسکریپت آزمایش در بسته انتشار موجود است و پژوهشگران دیگر می‌توانند آن را بازتولید یا توسعه دهند.

---

## ۲۴. محدودیت‌ها و تهدیدهای روایی

1. **نبود اندازه‌گیری FPS و Frame Time:** هیچ منبع ضبط فریم مانند PresentMon، ETW یا ابزار مشابه متصل نبود. بنابراین هیچ عدد FPS، 1% Low یا Frame Time در این مقاله وجود ندارد و روایت‌های مربوط به «بهبود نرخ فریم» تأیید نمی‌شوند.
2. **تک‌بازی بودن آزمون:** فقط `SCRAPSCRAP` آزمون واقعی شد. بازی‌های نصب‌شده دیگر آزمون نشدند و تعمیم نتایج به همه بازی‌ها مجاز نیست.
3. **نبود بار پس‌زمینه کنترل‌شده:** مرورگر سنگین، Discord، به‌روزرسان یا ابزار ضبط به‌صورت کنترل‌شده در دو فاز باز نگه داشته نشد. در نتیجه، شرایط رقابت شدید منابع شبیه‌سازی نشد.
4. **خاموش بودن اعمال خودکار اولویت‌ها:** تنظیمات پیش‌فرض `auto_optimize=false` است؛ بنابراین آزمون میدانی فقط سوئیچ طرح انرژی را فعال کرد و کاهش اولویت پردازش‌ها را در بازی واقعی نسنجید.
5. **سربار بالای رابط کاربری:** درخت پردازش برنامه در حالت بیکار گرم حدود `403.4 MB` حافظه و `8.59%` از کل CPU را مصرف کرد؛ این سربار می‌تواند بخشی از سود مورد انتظار را خنثی کند.
6. **اتصال‌های شبکه Runtime:** اتصال‌های HTTPS وب‌ویو۲ به Microsoft Azure با فلگ‌های فعلی متوقف نشدند و آزمون با آداپتور شبکه غیرفعال یا Firewall بسته انجام نشد.
7. **نبود Runtime وب‌ویو۲ در بسته:** برنامه به Runtime نصب‌شده روی سیستم وابسته است. در صورت نبود آن، برنامه اجرا نمی‌شود.
8. **امضا نشدن باینری‌ها:** گواهی Authenticode موجود نبود و فایل‌های اجرایی و نصب‌کننده‌ها امضا نشده‌اند؛ هشدار SmartScreen محتمل است.
9. **نبود سهمیه سخت CPU:** برای پردازش‌های از قبل موجود، Job Object و سهمیه `CpuRate` عمداً استفاده نشده است؛ بنابراین کاهش اولویت یک راهنمای زمان‌بندی است و تضمین سخت ایجاد نمی‌کند.
10. **محدودیت API اورلی‌ها:** هیچ API استاندارد سراسری برای خاموش یا روشن کردن اورلی‌های شخص ثالث وجود ندارد؛ مدیریت آن‌ها به سیاست کاهش اولویت یا بستن با تأیید کاربر محدود است.
11. **محدودیت‌های اندازه نمونه:** ۳ نوبت شش‌نمونه‌ای برای استنباط آماری قوی کافی نیست؛ بار کاری بازی استانداردسازی نشد و ترتیب فازها تصادفی نبود.
12. **آزمون‌نشدن حالت‌ها و مسیرهای دستی:** حالت‌های Safe و Advanced، دکمه‌های اعمال دستی، System Tray و بازیابی پس از کرش واقعی در نسخه نصب‌شده به‌صورت مجزا آزمون نشدند.
13. **محدودیت‌های زنجیره ساخت:** باینری Release روی هدف `x86_64-pc-windows-gnullvm` با `opt-level = 2`، `lto = false` و `strip = "debuginfo"` ساخته شد. این تنظیمات برای پایداری اجرا انتخاب شدند، نه برای حداکثر سرعت اجرا.
14. **طول عمر آزمون:** آزمون چند دقیقه‌ای بود و پایداری بلندمدت، نشت حافظه یا رفتار پس از ساعت‌ها اجرا بررسی نشد.

---

## ۲۵. ملاحظات اخلاقی، امنیتی و حریم خصوصی

- **صداقت علمی:** همه اعداد این مقاله از خروجی‌های واقعی ابزارهای اندازه‌گیری و فایل‌های CSV/JSON استخراج شده‌اند. هیچ عدد FPS، درصد کاهش RAM یا نتیجه آزمایشی ساختگی گزارش نشده است. اعداد نمونه آموزشی در متن وجود ندارد و هر جا اندازه‌گیری انجام نشده، صریحاً `NOT TESTED` یا «اندازه‌گیری‌نشده» ذکر شده است.
- **جای‌نگهدارها:** اطلاعات دانشجو، دانشگاه، درس، استاد و تاریخ به‌صورت `[...]` باقی مانده و حدس زده نشده است. تکمیل این اطلاعات بر عهده نویسنده است.
- **حریم خصوصی داده‌ها:** پایگاه داده SQLite، لاگ‌ها و کش WebView2 به‌صورت پیش‌فرض در `D:\RastiBoost\data` (یا پوشه پرتابل) نگهداری می‌شوند. برنامه حساب کاربری، ورود آنلاین، ارسال داده به سرور خودی یا وابستگی به CDN ندارد. با این حال، همان‌طور که در بخش نتایج آمد، Runtime وب‌ویو۲ خودش اتصال‌های تشخیصی به Microsoft برقرار می‌کند؛ این موضوع باید به کاربران و ارزیابان امنیتی شفاف اعلام شود.
- **حفظ داده هنگام حذف نصب:** نصب‌کننده‌های NSIS و MSI در حذف نصب، فایل‌های برنامه و شورتکات‌ها را پاک می‌کنند اما پوشه داده و پایگاه داده کاربر را حفظ می‌کنند. حذف داده‌ها باید آگاهانه و دستی انجام شود.
- **ایمنی تغییرات سیستمی:** اولویت `REALTIME` هرگز اعمال نمی‌شود، Working Set به‌صورت اجباری خالی نمی‌شود، تغییر اولویت پیش از اعمال در ژورنال ثبت می‌شود و تغییر طرح انرژی با ذخیره قبلی و بازیابی خودکار همراه است. با این حال، این ابزار نسخه `0.1.0` و آزمایشی است و استفاده از آن در سیستم تولیدی بدون ارزیابی مستقل توصیه نمی‌شود.
- **ریسک ضدتقلب و پردازش‌های محافظت‌شده:** کاربران نباید پردازش‌های ضدتقلب، امنیتی یا سیستمی را به‌صورت دستی ببندند یا اولویت آن‌ها را تغییر دهند. قواعد حفاظت نرم‌افزار برای کاهش این ریسک طراحی شده، اما جایگزین مسئولیت کاربر نیست.
- **نبود امضای دیجیتال:** باینری‌ها امضای Authenticode ندارند. کاربر باید پیش از اجرا، هش SHA-256 را با فایل `Checksums/SHA256SUMS.txt` مقایسه کند و هشدار SmartScreen را با آگاهی بررسی نماید.

---

## ۲۶. نتیجه‌گیری و پیشنهادهای توسعه آینده

### ۲۶-۱. نتیجه‌گیری

این پژوهش نشان داد که RASTI BOOST نسخه `0.1.0` از نظر مهندسی نرم‌افزار یک سامانه منسجم و قابل ساخت است: هسته Rust با ۵۳ تست واحد موفق، رابط Tauri/React با UI جاسازی‌شده، بسته‌های نصب NSIS و MSI، نسخه پرتابل، ژورنال SQLite، حفاظت از پردازش‌های حیاتی و سوئیچ خودکار و قابل بازگشت طرح انرژی. آزمون میدانی سه‌نوبته روی `SCRAPSCRAP` نیز تشخیص خودکار بازی، تغییر طرح به `High performance` و بازگشت به `Balanced` را در هر سه نوبت تأیید کرد.

در مقابل، شواهد واقعی نشان داد که این نسخه را نمی‌توان «افزایش‌دهنده اثبات‌شده FPS» یا «کاهش‌دهنده مصرف RAM» معرفی کرد. میانگین RAM آزاد حدود `587 MB` کاهش یافت، تعداد پردازش‌ها افزایش یافت و سربار درخت پردازش برنامه در حالت بیکار گرم حدود `403.4 MB` حافظه و `8.59%` از کل CPU بود. شاخص `% Processor Performance` تنها `1.27` واحد درصد بالاتر رفت و FPS و Frame Time اصلاً اندازه‌گیری نشدند. همچنین Runtime وب‌ویو۲ دو اتصال HTTPS پایدار به Microsoft Azure ایجاد کرد که با فلگ‌های فعلی متوقف نشد. جمع‌بندی صادقانه این است که ارزش اصلی نسخه `0.1.0` در **زیرساخت مدیریت قابل بازگشت و شفاف** است؛ ادعای بهبود عملکرد بازی نیازمند ابزار ضبط فریم، صحنه‌های کنترل‌شده و بهینه‌سازی سربار خود برنامه است.

### ۲۶-۲. پیشنهادهای توسعه آینده

1. **اتصال منبع واقعی Frame Time و FPS:** یکپارچه‌سازی PresentMon یا ETW برای پر کردن فیلدهای `fps_avg`، `fps_low_1` و `frame_time_ms` در `benchmark_engine.rs` و اجرای آزمون با کپچر خارجی.
2. **کاهش سربار رابط کاربری:** بهینه‌سازی فرکانس پایش، کاهش تعداد پردازش‌های WebView2، افزودن حالت کم‌مصرف هنگام اجرای بازی و اندازه‌گیری مجدد Working Set و CPU درخت پردازش.
3. **آزمون میدانی اعمال اولویت‌ها:** فعال کردن `auto_optimize` در یک محیط آزمایشی کنترل‌شده و آزمون سرتاسری کاهش اولویت، ژورنال، بازگردانی و رفتار در برابر PID Reuse.
4. **آزمون چندبازی و بار پس‌زمینه:** اجرای پروتکل روی بازی‌های سبک، متوسط و سنگین با مرورگر، پیام‌رسان و به‌روزرسان کنترل‌شده و گزارش جداگانه RAM، CPU و FPS.
5. **اجرای واقعاً بدون شبکه:** توزیع Runtime ثابت وب‌ویو۲ در پوشه خصوصی همراه برنامه و افزودن قاعده Firewall اختصاصی برای همان نسخه، یا بررسی جایگزین سبک‌تر برای رندرر رابط کاربری؛ سپس آزمون با آداپتور شبکه غیرفعال و ETW.
6. **تکمیل بسته‌بندی:** نصب‌کننده WebView2 Bootstrapper یا Runtime آفلاین، امضای دیجیتال Authenticode، آزمون روی Windows 10 و سیستم‌های بدون درایو `D:` و آزمون ارتقا بین نسخه‌ها.
7. **آزمون پایداری و بازیابی:** اجرای طولانی‌مدت، کشتن اجباری برنامه در میانه نشست و بررسی بازیابی خودکار طرح انرژی و ژورنال تغییرات پس از راه‌اندازی مجدد.
8. **گزارش‌دهی شفاف در UI:** نمایش سربار خود برنامه، وضعیت طرح انرژی و منبع اتصال‌های Runtime به کاربر و ارائه دکمه «بازگردانی همه تغییرات» با گزارش نتیجه هر مورد.

---

## ۲۷. منابع، چکیده انگلیسی و پیوست‌ها

### ۲۷-۱. منابع و مراجع

1. Microsoft Corporation. *Scheduling Priorities*. Microsoft Learn, Win32 Documentation. https://learn.microsoft.com/en-us/windows/win32/procthread/scheduling-priorities
2. Microsoft Corporation. *SetPriorityClass function*. Microsoft Learn, Win32 Documentation. https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/nf-processthreadsapi-setpriorityclass
3. Microsoft Corporation. *GetProcessMemoryInfo function*. Microsoft Learn, Win32 Documentation. https://learn.microsoft.com/en-us/windows/win32/api/psapi/nf-psapi-getprocessmemoryinfo
4. Microsoft Corporation. *Taking a Snapshot and Viewing Processes (Tool Help Library)*. Microsoft Learn. https://learn.microsoft.com/en-us/windows/win32/toolhelp/taking-a-snapshot-and-viewing-processes
5. Microsoft Corporation. *Using the PDH Functions to Consume Counter Data*. Microsoft Learn. https://learn.microsoft.com/en-us/windows/win32/perfctrs/using-the-pdh-functions-to-consume-counter-data
6. Microsoft Corporation. *Job Objects*. Microsoft Learn, Win32 Documentation. https://learn.microsoft.com/en-us/windows/win32/procthread/job-objects
7. Microsoft Corporation. *Powercfg command-line options*. Microsoft Learn. https://learn.microsoft.com/en-us/windows-hardware/design/device-experiences/powercfg-command-line-options
8. Microsoft Corporation. *WinVerifyTrust function*. Microsoft Learn, Win32 Documentation. https://learn.microsoft.com/en-us/windows/win32/api/wintrust/nf-wintrust-winverifytrust
9. Microsoft Corporation. *Data and privacy in WebView2*. Microsoft Edge Developer Documentation. https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy
10. MicrosoftEdge. *WebView2 contacts Microsoft sign-in endpoints at startup with SSO disabled, Issue #5760*. WebView2Feedback GitHub Repository. https://github.com/MicrosoftEdge/WebView2Feedback/issues/5760
11. INFINITQ. *ADR 0005: WebView2 Runtime Telemetry (EverydayApps)*. GitHub. https://github.com/INFINITQ/EverydayApps/blob/main/docs/adr/0005-webview2-runtime-telemetry.md
12. Tauri Programme. *Configuration — additionalBrowserArgs*. Tauri 2 Documentation. https://v2.tauri.app/reference/config/
13. Tauri Programme. *Tauri 2 Documentation*. https://v2.tauri.app/
14. Microsoft Corporation. *WebView2 browser flags*. Microsoft Edge Developer Documentation. https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/webview-features-flags
15. The Rust Project Developers. *The Rust Programming Language*. https://doc.rust-lang.org/book/
16. SQLite Consortium. *Write-Ahead Logging*. https://www.sqlite.org/wal.html
17. Guillaume Gomez and contributors. *sysinfo — Rust crate documentation*. https://docs.rs/sysinfo/
18. React Team. *React Documentation*. https://react.dev/
19. TypeScript Team. *TypeScript Documentation*. https://www.typescriptlang.org/docs/

### ۲۷-۲. چکیده انگلیسی (English Abstract)

**Title:** *Design, Implementation, and Evaluation of an Intelligent Background Process Management Software for Optimizing System Resource Usage During Video Game Execution (RASTI BOOST)*

**Abstract:** Modern video games require consistent access to CPU time, physical memory, and storage. On Microsoft Windows, background processes such as browsers, updaters, messaging clients, and overlays can compete with a running game, while many generic optimizer tools apply unsafe changes such as forced working-set trimming or undocumented registry edits. This paper presents the design, implementation, and empirical evaluation of **RASTI BOOST** version `0.1.0`, a standalone Windows desktop application built with a native Rust core (`crates/rasti-core`), a Tauri 2 shell, and a bilingual React/TypeScript user interface. The software combines ToolHelp32/Win32 process enumeration, multi-factor classification, conservative protection of critical and anti-cheat processes, reversible `BELOW_NORMAL` priority changes journaled in SQLite before application, heuristic memory-leak monitoring without forced RAM cleaning, automatic game detection, and reversible switching of the Windows power plan to `High performance`.

Evaluation included 53 passing core unit tests, a release build with embedded UI assets and PE `WINDOWS_GUI` subsystem, NSIS and WiX MSI installers, a portable package, install/uninstall tests that preserve user data, and a three-round live benchmark on the installed game `SCRAPSCRAP` (Intel Core i5-6500, 4C/4T, 15.96 GiB RAM, Radeon RX 580 8 GB-class per `dxdiag`, Windows 11 Pro 10.0.26300). In every round, the game was detected automatically, the power plan switched from `Balanced` to `High performance`, and the plan was restored to `Balanced` after game exit. Mean `% Processor Performance` increased from `102.54%` to `103.81%` (+1.27 percentage points; +1.24% relative). However, mean free RAM decreased from `6745.81 MB` to `6158.74 MB` (-587.07 MB) and mean process count increased by 5.38; no RAM saving was observed. The application process tree used about `403.4 MB` working set and `8.59%` of total CPU at warm idle on the four-thread test machine, and the game's mean working set rose by 24.20% across the run. FPS, 1% Low FPS, and frame time were not measured because no frame-capture source was connected, so no frame-rate gain is claimed. Moreover, while the UI is embedded locally and requires no dev server or online account, the WebView2 Runtime main process opened two persistent HTTPS connections to Microsoft Azure endpoints after about nine seconds; these were not suppressed by Chromium background-network flags. The paper concludes that version `0.1.0` demonstrates a transparent, reversible management architecture with verified installers and power-plan control, but does not yet demonstrate reduced RAM usage, increased FPS, or strict zero-network operation.

**Keywords:** System Resource Optimization, Background Process Management, Video Games, Microsoft Windows, Power Plan, CPU Scheduling Priority, Memory Diagnostics, Rust, Tauri, Reversible System Optimization.

### ۲۷-۳. پیوست الف: فایل‌های تحویلی

| مسیر نسبی در بسته انتشار | توضیح |
|---|---|
| `RastiBoost-Setup-x64.exe` | نصب‌کننده NSIS، حدود 3.69 MiB |
| `RastiBoost-x64.msi` | نصب‌کننده MSI ساخته‌شده با WiX 3.14.1، حدود 5.02 MiB |
| `Portable/RastiBoost-Portable-x64.zip` | نسخه پرتابل، حدود 4.91 MiB |
| `Portable/RastiBoost-Portable/` | نسخه پرتابل استخراج‌شده شامل `portable.flag` و پوشه `data` |
| `Application/` | `RastiBoost.exe`، `WebView2Loader.dll` و `icon.ico` |
| `Documentation/` | راهنمای فارسی و انگلیسی نصب و README و CHANGELOG |
| `Testing/Hardware-Report.txt` | گزارش مشخصات واقعی سخت‌افزار |
| `Testing/Application-Test-Report.txt` | گزارش آزمون‌های برنامه، نصب‌کننده‌ها و بنچمارک |
| `Testing/Offline-Test-Report.txt` | گزارش UI جاسازی‌شده و مشاهده اتصال‌های WebView2 |
| `Testing/Performance-Benchmark.csv` | ۴۴ ردیف خام اندازه‌گیری |
| `Testing/Performance-Benchmark.json` | خلاصه ساختاریافته و یادداشت‌های اندازه‌گیری |
| `Testing/App-Idle-Overhead.json` | اندازه‌گیری سربار بیکار گرم |
| `Testing/run_benchmark.ps1` | اسکریپت قابل تکرار بنچمارک |
| `Testing/Screenshots/Dashboard-Offline.png` | تصویر داشبورد فارسی نسخه Release |
| `Checksums/SHA256SUMS.txt` | هش SHA-256 فایل‌های بسته |
| `Academic-Paper/RastiBoost-Academic-Paper.docx` | نسخه Word مقاله |
| `Academic-Paper/RastiBoost-Academic-Paper.pdf` | نسخه PDF مقاله (چاپ HTML محلی با Chrome) |
| `Academic-Paper/RastiBoost-Academic-Paper.md` | نسخه Markdown مقاله |

### ۲۷-۴. پیوست ب: دستورهای بازتولید

```powershell
cd D:\rustiboost\rasti-boost

# تست واحد هسته
cargo test -p rasti-core

# ساخت رابط کاربری (نیازمند Node.js)
npm run build

# ساخت بسته Release با UI جاسازی‌شده
cargo build --release -p rasti-boost

# اجرای بنچمارک واقعی (نیازمند بازی SCRAPSCRAP و برنامه نصب‌شده در D:\RastiBoost)
powershell -NoProfile -ExecutionPolicy Bypass -File "D:\rustiboost\.tools\tmp\run_benchmark.ps1"
```

> **پایان مقاله.** اطلاعات جای‌نگهدار `[...]` در بخش ۱ باید توسط نویسنده تکمیل شود. همه اعداد عملکردی این مقاله از فایل‌های `Testing/Performance-Benchmark.csv` و `Performance-Benchmark.json` و اندازه‌گیری‌های ثبت‌شده در همین بسته استخراج شده‌اند.

