/**
 * Islamic University — Dept. of AI Engineering Technologies Student Portal API
 * Cloudflare Workers + KV backend for global shared schedule/assignments & simple admin login.
 *
 * Required bindings:
 *   - PORTAL_KV (KV Namespace)
 *   - ADMIN_PASSCODE (Secret Text)
 *   - SESSION_SECRET (Secret Text)
 */

const KV_KEY = 'portal_state';
const MAX_BODY_BYTES = 200000;
const MAX_LECTURES = 100;
const MAX_ASSIGNMENTS = 100;
const SESSION_TTL_SECONDS = 12 * 3600;

const ALLOWED_ORIGINS = new Set([
  'https://mohammed-kassar.github.io',
  'http://127.0.0.1:4173',
  'http://localhost:4173'
]);

const DAYS = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء'];
const TYPES = new Set(['نظري', 'عملي', 'استراحة']);
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

function buildCorsHeaders(request) {
  const origin = request.headers.get('Origin') || '';
  const allowOrigin = ALLOWED_ORIGINS.has(origin) ? origin : 'https://mohammed-kassar.github.io';
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin'
  };
}

function jsonResponse(request, data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...buildCorsHeaders(request),
      ...extraHeaders
    }
  });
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

function timeToMinutes(timeStr) {
  const [h, m] = timeStr.split(':').map(Number);
  return h * 60 + m;
}

function isValidTime(str) {
  return typeof str === 'string' && TIME_RE.test(str.trim());
}

function isValidDate(str) {
  if (typeof str !== 'string') return false;
  const trimmed = str.trim();
  if (!DATE_RE.test(trimmed)) return false;
  const [y, m, d] = trimmed.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function normalizeLecture(raw, fallbackId) {
  if (!raw || typeof raw !== 'object') return null;
  const type = TYPES.has(raw.type) ? raw.type : 'نظري';
  const day = DAYS.includes(raw.day) ? raw.day : DAYS[0];
  let start = isValidTime(raw.start) ? raw.start.trim() : '08:30';
  let end = isValidTime(raw.end) ? raw.end.trim() : '09:30';
  if (timeToMinutes(end) <= timeToMinutes(start)) {
    start = '08:30';
    end = '09:30';
  }
  const numId = Number(raw.id);
  return {
    id: Number.isFinite(numId) && numId > 0 ? Math.floor(numId) : fallbackId,
    day,
    subject: sanitizeText(raw.subject, 120) || 'محاضرة بدون عنوان',
    start,
    end,
    room: sanitizeText(raw.room, 60) || '-',
    prof: sanitizeText(raw.prof, 80) || '-',
    type
  };
}

function normalizeAssignment(raw, fallbackId) {
  if (!raw || typeof raw !== 'object') return null;
  const due = isValidDate(raw.due) ? raw.due.trim() : new Date().toISOString().slice(0, 10);
  const dueTime = isValidTime(raw.dueTime) ? raw.dueTime.trim() : '23:59';
  const numId = Number(raw.id);
  return {
    id: Number.isFinite(numId) && numId > 0 ? Math.floor(numId) : fallbackId,
    title: sanitizeText(raw.title, 140) || 'واجب بدون عنوان',
    subject: sanitizeText(raw.subject, 120) || 'عام',
    due,
    dueTime,
    notes: sanitizeText(raw.notes, 600, true)
  };
}

function bytesToBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (str.length % 4)) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function verifyPasscode(provided, expected) {
  if (typeof provided !== 'string' || typeof expected !== 'string' || !expected.length) {
    return false;
  }
  const encoder = new TextEncoder();
  const [providedHash, expectedHash] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(provided)),
    crypto.subtle.digest('SHA-256', encoder.encode(expected))
  ]);
  return crypto.subtle.timingSafeEqual(providedHash, expectedHash);
}

async function importHmacKey(secret) {
  const encoder = new TextEncoder();
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

async function signSessionToken(secret) {
  const payload = {
    role: 'admin',
    exp: Date.now() + SESSION_TTL_SECONDS * 1000,
    nonce: crypto.randomUUID()
  };
  const payloadBytes = new TextEncoder().encode(JSON.stringify(payload));
  const payloadB64 = bytesToBase64Url(payloadBytes);
  const key = await importHmacKey(secret);
  const sigBuffer = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payloadB64));
  const sigB64 = bytesToBase64Url(new Uint8Array(sigBuffer));
  return `${payloadB64}.${sigB64}`;
}

async function verifySessionToken(token, secret) {
  if (!token || typeof token !== 'string' || typeof secret !== 'string' || !secret.length) {
    return false;
  }
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return false;

  try {
    const key = await importHmacKey(secret);
    const sigBytes = base64UrlToBytes(sigB64);
    const valid = await crypto.subtle.verify(
      'HMAC',
      key,
      sigBytes,
      new TextEncoder().encode(payloadB64)
    );
    if (!valid) return false;

    const payloadJson = new TextDecoder().decode(base64UrlToBytes(payloadB64));
    const payload = JSON.parse(payloadJson);
    return Boolean(
      payload &&
      payload.role === 'admin' &&
      typeof payload.exp === 'number' &&
      payload.exp > Date.now()
    );
  } catch {
    return false;
  }
}

function extractBearerToken(request) {
  const auth = request.headers.get('Authorization') || '';
  if (!auth.startsWith('Bearer ')) return '';
  return auth.slice(7).trim();
}

async function readBoundedJson(request) {
  const contentLengthHeader = request.headers.get('Content-Length');
  if (contentLengthHeader) {
    const declared = Number(contentLengthHeader);
    if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
      return { error: 'Payload too large', status: 413 };
    }
  }
  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) {
    return { error: 'Payload too large', status: 413 };
  }
  try {
    return { data: JSON.parse(raw) };
  } catch {
    return { error: 'Invalid JSON', status: 400 };
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method.toUpperCase();

    if (method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: buildCorsHeaders(request) });
    }

    try {
      if (path === '/api/health' && method === 'GET') {
        return jsonResponse(request, { ok: true, service: 'ghaith-kassar-api' });
      }

      if (path === '/api/state' && method === 'GET') {
        const stored = await env.PORTAL_KV.get(KV_KEY);
        if (!stored) {
          return jsonResponse(request, {
            version: 1,
            updatedAt: new Date().toISOString(),
            lectures: [],
            assignments: []
          });
        }
        return new Response(stored, {
          status: 200,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
            ...buildCorsHeaders(request)
          }
        });
      }

      if (path === '/api/admin/login' && method === 'POST') {
        const parsed = await readBoundedJson(request);
        if (parsed.error) {
          return jsonResponse(request, { ok: false, error: parsed.error }, parsed.status);
        }
        const passcode = sanitizeText(parsed.data?.passcode || '', 64);
        const ok = await verifyPasscode(passcode, env.ADMIN_PASSCODE);
        if (!ok) {
          return jsonResponse(request, { ok: false, error: 'Invalid passcode' }, 401);
        }
        const token = await signSessionToken(env.SESSION_SECRET);
        return jsonResponse(request, {
          ok: true,
          token,
          expiresIn: SESSION_TTL_SECONDS
        });
      }

      if (path === '/api/admin/verify' && method === 'GET') {
        const token = extractBearerToken(request);
        const valid = await verifySessionToken(token, env.SESSION_SECRET);
        if (!valid) {
          return jsonResponse(request, { ok: false, error: 'Unauthorized' }, 401);
        }
        return jsonResponse(request, { ok: true });
      }

      if (path === '/api/state' && method === 'PUT') {
        const token = extractBearerToken(request);
        const valid = await verifySessionToken(token, env.SESSION_SECRET);
        if (!valid) {
          return jsonResponse(request, { ok: false, error: 'Unauthorized' }, 401);
        }

        const parsed = await readBoundedJson(request);
        if (parsed.error) {
          return jsonResponse(request, { ok: false, error: parsed.error }, parsed.status);
        }

        const body = parsed.data;
        if (!body || typeof body !== 'object' || !Array.isArray(body.lectures) || !Array.isArray(body.assignments)) {
          return jsonResponse(request, { ok: false, error: 'Expected lectures and assignments arrays' }, 400);
        }

        const lectures = body.lectures
          .slice(0, MAX_LECTURES)
          .map((item, idx) => normalizeLecture(item, idx + 1))
          .filter(Boolean);

        const assignments = body.assignments
          .slice(0, MAX_ASSIGNMENTS)
          .map((item, idx) => normalizeAssignment(item, 101 + idx))
          .filter(Boolean);

        const nextState = {
          version: 1,
          updatedAt: new Date().toISOString(),
          lectures,
          assignments
        };
        const serialized = JSON.stringify(nextState);
        if (serialized.length > MAX_BODY_BYTES) {
          return jsonResponse(request, { ok: false, error: 'State size limit exceeded' }, 413);
        }

        await env.PORTAL_KV.put(KV_KEY, serialized);
        return jsonResponse(request, {
          ok: true,
          updatedAt: nextState.updatedAt,
          state: nextState
        });
      }

      return jsonResponse(request, { ok: false, error: 'Not found' }, 404);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      console.error(JSON.stringify({ message: 'worker_unhandled_error', path, method, error: msg }));
      return jsonResponse(request, { ok: false, error: 'Internal server error' }, 500);
    }
  }
};
