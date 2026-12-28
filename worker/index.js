/**
 * Islamic University — Dept. of AI Engineering Technologies Student Portal API
 * Cloudflare Workers + KV + Web Push (RFC 8291 aes128gcm + RFC 8292 VAPID ES256) + Cron Trigger
 *
 * Required bindings:
 *   - PORTAL_KV (KV Namespace)
 *   - ADMIN_PASSCODE (Secret Text)
 *   - SESSION_SECRET (Secret Text)
 *   - VAPID_PUBLIC_KEY (Plain Text — 65-byte raw P-256 public key base64url)
 *   - VAPID_PRIVATE_JWK (Secret Text — ECDSA P-256 private key JWK JSON)
 *   - VAPID_SUBJECT (Plain Text — mailto:...)
 */

const KV_KEY = 'portal_state';
const PUSH_SUBS_KEY = 'push_subscriptions';
const MAX_BODY_BYTES = 200000;
const MAX_LECTURES = 100;
const MAX_ASSIGNMENTS = 100;
const MAX_PUSH_SUBS = 45;
const LOGIN_BODY_MAX_BYTES = 4096;
const PUSH_BODY_MAX_BYTES = 8192;
const LOGIN_RL_MAX_ATTEMPTS = 5;
const LOGIN_RL_TTL_SECONDS = 900;
const PUSH_RL_MAX_REQUESTS = 15;
const PUSH_RL_TTL_SECONDS = 600;
const PUSH_FETCH_TIMEOUT_MS = 10000;
const SESSION_TTL_SECONDS = 12 * 3600;
const BAGHDAD_OFFSET_MS = 3 * 3600 * 1000;

const ALLOWED_ORIGINS = new Set([
  'https://mohammed-kassar.github.io',
  'http://127.0.0.1:4173',
  'http://localhost:4173'
]);

const ALLOWED_PUSH_EXACT_HOSTS = new Set([
  'fcm.googleapis.com',
  'updates.push.services.mozilla.com',
  'push.services.mozilla.com'
]);

const ALLOWED_PUSH_HOST_SUFFIXES = [
  '.push.services.mozilla.com',
  '.mozaws.net',
  '.notify.windows.com',
  '.push.apple.com',
  '.googleapis.com'
];

const IPV4_LITERAL_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/;
const VALID_DNS_HOST_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

const SECURITY_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'geolocation=(), microphone=(), camera=()'
};

const DAYS = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء'];
const DAY_INDEX_TO_AR = {
  0: 'الأحد',
  1: 'الاثنين',
  2: 'الثلاثاء',
  3: 'الأربعاء',
  4: 'الخميس',
  5: 'الجمعة',
  6: 'السبت'
};
const TYPES = new Set(['نظري', 'عملي', 'استراحة']);
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

function isAllowedOrigin(request) {
  const origin = request.headers.get('Origin') || '';
  return Boolean(origin) && ALLOWED_ORIGINS.has(origin);
}

function buildCorsHeaders(request) {
  const origin = request.headers.get('Origin') || '';
  const headers = {
    'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin'
  };
  if (ALLOWED_ORIGINS.has(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}

function jsonResponse(request, data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...SECURITY_HEADERS,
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
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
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
    id: Number.isFinite(numId) && numId > 0 && numId <= Number.MAX_SAFE_INTEGER ? Math.floor(numId) : fallbackId,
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
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const due = isValidDate(raw.due) ? raw.due.trim() : new Date().toISOString().slice(0, 10);
  const dueTime = isValidTime(raw.dueTime) ? raw.dueTime.trim() : '23:59';
  const numId = Number(raw.id);
  return {
    id: Number.isFinite(numId) && numId > 0 && numId <= Number.MAX_SAFE_INTEGER ? Math.floor(numId) : fallbackId,
    title: sanitizeText(raw.title, 140) || 'واجب بدون عنوان',
    subject: sanitizeText(raw.subject, 120) || 'عام',
    due,
    dueTime,
    notes: sanitizeText(raw.notes, 600, true)
  };
}

function concatBytes(...arrays) {
  const total = arrays.reduce((sum, arr) => sum + arr.byteLength, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const arr of arrays) {
    out.set(arr, offset);
    offset += arr.byteLength;
  }
  return out;
}

function bytesToBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(str) {
  const clean = String(str).trim().replace(/=+$/g, '');
  const padded = clean.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (clean.length % 4)) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function getClientIpHashPrefix(request) {
  const rawIp = (request.headers.get('CF-Connecting-IP') || 'unknown').trim() || 'unknown';
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(rawIp));
  const bytes = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < 16; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

async function readRateLimitCount(env, kvKey) {
  try {
    const raw = await env.PORTAL_KV.get(kvKey);
    if (!raw) return 0;
    const count = Number.parseInt(raw, 10);
    return Number.isFinite(count) && count > 0 ? count : 0;
  } catch {
    return 0;
  }
}

async function checkAndIncrementPushRateLimit(request, env) {
  const ipHash = await getClientIpHashPrefix(request);
  const rlKey = `rl_push_${ipHash}`;
  const count = await readRateLimitCount(env, rlKey);
  if (count >= PUSH_RL_MAX_REQUESTS) {
    return false;
  }
  await env.PORTAL_KV.put(rlKey, String(count + 1), { expirationTtl: PUSH_RL_TTL_SECONDS });
  return true;
}

async function hmacSha256(keyBytes, dataBytes) {
  const key = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, dataBytes);
  return new Uint8Array(sig);
}

/* ==========================================================================
   Admin Auth (Constant-Time Passcode Check + HMAC-SHA256 Session JWT)
   ========================================================================== */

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
  return crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

async function signSessionToken(secret) {
  if (typeof secret !== 'string' || !secret.length) {
    throw new Error('Missing SESSION_SECRET');
  }
  const payload = {
    role: 'admin',
    exp: Date.now() + SESSION_TTL_SECONDS * 1000,
    nonce: crypto.randomUUID()
  };
  const payloadB64 = bytesToBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const key = await importHmacKey(secret);
  const sigBuffer = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payloadB64));
  return `${payloadB64}.${bytesToBase64Url(new Uint8Array(sigBuffer))}`;
}

async function verifySessionToken(token, secret) {
  if (!token || typeof token !== 'string' || token.length > 512 || typeof secret !== 'string' || !secret.length) {
    return false;
  }
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return false;

  try {
    const key = await importHmacKey(secret);
    const valid = await crypto.subtle.verify(
      'HMAC',
      key,
      base64UrlToBytes(sigB64),
      new TextEncoder().encode(payloadB64)
    );
    if (!valid) return false;
    const payload = JSON.parse(new TextDecoder().decode(base64UrlToBytes(payloadB64)));
    return Boolean(
      payload &&
      typeof payload === 'object' &&
      payload.role === 'admin' &&
      typeof payload.exp === 'number' &&
      Number.isFinite(payload.exp) &&
      payload.exp > Date.now()
    );
  } catch {
    return false;
  }
}

/* ==========================================================================
   Web Push Encryption (RFC 8291 aes128gcm) & VAPID ES256 (RFC 8292)
   ========================================================================== */

export async function createVapidAuthHeader(endpoint, publicKeyB64Url, privateJwkJson, subject) {
  const aud = new URL(endpoint).origin;
  const exp = Math.floor(Date.now() / 1000) + 12 * 3600;
  const headerB64 = bytesToBase64Url(new TextEncoder().encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claimsB64 = bytesToBase64Url(new TextEncoder().encode(JSON.stringify({ aud, exp, sub: subject })));
  const unsigned = `${headerB64}.${claimsB64}`;

  const jwk = typeof privateJwkJson === 'string' ? JSON.parse(privateJwkJson) : privateJwkJson;
  const privKey = await crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign']
  );

  const signature = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    privKey,
    new TextEncoder().encode(unsigned)
  );
  const jwt = `${unsigned}.${bytesToBase64Url(new Uint8Array(signature))}`;
  return `vapid t=${jwt}, k=${publicKeyB64Url}`;
}

export async function encryptWebPushPayload(subscription, payloadObj) {
  const uaPub = base64UrlToBytes(subscription.keys.p256dh);
  const authSecret = base64UrlToBytes(subscription.keys.auth);
  if (uaPub.byteLength !== 65 || authSecret.byteLength !== 16) {
    throw new Error('Invalid push subscription key lengths');
  }

  const uaKey = await crypto.subtle.importKey(
    'raw',
    uaPub,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );

  const asKeyPair = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits']
  );

  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', asKeyPair.publicKey));
  const ecdhSecret = new Uint8Array(
    await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, asKeyPair.privateKey, 256)
  );

  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);

  const encoder = new TextEncoder();
  const prkKey = await hmacSha256(authSecret, ecdhSecret);
  const keyInfo = concatBytes(encoder.encode('WebPush: info\0'), uaPub, asPub);
  const ikm = await hmacSha256(prkKey, concatBytes(keyInfo, new Uint8Array([1])));

  const prk = await hmacSha256(salt, ikm);
  const cekInfo = concatBytes(encoder.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([1]));
  const cek = (await hmacSha256(prk, cekInfo)).slice(0, 16);

  const nonceInfo = concatBytes(encoder.encode('Content-Encoding: nonce\0'), new Uint8Array([1]));
  const nonce = (await hmacSha256(prk, nonceInfo)).slice(0, 12);

  const aesKey = await crypto.subtle.importKey('raw', cek, { name: 'AES-GCM' }, false, ['encrypt']);
  const plaintext = encoder.encode(JSON.stringify(payloadObj));
  const padded = concatBytes(plaintext, new Uint8Array([0x02]));
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aesKey, padded)
  );

  const rsBytes = new Uint8Array(4);
  new DataView(rsBytes.buffer).setUint32(0, 4096, false);
  const idlen = new Uint8Array([asPub.byteLength]);

  return concatBytes(salt, rsBytes, idlen, asPub, ciphertext);
}

function isAllowedPushEndpoint(rawEndpoint) {
  if (typeof rawEndpoint !== 'string') return false;
  const endpoint = rawEndpoint.trim();
  if (!endpoint || endpoint.length > 1024 || /\s/.test(endpoint)) return false;

  let url;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }

  if (url.protocol !== 'https:') return false;
  if (url.username || url.password) return false;
  if (url.port !== '' && url.port !== '443') return false;
  if (!url.pathname || url.pathname === '/') return false;

  const host = url.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.includes(':') ||
    host.startsWith('[') ||
    IPV4_LITERAL_RE.test(host) ||
    !VALID_DNS_HOST_RE.test(host)
  ) {
    return false;
  }

  if (ALLOWED_PUSH_EXACT_HOSTS.has(host)) return true;
  return ALLOWED_PUSH_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix));
}

async function sendOneWebPush(env, subscription, payloadObj) {
  if (!isAllowedPushEndpoint(subscription?.endpoint)) {
    return 410;
  }

  const [body, authHeader] = await Promise.all([
    encryptWebPushPayload(subscription, payloadObj),
    createVapidAuthHeader(
      subscription.endpoint,
      env.VAPID_PUBLIC_KEY,
      env.VAPID_PRIVATE_JWK,
      env.VAPID_SUBJECT
    )
  ]);

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), PUSH_FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(subscription.endpoint, {
      method: 'POST',
      redirect: 'manual',
      signal: controller.signal,
      headers: {
        Authorization: authHeader,
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: '3600',
        Urgency: 'high'
      },
      body
    });
    return res.status;
  } finally {
    clearTimeout(timeoutId);
  }
}

function normalizeSubscription(rawSub, _rawPrefs) {
  if (!rawSub || typeof rawSub !== 'object' || Array.isArray(rawSub)) return null;
  const endpoint = typeof rawSub.endpoint === 'string' ? rawSub.endpoint.trim() : '';
  if (!isAllowedPushEndpoint(endpoint)) {
    return null;
  }
  if (!rawSub.keys || typeof rawSub.keys !== 'object' || Array.isArray(rawSub.keys)) {
    return null;
  }
  const p256dh = typeof rawSub.keys.p256dh === 'string' ? rawSub.keys.p256dh.trim() : '';
  const auth = typeof rawSub.keys.auth === 'string' ? rawSub.keys.auth.trim() : '';
  if (!p256dh || !auth || p256dh.length > 256 || auth.length > 128) {
    return null;
  }
  try {
    const pubLen = base64UrlToBytes(p256dh).byteLength;
    const authLen = base64UrlToBytes(auth).byteLength;
    if (pubLen !== 65 || authLen !== 16) return null;
  } catch {
    return null;
  }
  const prefs = {
    preLecture5m: true,
    newAssignment: true
  };
  return {
    endpoint,
    keys: { p256dh, auth },
    prefs,
    updatedAt: new Date().toISOString()
  };
}

async function loadPushSubscriptions(env) {
  const raw = await env.PORTAL_KV.get(PUSH_SUBS_KEY);
  if (!raw) return [];
  try {
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    return list.filter(
      (s) =>
        s &&
        typeof s === 'object' &&
        !Array.isArray(s) &&
        isAllowedPushEndpoint(s.endpoint) &&
        s.keys &&
        typeof s.keys.p256dh === 'string' &&
        typeof s.keys.auth === 'string'
    );
  } catch {
    return [];
  }
}

async function savePushSubscriptions(env, list) {
  await env.PORTAL_KV.put(PUSH_SUBS_KEY, JSON.stringify(list.slice(-MAX_PUSH_SUBS)));
}

async function broadcastWebPush(env, payloadObj, prefKey) {
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_JWK || !env.VAPID_SUBJECT) {
    return { sent: 0, removed: 0 };
  }
  const subs = await loadPushSubscriptions(env);
  if (!subs.length) return { sent: 0, removed: 0 };

  const targets = subs.filter((s) => !prefKey || s.prefs?.[prefKey] !== false).slice(0, MAX_PUSH_SUBS);
  if (!targets.length) return { sent: 0, removed: 0 };

  const deadEndpoints = new Set();
  let sent = 0;

  const results = await Promise.allSettled(
    targets.map(async (sub) => {
      const status = await sendOneWebPush(env, sub, payloadObj);
      return { endpoint: sub.endpoint, status };
    })
  );

  for (const r of results) {
    if (r.status === 'fulfilled') {
      if (r.value.status >= 200 && r.value.status < 300) {
        sent += 1;
      } else if (r.value.status === 404 || r.value.status === 410) {
        deadEndpoints.add(r.value.endpoint);
      } else {
        console.error(JSON.stringify({ message: 'push_send_non_2xx', status: r.value.status }));
      }
    } else {
      console.error(JSON.stringify({ message: 'push_send_error', error: String(r.reason) }));
    }
  }

  if (deadEndpoints.size > 0) {
    const kept = subs.filter((s) => !deadEndpoints.has(s.endpoint));
    await savePushSubscriptions(env, kept);
  }
  return { sent, removed: deadEndpoints.size };
}

function getAssignmentDeadlineUtcMs(item) {
  const [y, m, d] = String(item.due || '').split('-').map(Number);
  const [hh, mm] = String(item.dueTime || '23:59').split(':').map(Number);
  const sec = item.dueTime === '23:59' ? 59 : 0;
  // Interpret deadline in Baghdad time (UTC+3)
  return Date.UTC(y, m - 1, d, hh, mm, sec, 0) - BAGHDAD_OFFSET_MS;
}

function extractBearerToken(request) {
  const auth = request.headers.get('Authorization') || '';
  if (!auth.startsWith('Bearer ')) return '';
  return auth.slice(7).trim();
}

async function readBoundedJson(request, maxBytes = MAX_BODY_BYTES) {
  const contentLengthHeader = request.headers.get('Content-Length');
  if (contentLengthHeader !== null) {
    const declared = Number(contentLengthHeader);
    if (!Number.isFinite(declared) || declared < 0) {
      return { error: 'Invalid Content-Length', status: 400 };
    }
    if (declared > maxBytes) {
      return { error: 'Payload too large', status: 413 };
    }
  }
  if (!request.body) {
    return { error: 'Invalid JSON', status: 400 };
  }

  const reader = request.body.getReader();
  const chunks = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        try {
          await reader.cancel();
        } catch {
          // Ignore stream cancel errors
        }
        return { error: 'Payload too large', status: 413 };
      }
      chunks.push(value);
    }
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // Ignore lock release errors
    }
  }

  const raw = new TextDecoder().decode(concatBytes(...chunks));
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { error: 'Invalid JSON', status: 400 };
    }
    return { data: parsed };
  } catch {
    return { error: 'Invalid JSON', status: 400 };
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method.toUpperCase();

    if (method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          'X-Content-Type-Options': 'nosniff',
          'Referrer-Policy': 'no-referrer',
          'X-Frame-Options': 'DENY',
          'Permissions-Policy': 'geolocation=(), microphone=(), camera=()',
          ...buildCorsHeaders(request)
        }
      });
    }

    try {
      if ((method === 'POST' || method === 'PUT') && !isAllowedOrigin(request)) {
        return jsonResponse(request, { ok: false, error: 'Forbidden origin' }, 403);
      }

      if (path === '/api/health' && method === 'GET') {
        const subs = await loadPushSubscriptions(env);
        return jsonResponse(request, {
          ok: true,
          service: 'ghaith-kassar-api',
          pushEnabled: Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_JWK),
          subscribersCount: subs.length
        });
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
            ...SECURITY_HEADERS,
            ...buildCorsHeaders(request)
          }
        });
      }

      if (path === '/api/admin/login' && method === 'POST') {
        const ipHash = await getClientIpHashPrefix(request);
        const rlKey = `rl_login_${ipHash}`;
        const attempts = await readRateLimitCount(env, rlKey);
        if (attempts >= LOGIN_RL_MAX_ATTEMPTS) {
          return jsonResponse(
            request,
            { ok: false, error: 'Too many login attempts. Please try again later.' },
            429,
            { 'Retry-After': String(LOGIN_RL_TTL_SECONDS) }
          );
        }

        const parsed = await readBoundedJson(request, LOGIN_BODY_MAX_BYTES);
        if (parsed.error) {
          return jsonResponse(request, { ok: false, error: parsed.error }, parsed.status);
        }

        if (
          typeof env.ADMIN_PASSCODE !== 'string' ||
          !env.ADMIN_PASSCODE.length ||
          typeof env.SESSION_SECRET !== 'string' ||
          !env.SESSION_SECRET.length
        ) {
          return jsonResponse(request, { ok: false, error: 'Admin authentication unavailable' }, 503);
        }

        const rawPasscode = typeof parsed.data?.passcode === 'string' ? parsed.data.passcode : '';
        const passcode = sanitizeText(rawPasscode, 64);
        const validPasscode = await verifyPasscode(passcode, env.ADMIN_PASSCODE);
        const ok = passcode.length > 0 && validPasscode;
        if (!ok) {
          await env.PORTAL_KV.put(rlKey, String(attempts + 1), { expirationTtl: LOGIN_RL_TTL_SECONDS });
          return jsonResponse(request, { ok: false, error: 'Invalid passcode' }, 401);
        }

        await env.PORTAL_KV.delete(rlKey);
        const token = await signSessionToken(env.SESSION_SECRET);
        return jsonResponse(request, { ok: true, token, expiresIn: SESSION_TTL_SECONDS });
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

        const parsed = await readBoundedJson(request, MAX_BODY_BYTES);
        if (parsed.error) {
          return jsonResponse(request, { ok: false, error: parsed.error }, parsed.status);
        }

        const body = parsed.data;
        if (!body || typeof body !== 'object' || !Array.isArray(body.lectures) || !Array.isArray(body.assignments)) {
          return jsonResponse(request, { ok: false, error: 'Expected lectures and assignments arrays' }, 400);
        }

        let prevAssignIds = new Set();
        try {
          const prevRaw = await env.PORTAL_KV.get(KV_KEY);
          if (prevRaw) {
            const prev = JSON.parse(prevRaw);
            if (prev && typeof prev === 'object' && Array.isArray(prev.assignments)) {
              prevAssignIds = new Set(prev.assignments.map((a) => Number(a?.id)));
            }
          }
        } catch {
          // Proceed even if prior read fails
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

        // Broadcast background Web Push notifications for newly added active assignments
        const nowMs = Date.now();
        const newlyAdded = assignments
          .filter((item) => !prevAssignIds.has(Number(item.id)) && getAssignmentDeadlineUtcMs(item) > nowMs)
          .slice(0, 3);

        for (const item of newlyAdded) {
          ctx.waitUntil(
            broadcastWebPush(
              env,
              {
                title: 'تمت إضافة واجب جديد',
                body: `${item.title} — ${item.subject} (آخر موعد: ${item.due} ${item.dueTime})`,
                tab: 'assignments',
                tag: `assign-${item.id}`
              },
              'newAssignment'
            )
          );
        }

        return jsonResponse(request, {
          ok: true,
          updatedAt: nextState.updatedAt,
          state: nextState,
          pushedAssignments: newlyAdded.length
        });
      }

      if (path === '/api/push/subscribe' && method === 'POST') {
        const withinLimit = await checkAndIncrementPushRateLimit(request, env);
        if (!withinLimit) {
          return jsonResponse(
            request,
            { ok: false, error: 'Too many push subscription requests. Please try again later.' },
            429,
            { 'Retry-After': String(PUSH_RL_TTL_SECONDS) }
          );
        }

        const parsed = await readBoundedJson(request, PUSH_BODY_MAX_BYTES);
        if (parsed.error) {
          return jsonResponse(request, { ok: false, error: parsed.error }, parsed.status);
        }
        const normalized = normalizeSubscription(parsed.data?.subscription, parsed.data?.prefs);
        if (!normalized) {
          return jsonResponse(request, { ok: false, error: 'Invalid push subscription' }, 400);
        }
        const subs = await loadPushSubscriptions(env);
        const existingIdx = subs.findIndex((s) => s.endpoint === normalized.endpoint);
        if (existingIdx !== -1) {
          subs[existingIdx] = normalized;
        } else {
          subs.push(normalized);
        }
        await savePushSubscriptions(env, subs);
        return jsonResponse(request, { ok: true, count: Math.min(subs.length, MAX_PUSH_SUBS) });
      }

      if (path === '/api/push/unsubscribe' && method === 'POST') {
        const withinLimit = await checkAndIncrementPushRateLimit(request, env);
        if (!withinLimit) {
          return jsonResponse(
            request,
            { ok: false, error: 'Too many push subscription requests. Please try again later.' },
            429,
            { 'Retry-After': String(PUSH_RL_TTL_SECONDS) }
          );
        }

        const parsed = await readBoundedJson(request, PUSH_BODY_MAX_BYTES);
        if (parsed.error) {
          return jsonResponse(request, { ok: false, error: parsed.error }, parsed.status);
        }
        const endpoint = typeof parsed.data?.endpoint === 'string' ? parsed.data.endpoint.trim() : '';
        if (!endpoint || endpoint.length > 1024) {
          return jsonResponse(request, { ok: false, error: 'Missing or invalid endpoint' }, 400);
        }
        const subs = await loadPushSubscriptions(env);
        const kept = subs.filter((s) => s.endpoint !== endpoint);
        if (kept.length !== subs.length) {
          await savePushSubscriptions(env, kept);
        }
        return jsonResponse(request, { ok: true, count: kept.length });
      }

      return jsonResponse(request, { ok: false, error: 'Not found' }, 404);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      console.error(JSON.stringify({ message: 'worker_unhandled_error', path, method, error: msg }));
      return jsonResponse(request, { ok: false, error: 'Internal server error' }, 500);
    }
  },

  async scheduled(_controller, env, ctx) {
    try {
      // Baghdad / Iraq time is permanently UTC+3 (no DST)
      const baghdad = new Date(Date.now() + BAGHDAD_OFFSET_MS);
      const todayName = DAY_INDEX_TO_AR[baghdad.getUTCDay()];
      if (!DAYS.includes(todayName)) {
        return;
      }

      const rawState = await env.PORTAL_KV.get(KV_KEY);
      if (!rawState) return;
      const portalState = JSON.parse(rawState);
      const lectures = Array.isArray(portalState?.lectures) ? portalState.lectures : [];
      const todayLecs = lectures.filter(
        (l) => l && typeof l === 'object' && l.day === todayName && l.type !== 'استراحة'
      );
      if (!todayLecs.length) return;

      const nowMin = baghdad.getUTCHours() * 60 + baghdad.getUTCMinutes();
      const dateKey = baghdad.toISOString().slice(0, 10);
      const firedKvKey = `push_fired_${dateKey}`;

      const alertsToFire = [];
      for (const lec of todayLecs) {
        if (!isValidTime(lec.start)) continue;
        const startMin = timeToMinutes(lec.start);
        if (startMin - nowMin === 5) {
          alertsToFire.push({
            key: `pre5:${lec.id}:${lec.start}`,
            prefKey: 'preLecture5m',
            payload: {
              title: 'تذكير: محاضرة بعد 5 دقائق',
              body: `${lec.subject}${lec.room && lec.room !== '-' ? ` — ${lec.room}` : ''} (${lec.start})`,
              tab: 'schedule',
              tag: `pre5-${dateKey}-${lec.id}`
            }
          });
        }
      }

      if (!alertsToFire.length) return;

      const fired = Object.create(null);
      try {
        const rawFired = await env.PORTAL_KV.get(firedKvKey);
        if (rawFired) {
          const parsedFired = JSON.parse(rawFired);
          if (parsedFired && typeof parsedFired === 'object' && !Array.isArray(parsedFired)) {
            for (const [k, v] of Object.entries(parsedFired)) {
              if (k !== '__proto__' && k !== 'constructor' && k !== 'prototype' && typeof v === 'number') {
                fired[k] = v;
              }
            }
          }
        }
      } catch {
        // Ignore malformed KV entry and start with empty null-prototype map
      }

      const fresh = alertsToFire.filter((a) => !Object.hasOwn(fired, a.key));
      if (!fresh.length) return;

      for (const alert of fresh) {
        fired[alert.key] = Date.now();
        ctx.waitUntil(broadcastWebPush(env, alert.payload, alert.prefKey));
      }

      await env.PORTAL_KV.put(firedKvKey, JSON.stringify(fired), { expirationTtl: 172800 });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      console.error(JSON.stringify({ message: 'worker_cron_error', error: msg }));
    }
  }
};
