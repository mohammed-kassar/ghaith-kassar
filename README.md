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

**In English:** A modern RTL Arabic student portal built with HTML5, Tailwind CSS (CDN), Lucide Icons, and vanilla ES modules for first-stage morning-study students in the Department of AI Engineering Technologies at The Islamic University (2026–2027).

---

## المزايا الرئيسية | Key Features

- **3 تبويبات رئيسية | 3 Focused Tabs:**
  1. **لوحة التحكم الرئيسية | Dashboard:** عرض التاريخ (ar-IQ)، اقتباسات ذكاء اصطناعي متجددة، مؤشر المحاضرة الحالية/القادمة، ملخص الواجبات والمشاريع والأولويات العالية، إجمالي المحاضرات الأسبوعية (نظري / عملي)، وقائمة سريعة لمحاضرات اليوم وأقرب المواعيد.
  2. **جدول المحاضرات الأسبوعي | Weekly Lecture Schedule:** تصفية حسب اليوم (الأسبوع بالكامل، السبت–الأربعاء) مع تمييز يوم اليوم تلقائياً، والتبديل بين **عرض البطاقات (Card View)** و**عرض الجدول المختصر (Table View)**، وشارات ملونة للمحاضرات النظرية والعملية واستراحة الصلاة.
  3. **الواجبات والمشاريع | Assignments & Projects:** عرض جميع الواجبات والمشاريع مع أدوات تصفية حسب **المادة الدراسية**، و**الأولوية** (عالية / متوسطة / منخفضة)، و**البحث الفوري**، بالإضافة إلى عدّادات زمنية نسبية لمواعيد التسليم.
- **وضع المشرف | Admin Mode (CRUD):** تسجيل دخول للمشرف يتيح إضافة وتعديل وحذف المحاضرات والواجبات والمشاريع مباشرة من الواجهة، مع خيار استعادة البيانات الافتراضية.
- **المظهر الليلي والنهاري | Dark & Light Theme:** يدعم التبديل السلس بين الوضع الداكن (الافتراضي) والفاتح مع حفظ الاختيار.
- **تخزين محلي ومزامنة سحابية اختيارية | Persistence & Optional Cloud Sync:** حفظ البيانات محلياً عبر `localStorage` مع دعم اختياري للمزامنة عبر **Firebase Firestore** عند تعريف `window.__firebase_config`، ويعمل بدون أخطاء على الاستضافة الثابتة (localhost / GitHub Pages).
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
    │   └── styles.css                   # التنسيقات المخصصة والثيمات والتأثيرات البصرية
    ├── js/
    │   ├── data.js                      # البيانات الافتراضية (المواد، المحاضرات، الواجبات، الاقتباسات)
    │   └── app.js                       # منطق التطبيق، إدارة الحالة، CRUD، والتخزين
    └── images/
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

1. أنشئ مستودعاً جديداً على GitHub (مثلاً: `iu-ai-student-portal`).
2. ارفع ملفات المشروع إلى الفرع الرئيسي `main`:
   ```bash
   git init
   git add .
   git commit -m "Initial commit: IU AI Engineering student portal"
   git branch -M main
   git remote add origin https://github.com/<USERNAME>/<REPO_NAME>.git
   git push -u origin main
   ```
3. من إعدادات المستودع في GitHub، انتقل إلى **Settings → Pages**.
4. تحت **Build and deployment**:
   - **Source:** اختر `Deploy from a branch`.
   - **Branch:** اختر `main` والمجلد `/ (root)` ثم اضغط **Save**.
5. بعد دقيقة واحدة سيظهر رابط البوابة على:
   `https://<USERNAME>.github.io/<REPO_NAME>/`

---

## ملاحظات تقنية | Notes

- رمز وضع المشرف الافتراضي معرّف داخل `assets/js/data.js` (`ADMIN_PASSCODE`).
- يتم حفظ التعديلات المحلية في `localStorage` تحت المفتاح `iu_ai_portal_v1` وحالة المظهر تحت `iu_ai_portal_theme`.
- للمزامنة الاختيارية مع Firebase Firestore، يمكن تعريف `window.__firebase_config` قبل تحميل `assets/js/app.js`.
- تم استبعاد مجلد `New folder/` من التحكم بالإصدارات عبر `.gitignore`.

---

<p align="center">
  © 2026–2027 الجامعة الإسلامية — قسم هندسة تقنيات الذكاء الاصطناعي (المرحلة الأولى)
</p>
