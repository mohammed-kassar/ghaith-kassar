import {
    PORTAL_API_CONFIG,
    DAYS,
    AI_QUOTES,
    STAGE_ONE_SUBJECTS,
    DEFAULT_LECTURES,
    DEFAULT_ASSIGNMENTS,
    COURSE_MATERIALS
} from './data.js';

const STORAGE_KEY = 'iu_ai_portal_v2_cache';
const THEME_KEY = 'iu_ai_portal_theme';
const ADMIN_SESSION_KEY = 'iu_ai_portal_cf_session';
const ADMIN_REMEMBER_KEY = 'iu_ai_portal_cf_remember';
const NOTIF_LOG_KEY = 'iu_ai_portal_notif_log';
const NOTIF_FIRED_KEY = 'iu_ai_portal_notif_fired';
const SEEN_ASSIGNMENTS_KEY = 'iu_ai_portal_seen_assignments';
const AUTO_NOTIF_PROMPTED_KEY = 'iu_ai_portal_auto_notif_prompted';

const MAX_LECTURES = 100;
const MAX_ASSIGNMENTS = 100;
const MAX_STORAGE_BYTES = 200000;
const MAX_NOTIF_LOG = 30;
const MAX_FIRED_KEYS = 500;
const SYNC_INTERVAL_MS = 30000;
const LECTURE_NOTIF_INTERVAL_MS = 20000;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const SAFE_MATERIAL_ZIP_PATH_RE = /^assets\/materials\/[a-zA-Z0-9._-]+\.zip$/;
const SAFE_MATERIAL_ZIP_NAME_RE = /^[a-zA-Z0-9._-]+\.zip$/;
const SAFE_BEARER_TOKEN_RE = /^[\x21-\x7E]{8,1024}$/;
const ALLOWED_TABS = ['dashboard', 'schedule', 'assignments', 'materials'];
const ALLOWED_NOTIF_CATEGORIES = ['pre5', 'assignment', 'info'];
const FORBIDDEN_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const ADMIN_MAX_ATTEMPTS = 5;
const ADMIN_LOCKOUT_MS = 60000;

const DAY_INDEX_TO_AR = {
    0: 'الأحد',
    1: 'الاثنين',
    2: 'الثلاثاء',
    3: 'الأربعاء',
    4: 'الخميس',
    5: 'الجمعة',
    6: 'السبت'
};

const TYPE_META = {
    'نظري': { label: 'نظري', className: 'badge-theory', icon: 'book-open' },
    'عملي': { label: 'عملي', className: 'badge-practical', icon: 'flask-conical' },
    'استراحة': { label: 'استراحة', className: 'badge-break', icon: 'coffee' }
};

const state = {
    lectures: [],
    assignments: [],
    activeTab: 'dashboard',
    selectedDay: 'all',
    scheduleView: 'cards',
    filters: {
        subject: 'all',
        status: 'all',
        search: ''
    },
    materialsSearch: '',
    isAdmin: false,
    adminToken: '',
    syncStatus: 'idle',
    lastSyncedAt: null,
    quoteIndex: 0
};

let failedAdminAttempts = 0;
let adminLockoutUntil = 0;
let isSavingRemote = false;

const notifState = {
    log: [],
    unreadCount: 0,
    firedKeys: Object.create(null)
};

/* ==========================================================================
   Utility & Security Helpers
   ========================================================================== */

function safeRelativeAssetUrl(path) {
    if (typeof path !== 'string') return '#';
    const trimmed = path.trim();
    if (!trimmed || trimmed.includes('..') || !SAFE_MATERIAL_ZIP_PATH_RE.test(trimmed)) {
        return '#';
    }
    return trimmed;
}

function safeZipDownloadName(fileName) {
    if (typeof fileName !== 'string') return 'materials.zip';
    const trimmed = fileName.trim();
    if (!trimmed || trimmed.includes('..') || !SAFE_MATERIAL_ZIP_NAME_RE.test(trimmed)) {
        return 'materials.zip';
    }
    return trimmed;
}

function isSafeAdminToken(token) {
    return typeof token === 'string' && SAFE_BEARER_TOKEN_RE.test(token);
}

function sanitizeText(value, maxLen, allowNewlines = false) {
    if (value === null || value === undefined) return '';
    let str = String(value);
    if (allowNewlines) {
        str = str.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
    } else {
        str = str.replace(/[\u0000-\u001F\u007F]/g, ' ');
    }
    return str.trim().slice(0, maxLen);
}

function isValidTime(timeStr) {
    return typeof timeStr === 'string' && TIME_RE.test(timeStr.trim());
}

function isValidDate(dateStr) {
    if (typeof dateStr !== 'string') return false;
    const trimmed = dateStr.trim();
    if (!DATE_RE.test(trimmed)) return false;
    const [y, m, d] = trimmed.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function cloneData(list) {
    return list.map((item) => ({ ...item }));
}

function refreshIcons() {
    if (typeof window !== 'undefined' && window.lucide && typeof window.lucide.createIcons === 'function') {
        try {
            window.lucide.createIcons();
        } catch (err) {
            console.warn('Lucide icon refresh skipped:', err);
        }
    }
}

function timeToMinutes(timeStr) {
    if (!timeStr || typeof timeStr !== 'string') return 0;
    const parts = timeStr.split(':').map(Number);
    if (parts.length < 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) return 0;
    return parts[0] * 60 + parts[1];
}

function formatDurationMinutes(totalMinutes) {
    const mins = Math.max(0, Math.round(totalMinutes));
    if (mins < 60) {
        if (mins <= 1) return 'أقل من دقيقة';
        if (mins === 2) return 'دقيقتان';
        if (mins <= 10) return `${mins} دقائق`;
        return `${mins} دقيقة`;
    }
    const hours = Math.floor(mins / 60);
    const rem = mins % 60;
    const hourText = hours === 1 ? 'ساعة' : hours === 2 ? 'ساعتين' : `${hours} ساعات`;
    if (rem === 0) return hourText;
    return `${hourText} و${rem} د`;
}

function formatTime12h(timeStr) {
    if (!timeStr || typeof timeStr !== 'string') return '';
    const [hRaw, mRaw] = timeStr.split(':').map(Number);
    if (Number.isNaN(hRaw) || Number.isNaN(mRaw)) return timeStr;
    const suffix = hRaw >= 12 ? 'م' : 'ص';
    const hour12 = hRaw % 12 === 0 ? 12 : hRaw % 12;
    const minute = String(mRaw).padStart(2, '0');
    return `${hour12}:${minute} ${suffix}`;
}

function getTodayArabicDay(date = new Date()) {
    return DAY_INDEX_TO_AR[date.getDay()] || 'السبت';
}

function getLocalDateKey(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function formatCountdownParts(remainingMs) {
    const totalSeconds = Math.max(0, Math.floor(remainingMs / 1000));
    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    const hh = String(hours).padStart(2, '0');
    const mm = String(minutes).padStart(2, '0');
    const ss = String(seconds).padStart(2, '0');
    const timeLtr = `\u2066${hh}:${mm}:${ss}\u2069`;
    if (days > 0) {
        let dayLabel = `${days} يوماً`;
        if (days === 1) dayLabel = 'يوم واحد';
        else if (days === 2) dayLabel = 'يومان';
        else if (days <= 10) dayLabel = `${days} أيام`;
        return `${dayLabel} و ${timeLtr}`;
    }
    return timeLtr;
}

function getAssignmentDeadlineMs(item) {
    const dueStr = isValidDate(item?.due) ? item.due.trim() : getLocalDateKey();
    const timeStr = isValidTime(item?.dueTime) ? item.dueTime.trim() : '23:59';
    const [y, m, d] = dueStr.split('-').map(Number);
    const [hh, mm] = timeStr.split(':').map(Number);
    const sec = timeStr === '23:59' ? 59 : 0;
    return new Date(y, m - 1, d, hh, mm, sec, 0).getTime();
}

function getAssignmentDeadlineStatus(item, nowMs = Date.now()) {
    const deadlineMs = getAssignmentDeadlineMs(item);
    const remainingMs = deadlineMs - nowMs;
    if (remainingMs > 0) {
        return {
            isExpired: false,
            status: 'active',
            label: 'لا زال متاحاً',
            deadlineMs,
            remainingMs,
            countdownText: formatCountdownParts(remainingMs)
        };
    }
    return {
        isExpired: true,
        status: 'expired',
        label: 'انتهى موعده',
        deadlineMs,
        remainingMs: 0,
        countdownText: 'انتهى موعده'
    };
}

function tickAssignmentCountdowns() {
    const nowMs = Date.now();
    let expiredTransition = false;
    document.querySelectorAll('[data-countdown-deadline]').forEach((el) => {
        const deadlineMs = Number(el.getAttribute('data-countdown-deadline'));
        if (!Number.isFinite(deadlineMs)) return;
        const remainingMs = deadlineMs - nowMs;
        if (remainingMs <= 0) {
            expiredTransition = true;
        } else {
            el.textContent = formatCountdownParts(remainingMs);
        }
    });
    if (expiredTransition) {
        renderDashboard();
        renderAssignments();
    }
}

function formatDueDateDisplay(dueStr) {
    if (!dueStr) return '-';
    const parts = String(dueStr).split('-').map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) return dueStr;
    const dateObj = new Date(parts[0], parts[1] - 1, parts[2]);
    try {
        return new Intl.DateTimeFormat('ar-IQ', {
            weekday: 'short',
            year: 'numeric',
            month: 'short',
            day: 'numeric'
        }).format(dateObj);
    } catch {
        return dueStr;
    }
}

function getNextId(items, startBase = 100) {
    let maxId = startBase;
    for (const item of items) {
        const numericId = Number(item.id);
        if (!Number.isNaN(numericId) && numericId > maxId) {
            maxId = numericId;
        }
    }
    return maxId + 1;
}

function normalizeLecture(raw, fallbackId) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const validType = Object.hasOwn(TYPE_META, raw.type) ? raw.type : 'نظري';
    let start = isValidTime(raw.start) ? raw.start.trim() : '08:30';
    let end = isValidTime(raw.end) ? raw.end.trim() : '09:30';
    if (timeToMinutes(end) <= timeToMinutes(start)) {
        start = '08:30';
        end = '09:30';
    }
    return {
        id: Number.isFinite(Number(raw.id)) && Number(raw.id) > 0 ? Math.floor(Number(raw.id)) : fallbackId,
        day: DAYS.includes(raw.day) ? raw.day : DAYS[0],
        subject: sanitizeText(raw.subject, 120) || 'محاضرة بدون عنوان',
        start,
        end,
        room: sanitizeText(raw.room, 60) || '-',
        prof: sanitizeText(raw.prof, 80) || '-',
        type: validType
    };
}

function normalizeAssignment(raw, fallbackId) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const due = isValidDate(raw.due) ? raw.due.trim() : getLocalDateKey();
    const dueTime = isValidTime(raw.dueTime) ? raw.dueTime.trim() : '23:59';
    return {
        id: Number.isFinite(Number(raw.id)) && Number(raw.id) > 0 ? Math.floor(Number(raw.id)) : fallbackId,
        title: sanitizeText(raw.title, 140) || 'واجب بدون عنوان',
        subject: sanitizeText(raw.subject, 120) || 'عام',
        due,
        dueTime,
        notes: sanitizeText(raw.notes, 600, true)
    };
}

function getLectureTypeMeta(type) {
    return Object.hasOwn(TYPE_META, type) ? TYPE_META[type] : TYPE_META['نظري'];
}

function sortLecturesChronologically(list) {
    return [...list].sort((a, b) => {
        const dayA = DAYS.indexOf(a.day);
        const dayB = DAYS.indexOf(b.day);
        const orderA = dayA === -1 ? 99 : dayA;
        const orderB = dayB === -1 ? 99 : dayB;
        if (orderA !== orderB) return orderA - orderB;
        return timeToMinutes(a.start) - timeToMinutes(b.start);
    });
}

function sortAssignmentsByDue(list) {
    const nowMs = Date.now();
    return [...list].sort((a, b) => {
        const statusA = getAssignmentDeadlineStatus(a, nowMs);
        const statusB = getAssignmentDeadlineStatus(b, nowMs);
        if (statusA.isExpired !== statusB.isExpired) {
            return statusA.isExpired ? 1 : -1;
        }
        if (!statusA.isExpired) {
            return statusA.deadlineMs - statusB.deadlineMs;
        }
        return statusB.deadlineMs - statusA.deadlineMs;
    });
}

/* ==========================================================================
   Toast Notifications
   ========================================================================== */

function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const palette = {
        success: {
            icon: 'check-circle-2',
            wrap: 'bg-emerald-950/92 text-emerald-100 border-emerald-500/40',
            iconColor: 'text-emerald-400'
        },
        error: {
            icon: 'alert-circle',
            wrap: 'bg-rose-950/92 text-rose-100 border-rose-500/40',
            iconColor: 'text-rose-400'
        },
        warning: {
            icon: 'alert-triangle',
            wrap: 'bg-amber-950/92 text-amber-100 border-amber-500/40',
            iconColor: 'text-amber-400'
        },
        info: {
            icon: 'info',
            wrap: 'bg-slate-900/95 text-slate-100 border-blue-500/35',
            iconColor: 'text-cyan-400'
        }
    };

    const style = Object.hasOwn(palette, type) ? palette[type] : palette.info;
    const toast = document.createElement('div');
    toast.className = `toast-item flex items-center gap-3 px-4 py-3 rounded-2xl border shadow-xl backdrop-blur-md text-xs sm:text-sm font-bold ${style.wrap}`;
    toast.innerHTML = `
        <i data-lucide="${style.icon}" class="w-4 h-4 shrink-0 ${style.iconColor}"></i>
        <span class="flex-1 leading-snug">${escapeHtml(message)}</span>
    `;
    container.appendChild(toast);
    refreshIcons();

    window.setTimeout(() => {
        toast.classList.add('toast-leaving');
        window.setTimeout(() => toast.remove(), 260);
    }, 3200);
}

/* ==========================================================================
   Cloudflare Workers + KV Global Persistence & Offline Cache
   ========================================================================== */

function formatClockHHMM(date = new Date()) {
    const h = String(date.getHours()).padStart(2, '0');
    const m = String(date.getMinutes()).padStart(2, '0');
    return `${h}:${m}`;
}

function updateSyncBadge(mode, text) {
    state.syncStatus = mode;
    const badge = document.getElementById('sync-status-badge');
    if (!badge) return;
    const styleMap = {
        ok: { cls: 'sync-pill-ok', icon: 'cloud' },
        saving: { cls: 'sync-pill-saving', icon: 'cloud-upload' },
        error: { cls: 'sync-pill-error', icon: 'alert-circle' }
    };
    const meta = Object.hasOwn(styleMap, mode) ? styleMap[mode] : styleMap.ok;
    badge.className = `${meta.cls} inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold tabular-nums`;
    badge.innerHTML = `<i data-lucide="${meta.icon}" class="w-3.5 h-3.5"></i><span>${escapeHtml(text)}</span>`;
    refreshIcons();
}

function saveLocalCache() {
    const payload = {
        version: 1,
        lectures: state.lectures.slice(0, MAX_LECTURES),
        assignments: state.assignments.slice(0, MAX_ASSIGNMENTS),
        updatedAt: new Date().toISOString()
    };
    try {
        const serialized = JSON.stringify(payload);
        if (serialized.length <= MAX_STORAGE_BYTES) {
            window.localStorage.setItem(STORAGE_KEY, serialized);
        }
    } catch (err) {
        console.warn('Failed updating local cache:', err);
    }
}

function applyParsedPayload(parsed) {
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false;
    let changed = false;
    if (Array.isArray(parsed.lectures)) {
        state.lectures = parsed.lectures
            .slice(0, MAX_LECTURES)
            .map((item, idx) => normalizeLecture(item, idx + 1))
            .filter(Boolean);
        changed = true;
    }
    if (Array.isArray(parsed.assignments)) {
        state.assignments = parsed.assignments
            .slice(0, MAX_ASSIGNMENTS)
            .map((item, idx) => normalizeAssignment(item, 101 + idx))
            .filter(Boolean);
        changed = true;
    }
    return changed;
}

function loadLocalData() {
    try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (!raw || raw.length > MAX_STORAGE_BYTES) {
            state.lectures = cloneData(DEFAULT_LECTURES);
            state.assignments = cloneData(DEFAULT_ASSIGNMENTS);
            return;
        }
        const parsed = JSON.parse(raw);
        if (!applyParsedPayload(parsed)) {
            state.lectures = cloneData(DEFAULT_LECTURES);
            state.assignments = cloneData(DEFAULT_ASSIGNMENTS);
        }
    } catch (err) {
        console.warn('Could not parse local cache, falling back to defaults:', err);
        state.lectures = cloneData(DEFAULT_LECTURES);
        state.assignments = cloneData(DEFAULT_ASSIGNMENTS);
    }
}

async function syncSharedData({ notifyNewAssignments = true, showFeedback = false } = {}) {
    if (isSavingRemote) return false;
    try {
        let parsed = null;
        let usedFallback = false;

        try {
            const apiUrl = `${PORTAL_API_CONFIG.baseUrl}/api/state?t=${Date.now()}`;
            const res = await fetch(apiUrl, { method: 'GET', cache: 'no-store' });
            if (!res.ok) throw new Error(`API_HTTP_${res.status}`);
            parsed = await res.json();
        } catch (apiErr) {
            console.warn('Primary Cloudflare API unreachable, trying static fallback:', apiErr);
            usedFallback = true;
            const fbUrl = `${PORTAL_API_CONFIG.fallbackDataPath}?t=${Date.now()}`;
            const fbRes = await fetch(fbUrl, { method: 'GET', cache: 'no-store' });
            if (!fbRes.ok) throw new Error(`FB_HTTP_${fbRes.status}`);
            parsed = await fbRes.json();
        }

        if (parsed && applyParsedPayload(parsed)) {
            detectAndNotifyNewAssignments(state.assignments, notifyNewAssignments);
            saveLocalCache();
            state.lastSyncedAt = new Date();
            updateSyncBadge(
                usedFallback ? 'error' : 'ok',
                usedFallback
                    ? `نسخة احتياطية • ${formatClockHHMM(state.lastSyncedAt)}`
                    : `متزامن للجميع • ${formatClockHHMM(state.lastSyncedAt)}`
            );
            renderAll();
            checkLectureNotifications();
            if (showFeedback) {
                showToast(
                    usedFallback
                        ? 'تم التحديث من النسخة الاحتياطية مؤقتاً.'
                        : 'تم تحديث البيانات من خادم Cloudflare بنجاح.',
                    usedFallback ? 'warning' : 'success'
                );
            }
            return true;
        }
        return false;
    } catch (err) {
        console.warn('Shared data sync warning:', err);
        updateSyncBadge('error', 'عرض نسخة محلية مؤقتة');
        if (showFeedback) {
            showToast('تعذّر الاتصال بالخادم الآن؛ يتم عرض آخر نسخة محفوظة.', 'warning');
        }
        return false;
    }
}

async function saveSharedData() {
    if (!state.isAdmin || !state.adminToken) {
        showToast('يرجى تسجيل دخول المشرف أولاً.', 'warning');
        return false;
    }

    isSavingRemote = true;
    updateSyncBadge('saving', 'جارٍ الحفظ للجميع...');

    try {
        const res = await fetch(`${PORTAL_API_CONFIG.baseUrl}/api/state`, {
            method: 'PUT',
            headers: {
                Authorization: `Bearer ${state.adminToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                lectures: state.lectures.slice(0, MAX_LECTURES),
                assignments: state.assignments.slice(0, MAX_ASSIGNMENTS)
            })
        });

        if (res.status === 401) {
            state.isAdmin = false;
            state.adminToken = '';
            clearStoredAdminToken();
            updateAdminUI();
            updateSyncBadge('error', 'انتهت جلسة المشرف');
            showToast('انتهت جلسة المشرف؛ يرجى إعادة تسجيل الدخول برمز المشرف.', 'warning');
            return false;
        }

        if (!res.ok) {
            throw new Error(`HTTP_${res.status}`);
        }

        const result = await res.json();
        if (result && result.state) {
            applyParsedPayload(result.state);
        }

        saveLocalCache();
        markAllCurrentAssignmentsSeen();
        state.lastSyncedAt = new Date();
        updateSyncBadge('ok', `تم النشر للجميع • ${formatClockHHMM(state.lastSyncedAt)}`);
        return true;
    } catch (err) {
        console.warn('Failed saving shared state to Cloudflare:', err);
        updateSyncBadge('error', 'فشل الحفظ على الخادم');
        showToast('تعذّر حفظ التعديلات على خادم Cloudflare. تحقق من الإنترنت وحاول مجدداً.', 'error');
        return false;
    } finally {
        isSavingRemote = false;
    }
}

async function loginAdminWithPasscode(passcode) {
    if (!passcode || typeof passcode !== 'string') {
        return { ok: false, reason: 'يرجى إدخال رمز الدخول.' };
    }
    try {
        const res = await fetch(`${PORTAL_API_CONFIG.baseUrl}/api/admin/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ passcode })
        });
        if (res.status === 429) {
            return {
                ok: false,
                rateLimited: true,
                reason: 'تم تجاوز عدد المحاولات المسموح بها مؤقتاً. يرجى الانتظار 15 دقيقة والمحاولة مجدداً.'
            };
        }
        if (res.status === 401) {
            return { ok: false, reason: 'رمز الدخول غير صحيح.' };
        }
        if (!res.ok) {
            return { ok: false, reason: `تعذّر تسجيل الدخول (رمز ${res.status}).` };
        }
        const data = await res.json();
        if (!data || !data.ok || !isSafeAdminToken(data.token)) {
            return { ok: false, reason: 'استجابة غير متوقعة من الخادم.' };
        }
        return { ok: true, token: data.token };
    } catch {
        return { ok: false, reason: 'تعذّر الاتصال بخادم Cloudflare. تحقق من الإنترنت وحاول مجدداً.' };
    }
}

async function verifyAdminSessionToken(token) {
    if (!isSafeAdminToken(token)) return false;
    try {
        const res = await fetch(`${PORTAL_API_CONFIG.baseUrl}/api/admin/verify`, {
            method: 'GET',
            cache: 'no-store',
            headers: { Authorization: `Bearer ${token}` }
        });
        return res.ok;
    } catch {
        return false;
    }
}

function getStoredAdminToken() {
    try {
        const sess = window.sessionStorage.getItem(ADMIN_SESSION_KEY);
        if (sess && isSafeAdminToken(sess)) return sess;
    } catch {
        // ignore
    }
    try {
        const rem = window.localStorage.getItem(ADMIN_REMEMBER_KEY);
        if (rem && isSafeAdminToken(rem)) return rem;
    } catch {
        // ignore
    }
    return '';
}

function persistAdminToken(token, remember) {
    try {
        window.sessionStorage.setItem(ADMIN_SESSION_KEY, token);
    } catch {
        // ignore
    }
    try {
        if (remember) {
            window.localStorage.setItem(ADMIN_REMEMBER_KEY, token);
        } else {
            window.localStorage.removeItem(ADMIN_REMEMBER_KEY);
        }
    } catch {
        // ignore
    }
}

function clearStoredAdminToken() {
    try {
        window.sessionStorage.removeItem(ADMIN_SESSION_KEY);
    } catch {
        // ignore
    }
    try {
        window.localStorage.removeItem(ADMIN_REMEMBER_KEY);
    } catch {
        // ignore
    }
}

/* ==========================================================================
   Notifications Center (Automatic: 5m Pre-Lecture + New Assignment)
   ========================================================================== */

function normalizeNotifLogEntry(raw, fallbackIdx = 0) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const title = sanitizeText(raw.title, 100);
    const body = sanitizeText(raw.body, 220);
    if (!title && !body) return null;
    const category = ALLOWED_NOTIF_CATEGORIES.includes(raw.category) ? raw.category : 'info';
    const defaultTab = category === 'assignment'
        ? 'assignments'
        : category === 'pre5'
            ? 'schedule'
            : 'dashboard';
    const tab = ALLOWED_TABS.includes(raw.tab) ? raw.tab : defaultTab;
    const time = isValidTime(raw.time) ? raw.time.trim() : '--:--';
    const id = sanitizeText(raw.id, 40) || `notif-${fallbackIdx}`;
    return {
        id,
        title: title || 'إشعار المنصة',
        body,
        category,
        tab,
        time
    };
}

function sanitizeFiredKeysMap(rawKeys) {
    const clean = Object.create(null);
    if (!rawKeys || typeof rawKeys !== 'object' || Array.isArray(rawKeys)) {
        return clean;
    }
    const entries = Object.entries(rawKeys).slice(0, MAX_FIRED_KEYS);
    for (const [key, val] of entries) {
        if (typeof key !== 'string' || !key || key.length > 140 || FORBIDDEN_OBJECT_KEYS.has(key)) {
            continue;
        }
        const ts = Number(val);
        if (Number.isFinite(ts) && ts > 0) {
            clean[key] = ts;
        }
    }
    return clean;
}

function loadNotifState() {
    try {
        const rawLog = window.localStorage.getItem(NOTIF_LOG_KEY);
        if (rawLog && rawLog.length <= MAX_STORAGE_BYTES) {
            const parsed = JSON.parse(rawLog);
            if (Array.isArray(parsed)) {
                notifState.log = parsed
                    .slice(0, MAX_NOTIF_LOG)
                    .map((entry, idx) => normalizeNotifLogEntry(entry, idx))
                    .filter(Boolean);
            } else {
                notifState.log = [];
            }
        } else {
            notifState.log = [];
        }
    } catch {
        notifState.log = [];
    }

    try {
        const rawFired = window.localStorage.getItem(NOTIF_FIRED_KEY);
        if (rawFired && rawFired.length <= MAX_STORAGE_BYTES) {
            const parsed = JSON.parse(rawFired);
            const todayKey = getLocalDateKey();
            if (
                parsed &&
                typeof parsed === 'object' &&
                !Array.isArray(parsed) &&
                parsed.date === todayKey &&
                parsed.keys &&
                typeof parsed.keys === 'object' &&
                !Array.isArray(parsed.keys)
            ) {
                notifState.firedKeys = sanitizeFiredKeysMap(parsed.keys);
            } else {
                notifState.firedKeys = Object.create(null);
            }
        } else {
            notifState.firedKeys = Object.create(null);
        }
    } catch {
        notifState.firedKeys = Object.create(null);
    }
}

function saveNotifLog() {
    try {
        window.localStorage.setItem(NOTIF_LOG_KEY, JSON.stringify(notifState.log.slice(0, MAX_NOTIF_LOG)));
    } catch {
        // ignore
    }
}

function saveNotifFired() {
    try {
        window.localStorage.setItem(NOTIF_FIRED_KEY, JSON.stringify({
            date: getLocalDateKey(),
            keys: notifState.firedKeys
        }));
    } catch {
        // ignore
    }
}

function getSeenAssignmentIds() {
    try {
        const raw = window.localStorage.getItem(SEEN_ASSIGNMENTS_KEY);
        if (!raw || raw.length > MAX_STORAGE_BYTES) return null;
        const arr = JSON.parse(raw);
        if (!Array.isArray(arr)) return null;
        return new Set(arr.slice(0, MAX_ASSIGNMENTS * 5).map((id) => Number(id)).filter(Number.isFinite));
    } catch {
        return null;
    }
}

function saveSeenAssignmentIds(idSet) {
    try {
        window.localStorage.setItem(SEEN_ASSIGNMENTS_KEY, JSON.stringify(Array.from(idSet)));
    } catch {
        // ignore
    }
}

function markAllCurrentAssignmentsSeen() {
    const seen = new Set(state.assignments.map((item) => Number(item.id)).filter(Number.isFinite));
    saveSeenAssignmentIds(seen);
}

function updateNotifBadges() {
    const count = notifState.unreadCount;
    ['notif-unread-badge-desktop', 'notif-unread-badge-mobile'].forEach((id) => {
        const el = document.getElementById(id);
        if (!el) return;
        if (count > 0) {
            el.textContent = count > 9 ? '9+' : String(count);
            el.classList.remove('hidden');
        } else {
            el.textContent = '0';
            el.classList.add('hidden');
        }
    });
}

function updateNotifPermissionUI() {
    const statusEl = document.getElementById('notif-permission-status');
    const enableBtn = document.getElementById('enable-browser-notif-btn');
    if (!statusEl) return;

    if (!('Notification' in window)) {
        statusEl.textContent = 'المتصفح الحالي لا يدعم إشعارات النظام؛ ستجد النشاطات والواجبات هنا داخل المركز.';
        if (enableBtn) enableBtn.classList.add('hidden');
        return;
    }

    const perm = Notification.permission;
    if (perm === 'granted') {
        statusEl.textContent = 'التنبيهات التلقائية مفعّلة: قبل المحاضرة بـ 5 دقائق وعند إضافة واجب جديد.';
        if (enableBtn) enableBtn.classList.add('hidden');
    } else if (perm === 'denied') {
        statusEl.textContent = 'إذن الإشعارات مرفوض من إعدادات المتصفح. يمكنك إعادة تفعيله من أيقونة القفل بجانب الرابط.';
        if (enableBtn) enableBtn.classList.add('hidden');
    } else {
        statusEl.textContent = 'اضغط «تفعيل الإشعارات» مرة واحدة أو ثبّت التطبيق لتصلك التنبيهات تلقائياً.';
        if (enableBtn) enableBtn.classList.remove('hidden');
    }
}

function renderNotifLatestAssignments() {
    const container = document.getElementById('notifications-latest-assignments');
    const countBadge = document.getElementById('notifications-active-assignments-count');
    if (!container) return;

    const nowMs = Date.now();
    const active = sortAssignmentsByDue(
        state.assignments.filter((item) => !getAssignmentDeadlineStatus(item, nowMs).isExpired)
    );

    if (countBadge) {
        countBadge.textContent = `${active.length} متاح`;
    }

    if (!active.length) {
        container.innerHTML = `
            <div class="empty-state-box py-5">
                <i data-lucide="check-circle-2" class="w-6 h-6 text-emerald-500 mb-1.5"></i>
                <p class="text-xs font-bold text-slate-500 dark:text-slate-400">لا توجد واجبات متاحة حالياً.</p>
            </div>
        `;
        return;
    }

    container.innerHTML = active.map((item) => {
        const status = getAssignmentDeadlineStatus(item, nowMs);
        const dueTimeFormatted = formatTime12h(item.dueTime || '23:59');
        return `
            <button type="button" data-notif-tab="assignments" class="notif-log-item">
                <span class="inline-flex items-center justify-center w-8 h-8 rounded-lg shrink-0 text-violet-600 dark:text-violet-300 bg-violet-500/15">
                    <i data-lucide="clipboard-list" class="w-4 h-4"></i>
                </span>
                <div class="min-w-0 flex-1">
                    <div class="flex items-start justify-between gap-2">
                        <p class="text-xs font-extrabold text-slate-900 dark:text-white leading-snug truncate">${escapeHtml(item.title)}</p>
                        <span class="countdown-pill shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold" data-countdown-deadline="${status.deadlineMs}">
                            ${escapeHtml(status.countdownText)}
                        </span>
                    </div>
                    <p class="text-[11px] font-semibold text-blue-700 dark:text-cyan-300 mt-0.5 truncate">${escapeHtml(item.subject)}</p>
                    <p class="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">آخر موعد: ${escapeHtml(item.due)} • ${escapeHtml(dueTimeFormatted)}</p>
                </div>
            </button>
        `;
    }).join('');
}

function renderNotifLog() {
    renderNotifLatestAssignments();

    const listEl = document.getElementById('notifications-log-list');
    const clearBtn = document.getElementById('clear-notif-log-btn');
    if (clearBtn) {
        clearBtn.classList.toggle('hidden', notifState.log.length === 0);
    }
    if (!listEl) return;

    if (!notifState.log.length) {
        listEl.innerHTML = `
            <div class="empty-state-box py-6">
                <i data-lucide="bell-off" class="w-7 h-7 text-slate-400 mb-2"></i>
                <p class="text-xs font-bold text-slate-500 dark:text-slate-400">لا توجد إشعارات في السجل بعد.</p>
            </div>
        `;
        refreshIcons();
        return;
    }

    const iconMap = {
        pre5: { icon: 'clock', cls: 'text-amber-500 bg-amber-500/15' },
        assignment: { icon: 'clipboard-list', cls: 'text-violet-500 bg-violet-500/15' },
        info: { icon: 'bell-ring', cls: 'text-cyan-500 bg-cyan-500/15' }
    };

    listEl.innerHTML = notifState.log.map((entry) => {
        const meta = Object.hasOwn(iconMap, entry.category) ? iconMap[entry.category] : iconMap.info;
        const fallbackTab = entry.category === 'assignment' ? 'assignments' : entry.category === 'pre5' ? 'schedule' : 'dashboard';
        const targetTab = ALLOWED_TABS.includes(entry.tab) ? entry.tab : fallbackTab;
        return `
            <button type="button" data-notif-tab="${escapeHtml(targetTab)}" class="notif-log-item">
                <span class="inline-flex items-center justify-center w-8 h-8 rounded-lg shrink-0 ${meta.cls}">
                    <i data-lucide="${meta.icon}" class="w-4 h-4"></i>
                </span>
                <div class="min-w-0 flex-1">
                    <div class="flex items-center justify-between gap-2">
                        <p class="text-xs font-extrabold text-slate-900 dark:text-white truncate">${escapeHtml(entry.title)}</p>
                        <span class="text-[10px] font-semibold text-slate-400 tabular-nums shrink-0">${escapeHtml(entry.time)}</span>
                    </div>
                    <p class="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-snug">${escapeHtml(entry.body)}</p>
                </div>
            </button>
        `;
    }).join('');
    refreshIcons();
}

function dispatchPortalNotification({ key, title, body, category = 'info', tab = 'dashboard', showToastAlert = true }) {
    const safeKey = typeof key === 'string' && key && !FORBIDDEN_OBJECT_KEYS.has(key)
        ? key.slice(0, 140)
        : null;
    if (safeKey) {
        if (Object.hasOwn(notifState.firedKeys, safeKey)) return false;
        notifState.firedKeys[safeKey] = Date.now();
        saveNotifFired();
    }

    const safeCategory = ALLOWED_NOTIF_CATEGORIES.includes(category) ? category : 'info';
    const safeTab = ALLOWED_TABS.includes(tab) ? tab : 'dashboard';
    const entry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: sanitizeText(title, 100),
        body: sanitizeText(body, 220),
        category: safeCategory,
        tab: safeTab,
        time: formatClockHHMM(new Date())
    };
    notifState.log.unshift(entry);
    notifState.log = notifState.log.slice(0, MAX_NOTIF_LOG);
    notifState.unreadCount += 1;
    saveNotifLog();
    updateNotifBadges();
    renderNotifLog();

    if (showToastAlert) {
        showToast(`${entry.title}: ${entry.body}`, 'info');
    }

    if ('Notification' in window && Notification.permission === 'granted') {
        try {
            const n = new Notification(entry.title, {
                body: entry.body,
                icon: 'assets/images/ai-dept-logo.jpg',
                tag: safeKey || undefined,
                dir: 'rtl',
                lang: 'ar'
            });
            n.onclick = () => {
                window.focus();
                switchTab(safeTab);
                n.close();
            };
        } catch {
            // Ignore browser notification constructor limitations
        }
    }
    return true;
}

function checkLectureNotifications() {
    const now = new Date();
    const todayName = getTodayArabicDay(now);
    if (!DAYS.includes(todayName)) return;

    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const todayKey = getLocalDateKey(now);
    const todayLecs = state.lectures.filter((lec) => lec.day === todayName && lec.type !== 'استراحة');

    for (const lec of todayLecs) {
        const startM = timeToMinutes(lec.start);
        const diff = startM - nowMinutes;

        if (diff > 0 && diff <= 5) {
            const key = `${todayKey}:pre5:${lec.id}:${lec.start}`;
            dispatchPortalNotification({
                key,
                title: `تذكير: محاضرة بعد ${formatDurationMinutes(diff)}`,
                body: `${lec.subject}${lec.room && lec.room !== '-' ? ` — ${lec.room}` : ''} (${lec.start})`,
                category: 'pre5',
                tab: 'schedule'
            });
        }
    }
}

function detectAndNotifyNewAssignments(assignments, shouldNotify = true) {
    const currentIds = new Set(assignments.map((item) => Number(item.id)).filter(Number.isFinite));
    const seenIds = getSeenAssignmentIds();

    if (seenIds === null) {
        // First visit on this device: seed silently to avoid alert spam
        saveSeenAssignmentIds(currentIds);
        return;
    }

    const nowMs = Date.now();
    if (shouldNotify) {
        for (const item of assignments) {
            const numId = Number(item.id);
            if (!seenIds.has(numId) && !getAssignmentDeadlineStatus(item, nowMs).isExpired) {
                dispatchPortalNotification({
                    key: `assign:${numId}`,
                    title: 'تمت إضافة واجب جديد',
                    body: `${item.title} — ${item.subject} (آخر موعد: ${item.due} ${item.dueTime || '23:59'})`,
                    category: 'assignment',
                    tab: 'assignments'
                });
            }
        }
    }

    saveSeenAssignmentIds(currentIds);
}

/* ==========================================================================
   PWA Install & Background Web Push (Service Worker + VAPID)
   ========================================================================== */

let deferredInstallPrompt = null;
let swRegistration = null;

function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; i += 1) {
        outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
}

function isStandaloneMode() {
    return window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

function setInstallButtonsVisibility(visible) {
    ['install-app-btn-desktop', 'install-app-btn-mobile'].forEach((id) => {
        const btn = document.getElementById(id);
        if (!btn) return;
        btn.classList.toggle('hidden', !visible);
    });
}

function initPwaInstall() {
    if (isStandaloneMode()) {
        setInstallButtonsVisibility(false);
        return;
    }
    setInstallButtonsVisibility(true);

    window.addEventListener('beforeinstallprompt', (event) => {
        event.preventDefault();
        deferredInstallPrompt = event;
        setInstallButtonsVisibility(true);
    });

    window.addEventListener('appinstalled', () => {
        deferredInstallPrompt = null;
        setInstallButtonsVisibility(false);
        showToast('تم تثبيت التطبيق على جهازك بنجاح!', 'success');
        autoEnableNotifications({ silent: false, showSuccessToast: true });
    });
}

async function handleInstallAppClick() {
    if (deferredInstallPrompt) {
        try {
            deferredInstallPrompt.prompt();
            const choice = await deferredInstallPrompt.userChoice;
            deferredInstallPrompt = null;
            if (choice && choice.outcome === 'accepted') {
                setInstallButtonsVisibility(false);
                showToast('جارٍ تثبيت التطبيق على جهازك...', 'success');
                autoEnableNotifications({ silent: false, showSuccessToast: false });
            }
        } catch {
            openModal('install-guide-modal');
        }
        return;
    }
    openModal('install-guide-modal');
}

async function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return null;
    try {
        swRegistration = await navigator.serviceWorker.register('./sw.js', { scope: './' });
        navigator.serviceWorker.addEventListener('message', (event) => {
            if (event.origin && event.origin !== window.location.origin) return;
            if (
                event.data &&
                event.data.type === 'OPEN_TAB' &&
                ['dashboard', 'schedule', 'assignments', 'materials'].includes(event.data.tab)
            ) {
                switchTab(event.data.tab);
            }
        });
        return swRegistration;
    } catch (err) {
        console.warn('Service Worker registration skipped:', err);
        return null;
    }
}

function updatePushStatusUI(text, tone = 'muted') {
    const el = document.getElementById('push-subscription-status');
    if (!el) return;
    el.textContent = text;
    if (tone === 'ok') {
        el.className = 'text-[11px] font-bold text-emerald-700 dark:text-emerald-300';
    } else if (tone === 'warn') {
        el.className = 'text-[11px] font-bold text-amber-700 dark:text-amber-300';
    } else {
        el.className = 'text-[11px] font-bold text-slate-600 dark:text-slate-300';
    }
}

async function getCurrentPushSubscription() {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return null;
    try {
        const reg = swRegistration || await navigator.serviceWorker.ready;
        return await reg.pushManager.getSubscription();
    } catch {
        return null;
    }
}

async function refreshPushSubscriptionStatusUI() {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
        updatePushStatusUI('حالة الاشتراك بالخلفية: غير مدعوم على هذا المتصفح (ثبّت التطبيق على أندرويد/حاسوب أو آيفون iOS 16.4+).', 'warn');
        return;
    }
    const sub = await getCurrentPushSubscription();
    if (sub) {
        updatePushStatusUI('حالة الاشتراك بالخلفية: مفعّل ✓ (تصلك الإشعارات تلقائياً حتى لو التطبيق مغلق)', 'ok');
    } else {
        updatePushStatusUI('حالة الاشتراك بالخلفية: غير مفعّل بعد — اضغط «تفعيل الإشعارات» أو ثبّت التطبيق.', 'muted');
    }
}

async function subscribeToWebPush() {
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !PORTAL_API_CONFIG.vapidPublicKey) {
        return { ok: false, reason: 'unsupported' };
    }
    try {
        const reg = swRegistration || await navigator.serviceWorker.register('./sw.js', { scope: './' });
        await navigator.serviceWorker.ready;
        let sub = await reg.pushManager.getSubscription();
        if (!sub) {
            sub = await reg.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: urlBase64ToUint8Array(PORTAL_API_CONFIG.vapidPublicKey)
            });
        }
        const res = await fetch(`${PORTAL_API_CONFIG.baseUrl}/api/push/subscribe`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                subscription: sub.toJSON(),
                prefs: {
                    preLecture5m: true,
                    lectureStart: false,
                    newAssignment: true
                }
            })
        });
        if (!res.ok) {
            return { ok: false, reason: `HTTP_${res.status}` };
        }
        await refreshPushSubscriptionStatusUI();
        return { ok: true, subscription: sub };
    } catch (err) {
        console.warn('Web Push subscription error:', err);
        return { ok: false, reason: String(err) };
    }
}

async function autoEnableNotifications({ silent = false, showSuccessToast = false } = {}) {
    if (!('Notification' in window)) {
        return { ok: false, reason: 'unsupported' };
    }
    try {
        if (Notification.permission === 'granted') {
            const pushRes = await subscribeToWebPush();
            updateNotifPermissionUI();
            await refreshPushSubscriptionStatusUI();
            return pushRes;
        }
        if (Notification.permission !== 'default' || silent) {
            updateNotifPermissionUI();
            return { ok: false, reason: Notification.permission };
        }
        const result = await Notification.requestPermission();
        updateNotifPermissionUI();
        if (result === 'granted') {
            const pushRes = await subscribeToWebPush();
            if (showSuccessToast) {
                showToast('تم تفعيل التنبيهات التلقائية بنجاح: قبل المحاضرات بـ 5 دقائق وعند إضافة الواجبات.', 'success');
            }
            dispatchPortalNotification({
                key: null,
                title: 'التنبيهات التلقائية مفعّلة',
                body: 'ستصلك إشعارات قبل المحاضرات بـ 5 دقائق وعند إضافة واجب جديد فقط.',
                category: 'info',
                tab: 'dashboard',
                showToastAlert: false
            });
            return pushRes;
        }
        if (showSuccessToast) {
            showToast('لم يتم منح إذن الإشعارات.', 'warning');
        }
        return { ok: false, reason: result };
    } catch {
        if (showSuccessToast) {
            showToast('تعذّر طلب إذن الإشعارات.', 'error');
        }
        return { ok: false, reason: 'error' };
    }
}

function openNotificationsModal() {
    notifState.unreadCount = 0;
    updateNotifBadges();
    updateNotifPermissionUI();
    refreshPushSubscriptionStatusUI();
    renderNotifLog();
    openModal('notifications-modal');
}

async function handleEnableBrowserNotifications() {
    await autoEnableNotifications({ silent: false, showSuccessToast: true });
}

/* ==========================================================================
   Theme Management
   ========================================================================== */

function applyTheme(theme) {
    const isDark = theme !== 'light';
    document.documentElement.classList.toggle('dark', isDark);

    const themeLabel = document.getElementById('theme-label');
    if (themeLabel) {
        themeLabel.textContent = isDark ? 'الوضع النهاري' : 'الوضع الليلي';
    }

    try {
        window.localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light');
    } catch {
        // Ignore storage write error
    }
    refreshIcons();
}

function initTheme() {
    let savedTheme = 'dark';
    try {
        const stored = window.localStorage.getItem(THEME_KEY);
        if (stored === 'light' || stored === 'dark') {
            savedTheme = stored;
        }
    } catch {
        savedTheme = 'dark';
    }
    applyTheme(savedTheme);
}

function toggleTheme() {
    const currentlyDark = document.documentElement.classList.contains('dark');
    applyTheme(currentlyDark ? 'light' : 'dark');
}

/* ==========================================================================
   Modal Management
   ========================================================================== */

function openModal(modalId) {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    modal.classList.remove('hidden');
    document.body.classList.add('modal-open');
    refreshIcons();
}

function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (!modal || !modal.classList.contains('modal-backdrop')) return;
    modal.classList.add('hidden');
    const anyOpen = document.querySelector('.modal-backdrop:not(.hidden)');
    if (!anyOpen) {
        document.body.classList.remove('modal-open');
    }
}

function closeAllModals() {
    document.querySelectorAll('.modal-backdrop').forEach((modal) => {
        modal.classList.add('hidden');
    });
    document.body.classList.remove('modal-open');
}

/* ==========================================================================
   Admin Mode
   ========================================================================== */

function updateAdminUI() {
    document.body.classList.toggle('is-admin', state.isAdmin);

    const modeBadge = document.getElementById('mode-status-badge');
    if (modeBadge) {
        if (state.isAdmin) {
            modeBadge.className = 'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/40';
            modeBadge.innerHTML = '<i data-lucide="shield-check" class="w-3.5 h-3.5"></i><span>وضع المشرف</span>';
        } else {
            modeBadge.className = 'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold bg-slate-900/5 dark:bg-white/10 text-slate-700 dark:text-slate-200 border border-slate-300/60 dark:border-white/15';
            modeBadge.innerHTML = '<i data-lucide="user-check" class="w-3.5 h-3.5 text-cyan-500"></i><span>وضع الطالب</span>';
        }
    }

    const sidebarLabel = document.getElementById('sidebar-admin-label');
    if (sidebarLabel) {
        sidebarLabel.textContent = state.isAdmin ? 'خروج المشرف' : 'دخول المشرف';
    }

    const mobileLabel = document.getElementById('mobile-admin-label');
    if (mobileLabel) {
        mobileLabel.textContent = state.isAdmin ? 'خروج' : 'مشرف';
    }

    refreshIcons();
}

function handleAdminButtonClick() {
    if (state.isAdmin) {
        state.isAdmin = false;
        state.adminToken = '';
        clearStoredAdminToken();
        updateAdminUI();
        renderAll();
        showToast('تم الخروج من وضع المشرف والعودة إلى وضع الطالب.', 'info');
        return;
    }

    const passInput = document.getElementById('admin-passcode');
    const rememberEl = document.getElementById('admin-remember-device');
    const errorEl = document.getElementById('admin-login-error');
    if (passInput) passInput.value = '';
    if (rememberEl) rememberEl.checked = false;
    if (errorEl) errorEl.classList.add('hidden');
    openModal('admin-login-modal');
    window.setTimeout(() => passInput?.focus(), 60);
}

async function handleAdminLoginSubmit(event) {
    event.preventDefault();
    const passInput = document.getElementById('admin-passcode');
    const rememberEl = document.getElementById('admin-remember-device');
    const submitBtn = document.getElementById('admin-login-submit-btn');
    const errorEl = document.getElementById('admin-login-error');
    const now = Date.now();

    if (now < adminLockoutUntil) {
        const remainingSec = Math.max(1, Math.ceil((adminLockoutUntil - now) / 1000));
        if (errorEl) {
            errorEl.textContent = `تم قفل المحاولات مؤقتاً. يرجى الانتظار ${remainingSec} ثانية.`;
            errorEl.classList.remove('hidden');
        }
        return;
    }

    const entered = sanitizeText(passInput?.value || '', 64);
    if (submitBtn) submitBtn.disabled = true;
    const result = await loginAdminWithPasscode(entered);
    if (submitBtn) submitBtn.disabled = false;

    if (!result.ok) {
        if (result.rateLimited) {
            if (errorEl) {
                errorEl.textContent = result.reason;
                errorEl.classList.remove('hidden');
            }
            passInput?.focus();
            passInput?.select();
            return;
        }
        failedAdminAttempts += 1;
        if (failedAdminAttempts >= ADMIN_MAX_ATTEMPTS) {
            adminLockoutUntil = Date.now() + ADMIN_LOCKOUT_MS;
            failedAdminAttempts = 0;
            if (errorEl) {
                errorEl.textContent = 'تم قفل المحاولات مؤقتاً لمدة 60 ثانية بسبب تكرار الإدخال الخاطئ.';
                errorEl.classList.remove('hidden');
            }
        } else {
            const left = ADMIN_MAX_ATTEMPTS - failedAdminAttempts;
            if (errorEl) {
                errorEl.textContent = `${result.reason} (المحاولات المتبقية: ${left})`;
                errorEl.classList.remove('hidden');
            }
        }
        passInput?.focus();
        passInput?.select();
        return;
    }

    failedAdminAttempts = 0;
    adminLockoutUntil = 0;
    if (errorEl) errorEl.classList.add('hidden');

    state.isAdmin = true;
    state.adminToken = result.token;
    persistAdminToken(result.token, Boolean(rememberEl?.checked));
    closeModal('admin-login-modal');
    updateAdminUI();
    await syncSharedData({ notifyNewAssignments: false });
    renderAll();
    showToast('تم تفعيل وضع المشرف بنجاح. أي تعديل يُنشر فوراً لجميع الطلبة.', 'success');
}

async function handleResetDefaults() {
    if (!state.isAdmin) {
        showToast('يرجى تفعيل وضع المشرف أولاً.', 'warning');
        return;
    }
    const confirmed = window.confirm('هل أنت متأكد من استعادة الجدول والواجبات الافتراضية؟ سيتم نشر التغيير لجميع الطلبة.');
    if (!confirmed) return;

    const prevLectures = cloneData(state.lectures);
    const prevAssignments = cloneData(state.assignments);

    state.lectures = cloneData(DEFAULT_LECTURES);
    state.assignments = cloneData(DEFAULT_ASSIGNMENTS);
    const ok = await saveSharedData();
    if (!ok) {
        state.lectures = prevLectures;
        state.assignments = prevAssignments;
        renderAll();
        return;
    }

    state.filters = { subject: 'all', status: 'all', search: '' };
    state.materialsSearch = '';
    state.selectedDay = 'all';

    const searchInput = document.getElementById('assignment-search');
    const statusSelect = document.getElementById('assignment-status-filter');
    const materialsSearchInput = document.getElementById('materials-search');
    if (searchInput) searchInput.value = '';
    if (statusSelect) statusSelect.value = 'all';
    if (materialsSearchInput) materialsSearchInput.value = '';

    renderAll();
    showToast('تمت استعادة البيانات الافتراضية ونشرها لجميع الطلبة.', 'success');
}

/* ==========================================================================
   Navigation & Tab Switching
   ========================================================================== */

function switchTab(tabName) {
    if (!ALLOWED_TABS.includes(tabName)) return;
    state.activeTab = tabName;

    document.querySelectorAll('.tab-panel').forEach((panel) => {
        panel.classList.add('hidden');
    });
    const activePanel = document.getElementById(`tab-${tabName}`);
    if (activePanel) activePanel.classList.remove('hidden');

    document.querySelectorAll('[data-tab]').forEach((btn) => {
        const isActive = btn.getAttribute('data-tab') === tabName;
        btn.classList.toggle('active', isActive);
        if (isActive) {
            btn.setAttribute('aria-current', 'page');
        } else {
            btn.removeAttribute('aria-current');
        }
    });

    if (tabName === 'dashboard') {
        renderDashboard();
    } else if (tabName === 'schedule') {
        renderSchedule();
    } else if (tabName === 'assignments') {
        renderAssignments();
    } else if (tabName === 'materials') {
        renderMaterials();
    }

    refreshIcons();
}

function updateMaterialsBadges() {
    const count = String(COURSE_MATERIALS.length);
    const sidebarBadge = document.getElementById('sidebar-materials-badge');
    const mobileBadge = document.getElementById('mobile-materials-badge');
    if (sidebarBadge) sidebarBadge.textContent = count;
    if (mobileBadge) mobileBadge.textContent = count;
}

function updateAssignmentBadges() {
    const count = String(state.assignments.length);
    const sidebarBadge = document.getElementById('sidebar-assignments-badge');
    const mobileBadge = document.getElementById('mobile-assignments-badge');
    if (sidebarBadge) sidebarBadge.textContent = count;
    if (mobileBadge) mobileBadge.textContent = count;
}

/* ==========================================================================
   Dashboard Rendering
   ========================================================================== */

function updateDateDisplays() {
    const now = new Date();
    let fullDate = '';
    let compactDate = '';

    try {
        fullDate = new Intl.DateTimeFormat('ar-IQ', {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric'
        }).format(now);
        compactDate = new Intl.DateTimeFormat('ar-IQ', {
            weekday: 'short',
            month: 'short',
            day: 'numeric'
        }).format(now);
    } catch {
        fullDate = now.toDateString();
        compactDate = now.toLocaleDateString();
    }

    const heroBadge = document.getElementById('current-date-badge');
    if (heroBadge) {
        heroBadge.innerHTML = `<i data-lucide="calendar" class="w-3.5 h-3.5 text-blue-500 dark:text-cyan-400"></i><span>${escapeHtml(fullDate)}</span>`;
    }

    const mobileDate = document.getElementById('mobile-date');
    if (mobileDate) {
        mobileDate.textContent = `${compactDate} • المرحلة الأولى`;
    }
}

function renderQuote(nextRandom = false) {
    const quoteEl = document.getElementById('ai-quote-text');
    if (!quoteEl || !AI_QUOTES.length) return;
    if (nextRandom) {
        state.quoteIndex = (state.quoteIndex + 1) % AI_QUOTES.length;
    }
    quoteEl.textContent = AI_QUOTES[state.quoteIndex];
}

function findNextOrLiveLecture(now = new Date()) {
    const nonBreaks = state.lectures.filter((lec) => lec.type !== 'استراحة');
    if (!nonBreaks.length) return null;

    const todayName = getTodayArabicDay(now);
    const nowMinutes = now.getHours() * 60 + now.getMinutes();

    if (DAYS.includes(todayName)) {
        const todayLecs = nonBreaks
            .filter((lec) => lec.day === todayName)
            .sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start));

        const live = todayLecs.find(
            (lec) => nowMinutes >= timeToMinutes(lec.start) && nowMinutes < timeToMinutes(lec.end)
        );
        if (live) {
            return {
                mode: 'live',
                lecture: live,
                remainingMinutes: timeToMinutes(live.end) - nowMinutes
            };
        }

        const upcomingToday = todayLecs.find((lec) => timeToMinutes(lec.start) > nowMinutes);
        if (upcomingToday) {
            return {
                mode: 'today',
                lecture: upcomingToday,
                startsInMinutes: timeToMinutes(upcomingToday.start) - nowMinutes
            };
        }
    }

    // Search next study day in circular Sat–Wed week order
    for (let offset = 1; offset <= 7; offset += 1) {
        const futureDate = new Date(now.getTime() + offset * 24 * 60 * 60 * 1000);
        const futureDayName = getTodayArabicDay(futureDate);
        if (!DAYS.includes(futureDayName)) continue;

        const dayLecs = nonBreaks
            .filter((lec) => lec.day === futureDayName)
            .sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start));

        if (dayLecs.length) {
            return {
                mode: 'next-day',
                lecture: dayLecs[0],
                dayName: futureDayName,
                offsetDays: offset
            };
        }
    }
    return null;
}

function renderDashboard() {
    updateDateDisplays();
    renderQuote(false);

    const now = new Date();
    const todayName = getTodayArabicDay(now);
    const nowMinutes = now.getHours() * 60 + now.getMinutes();

    // KPI 1: Next / Live Lecture
    const nextContainer = document.getElementById('dash-next-lecture');
    if (nextContainer) {
        const result = findNextOrLiveLecture(now);
        if (!result) {
            nextContainer.innerHTML = `
                <p class="text-sm font-bold text-slate-500 dark:text-slate-400">لا توجد محاضرات مسجلة حالياً</p>
                <p class="text-xs text-slate-400">يمكن للمشرف إضافة المحاضرات من قسم الجدول.</p>
            `;
        } else {
            const { lecture } = result;
            const typeMeta = getLectureTypeMeta(lecture.type);
            let statusChip = '';

            if (result.mode === 'live') {
                statusChip = `
                    <div class="flex flex-wrap items-center gap-2">
                        <span class="inline-flex items-center gap-2 px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                            <span class="live-pulse-dot"></span>
                            جارية الآن
                        </span>
                        <span class="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                            متبقٍ ${escapeHtml(formatDurationMinutes(result.remainingMinutes))}
                        </span>
                    </div>
                `;
            } else if (result.mode === 'today') {
                statusChip = `
                    <div class="flex flex-wrap items-center gap-2">
                        <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30">
                            <i data-lucide="clock" class="w-3 h-3"></i>
                            القادمة اليوم
                        </span>
                        <span class="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            بعد ${escapeHtml(formatDurationMinutes(result.startsInMinutes))}
                        </span>
                    </div>
                `;
            } else {
                const dayHint = result.offsetDays === 1 ? `غداً (${result.dayName})` : `يوم ${result.dayName}`;
                statusChip = `
                    <div class="flex flex-wrap items-center gap-2">
                        <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30">
                            <i data-lucide="sunrise" class="w-3 h-3"></i>
                            ${escapeHtml(dayHint)}
                        </span>
                        <span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${typeMeta.className}">
                            ${escapeHtml(typeMeta.label)}
                        </span>
                    </div>
                `;
            }

            nextContainer.innerHTML = `
                ${statusChip}
                <h4 class="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white leading-snug">
                    ${escapeHtml(lecture.subject)}
                </h4>
                <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-slate-600 dark:text-slate-300">
                    <span class="inline-flex items-center gap-1 tabular-nums">
                        <i data-lucide="clock-3" class="w-3.5 h-3.5 text-cyan-500"></i>
                        ${escapeHtml(formatTime12h(lecture.start))} - ${escapeHtml(formatTime12h(lecture.end))}
                    </span>
                    ${lecture.room && lecture.room !== '-' ? `
                        <span class="inline-flex items-center gap-1">
                            <i data-lucide="map-pin" class="w-3.5 h-3.5 text-blue-500"></i>
                            ${escapeHtml(lecture.room)}
                        </span>
                    ` : ''}
                </div>
            `;
        }
    }

    // KPI 2: Assignments Count & Live Active/Expired Breakdown
    const assignCountEl = document.getElementById('dash-assignments-count');
    const assignStatusEl = document.getElementById('dash-assignments-status');
    const nowMs = now.getTime();
    const activeCount = state.assignments.filter((a) => !getAssignmentDeadlineStatus(a, nowMs).isExpired).length;
    const expiredCount = state.assignments.length - activeCount;
    if (assignCountEl) assignCountEl.textContent = String(state.assignments.length);
    if (assignStatusEl) {
        assignStatusEl.innerHTML = `
            <span class="text-emerald-600 dark:text-emerald-300">${activeCount} لا زال متاحاً</span>
            <span class="text-slate-400">•</span>
            <span class="text-rose-600 dark:text-rose-300">${expiredCount} انتهى موعده</span>
        `;
    }

    // KPI 3: Weekly Load
    const weeklyLectures = state.lectures.filter((lec) => lec.type !== 'استراحة');
    const theoryCount = weeklyLectures.filter((lec) => lec.type === 'نظري').length;
    const practicalCount = weeklyLectures.filter((lec) => lec.type === 'عملي').length;
    const weeklyCountEl = document.getElementById('dash-weekly-lectures');
    const weeklyBreakdownEl = document.getElementById('dash-weekly-breakdown');
    if (weeklyCountEl) weeklyCountEl.textContent = String(weeklyLectures.length);
    if (weeklyBreakdownEl) {
        weeklyBreakdownEl.textContent = `${theoryCount} نظري • ${practicalCount} عملي • ${STAGE_ONE_SUBJECTS.length} مواد دراسية`;
    }

    // Today's Lectures Panel
    const todayLabelEl = document.getElementById('dash-today-label');
    const todayListEl = document.getElementById('dash-today-lectures');
    const todayItems = sortLecturesChronologically(
        state.lectures.filter((lec) => lec.day === todayName)
    );

    if (todayLabelEl) {
        if (!DAYS.includes(todayName)) {
            todayLabelEl.textContent = `عطلة نهاية الأسبوع (${todayName}) — لا توجد محاضرات`;
        } else {
            todayLabelEl.textContent = `جدول ${todayName} (${todayItems.length} فقرات)`;
        }
    }

    if (todayListEl) {
        if (!DAYS.includes(todayName)) {
            todayListEl.innerHTML = `
                <div class="empty-state-box h-full min-h-[12rem]">
                    <span class="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-500 mb-3">
                        <i data-lucide="coffee" class="w-6 h-6"></i>
                    </span>
                    <p class="text-sm font-extrabold text-slate-800 dark:text-slate-100">عطلة نهاية الأسبوع (${escapeHtml(todayName)})</p>
                    <p class="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xs">
                        استغل وقتك في مراجعة المواد أو إنهاء الواجبات والمشاريع. يبدأ الدوام القادم يوم السبت.
                    </p>
                </div>
            `;
        } else if (!todayItems.length) {
            todayListEl.innerHTML = `
                <div class="empty-state-box h-full min-h-[12rem]">
                    <i data-lucide="calendar-off" class="w-10 h-10 text-slate-400 mb-2"></i>
                    <p class="text-sm font-bold text-slate-600 dark:text-slate-300">لا توجد محاضرات مسجلة لهذا اليوم.</p>
                </div>
            `;
        } else {
            todayListEl.innerHTML = todayItems.map((lec) => {
                const meta = getLectureTypeMeta(lec.type);
                const startM = timeToMinutes(lec.start);
                const endM = timeToMinutes(lec.end);
                const isLive = lec.type !== 'استراحة' && nowMinutes >= startM && nowMinutes < endM;
                const isPast = nowMinutes >= endM;

                return `
                    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl border ${isLive ? 'border-emerald-500/45 bg-emerald-500/10' : 'border-slate-200/75 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/45'} ${isPast ? 'opacity-70' : ''} transition">
                        <div class="flex items-start gap-3 min-w-0">
                            <span class="inline-flex items-center justify-center w-9 h-9 rounded-xl shrink-0 ${meta.className}">
                                <i data-lucide="${meta.icon}" class="w-4 h-4"></i>
                            </span>
                            <div class="min-w-0">
                                <div class="flex flex-wrap items-center gap-2">
                                    <h4 class="text-sm font-extrabold text-slate-900 dark:text-white leading-snug">
                                        ${escapeHtml(lec.subject)}
                                    </h4>
                                    ${isLive ? `
                                        <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35">
                                            <span class="live-pulse-dot"></span>
                                            جارية الآن
                                        </span>
                                    ` : ''}
                                </div>
                                <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400 mt-1">
                                    <span class="inline-flex items-center gap-1">
                                        <i data-lucide="map-pin" class="w-3 h-3"></i>
                                        ${escapeHtml(lec.room)}
                                    </span>
                                    ${lec.prof && lec.prof !== '-' ? `
                                        <span class="inline-flex items-center gap-1">
                                            <i data-lucide="user" class="w-3 h-3"></i>
                                            ${escapeHtml(lec.prof)}
                                        </span>
                                    ` : ''}
                                </div>
                            </div>
                        </div>

                        <div class="flex sm:flex-col items-center sm:items-end justify-between gap-1.5 shrink-0">
                            <span class="tabular-nums text-xs font-bold text-slate-700 dark:text-slate-200 bg-white/80 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 px-2.5 py-1 rounded-lg">
                                ${escapeHtml(lec.start)} - ${escapeHtml(lec.end)}
                            </span>
                            <span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${meta.className}">
                                ${escapeHtml(meta.label)}
                            </span>
                        </div>
                    </div>
                `;
            }).join('');
        }
    }

    // Upcoming Assignments Panel
    const urgentEl = document.getElementById('dash-urgent-assignments');
    if (urgentEl) {
        const upcoming = sortAssignmentsByDue(state.assignments).slice(0, 4);
        if (!upcoming.length) {
            urgentEl.innerHTML = `
                <div class="empty-state-box h-full min-h-[12rem]">
                    <i data-lucide="sparkles" class="w-10 h-10 text-violet-400 mb-2"></i>
                    <p class="text-sm font-bold text-slate-600 dark:text-slate-300">لا توجد واجبات أو مشاريع مسجلة.</p>
                </div>
            `;
        } else {
            urgentEl.innerHTML = upcoming.map((item) => {
                const info = getAssignmentDeadlineStatus(item, nowMs);
                return `
                    <div class="p-3.5 rounded-xl border ${info.isExpired ? 'border-rose-500/25 opacity-85' : 'border-slate-200/75 dark:border-slate-800'} bg-slate-50/70 dark:bg-slate-900/45 space-y-2">
                        <div class="flex items-start justify-between gap-2">
                            <h4 class="text-sm font-extrabold text-slate-900 dark:text-white leading-snug">
                                ${escapeHtml(item.title)}
                            </h4>
                            <span class="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${info.isExpired ? 'badge-status-expired' : 'badge-status-active'}">
                                ${info.isExpired ? '' : '<span class="live-pulse-dot"></span>'}
                                ${escapeHtml(info.label)}
                            </span>
                        </div>
                        <p class="text-xs font-medium text-blue-700 dark:text-cyan-300 truncate">
                            ${escapeHtml(item.subject)}
                        </p>
                        <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold">
                            <span class="tabular-nums text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                                <i data-lucide="calendar" class="w-3 h-3"></i>
                                ${escapeHtml(item.due)} • ${escapeHtml(formatTime12h(item.dueTime || '23:59'))}
                            </span>
                            ${info.isExpired ? `
                                <span class="inline-flex items-center px-2 py-0.5 rounded-full badge-status-expired">
                                    انتهى وقت التسليم
                                </span>
                            ` : `
                                <span class="countdown-pill inline-flex items-center gap-1 px-2 py-0.5 rounded-full tabular-nums">
                                    <i data-lucide="timer" class="w-3 h-3"></i>
                                    <span dir="rtl" data-countdown-deadline="${info.deadlineMs}">${escapeHtml(info.countdownText)}</span>
                                </span>
                            `}
                        </div>
                    </div>
                `;
            }).join('');
        }
    }

    updateAssignmentBadges();
    refreshIcons();
}

/* ==========================================================================
   Schedule Rendering & CRUD
   ========================================================================== */

function renderDayFilterTabs() {
    const container = document.getElementById('day-filter-tabs');
    if (!container) return;

    const todayName = getTodayArabicDay();
    const tabs = [
        { key: 'all', label: 'الأسبوع بالكامل' },
        ...DAYS.map((day) => ({ key: day, label: day }))
    ];

    container.innerHTML = tabs.map((tab) => {
        const isActive = state.selectedDay === tab.key;
        const isToday = tab.key === todayName;
        const count = tab.key === 'all'
            ? state.lectures.length
            : state.lectures.filter((l) => l.day === tab.key).length;

        return `
            <button
                type="button"
                role="tab"
                data-day-filter="${escapeHtml(tab.key)}"
                aria-selected="${isActive ? 'true' : 'false'}"
                class="day-tab ${isActive ? 'active' : ''}"
            >
                <span>${escapeHtml(tab.label)}</span>
                ${isToday ? `
                    <span class="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${isActive ? 'bg-white/25 text-white' : 'bg-amber-500/20 text-amber-700 dark:text-amber-300'}">
                        اليوم
                    </span>
                ` : ''}
                <span class="tabular-nums text-[11px] opacity-80">(${count})</span>
            </button>
        `;
    }).join('');
}

function updateScheduleViewToggleUI() {
    const cardsBtn = document.getElementById('schedule-view-cards');
    const tableBtn = document.getElementById('schedule-view-table');
    const isCards = state.scheduleView === 'cards';

    if (cardsBtn) {
        cardsBtn.classList.toggle('active', isCards);
        cardsBtn.setAttribute('aria-pressed', isCards ? 'true' : 'false');
    }
    if (tableBtn) {
        tableBtn.classList.toggle('active', !isCards);
        tableBtn.setAttribute('aria-pressed', !isCards ? 'true' : 'false');
    }
}

function renderSchedule() {
    renderDayFilterTabs();
    updateScheduleViewToggleUI();

    const container = document.getElementById('schedule-list');
    if (!container) return;

    const todayName = getTodayArabicDay();
    const now = new Date();
    const nowMinutes = now.getHours() * 60 + now.getMinutes();

    const filtered = sortLecturesChronologically(
        state.selectedDay === 'all'
            ? state.lectures
            : state.lectures.filter((lec) => lec.day === state.selectedDay)
    );

    if (!filtered.length) {
        container.innerHTML = `
            <div class="empty-state-box">
                <span class="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-blue-500/15 text-blue-500 mb-3">
                    <i data-lucide="calendar-x" class="w-6 h-6"></i>
                </span>
                <p class="text-sm font-extrabold text-slate-800 dark:text-slate-100">لا توجد محاضرات مطابقة للعرض</p>
                <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">اختر يوماً آخر أو استخدم وضع المشرف لإضافة محاضرة جديدة.</p>
            </div>
        `;
        refreshIcons();
        return;
    }

    if (state.scheduleView === 'table') {
        const rowsHtml = filtered.map((lec) => {
            const meta = getLectureTypeMeta(lec.type);
            const isLive = lec.day === todayName && lec.type !== 'استراحة'
                && nowMinutes >= timeToMinutes(lec.start) && nowMinutes < timeToMinutes(lec.end);

            return `
                <tr class="${isLive ? 'bg-emerald-500/10' : ''}">
                    <td class="whitespace-nowrap font-bold text-slate-900 dark:text-white">
                        <span class="inline-flex items-center gap-1.5">
                            ${escapeHtml(lec.day)}
                            ${lec.day === todayName ? '<span class="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-700 dark:text-amber-300">اليوم</span>' : ''}
                        </span>
                    </td>
                    <td class="whitespace-nowrap tabular-nums font-semibold text-slate-700 dark:text-slate-200">
                        <span class="inline-flex items-center gap-1.5">
                            ${isLive ? '<span class="live-pulse-dot" title="جارية الآن"></span>' : ''}
                            ${escapeHtml(lec.start)} - ${escapeHtml(lec.end)}
                        </span>
                    </td>
                    <td class="font-bold text-slate-900 dark:text-white min-w-[200px]">
                        ${escapeHtml(lec.subject)}
                    </td>
                    <td class="whitespace-nowrap">
                        <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold ${meta.className}">
                            <i data-lucide="${meta.icon}" class="w-3 h-3"></i>
                            ${escapeHtml(meta.label)}
                        </span>
                    </td>
                    <td class="whitespace-nowrap text-slate-600 dark:text-slate-300">${escapeHtml(lec.room)}</td>
                    <td class="whitespace-nowrap text-slate-600 dark:text-slate-300">${escapeHtml(lec.prof)}</td>
                    <td class="admin-only whitespace-nowrap">
                        <div class="inline-flex items-center gap-1.5">
                            <button
                                type="button"
                                data-edit-lecture="${escapeHtml(lec.id)}"
                                aria-label="تعديل المحاضرة"
                                title="تعديل"
                                class="inline-flex items-center justify-center w-8 h-8 rounded-lg text-blue-600 dark:text-blue-400 bg-blue-500/10 hover:bg-blue-500/20 transition"
                            >
                                <i data-lucide="pencil" class="w-3.5 h-3.5"></i>
                            </button>
                            <button
                                type="button"
                                data-delete-lecture="${escapeHtml(lec.id)}"
                                aria-label="حذف المحاضرة"
                                title="حذف"
                                class="inline-flex items-center justify-center w-8 h-8 rounded-lg text-rose-600 dark:text-rose-400 bg-rose-500/10 hover:bg-rose-500/20 transition"
                            >
                                <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                            </button>
                        </div>
                    </td>
                </tr>
            `;
        }).join('');

        container.innerHTML = `
            <div class="schedule-table-wrap">
                <table class="schedule-table">
                    <thead>
                        <tr>
                            <th>اليوم</th>
                            <th>الوقت</th>
                            <th>المادة الدراسية</th>
                            <th>النوع</th>
                            <th>القاعة / المختبر</th>
                            <th>الأستاذ المحاضر</th>
                            <th class="admin-only">إجراءات</th>
                        </tr>
                    </thead>
                    <tbody>${rowsHtml}</tbody>
                </table>
            </div>
        `;
        refreshIcons();
        return;
    }

    // Card View grouped by day
    const dayGroups = [];
    for (const day of DAYS) {
        const items = filtered.filter((lec) => lec.day === day);
        if (items.length) dayGroups.push({ day, items });
    }

    container.innerHTML = dayGroups.map(({ day, items }) => {
        const isToday = day === todayName;
        const cardsHtml = items.map((lec) => {
            const meta = getLectureTypeMeta(lec.type);
            const isLive = isToday && lec.type !== 'استراحة'
                && nowMinutes >= timeToMinutes(lec.start) && nowMinutes < timeToMinutes(lec.end);

            return `
                <article class="glass-card card-interactive rounded-2xl p-5 flex flex-col gap-3.5 relative overflow-hidden ${isLive ? 'ring-2 ring-emerald-500/50' : ''}">
                    <div class="flex items-start justify-between gap-2">
                        <div class="flex flex-wrap items-center gap-2">
                            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold ${meta.className}">
                                <i data-lucide="${meta.icon}" class="w-3.5 h-3.5"></i>
                                ${escapeHtml(meta.label)}
                            </span>
                            ${isLive ? `
                                <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35">
                                    <span class="live-pulse-dot"></span>
                                    جارية الآن
                                </span>
                            ` : ''}
                        </div>

                        <div class="admin-only inline-flex items-center gap-1 shrink-0">
                            <button
                                type="button"
                                data-edit-lecture="${escapeHtml(lec.id)}"
                                aria-label="تعديل المحاضرة"
                                title="تعديل"
                                class="inline-flex items-center justify-center w-8 h-8 rounded-lg text-blue-600 dark:text-blue-400 bg-blue-500/10 hover:bg-blue-500/20 transition"
                            >
                                <i data-lucide="pencil" class="w-3.5 h-3.5"></i>
                            </button>
                            <button
                                type="button"
                                data-delete-lecture="${escapeHtml(lec.id)}"
                                aria-label="حذف المحاضرة"
                                title="حذف"
                                class="inline-flex items-center justify-center w-8 h-8 rounded-lg text-rose-600 dark:text-rose-400 bg-rose-500/10 hover:bg-rose-500/20 transition"
                            >
                                <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                            </button>
                        </div>
                    </div>

                    <h4 class="text-base font-extrabold text-slate-900 dark:text-white leading-snug">
                        ${escapeHtml(lec.subject)}
                    </h4>

                    <div class="grid grid-cols-1 gap-2 pt-3 mt-auto border-t border-slate-200/70 dark:border-slate-800/80 text-xs font-semibold text-slate-600 dark:text-slate-300">
                        <div class="flex items-center gap-2 tabular-nums">
                            <i data-lucide="clock-3" class="w-3.5 h-3.5 text-cyan-500 shrink-0"></i>
                            <span>${escapeHtml(formatTime12h(lec.start))} - ${escapeHtml(formatTime12h(lec.end))}</span>
                            <span class="text-slate-400 font-latin">(${escapeHtml(lec.start)}-${escapeHtml(lec.end)})</span>
                        </div>
                        <div class="flex items-center gap-2">
                            <i data-lucide="map-pin" class="w-3.5 h-3.5 text-blue-500 shrink-0"></i>
                            <span>${escapeHtml(lec.room)}</span>
                        </div>
                        <div class="flex items-center gap-2">
                            <i data-lucide="user-round" class="w-3.5 h-3.5 text-violet-500 shrink-0"></i>
                            <span>${escapeHtml(lec.prof)}</span>
                        </div>
                    </div>
                </article>
            `;
        }).join('');

        return `
            <div class="space-y-3">
                <div class="flex items-center justify-between gap-2 px-1">
                    <div class="flex items-center gap-2.5">
                        <h3 class="text-lg font-black text-slate-900 dark:text-white">${escapeHtml(day)}</h3>
                        ${isToday ? `
                            <span class="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/35">
                                اليوم
                            </span>
                        ` : ''}
                    </div>
                    <span class="tabular-nums text-xs font-bold text-slate-500 dark:text-slate-400">
                        ${items.length} فقرات
                    </span>
                </div>
                <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    ${cardsHtml}
                </div>
            </div>
        `;
    }).join('');

    refreshIcons();
}

function openLectureModal(editLecture = null) {
    if (!state.isAdmin) {
        showToast('يرجى تفعيل وضع المشرف أولاً.', 'warning');
        return;
    }

    const titleEl = document.getElementById('lecture-modal-title');
    const idEl = document.getElementById('lec-edit-id');
    const subjectEl = document.getElementById('lec-subject');
    const dayEl = document.getElementById('lec-day');
    const typeEl = document.getElementById('lec-type');
    const startEl = document.getElementById('lec-start');
    const endEl = document.getElementById('lec-end');
    const roomEl = document.getElementById('lec-room');
    const profEl = document.getElementById('lec-prof');

    if (editLecture) {
        if (titleEl) titleEl.textContent = 'تعديل المحاضرة';
        if (idEl) idEl.value = String(editLecture.id);
        if (subjectEl) subjectEl.value = editLecture.subject;
        if (dayEl) dayEl.value = editLecture.day;
        if (typeEl) typeEl.value = editLecture.type;
        if (startEl) startEl.value = editLecture.start;
        if (endEl) endEl.value = editLecture.end;
        if (roomEl) roomEl.value = editLecture.room === '-' ? '' : editLecture.room;
        if (profEl) profEl.value = editLecture.prof === '-' ? '' : editLecture.prof;
    } else {
        if (titleEl) titleEl.textContent = 'إضافة محاضرة جديدة';
        if (idEl) idEl.value = '';
        if (subjectEl) subjectEl.value = '';
        if (dayEl) dayEl.value = state.selectedDay !== 'all' ? state.selectedDay : DAYS[0];
        if (typeEl) typeEl.value = 'نظري';
        if (startEl) startEl.value = '08:30';
        if (endEl) endEl.value = '10:30';
        if (roomEl) roomEl.value = '';
        if (profEl) profEl.value = '';
    }

    openModal('lecture-modal');
    window.setTimeout(() => subjectEl?.focus(), 60);
}

async function handleLectureFormSubmit(event) {
    event.preventDefault();
    if (!state.isAdmin) return;

    const editIdRaw = document.getElementById('lec-edit-id')?.value || '';
    const subject = sanitizeText(document.getElementById('lec-subject')?.value || '', 120);
    const dayRaw = document.getElementById('lec-day')?.value || DAYS[0];
    const day = DAYS.includes(dayRaw) ? dayRaw : DAYS[0];
    const typeRaw = document.getElementById('lec-type')?.value || 'نظري';
    const type = Object.hasOwn(TYPE_META, typeRaw) ? typeRaw : 'نظري';
    const start = (document.getElementById('lec-start')?.value || '').trim();
    const end = (document.getElementById('lec-end')?.value || '').trim();
    const room = sanitizeText(document.getElementById('lec-room')?.value || '', 60) || '-';
    const prof = sanitizeText(document.getElementById('lec-prof')?.value || '', 80) || '-';

    if (!subject || !start || !end) {
        showToast('يرجى ملء جميع الحقول المطلوبة.', 'error');
        return;
    }

    if (!isValidTime(start) || !isValidTime(end)) {
        showToast('صيغة الوقت غير صحيحة. استخدم الصيغة HH:MM.', 'error');
        return;
    }

    if (timeToMinutes(end) <= timeToMinutes(start)) {
        showToast('وقت النهاية يجب أن يكون بعد وقت البداية.', 'error');
        return;
    }

    const prevLectures = cloneData(state.lectures);
    let actionLabel = 'Add lecture';
    if (editIdRaw) {
        const editId = Number(editIdRaw);
        const index = state.lectures.findIndex((item) => Number(item.id) === editId);
        if (index !== -1) {
            state.lectures[index] = { id: editId, day, subject, start, end, room, prof, type };
            actionLabel = `Update lecture: ${subject}`;
        }
    } else {
        if (state.lectures.length >= MAX_LECTURES) {
            showToast(`تم الوصول إلى الحد الأقصى لعدد المحاضرات (${MAX_LECTURES}).`, 'error');
            return;
        }
        const newId = getNextId(state.lectures, 1);
        state.lectures.push({ id: newId, day, subject, start, end, room, prof, type });
        actionLabel = `Add lecture: ${subject}`;
    }

    const submitBtn = document.getElementById('lec-submit-btn');
    if (submitBtn) submitBtn.disabled = true;
    const ok = await saveSharedData();
    if (submitBtn) submitBtn.disabled = false;

    if (!ok) {
        state.lectures = prevLectures;
        return;
    }

    closeModal('lecture-modal');
    renderDashboard();
    renderSchedule();
    checkLectureNotifications();
    showToast(editIdRaw
        ? 'تم تحديث المحاضرة ونشرها لجميع الطلبة.'
        : 'تمت إضافة المحاضرة ونشرها لجميع الطلبة.', 'success');
}

async function handleDeleteLecture(lectureId) {
    if (!state.isAdmin) return;
    const lec = state.lectures.find((item) => Number(item.id) === Number(lectureId));
    if (!lec) return;
    const confirmed = window.confirm(`هل أنت متأكد من حذف محاضرة "${lec.subject}"؟ سيتم حذفها للجميع.`);
    if (!confirmed) return;

    const prevLectures = cloneData(state.lectures);
    state.lectures = state.lectures.filter((item) => Number(item.id) !== Number(lectureId));
    const ok = await saveSharedData();
    if (!ok) {
        state.lectures = prevLectures;
        return;
    }

    renderDashboard();
    renderSchedule();
    showToast('تم حذف المحاضرة ونشر التحديث لجميع الطلبة.', 'info');
}

/* ==========================================================================
   Assignments & Projects Rendering & CRUD
   ========================================================================== */

function populateSubjectFilter() {
    const selectEl = document.getElementById('assignment-subject-filter');
    if (!selectEl) return;

    const currentValue = state.filters.subject || 'all';
    const subjectsSet = new Set(STAGE_ONE_SUBJECTS);
    for (const item of state.assignments) {
        if (item.subject && item.subject.trim()) {
            subjectsSet.add(item.subject.trim());
        }
    }
    const subjects = Array.from(subjectsSet);

    selectEl.innerHTML = [
        '<option value="all">جميع المواد</option>',
        ...subjects.map((subj) => `<option value="${escapeHtml(subj)}">${escapeHtml(subj)}</option>`)
    ].join('');

    if (currentValue !== 'all' && subjects.includes(currentValue)) {
        selectEl.value = currentValue;
    } else {
        state.filters.subject = 'all';
        selectEl.value = 'all';
    }
}

function getFilteredAssignments() {
    const query = state.filters.search.trim().toLowerCase();
    const subject = state.filters.subject;
    const statusFilter = state.filters.status;
    const nowMs = Date.now();

    return sortAssignmentsByDue(
        state.assignments.filter((item) => {
            if (subject !== 'all' && item.subject !== subject) return false;
            if (statusFilter !== 'all') {
                const info = getAssignmentDeadlineStatus(item, nowMs);
                if (info.status !== statusFilter) return false;
            }
            if (query) {
                const haystack = `${item.title} ${item.subject} ${item.notes || ''}`.toLowerCase();
                if (!haystack.includes(query)) return false;
            }
            return true;
        })
    );
}

function renderAssignments() {
    populateSubjectFilter();
    updateAssignmentBadges();

    const listEl = document.getElementById('assignments-list');
    const countBadge = document.getElementById('assignments-count-badge');
    if (!listEl) return;

    const nowMs = Date.now();
    const filtered = getFilteredAssignments();
    const totalCount = state.assignments.length;

    if (countBadge) {
        const isFiltered = state.filters.subject !== 'all'
            || state.filters.status !== 'all'
            || state.filters.search.trim() !== '';
        countBadge.textContent = isFiltered
            ? `${filtered.length} من ${totalCount} واجب`
            : `${totalCount} واجب`;
    }

    if (!filtered.length) {
        listEl.innerHTML = `
            <div class="empty-state-box md:col-span-2">
                <span class="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-violet-500/15 text-violet-500 mb-3">
                    <i data-lucide="inbox" class="w-6 h-6"></i>
                </span>
                <p class="text-sm font-extrabold text-slate-800 dark:text-slate-100">لا توجد واجبات مطابقة لمعايير البحث</p>
                <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">جرّب تغيير المادة الدراسية أو حالة الموعد أو عبارة البحث.</p>
            </div>
        `;
        refreshIcons();
        return;
    }

    listEl.innerHTML = filtered.map((item) => {
        const info = getAssignmentDeadlineStatus(item, nowMs);
        const formattedDate = formatDueDateDisplay(item.due);
        const dueTimeFormatted = formatTime12h(item.dueTime || '23:59');

        return `
            <article class="glass-card card-interactive rounded-2xl p-5 flex flex-col gap-3.5 relative overflow-hidden ${info.isExpired ? 'border-rose-500/25 opacity-90' : ''}">
                <div class="flex items-start justify-between gap-2">
                    <div class="flex flex-wrap items-center gap-2">
                        ${info.isExpired ? `
                            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-extrabold badge-status-expired">
                                <i data-lucide="timer-off" class="w-3.5 h-3.5"></i>
                                انتهى موعده
                            </span>
                        ` : `
                            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-extrabold badge-status-active">
                                <span class="live-pulse-dot"></span>
                                لا زال متاحاً
                            </span>
                            <span class="countdown-pill inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold tabular-nums">
                                <i data-lucide="timer" class="w-3.5 h-3.5"></i>
                                <span>متبقي:</span>
                                <span dir="rtl" data-countdown-deadline="${info.deadlineMs}">${escapeHtml(info.countdownText)}</span>
                            </span>
                        `}
                    </div>

                    <div class="admin-only inline-flex items-center gap-1 shrink-0">
                        <button
                            type="button"
                            data-edit-assignment="${escapeHtml(item.id)}"
                            aria-label="تعديل الواجب"
                            title="تعديل"
                            class="inline-flex items-center justify-center w-8 h-8 rounded-lg text-blue-600 dark:text-blue-400 bg-blue-500/10 hover:bg-blue-500/20 transition"
                        >
                            <i data-lucide="pencil" class="w-3.5 h-3.5"></i>
                        </button>
                        <button
                            type="button"
                            data-delete-assignment="${escapeHtml(item.id)}"
                            aria-label="حذف الواجب"
                            title="حذف"
                            class="inline-flex items-center justify-center w-8 h-8 rounded-lg text-rose-600 dark:text-rose-400 bg-rose-500/10 hover:bg-rose-500/20 transition"
                        >
                            <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                        </button>
                    </div>
                </div>

                <h3 class="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white leading-snug">
                    ${escapeHtml(item.title)}
                </h3>

                <div class="inline-flex items-center gap-1.5 self-start px-3 py-1 rounded-lg text-xs font-bold bg-blue-500/10 text-blue-700 dark:text-cyan-300 border border-blue-500/20">
                    <i data-lucide="book-open" class="w-3.5 h-3.5 shrink-0"></i>
                    <span>${escapeHtml(item.subject)}</span>
                </div>

                ${item.notes ? `
                    <p class="text-xs sm:text-sm text-slate-600 dark:text-slate-300 bg-slate-100/80 dark:bg-slate-900/55 border border-slate-200/70 dark:border-slate-800 rounded-xl p-3 leading-relaxed">
                        ${escapeHtml(item.notes)}
                    </p>
                ` : ''}

                <div class="flex flex-wrap items-center justify-between gap-2 pt-3 mt-auto border-t border-slate-200/70 dark:border-slate-800/80 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    <span class="inline-flex items-center gap-1.5">
                        <i data-lucide="calendar-check-2" class="w-3.5 h-3.5 text-violet-500"></i>
                        <span>موعد التسليم: ${escapeHtml(formattedDate)} • ${escapeHtml(dueTimeFormatted)}</span>
                    </span>
                    <span class="tabular-nums font-latin text-[11px] opacity-80">${escapeHtml(item.due)} ${escapeHtml(item.dueTime || '23:59')}</span>
                </div>
            </article>
        `;
    }).join('');

    refreshIcons();
}

function openAssignmentModal(editAssignment = null) {
    if (!state.isAdmin) {
        showToast('يرجى تفعيل وضع المشرف أولاً.', 'warning');
        return;
    }

    const titleEl = document.getElementById('assignment-modal-title');
    const idEl = document.getElementById('assign-edit-id');
    const nameEl = document.getElementById('assign-title');
    const subjectEl = document.getElementById('assign-subject');
    const dueEl = document.getElementById('assign-due');
    const dueTimeEl = document.getElementById('assign-due-time');
    const notesEl = document.getElementById('assign-notes');

    if (editAssignment) {
        if (titleEl) titleEl.textContent = 'تعديل الواجب أو المشروع';
        if (idEl) idEl.value = String(editAssignment.id);
        if (nameEl) nameEl.value = editAssignment.title;
        if (subjectEl) subjectEl.value = editAssignment.subject;
        if (dueEl) dueEl.value = editAssignment.due;
        if (dueTimeEl) dueTimeEl.value = isValidTime(editAssignment.dueTime) ? editAssignment.dueTime : '23:59';
        if (notesEl) notesEl.value = editAssignment.notes || '';
    } else {
        if (titleEl) titleEl.textContent = 'إضافة واجب أو مشروع';
        if (idEl) idEl.value = '';
        if (nameEl) nameEl.value = '';
        if (subjectEl) subjectEl.value = '';
        if (dueEl) dueEl.value = getLocalDateKey();
        if (dueTimeEl) dueTimeEl.value = '23:59';
        if (notesEl) notesEl.value = '';
    }

    openModal('assignment-modal');
    window.setTimeout(() => nameEl?.focus(), 60);
}

async function handleAssignmentFormSubmit(event) {
    event.preventDefault();
    if (!state.isAdmin) return;

    const editIdRaw = document.getElementById('assign-edit-id')?.value || '';
    const title = sanitizeText(document.getElementById('assign-title')?.value || '', 140);
    const subject = sanitizeText(document.getElementById('assign-subject')?.value || '', 120);
    const due = (document.getElementById('assign-due')?.value || '').trim();
    const dueTime = (document.getElementById('assign-due-time')?.value || '23:59').trim();
    const notes = sanitizeText(document.getElementById('assign-notes')?.value || '', 600, true);

    if (!title || !subject || !due || !dueTime) {
        showToast('يرجى ملء جميع الحقول المطلوبة.', 'error');
        return;
    }

    if (!isValidDate(due)) {
        showToast('تاريخ التسليم غير صالح. استخدم الصيغة YYYY-MM-DD.', 'error');
        return;
    }

    if (!isValidTime(dueTime)) {
        showToast('وقت انتهاء التسليم غير صالح. استخدم الصيغة HH:MM.', 'error');
        return;
    }

    const prevAssignments = cloneData(state.assignments);
    let actionLabel = 'Add assignment';
    let createdItem = null;
    if (editIdRaw) {
        const editId = Number(editIdRaw);
        const index = state.assignments.findIndex((item) => Number(item.id) === editId);
        if (index !== -1) {
            state.assignments[index] = { id: editId, title, subject, due, dueTime, notes };
            actionLabel = `Update assignment: ${title}`;
        }
    } else {
        if (state.assignments.length >= MAX_ASSIGNMENTS) {
            showToast(`تم الوصول إلى الحد الأقصى لعدد الواجبات (${MAX_ASSIGNMENTS}).`, 'error');
            return;
        }
        const newId = getNextId(state.assignments, 100);
        createdItem = { id: newId, title, subject, due, dueTime, notes };
        state.assignments.push(createdItem);
        actionLabel = `Add assignment: ${title}`;
    }

    const submitBtn = document.getElementById('assign-submit-btn');
    if (submitBtn) submitBtn.disabled = true;
    const ok = await saveSharedData();
    if (submitBtn) submitBtn.disabled = false;

    if (!ok) {
        state.assignments = prevAssignments;
        return;
    }

    closeModal('assignment-modal');
    renderDashboard();
    renderAssignments();
    if (createdItem) {
        dispatchPortalNotification({
            key: `assign:${createdItem.id}`,
            title: 'تم نشر واجب جديد للجميع',
            body: `${createdItem.title} — ${createdItem.subject} (آخر موعد: ${createdItem.due} ${createdItem.dueTime})`,
            category: 'assignment',
            tab: 'assignments',
            showToastAlert: true
        });
    } else {
        showToast('تم تحديث الواجب ونشره لجميع الطلبة.', 'success');
    }
}

async function handleDeleteAssignment(assignmentId) {
    if (!state.isAdmin) return;
    const item = state.assignments.find((entry) => Number(entry.id) === Number(assignmentId));
    if (!item) return;
    const confirmed = window.confirm(`هل أنت متأكد من حذف "${item.title}"؟ سيتم حذفه للجميع.`);
    if (!confirmed) return;

    const prevAssignments = cloneData(state.assignments);
    state.assignments = state.assignments.filter((entry) => Number(entry.id) !== Number(assignmentId));
    const ok = await saveSharedData();
    if (!ok) {
        state.assignments = prevAssignments;
        return;
    }

    renderDashboard();
    renderAssignments();
    showToast('تم حذف الواجب ونشر التحديث لجميع الطلبة.', 'info');
}

/* ==========================================================================
   Courses & Study Materials Rendering
   ========================================================================== */

const MATERIAL_ACCENTS = {
    blue: {
        bar: 'from-blue-600 via-cyan-500 to-blue-400',
        iconWrap: 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
    },
    violet: {
        bar: 'from-violet-600 via-indigo-500 to-purple-400',
        iconWrap: 'bg-violet-500/15 text-violet-600 dark:text-violet-400'
    },
    cyan: {
        bar: 'from-cyan-600 via-blue-500 to-teal-400',
        iconWrap: 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-400'
    },
    amber: {
        bar: 'from-amber-500 via-orange-500 to-yellow-400',
        iconWrap: 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
    }
};

function renderMaterials() {
    updateMaterialsBadges();

    const listEl = document.getElementById('materials-list');
    const countBadge = document.getElementById('materials-count-badge');
    const filesBadge = document.getElementById('materials-files-badge');
    if (!listEl) return;

    const query = (state.materialsSearch || '').trim().toLowerCase();
    const filtered = COURSE_MATERIALS.filter((item) => {
        if (!query) return true;
        const filesHaystack = (item.files || [])
            .map((f) => `${f.name} ${f.label} ${f.category}`)
            .join(' ');
        const haystack = `${item.subjectAr} ${item.subjectEn} ${item.professor || ''} ${item.description || ''} ${filesHaystack}`.toLowerCase();
        return haystack.includes(query);
    });

    const totalCourses = COURSE_MATERIALS.length;
    const totalFilesAll = COURSE_MATERIALS.reduce((sum, item) => sum + (item.files?.length || 0), 0);
    const displayedFiles = filtered.reduce((sum, item) => sum + (item.files?.length || 0), 0);

    if (countBadge) {
        countBadge.textContent = query
            ? `${filtered.length} من ${totalCourses} مواد`
            : `${totalCourses} مواد`;
    }
    if (filesBadge) {
        filesBadge.textContent = query
            ? `${displayedFiles} من ${totalFilesAll} ملف`
            : `${totalFilesAll} ملف`;
    }

    if (!filtered.length) {
        listEl.innerHTML = `
            <div class="empty-state-box xl:col-span-2">
                <span class="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-cyan-500/15 text-cyan-500 mb-3">
                    <i data-lucide="folder-search" class="w-6 h-6"></i>
                </span>
                <p class="text-sm font-extrabold text-slate-800 dark:text-slate-100">لا توجد مواد أو ملازم مطابقة للبحث</p>
                <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">جرّب البحث باسم المادة أو رقم المحاضرة أو المختبر.</p>
            </div>
        `;
        refreshIcons();
        return;
    }

    listEl.innerHTML = filtered.map((item) => {
        const accent = Object.hasOwn(MATERIAL_ACCENTS, item.accent) ? MATERIAL_ACCENTS[item.accent] : MATERIAL_ACCENTS.blue;
        const safeZipUrl = safeRelativeAssetUrl(item.zipPath);
        const safeZipName = safeZipDownloadName(item.zipFileName);
        const downloadAttr = safeZipUrl !== '#' ? ` download="${escapeHtml(safeZipName)}"` : '';
        const files = Array.isArray(item.files) ? item.files : [];
        const fileRowsHtml = files.map((file) => {
            const isPptx = String(file.ext || '').toUpperCase() === 'PPTX';
            const iconName = isPptx ? 'presentation' : 'file-text';
            const badgeClass = file.category === 'مختبر'
                ? 'badge-practical'
                : file.category === 'ملزمة'
                    ? 'badge-break'
                    : 'badge-theory';

            return `
                <div class="material-file-row">
                    <div class="flex items-center gap-2.5 min-w-0">
                        <i data-lucide="${iconName}" class="w-4 h-4 shrink-0 text-slate-400 dark:text-slate-500"></i>
                        <div class="min-w-0">
                            <p class="font-bold text-slate-800 dark:text-slate-100 truncate">${escapeHtml(file.label)}</p>
                            <p class="font-latin text-[11px] text-slate-500 dark:text-slate-400 truncate" dir="ltr">${escapeHtml(file.name)}</p>
                        </div>
                    </div>
                    <span class="shrink-0 inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${badgeClass}">
                        ${escapeHtml(file.category)}
                    </span>
                </div>
            `;
        }).join('');

        return `
            <article class="glass-card card-interactive rounded-2xl p-5 sm:p-6 flex flex-col gap-4 relative overflow-hidden">
                <div class="absolute top-0 inset-x-0 h-1 bg-gradient-to-l ${accent.bar}"></div>

                <div class="flex items-start justify-between gap-3">
                    <div class="flex items-start gap-3 min-w-0">
                        <span class="inline-flex items-center justify-center w-11 h-11 rounded-xl shrink-0 ${accent.iconWrap}">
                            <i data-lucide="folder-archive" class="w-5 h-5"></i>
                        </span>
                        <div class="min-w-0">
                            <h3 class="text-lg font-black text-slate-900 dark:text-white leading-snug">
                                ${escapeHtml(item.subjectAr)}
                            </h3>
                            <p class="font-latin text-xs font-semibold text-blue-700 dark:text-cyan-300 mt-0.5">
                                ${escapeHtml(item.subjectEn)}
                            </p>
                        </div>
                    </div>
                    <span class="shrink-0 tabular-nums inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-slate-900/5 dark:bg-white/10 text-slate-700 dark:text-slate-200 border border-slate-300/60 dark:border-white/15">
                        ${escapeHtml(item.sizeLabel)}
                    </span>
                </div>

                <p class="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    ${escapeHtml(item.description)}
                </p>

                <div class="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                    <span class="tabular-nums inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-500/12 text-blue-700 dark:text-blue-300 border border-blue-500/25">
                        <i data-lucide="files" class="w-3 h-3"></i>
                        ${files.length} ملفات
                    </span>
                    <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-violet-500/12 text-violet-700 dark:text-violet-300 border border-violet-500/25 font-latin">
                        ${escapeHtml(item.format)} &bull; ZIP
                    </span>
                    ${item.professor ? `
                        <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/12 text-amber-800 dark:text-amber-300 border border-amber-500/25">
                            <i data-lucide="user-round" class="w-3 h-3"></i>
                            ${escapeHtml(item.professor)}
                        </span>
                    ` : ''}
                </div>

                <div class="material-files-list" role="list" aria-label="قائمة الملفات داخل ${escapeHtml(item.subjectAr)}">
                    ${fileRowsHtml}
                </div>

                <a
                    href="${escapeHtml(safeZipUrl)}"${downloadAttr}
                    class="btn-download-zip mt-auto"
                >
                    <i data-lucide="download" class="w-4 h-4"></i>
                    <span>تحميل ملازم المادة مضغوطة (.ZIP)</span>
                    <span class="tabular-nums text-xs opacity-90 font-latin">(${escapeHtml(item.sizeLabel)})</span>
                </a>
            </article>
        `;
    }).join('');

    refreshIcons();
}

/* ==========================================================================
   Event Wiring & Initialization
   ========================================================================== */

function bindEvents() {
    // Primary navigation tabs (desktop + mobile)
    document.querySelectorAll('[data-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const tab = btn.getAttribute('data-tab');
            if (tab) switchTab(tab);
        });
    });

    // Quick switch-tab buttons in Dashboard KPIs & headers
    document.querySelectorAll('[data-switch-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const tab = btn.getAttribute('data-switch-tab');
            if (tab) switchTab(tab);
        });
    });

    // Theme toggles
    document.getElementById('theme-toggle-desktop')?.addEventListener('click', toggleTheme);
    document.getElementById('theme-toggle-mobile')?.addEventListener('click', toggleTheme);

    // PWA Install buttons
    document.getElementById('install-app-btn-desktop')?.addEventListener('click', handleInstallAppClick);
    document.getElementById('install-app-btn-mobile')?.addEventListener('click', handleInstallAppClick);

    // Notifications center buttons & delegated activity links
    document.getElementById('notifications-btn-desktop')?.addEventListener('click', openNotificationsModal);
    document.getElementById('notifications-btn-mobile')?.addEventListener('click', openNotificationsModal);
    document.getElementById('enable-browser-notif-btn')?.addEventListener('click', handleEnableBrowserNotifications);
    document.getElementById('clear-notif-log-btn')?.addEventListener('click', () => {
        notifState.log = [];
        notifState.unreadCount = 0;
        saveNotifLog();
        updateNotifBadges();
        renderNotifLog();
    });
    document.getElementById('notifications-modal')?.addEventListener('click', (event) => {
        const linkBtn = event.target.closest('[data-notif-tab]');
        if (!linkBtn) return;
        const targetTab = linkBtn.getAttribute('data-notif-tab');
        if (targetTab) {
            closeModal('notifications-modal');
            switchTab(targetTab);
        }
    });

    // Manual sync refresh button
    document.getElementById('manual-sync-btn')?.addEventListener('click', () => {
        syncSharedData({ notifyNewAssignments: true, showFeedback: true });
    });

    // Admin login / logout buttons
    document.getElementById('sidebar-admin-btn')?.addEventListener('click', handleAdminButtonClick);
    document.getElementById('mobile-admin-btn')?.addEventListener('click', handleAdminButtonClick);
    document.getElementById('admin-login-form')?.addEventListener('submit', handleAdminLoginSubmit);

    // Reset defaults buttons (sidebar + schedule toolbar)
    document.querySelectorAll('[data-action="reset-defaults"]').forEach((btn) => {
        btn.addEventListener('click', handleResetDefaults);
    });

    // Refresh inspirational AI quote
    document.getElementById('refresh-quote-btn')?.addEventListener('click', () => {
        renderQuote(true);
    });

    // Schedule day filter tabs (delegated)
    document.getElementById('day-filter-tabs')?.addEventListener('click', (event) => {
        const btn = event.target.closest('[data-day-filter]');
        if (!btn) return;
        const selected = btn.getAttribute('data-day-filter') || 'all';
        state.selectedDay = selected === 'all' || DAYS.includes(selected) ? selected : 'all';
        renderSchedule();
    });

    // Schedule view mode toggles
    document.getElementById('schedule-view-cards')?.addEventListener('click', () => {
        state.scheduleView = 'cards';
        renderSchedule();
    });
    document.getElementById('schedule-view-table')?.addEventListener('click', () => {
        state.scheduleView = 'table';
        renderSchedule();
    });

    // Add buttons & forms
    document.getElementById('add-lecture-btn')?.addEventListener('click', () => openLectureModal(null));
    document.getElementById('lecture-form')?.addEventListener('submit', handleLectureFormSubmit);
    document.getElementById('add-assignment-btn')?.addEventListener('click', () => openAssignmentModal(null));
    document.getElementById('assignment-form')?.addEventListener('submit', handleAssignmentFormSubmit);

    // Delegated Edit/Delete for Lectures
    document.getElementById('schedule-list')?.addEventListener('click', (event) => {
        const editBtn = event.target.closest('[data-edit-lecture]');
        if (editBtn) {
            const id = Number(editBtn.getAttribute('data-edit-lecture'));
            const lecture = state.lectures.find((item) => Number(item.id) === id);
            if (lecture) openLectureModal(lecture);
            return;
        }
        const deleteBtn = event.target.closest('[data-delete-lecture]');
        if (deleteBtn) {
            const id = Number(deleteBtn.getAttribute('data-delete-lecture'));
            handleDeleteLecture(id);
        }
    });

    // Delegated Edit/Delete for Assignments
    document.getElementById('assignments-list')?.addEventListener('click', (event) => {
        const editBtn = event.target.closest('[data-edit-assignment]');
        if (editBtn) {
            const id = Number(editBtn.getAttribute('data-edit-assignment'));
            const assignment = state.assignments.find((item) => Number(item.id) === id);
            if (assignment) openAssignmentModal(assignment);
            return;
        }
        const deleteBtn = event.target.closest('[data-delete-assignment]');
        if (deleteBtn) {
            const id = Number(deleteBtn.getAttribute('data-delete-assignment'));
            handleDeleteAssignment(id);
        }
    });

    // Assignment filters
    document.getElementById('assignment-search')?.addEventListener('input', (event) => {
        state.filters.search = event.target.value || '';
        renderAssignments();
    });
    document.getElementById('assignment-subject-filter')?.addEventListener('change', (event) => {
        state.filters.subject = event.target.value || 'all';
        renderAssignments();
    });
    document.getElementById('assignment-status-filter')?.addEventListener('change', (event) => {
        state.filters.status = event.target.value || 'all';
        renderAssignments();
    });

    // Materials live search
    document.getElementById('materials-search')?.addEventListener('input', (event) => {
        state.materialsSearch = event.target.value || '';
        renderMaterials();
    });

    // Modal close buttons
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const modalId = btn.getAttribute('data-close-modal');
            if (modalId) closeModal(modalId);
        });
    });

    // Backdrop click closes modal
    document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
        backdrop.addEventListener('click', (event) => {
            if (event.target === backdrop) {
                const modalId = backdrop.getAttribute('data-modal') || backdrop.id;
                if (modalId) closeModal(modalId);
            }
        });
    });

    // Escape key closes open modals
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
            closeAllModals();
        }
    });
}

function renderAll() {
    renderDashboard();
    renderSchedule();
    renderAssignments();
    renderMaterials();
    updateAdminUI();
    refreshIcons();
}

async function restoreAdminSessionIfPresent() {
    const savedToken = getStoredAdminToken();
    if (!savedToken) return;
    const ok = await verifyAdminSessionToken(savedToken);
    if (ok) {
        state.isAdmin = true;
        state.adminToken = savedToken;
        updateAdminUI();
        renderAll();
    } else {
        clearStoredAdminToken();
    }
}

async function init() {
    initTheme();
    initPwaInstall();
    loadNotifState();
    loadLocalData();
    state.quoteIndex = Math.floor(Math.random() * AI_QUOTES.length);
    bindEvents();
    updateNotifBadges();
    updateNotifPermissionUI();
    renderNotifLog();
    renderAll();

    const urlTab = new URLSearchParams(window.location.search).get('tab');
    switchTab(['dashboard', 'schedule', 'assignments', 'materials'].includes(urlTab) ? urlTab : 'dashboard');

    await registerServiceWorker();
    if ('Notification' in window && Notification.permission === 'granted') {
        await subscribeToWebPush();
    } else if (isStandaloneMode() && 'Notification' in window && Notification.permission === 'default') {
        try {
            if (!window.localStorage.getItem(AUTO_NOTIF_PROMPTED_KEY)) {
                document.addEventListener('click', () => {
                    try {
                        window.localStorage.setItem(AUTO_NOTIF_PROMPTED_KEY, '1');
                    } catch {
                        // ignore
                    }
                    autoEnableNotifications({ silent: false, showSuccessToast: true });
                }, { once: true });
            }
        } catch {
            // ignore
        }
    }
    await refreshPushSubscriptionStatusUI();
    await restoreAdminSessionIfPresent();
    await syncSharedData({ notifyNewAssignments: true });
    checkLectureNotifications();

    // Refresh live lecture status periodically
    window.setInterval(() => {
        if (state.activeTab === 'dashboard') {
            renderDashboard();
        } else if (state.activeTab === 'schedule') {
            renderSchedule();
        }
    }, 60000);

    // Tick live assignment deadline countdown timers every second
    window.setInterval(tickAssignmentCountdowns, 1000);

    // Check 5m pre-lecture notifications every 20 seconds
    window.setInterval(checkLectureNotifications, LECTURE_NOTIF_INTERVAL_MS);

    // Poll shared GitHub-backed data periodically for new assignments/updates
    window.setInterval(() => {
        if (!document.hidden && !isSavingRemote) {
            syncSharedData({ notifyNewAssignments: true });
        }
    }, SYNC_INTERVAL_MS);

    document.addEventListener('visibilitychange', () => {
        if (!document.hidden && !isSavingRemote) {
            syncSharedData({ notifyNewAssignments: true });
        }
    });
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}
