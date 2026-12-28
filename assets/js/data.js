export const PORTAL_API_CONFIG = Object.freeze({
    baseUrl: 'https://ghaith-kassar-api.ghaith-kassar.workers.dev',
    fallbackDataPath: 'data/portal-state.json',
    vapidPublicKey: 'BLSiWVquPHBrH-sby0wgxTtqKD6Q7rpPScQ8w0Nyrc3jnnei7FiTcRQzpFKlW6b-TCcI87HfJuZs---hJPYKNy8'
});

export const DAYS = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء'];

export const AI_QUOTES = [
    "الذكاء الاصطناعي هو الكهرباء الجديدة؛ استمر في التعلم والتجربة اليومية لتصنع الفارق.",
    "البيانات هي الوقود، والخوارزميات هي المحرك، لكن فضولك العلمي هو القائد الحقيقي.",
    "كل نموذج ناجح بدأ بفكرة بسيطة وتجارب فاشلة كثيرة. لا تتوقف عن التدريب والتجربة!",
    "فهم الرياضيات خلف الشبكات العصبية يحولك من مستخدم للأدوات إلى مبتكر حقيقي.",
    "القليل من القراءة في الأوراق البحثية (Papers) يومياً يصنع فجوة معرفية هائلة بعد عام."
];

export const STAGE_ONE_SUBJECTS = [
    'Digital Logic (المنطق الرقمي)',
    'Fundamentals of Programming (أساسيات البرمجة)',
    'Introduction to AI (مقدمة في الذكاء الاصطناعي)',
    'DC Circuit Analysis (تحليل دوائر التيار المستمر)',
    'Mathematics I (الرياضيات I)',
    'English Language I (اللغة الإنجليزية I)',
    'Islamic Thought I (الفكر الإسلامي I)',
    'Democracy & Human Rights (الديمقراطية وحقوق الإنسان)'
];

export const DEFAULT_LECTURES = [
    { id: 1, day: 'السبت', subject: 'Digital Logic - المنطق الرقمي', start: '08:30', end: '10:30', room: 'Lab 14', prof: 'Mr. Ahmed Salim', type: 'عملي' },
    { id: 2, day: 'السبت', subject: 'Islamic Thought I - الفكر الإسلامي I', start: '11:00', end: '12:00', room: '-', prof: '-', type: 'نظري' },
    { id: 3, day: 'السبت', subject: 'Prayer Time - استراحة الصلاة', start: '12:00', end: '12:30', room: 'المصلى / استراحة', prof: '-', type: 'استراحة' },
    { id: 4, day: 'السبت', subject: 'Digital Logic - المنطق الرقمي', start: '12:30', end: '13:30', room: 'Lab 12', prof: 'Mr. Ahmed Salim', type: 'عملي' },
    { id: 5, day: 'السبت', subject: 'Digital Logic - المنطق الرقمي', start: '13:30', end: '14:30', room: 'Hall 12', prof: 'Mr. Ahmed Salim', type: 'نظري' },
    { id: 6, day: 'الأحد', subject: 'Fundamentals of Programming - أساسيات البرمجة', start: '08:30', end: '10:30', room: 'Lab 14', prof: 'Mr. Hussein Shaheed', type: 'عملي' },
    { id: 7, day: 'الأحد', subject: 'Introduction to Artificial Intelligence - مقدمة في الذكاء الاصطناعي', start: '10:30', end: '11:30', room: 'Hall 12', prof: 'Dr. Ahmed Nasser', type: 'نظري' },
    { id: 8, day: 'الأحد', subject: 'Prayer Time - استراحة الصلاة', start: '12:00', end: '12:30', room: 'المصلى / استراحة', prof: '-', type: 'استراحة' },
    { id: 9, day: 'الأحد', subject: 'English Language I - اللغة الإنجليزية I', start: '12:30', end: '13:30', room: 'Hall 12', prof: '-', type: 'نظري' },
    { id: 10, day: 'الاثنين', subject: 'Fundamentals of Programming - أساسيات البرمجة', start: '08:30', end: '10:30', room: 'Hall 12', prof: 'Mr. Hussein Shaheed', type: 'نظري' },
    { id: 11, day: 'الاثنين', subject: 'Introduction to Artificial Intelligence - مقدمة في الذكاء الاصطناعي', start: '10:30', end: '11:30', room: 'Lab 14', prof: 'Dr. Ahmed Nasser', type: 'عملي' },
    { id: 12, day: 'الاثنين', subject: 'Prayer Time - استراحة الصلاة', start: '12:00', end: '12:30', room: 'المصلى / استراحة', prof: '-', type: 'استراحة' },
    { id: 13, day: 'الاثنين', subject: 'DC Circuit Analysis - تحليل دوائر التيار المستمر', start: '12:30', end: '13:30', room: 'Hall 12', prof: 'Mr. Maytham Azhar', type: 'نظري' },
    { id: 14, day: 'الثلاثاء', subject: 'Mathematics I - الرياضيات I', start: '08:30', end: '11:30', room: 'Hall 12', prof: 'Mr. Ihab Mahdi', type: 'نظري' },
    { id: 15, day: 'الثلاثاء', subject: 'Prayer Time - استراحة الصلاة', start: '12:00', end: '12:30', room: 'المصلى / استراحة', prof: '-', type: 'استراحة' },
    { id: 16, day: 'الثلاثاء', subject: 'Democracy & Human Rights - الديمقراطية وحقوق الإنسان', start: '12:30', end: '13:30', room: 'Hall 9', prof: '-', type: 'نظري' },
    { id: 17, day: 'الأربعاء', subject: 'DC Circuit Analysis - تحليل دوائر التيار المستمر', start: '08:30', end: '10:30', room: 'Lab 14', prof: 'Mr. Maytham Azhar', type: 'عملي' },
    { id: 18, day: 'الأربعاء', subject: 'Fundamentals of Programming - أساسيات البرمجة', start: '10:30', end: '11:30', room: 'Lab 14', prof: 'Mr. Hussein Shaheed', type: 'عملي' },
    { id: 19, day: 'الأربعاء', subject: 'Prayer Time - استراحة الصلاة', start: '12:00', end: '12:30', room: 'المصلى / استراحة', prof: '-', type: 'استراحة' }
];

export const DEFAULT_ASSIGNMENTS = [
    { id: 101, title: 'تقرير عملي: البوابات المنطقية (Logic Gates)', subject: 'Digital Logic (المنطق الرقمي)', due: '2026-12-26', dueTime: '23:59', notes: 'إرفاق مخططات الدوائر وجداول الحقيقة مع نتائج المختبر.' },
    { id: 102, title: 'حل تمارين الحلقات التكرارية (Loops & Conditions)', subject: 'Fundamentals of Programming (أساسيات البرمجة)', due: '2026-12-28', dueTime: '23:59', notes: 'تسليم ملفات الكود مع تعليقات توضيحية لنتائج التشغيل.' },
    { id: 103, title: 'ملخص حول تطبيقات الذكاء الاصطناعي الحديثة', subject: 'Introduction to AI (مقدمة في الذكاء الاصطناعي)', due: '2026-12-30', dueTime: '23:59', notes: 'تقرير موجز يتناول أبرز تطبيقات الذكاء الاصطناعي في الهندسة والطب.' },
    { id: 104, title: 'تمارين المصفوفات والجبر الخطي (Mathematics I)', subject: 'Mathematics I (الرياضيات I)', due: '2026-12-24', dueTime: '23:59', notes: 'مجموعة التمارين الأولى الخاصة بالعمليات على المصفوفات والمحددات.' }
];

export const COURSE_MATERIALS = [
    {
        id: 'dc-circuit-analysis',
        subjectAr: 'تحليل دوائر التيار المستمر',
        subjectEn: 'DC Circuit Analysis',
        professor: 'Mr. Maytham Azhar',
        description: 'محاضرات النظري وتجارب المختبر (قانون أوم، كيرشوف، التوالي والتوازي، ستار-دلتا، والقدرة والطاقة).',
        accent: 'blue',
        format: 'PPTX',
        zipFileName: 'dc-circuit-analysis.zip',
        zipPath: 'assets/materials/dc-circuit-analysis.zip',
        sizeLabel: '3.52 MB',
        files: [
            { name: 'DC_Week1_Lecture_EN_Student.pptx', label: 'Week 1 Lecture (EN)', category: 'محاضرة', ext: 'PPTX' },
            { name: 'DC_Week2_Lecture_EN_Student.pptx', label: 'Week 2 Lecture (EN)', category: 'محاضرة', ext: 'PPTX' },
            { name: 'DC_Week4_Kirchhoff_Student.pptx', label: 'Week 4 — Kirchhoff Laws', category: 'محاضرة', ext: 'PPTX' },
            { name: 'DC_Week5_Power_Energy.pptx', label: 'Week 5 — Power & Energy', category: 'محاضرة', ext: 'PPTX' },
            { name: 'DC_Lab1_Series_Parallel_Student.pptx', label: 'Lab 1 — Series & Parallel Circuits', category: 'مختبر', ext: 'PPTX' },
            { name: 'DC Lab2 Ohms Law Student.pptx', label: "Lab 2 — Ohm's Law", category: 'مختبر', ext: 'PPTX' },
            { name: 'DC_Lab3_Ohms_Law_Multisim_Student.pptx', label: "Lab 3 — Ohm's Law (Multisim)", category: 'مختبر', ext: 'PPTX' },
            { name: 'DC_Lab4_Kirchhoff_Student.pptx', label: 'Lab 4 — Kirchhoff Laws', category: 'مختبر', ext: 'PPTX' },
            { name: 'DC_Lab5_Kirchhoff_Multisim.pptx', label: 'Lab 5 — Kirchhoff (Multisim)', category: 'مختبر', ext: 'PPTX' },
            { name: 'DC_Lab6_Star_Delta_Multisim_Student.pptx', label: 'Lab 6 — Star-Delta (Multisim)', category: 'مختبر', ext: 'PPTX' }
        ]
    },
    {
        id: 'digital-logic',
        subjectAr: 'المنطق الرقمي',
        subjectEn: 'Digital Logic',
        professor: 'Mr. Ahmed Salim',
        description: 'ملازم المحاضرات النظرية (1–3) وأدلة المختبر العملية (Lab 1–4) بصيغة PDF.',
        accent: 'violet',
        format: 'PDF',
        zipFileName: 'digital-logic.zip',
        zipPath: 'assets/materials/digital-logic.zip',
        sizeLabel: '12.77 MB',
        files: [
            { name: 'Digital Logic 1.pdf', label: 'Digital Logic — Lecture 1', category: 'محاضرة', ext: 'PDF' },
            { name: 'Digital Logic 2.pdf', label: 'Digital Logic — Lecture 2', category: 'محاضرة', ext: 'PDF' },
            { name: 'Digital Logic 3.pdf', label: 'Digital Logic — Lecture 3', category: 'محاضرة', ext: 'PDF' },
            { name: 'Digital Logic Lab 1.pdf', label: 'Digital Logic — Lab 1', category: 'مختبر', ext: 'PDF' },
            { name: 'Digital Logic Lab 2.pdf', label: 'Digital Logic — Lab 2', category: 'مختبر', ext: 'PDF' },
            { name: 'Digital Logic Lab 3.pdf', label: 'Digital Logic — Lab 3', category: 'مختبر', ext: 'PDF' },
            { name: 'Digital Logic Lab 4.pdf', label: 'Digital Logic — Lab 4', category: 'مختبر', ext: 'PDF' }
        ]
    },
    {
        id: 'mathematics-1',
        subjectAr: 'الرياضيات I',
        subjectEn: 'Mathematics I',
        professor: 'Mr. Ihab Mahdi',
        description: 'أجزاء المصفوفات (Matrices) والمحددات والمعكوس (Determinants & Inverse) كاملة بصيغة PDF.',
        accent: 'cyan',
        format: 'PDF',
        zipFileName: 'mathematics-1.zip',
        zipPath: 'assets/materials/mathematics-1.zip',
        sizeLabel: '6.75 MB',
        files: [
            { name: 'Lecture1_Matrices_Part1.pdf', label: 'Lecture 1 — Matrices (Part 1)', category: 'محاضرة', ext: 'PDF' },
            { name: 'Lecture1_Matrices_Part2.pdf', label: 'Lecture 1 — Matrices (Part 2)', category: 'محاضرة', ext: 'PDF' },
            { name: 'Lecture1 Matrices Part3.pdf', label: 'Lecture 1 — Matrices (Part 3)', category: 'محاضرة', ext: 'PDF' },
            { name: 'Lecture2 Determinants Inverse Part1.pdf', label: 'Lecture 2 — Determinants & Inverse (Part 1)', category: 'محاضرة', ext: 'PDF' },
            { name: 'Lecture2 Determinants Inverse Part2.pdf', label: 'Lecture 2 — Determinants & Inverse (Part 2)', category: 'محاضرة', ext: 'PDF' },
            { name: 'Lecture2 Determinants Inverse Part3.pdf', label: 'Lecture 2 — Determinants & Inverse (Part 3)', category: 'محاضرة', ext: 'PDF' }
        ]
    },
    {
        id: 'english-language-1',
        subjectAr: 'اللغة الإنجليزية I',
        subjectEn: 'English Language I',
        professor: '',
        description: 'الملزمة الرئيسية لمادة اللغة الإنجليزية وملف القصة والفقرات والحوار.',
        accent: 'amber',
        format: 'PDF',
        zipFileName: 'english-language-1.zip',
        zipPath: 'assets/materials/english-language-1.zip',
        sizeLabel: '416 KB',
        files: [
            { name: 'ENGLISH LANGUAGE ملزمة .pdf', label: 'ملزمة اللغة الإنجليزية الرئيسية', category: 'ملزمة', ext: 'PDF' },
            { name: 'The Story -paragraph-dialoge.pdf', label: 'The Story — Paragraph & Dialogue', category: 'ملزمة', ext: 'PDF' }
        ]
    }
];
