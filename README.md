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
- **وضع المشرف المتزامن عبر GitHub | Global Admin Mode (GitHub Sync):** تسجيل دخول المشرف باستخدام **GitHub Fine-Grained Token** مخصص لهذا المستودع فقط (`Contents: Read and write`)؛ كل إضافة أو تعديل أو حذف يُحفظ مباشرة في `data/portal-state.json` ويظهر تلقائياً لجميع الطلبة عبر جميع الأجهزة.
- **نظام الإشعارات والتنبيهات | Notifications Center:** جرس إشعارات مدمج مع إشعارات المتصفح المباشرة (`Notification API`) وصوت تنبيه خفيف:
  - تنبيه قبل بدء المحاضرة بـ **5 دقائق**.
  - تنبيه عند **بدء المحاضرة** بالضبط.
  - تنبيه فوري عند **إضافة واجب أو مشروع جديد**.
- **المظهر الليلي والنهاري | Dark & Light Theme:** يدعم التبديل السلس بين الوضع الداكن (الافتراضي) والفاتح مع حفظ الاختيار.
- **تخزين محلي آمن | Local Persistence:** حفظ البيانات محلياً عبر `localStorage` مع التحقق من صحة البيانات وحدود الحجم، ويعمل بدون أخطاء على الاستضافة الثابتة (localhost / GitHub Pages).
- **تصميم متجاوب | Fully Responsive:** واجهة متكاملة للهواتف والأجهزة اللوحية والحواسيب المكتبية مع شعارَي الجامعة والقسم.

---

## هيكل الملفات | File Structure

```text
e:\gg\
├── index.html                           # الصفحة الرئيسية للواجهة (RTL Arabic HTML5)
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

- **سياسة أمان المحتوى (CSP):** تفعيل وسم `<meta http-equiv="Content-Security-Policy">` صارم (`script-src 'self'`, `connect-src 'self' https://api.github.com`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`) مع `<meta name="referrer" content="no-referrer">`.
- **أصول محلية بدون سكربتات خارجية:** استبدال سكربتات الـ CDN الخارجية غير المثبتة بملف `assets/css/tailwind.min.css` مبني محلياً ونسخة مثبتة محلياً من `lucide.min.js` (v0.475.0).
- **الحماية من XSS والتحقق من المدخلات:** ترميز جميع النصوص المعروضة عبر `escapeHtml()`، إضافة `maxlength` على جميع الحقول، قصّ وتنظيف النصوص وإزالة محارف التحكم، والتحقق من صيغ الوقت (`HH:MM`) والتاريخ (`YYYY-MM-DD`) وفرض حد أقصى لعدد العناصر وحجم البيانات.
- **مصادقة مشرف حقيقية عبر GitHub API:** إزالة الرمز النصي/المحلي واستبداله بـ **GitHub Fine-Grained Personal Access Token** مقيّد بمستودع `ghaith-kassar` وصلاحية `Contents: Read and write`، يُتحقق منه مباشرة من GitHub API قبل السماح بأي تعديل مشترك.
- **ملاحظة:** لا يتم تخزين أي توكن داخل الكود أو المستودع إطلاقاً؛ يُحفظ في `sessionStorage` (أو `localStorage` فقط إذا فعّل المشرف خيار تذكّر الجهاز).

---

## ملاحظات تقنية | Notes

- يتم جلب البيانات المشتركة من `data/portal-state.json` وتحديثها تلقائياً كل 45 ثانية لجميع الطلبة، مع حفظ نسخة مؤقتة محلية للعرض السريع.
- تفضيلات الإشعارات وسجل التنبيهات تُحفظ محلياً في المتصفح (`iu_ai_portal_notif_prefs` و`iu_ai_portal_notif_log`).
- تم استبعاد مجلدات `New folder/` و`corses/` و`.playwright-mcp/` و`.vscode/` من التحكم بالإصدارات عبر `.gitignore`.

---

<p align="center">
  © 2026–2027 الجامعة الإسلامية — قسم هندسة تقنيات الذكاء الاصطناعي (المرحلة الأولى)
</p>
