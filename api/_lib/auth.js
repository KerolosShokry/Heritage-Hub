/* Server-side auth utilities: scrypt password check, HMAC-SHA256 HttpOnly cookie, CSRF & rate limiting */
const crypto = require('crypto');

const COOKIE_NAME = 'hh_admin_session';
const SESSION_TTL_SEC = 60 * 60 * 24; // 24 hours
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX_ATTEMPTS = 5;

const loginAttempts = new Map();

function getRequiredEnv(name) {
    const val = process.env[name];
    return typeof val === 'string' && val.trim().length > 0 ? val.trim() : null;
}

function getAuthConfig() {
    const username = getRequiredEnv('ADMIN_USERNAME');
    const passwordHash = getRequiredEnv('ADMIN_PASSWORD_HASH');
    const sessionSecret = getRequiredEnv('SESSION_SECRET');
    if (!username || !passwordHash || !sessionSecret) {
        return null;
    }
    return { username, passwordHash, sessionSecret };
}

function safeEqualString(a, b) {
    const ha = crypto.createHash('sha256').update(String(a)).digest();
    const hb = crypto.createHash('sha256').update(String(b)).digest();
    return crypto.timingSafeEqual(ha, hb);
}

function verifyPassword(password, storedHash) {
    if (typeof password !== 'string' || typeof storedHash !== 'string') return false;
    const parts = storedHash.split(':');
    if (parts.length !== 2) return false;
    const [salt, expectedHex] = parts;
    if (!salt || !expectedHex || !/^[0-9a-f]+$/i.test(expectedHex)) return false;
    try {
        const expectedBuf = Buffer.from(expectedHex, 'hex');
        const derived = crypto.scryptSync(password, salt, expectedBuf.length);
        return crypto.timingSafeEqual(derived, expectedBuf);
    } catch (_err) {
        return false;
    }
}

function signPayload(payloadB64, secret) {
    return crypto.createHmac('sha256', secret).update(payloadB64).digest('base64url');
}

function createSessionToken(username, secret) {
    const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SEC;
    const payloadB64 = Buffer.from(JSON.stringify({ u: username, exp })).toString('base64url');
    const sig = signPayload(payloadB64, secret);
    return `${payloadB64}.${sig}`;
}

function parseCookies(cookieHeader) {
    const out = {};
    if (!cookieHeader || typeof cookieHeader !== 'string') return out;
    cookieHeader.split(';').forEach((part) => {
        const idx = part.indexOf('=');
        if (idx === -1) return;
        const k = part.slice(0, idx).trim();
        const v = part.slice(idx + 1).trim();
        if (k) out[k] = decodeURIComponent(v);
    });
    return out;
}

function isProductionRequest(req) {
    const proto = req.headers['x-forwarded-proto'];
    if (proto) return proto.split(',')[0].trim() === 'https';
    return process.env.NODE_ENV === 'production';
}

function setSessionCookie(res, token, req) {
    const secure = isProductionRequest(req) ? '; Secure' : '';
    res.setHeader(
        'Set-Cookie',
        `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_TTL_SEC}${secure}`
    );
}

function clearSessionCookie(res, req) {
    const secure = isProductionRequest(req) ? '; Secure' : '';
    res.setHeader(
        'Set-Cookie',
        `${COOKIE_NAME}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secure}`
    );
}

function verifySession(req) {
    const cfg = getAuthConfig();
    if (!cfg) return { ok: false, misconfigured: true };
    const cookies = parseCookies(req.headers.cookie);
    const raw = cookies[COOKIE_NAME];
    if (!raw) return { ok: false };
    const dot = raw.indexOf('.');
    if (dot === -1) return { ok: false };
    const payloadB64 = raw.slice(0, dot);
    const sig = raw.slice(dot + 1);
    const expectedSig = signPayload(payloadB64, cfg.sessionSecret);
    if (!safeEqualString(sig, expectedSig)) return { ok: false };
    try {
        const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
        if (!payload || typeof payload.exp !== 'number' || payload.exp < Math.floor(Date.now() / 1000)) {
            return { ok: false };
        }
        if (!safeEqualString(payload.u || '', cfg.username)) return { ok: false };
        return { ok: true, username: cfg.username };
    } catch (_err) {
        return { ok: false };
    }
}

function checkCsrf(req) {
    const origin = req.headers.origin;
    const host = req.headers['x-forwarded-host'] || req.headers.host;
    if (origin && host) {
        try {
            const originHost = new URL(origin).host;
            if (originHost !== host) return false;
        } catch (_err) {
            return false;
        }
    }
    return req.headers['x-requested-with'] === 'HeritageHubAdmin';
}

function getClientIp(req) {
    const fwd = req.headers['x-forwarded-for'];
    if (fwd) return fwd.split(',')[0].trim();
    return req.socket?.remoteAddress || 'unknown';
}

function isRateLimited(ip) {
    const now = Date.now();
    const record = loginAttempts.get(ip);
    if (!record || now > record.resetAt) return false;
    return record.count >= RATE_LIMIT_MAX_ATTEMPTS;
}

function recordFailedAttempt(ip) {
    const now = Date.now();
    const record = loginAttempts.get(ip);
    if (!record || now > record.resetAt) {
        loginAttempts.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    } else {
        record.count += 1;
    }
}

function clearFailedAttempts(ip) {
    loginAttempts.delete(ip);
}

async function readJsonBody(req, maxBytes = 4 * 1024 * 1024) {
    if (req.body && typeof req.body === 'object') return req.body;
    if (typeof req.body === 'string') return JSON.parse(req.body);
    return new Promise((resolve, reject) => {
        const chunks = [];
        let total = 0;
        req.on('data', (chunk) => {
            total += chunk.length;
            if (total > maxBytes) {
                reject(new Error('Payload too large'));
                req.destroy();
                return;
            }
            chunks.push(chunk);
        });
        req.on('end', () => {
            try {
                const raw = Buffer.concat(chunks).toString('utf8');
                resolve(raw ? JSON.parse(raw) : {});
            } catch (err) {
                reject(err);
            }
        });
        req.on('error', reject);
    });
}

function sendJson(res, status, data) {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(data));
}

module.exports = {
    getAuthConfig,
    safeEqualString,
    verifyPassword,
    createSessionToken,
    setSessionCookie,
    clearSessionCookie,
    verifySession,
    checkCsrf,
    getClientIp,
    isRateLimited,
    recordFailedAttempt,
    clearFailedAttempts,
    readJsonBody,
    sendJson,
};
