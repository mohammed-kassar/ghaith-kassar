# منصة طلبة هندسة الذكاء الاصطناعي | الجامعة الإسلامية
## Islamic University — Dept. of AI Engineering Technologies Student Portal
**المرحلة الأولى • الدراسة الصباحية • العام الدراسي 2026–2027**  
**Stage 1 • Morning Study • Academic Year 2026–2027**

<p align="center">
  <img src="assets/images/islamic-university-logo.jpg" alt="The Islamic University Crest" width="110" />
  &nbsp;&nbsp;&nbsp;&nbsp;
  <img src="assets/images/ai-dept-logo.jpg" alt="Dept. of AI Engineering Technologies Crest" width="110" />
</p>

---

## نظرة عامة | Overview

**بالعربية:** بوابة طلابية أكاديمية ثنائية الهوية (تصميم عربي RTL عصري باستخدام Tailwind CSS وخط Tajawal/Plus Jakarta Sans وأيقونات Lucide) مخصصة لطلبة قسم هندسة تقنيات الذكاء الاصطناعي في الجامعة الإسلامية — المرحلة الأولى، الدراسة الصباحية (2026–2027).

**In English:** A modern RTL Arabic student portal built with HTML5, self-hosted static Tailwind CSS, pinned local Lucide Icons, and vanilla ES modules for first-stage morning-study students in the Department of AI Engineering Technologies at The Islamic University (2026–2027).

---

## المزايا الرئيسية | Key Features

- **4 تبويبات رئيسية | 4 Focused Tabs:**
  1. **لوحة التحكم الرئيسية | Dashboard:** عرض التاريخ (ar-IQ)، اقتباسات ذكاء اصطناعي متجددة، مؤشر المحاضرة الحالية/القادمة، ملخص الواجبات والمشاريع (لا زال متاحاً / انتهى موعده)، إجمالي المحاضرات الأسبوعية (نظري / عملي)، وقائمة سريعة لمحاضرات اليوم وأقرب المواعيد.
  2. **جدول المحاضرات الأسبوعي | Weekly Lecture Schedule:** تصفية حسب اليوم (الأسبوع بالكامل، السبت–الأربعاء) مع تمييز يوم اليوم تلقائياً، والتبديل بين **عرض البطاقات (Card View)** و**عرض الجدول المختصر (Table View)**، وشارات ملونة للمحاضرات النظرية والعملية واستراحة الصلاة.
  3. **الواجبات والمشاريع | Assignments & Projects:** عرض جميع الواجبات والمشاريع مع **مؤقّت عد تنازلي مباشر (Live Countdown Timer)** يتحول تلقائياً إلى «انتهى موعده» عند انتهاء وقت التسليم، وأدوات تصفية حسب **المادة الدراسية**، و**حالة الموعد** (لا زال متاحاً / انتهى موعده)، و**البحث الفوري**.
  4. **المواد والملازم الدراسية | Courses & Study Materials:** عرض جميع ملازم ومحاضرات ومختبرات المواد الأربع (25 ملفاً) مع البحث الفوري وروابط تحميل مباشرة بصيغة `.zip` لكل مادة.
- **ربط شعار الجامعة الإسلامية | Official University Link:** الضغط على شعار الجامعة الإسلامية ينقل المستخدم مباشرة إلى الموقع الرسمي للجامعة (`https://iunajaf.edu.iq/`).
- **وضع المشرف المتزامن عبر Cloudflare | Global Admin Mode (Cloudflare Workers + KV):** تسجيل دخول بسيط برمز المشرف (يُتحقق منه على الخادم بشكل آمن بدون كشفه في الكود)، وكل إضافة أو تعديل أو حذف يُحفظ فوراً في **Cloudflare KV** ويظهر لجميع الطلبة خلال أقل من ثانية!
- **تطبيق ويب قابل للتثبيت وإشعارات خلفية حقيقية | Installable PWA + Web Push + Cron:**
  - ملف `manifest.webmanifest` وService Worker (`sw.js`) وأيقونات `192×192` و`512×512` لتثبيت المنصة كتطبيق مستقل على أندرويد وآيفون (iOS 16.4+) وسطح المكتب.
  - **إشعارات Web Push (RFC 8291/8292)** مشفّرة تعمل تلقائياً بمجرد تثبيت التطبيق وتصل للطلبة **حتى عند إغلاق التطبيق أو المتصفح بالكامل**: تنبيه تلقائي قبل المحاضرة بـ **5 دقائق** فقط (عبر **Cloudflare Cron Trigger** بتوقيت العراق `UTC+3`)، وتنبيه فوري عند إضافة أي واجب جديد!
  - **مركز الإشعارات والنشاطات:** يعرض أحدث الواجبات المتاحة مع مؤقت العد التنازلي المباشر وسجل التنبيهات الأخيرة بنقرة واحدة بدون قوائم إعدادات معقدة.
- **المظهر الليلي والنهاري | Dark & Light Theme:** يدعم التبديل السلس بين الوضع الداكن (الافتراضي) والفاتح مع حفظ الاختيار.
- **تخزين محلي آمن | Local Persistence:** حفظ البيانات محلياً عبر `localStorage` مع التحقق من صحة البيانات وحدود الحجم، ويعمل بدون أخطاء على الاستضافة الثابتة (localhost / GitHub Pages).
- **تصميم متجاوب | Fully Responsive:** واجهة متكاملة للهواتف والأجهزة اللوحية والحواسيب المكتبية مع شعارَي الجامعة والقسم.

---

## هيكل الملفات | File Structure

```text
e:\gg\
├── index.html                           # الصفحة الرئيسية للواجهة (RTL Arabic HTML5)
├── manifest.webmanifest                 # تعريف التطبيق القابل للتثبيت (PWA)
├── sw.js                                # Service Worker للعمل السريع وإشعارات الخلفية
├── README.md                            # التوثيق الثنائي اللغة
├── .gitignore                           # الملفات والمجلدات المستبعدة من Git
└── assets/
    ├── css/
    │   ├── tailwind.min.css             # ملف Tailwind CSS الثابت المستضاف محلياً
    │   └── styles.css                   # التنسيقات المخصصة والثيمات والتأثيرات البصرية
    ├── vendor/
    │   └── lucide.min.js                # أيقونات Lucide بإصدار مثبت (0.475.0)
    ├── js/
    │   ├── data.js                      # البيانات الافتراضية وحزم الملازم المضغوطة
    │   └── app.js                       # منطق التطبيق، إدارة الحالة، CRUD، والتخزين
    ├── materials/                       # ملفات ZIP لملازم المواد الدراسية (4 مواد / 25 ملفاً)
    └── images/
└── data/
    └── portal-state.json                # البيانات المشتركة لجميع الطلبة (تُحدَّث عبر المشرف)
        ├── islamic-university-logo.jpg  # شعار الجامعة الإسلامية
        └── ai-dept-logo.jpg             # شعار قسم هندسة تقنيات الذكاء الاصطناعي
```

---

## التشغيل والمعاينة المحلية | Local Preview

نظراً لاستخدام وحدات JavaScript (`<script type="module">`)، يُفضَّل تشغيل المشروع عبر خادم محلي بسيط بدلاً من فتح الملف مباشرة بـ `file://`:

Because the app uses ES modules (`<script type="module">`), serve the directory over HTTP rather than opening `index.html` directly:

### Python
```bash
python -m http.server 8080
```
ثم افتح المتصفح على: `http://localhost:8080`

### Node.js (`npx serve`)
```bash
npx serve .
```

### VS Code Live Server
انقر بزر الفأرة الأيمن على `index.html` واختر **Open with Live Server**.

---

## النشر على GitHub Pages | GitHub Pages Deployment

الرابط المباشر الحالي: **https://mohammed-kassar.github.io/ghaith-kassar/**

1. المستودع: `https://github.com/mohammed-kassar/ghaith-kassar` (الفرع الرئيسي `main`).
2. من إعدادات المستودع في GitHub، انتقل إلى **Settings → Pages**.
3. تحت **Build and deployment**:
   - **Source:** `Deploy from a branch`.
   - **Branch:** `main` والمجلد `/ (root)`.

---

## التحصينات الأمنية | Security Hardening

- **سياسة أمان المحتوى (CSP):** تفعيل وسم `<meta http-equiv="Content-Security-Policy">` صارم (`script-src 'self'`, `connect-src 'self' https://ghaith-kassar-api.ghaith-kassar.workers.dev`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`) مع `<meta name="referrer" content="no-referrer">`.
- **أصول محلية بدون سكربتات خارجية:** استبدال سكربتات الـ CDN الخارجية غير المثبتة بملف `assets/css/tailwind.min.css` مبني محلياً ونسخة مثبتة محلياً من `lucide.min.js` (v0.475.0).
- **الحماية من XSS والتحقق من المدخلات:** ترميز جميع النصوص المعروضة عبر `escapeHtml()`، إضافة `maxlength` على جميع الحقول، قصّ وتنظيف النصوص وإزالة محارف التحكم، والتحقق من صيغ الوقت (`HH:MM`) والتاريخ (`YYYY-MM-DD`) وفرض حد أقصى لعدد العناصر وحجم البيانات.
- **مصادقة مشرف آمنة عبر Cloudflare Workers:** رمز المشرف ومفتاح توقيع الجلسات محفوظان كأسرار مشفّرة (`secret_text`) داخل **Cloudflare Worker** (`ghaith-kassar-api`)؛ يتم التحقق بزمن ثابت عبر Web Crypto وإصدار جلسة موقعة بـ `HMAC-SHA256` صالحة لـ 12 ساعة.
- **ملاحظة:** لا يتم تخزين أي رمز أو مفتاح سري داخل كود الواجهة أو مستودع Git.

---

## ملاحظات تقنية | Notes

- يتم جلب البيانات المشتركة من `https://ghaith-kassar-api.ghaith-kassar.workers.dev/api/state` وتحديثها تلقائياً كل 30 ثانية لجميع الطلبة، مع نسخة احتياطية ثابتة في `data/portal-state.json`.
- سجل التنبيهات الأخيرة يُحفظ محلياً في المتصفح (`iu_ai_portal_notif_log`) وتعمل الإشعارات تلقائياً (قبل المحاضرات بـ 5 دقائق وعند إضافة الواجبات الجديدة).
- تم استبعاد مجلدات `New folder/` و`corses/` و`.playwright-mcp/` و`.vscode/` من التحكم بالإصدارات عبر `.gitignore`.

---

<p align="center">
  © 2026–2027 الجامعة الإسلامية — قسم هندسة تقنيات الذكاء الاصطناعي (المرحلة الأولى)
</p>
