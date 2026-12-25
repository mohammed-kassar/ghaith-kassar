export const ADMIN_PASSCODE_SALT = "iu-ai-portal-2026::";
export const ADMIN_PASSCODE_HASH = "811f0336c4fa3df55e7096f2ce3f5811a90a5f680e299e6c30b94aebac694274";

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
    { id: 101, title: 'تقرير عملي: البوابات المنطقية (Logic Gates)', subject: 'Digital Logic (المنطق الرقمي)', due: '2026-12-26', priority: 'high', notes: 'إرفاق مخططات الدوائر وجداول الحقيقة مع نتائج المختبر.' },
    { id: 102, title: 'حل تمارين الحلقات التكرارية (Loops & Conditions)', subject: 'Fundamentals of Programming (أساسيات البرمجة)', due: '2026-12-28', priority: 'medium', notes: 'تسليم ملفات الكود مع تعليقات توضيحية لنتائج التشغيل.' },
    { id: 103, title: 'ملخص حول تطبيقات الذكاء الاصطناعي الحديثة', subject: 'Introduction to AI (مقدمة في الذكاء الاصطناعي)', due: '2026-12-30', priority: 'high', notes: 'تقرير موجز يتناول أبرز تطبيقات الذكاء الاصطناعي في الهندسة والطب.' },
    { id: 104, title: 'تمارين المصفوفات والجبر الخطي (Mathematics I)', subject: 'Mathematics I (الرياضيات I)', due: '2026-12-24', priority: 'low', notes: 'مجموعة التمارين الأولى الخاصة بالعمليات على المصفوفات والمحددات.' }
];
