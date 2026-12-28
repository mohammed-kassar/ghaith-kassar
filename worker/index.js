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
const SESSION_TTL_SECONDS = 12 * 3600;
const BAGHDAD_OFFSET_MS = 3 * 3600 * 1000;

const ALLOWED_ORIGINS = new Set([
  'https://mohammed-kassar.github.io',
  'http://127.0.0.1:4173',
  'http://localhost:4173'
]);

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
  const padded = String(str).replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (String(str).length % 4)) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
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
  if (!token || typeof token !== 'string' || typeof secret !== 'string' || !secret.length) {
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
      payload.role === 'admin' &&
      typeof payload.exp === 'number' &&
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

async function sendOneWebPush(env, subscription, payloadObj) {
  const [body, authHeader] = await Promise.all([
    encryptWebPushPayload(subscription, payloadObj),
    createVapidAuthHeader(
      subscription.endpoint,
      env.VAPID_PUBLIC_KEY,
      env.VAPID_PRIVATE_JWK,
      env.VAPID_SUBJECT
    )
  ]);

  const res = await fetch(subscription.endpoint, {
    method: 'POST',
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
}

function normalizeSubscription(rawSub, rawPrefs) {
  if (!rawSub || typeof rawSub !== 'object') return null;
  const endpoint = String(rawSub.endpoint || '').trim();
  const p256dh = String(rawSub.keys?.p256dh || '').trim();
  const auth = String(rawSub.keys?.auth || '').trim();
  if (!endpoint.startsWith('https://') || endpoint.length > 1024 || !p256dh || !auth) {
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
    preLecture5m: rawPrefs?.preLecture5m !== false,
    lectureStart: rawPrefs?.lectureStart !== false,
    newAssignment: rawPrefs?.newAssignment !== false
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
    return Array.isArray(list) ? list : [];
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
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method.toUpperCase();

    if (method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: buildCorsHeaders(request) });
    }

    try {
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

        const parsed = await readBoundedJson(request);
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
            if (Array.isArray(prev.assignments)) {
              prevAssignIds = new Set(prev.assignments.map((a) => Number(a.id)));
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
        const parsed = await readBoundedJson(request);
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
        const parsed = await readBoundedJson(request);
        if (parsed.error) {
          return jsonResponse(request, { ok: false, error: parsed.error }, parsed.status);
        }
        const endpoint = String(parsed.data?.endpoint || '').trim();
        if (!endpoint) {
          return jsonResponse(request, { ok: false, error: 'Missing endpoint' }, 400);
        }
        const subs = await loadPushSubscriptions(env);
        const kept = subs.filter((s) => s.endpoint !== endpoint);
        await savePushSubscriptions(env, kept);
        return jsonResponse(request, { ok: true, count: kept.length });
      }

      if (path === '/api/push/test' && method === 'POST') {
        const parsed = await readBoundedJson(request);
        if (parsed.error) {
          return jsonResponse(request, { ok: false, error: parsed.error }, parsed.status);
        }
        let targetSub = normalizeSubscription(parsed.data?.subscription, null);
        if (!targetSub && parsed.data?.endpoint) {
          const subs = await loadPushSubscriptions(env);
          targetSub = subs.find((s) => s.endpoint === String(parsed.data.endpoint).trim()) || null;
        }
        if (!targetSub) {
          return jsonResponse(request, { ok: false, error: 'Subscription not found' }, 404);
        }
        const pushStatus = await sendOneWebPush(env, targetSub, {
          title: 'إشعار تجريبي بالخلفية',
          body: 'إشعارات منصة طلبة هندسة الذكاء الاصطناعي تعمل حتى عند إغلاق التطبيق!',
          tab: 'dashboard',
          tag: `test-${Date.now()}`
        });
        return jsonResponse(request, { ok: pushStatus >= 200 && pushStatus < 300, pushStatus });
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
      const lectures = Array.isArray(portalState.lectures) ? portalState.lectures : [];
      const todayLecs = lectures.filter((l) => l.day === todayName && l.type !== 'استراحة');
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
        } else if (nowMin === startMin) {
          alertsToFire.push({
            key: `start:${lec.id}:${lec.start}`,
            prefKey: 'lectureStart',
            payload: {
              title: 'بدأت المحاضرة الآن',
              body: `${lec.subject}${lec.room && lec.room !== '-' ? ` — ${lec.room}` : ''} (${lec.start} - ${lec.end})`,
              tab: 'schedule',
              tag: `start-${dateKey}-${lec.id}`
            }
          });
        }
      }

      if (!alertsToFire.length) return;

      let fired = {};
      try {
        const rawFired = await env.PORTAL_KV.get(firedKvKey);
        if (rawFired) fired = JSON.parse(rawFired) || {};
      } catch {
        fired = {};
      }

      const fresh = alertsToFire.filter((a) => !fired[a.key]);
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
