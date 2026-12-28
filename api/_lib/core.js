/* Heritage Hub Admin API - Shared Core (auth, validation, GitHub Contents API) */

/* === auth === */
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

/* === validate === */
/* Strict input validation & image magic-byte verification */

const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;
const MAX_UPLOAD_BYTES = 2.5 * 1024 * 1024; // 2.5 MB

function cleanText(val, maxLen = 400) {
    if (typeof val !== 'string') return '';
    return val.replace(/\r\n/g, '\n').trim().slice(0, maxLen);
}

function isSafeUrl(url) {
    if (typeof url !== 'string') return false;
    const u = url.trim();
    if (!u) return false;
    // Allow safe local relative asset paths (no directory traversal)
    if (/^\.\/assets\/Pics\/[A-Za-z0-9._-]+$/.test(u)) return true;
    try {
        const parsed = new URL(u);
        return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch (_err) {
        return false;
    }
}

function isSafeLegacyPage(name) {
    if (!name) return true;
    return typeof name === 'string' && /^[A-Za-z0-9 ._-]+\.html$/.test(name) && !name.includes('..');
}

function validateCategory(input) {
    const id = cleanText(input?.id, 48).toLowerCase();
    const label = cleanText(input?.label, 64);
    if (!SLUG_RE.test(id)) return { error: 'Category ID must use lowercase letters, numbers, and hyphens only.' };
    if (label.length < 2) return { error: 'Category label must be at least 2 characters.' };
    return { value: { id, label } };
}

function validatePlace(input, validCategoryIds, existingLegacyPage = undefined) {
    const id = cleanText(input?.id, 64).toLowerCase();
    if (!SLUG_RE.test(id)) {
        return { error: 'Slug ID must use lowercase letters, numbers, and hyphens only (e.g. karnak-temple).' };
    }

    const category = cleanText(input?.category, 48).toLowerCase();
    if (!validCategoryIds.has(category)) {
        return { error: 'Please select a valid category.' };
    }

    const title = cleanText(input?.title, 120);
    if (title.length < 2) return { error: 'Title is required.' };

    const shortTitle = cleanText(input?.shortTitle, 100) || title;
    const badge = cleanText(input?.badge, 60) || 'Egypt';
    const summary = cleanText(input?.summary, 280);
    if (summary.length < 10) return { error: 'Short summary must be at least 10 characters.' };

    let overview = [];
    if (Array.isArray(input?.overview)) {
        overview = input.overview.map((p) => cleanText(p, 1500)).filter(Boolean).slice(0, 12);
    } else if (typeof input?.overview === 'string') {
        overview = input.overview
            .split(/\n\s*\n/)
            .map((p) => cleanText(p, 1500))
            .filter(Boolean)
            .slice(0, 12);
    }
    if (!overview.length) return { error: 'At least one overview paragraph is required.' };

    const tickets = {
        adultsForeign: cleanText(input?.tickets?.adultsForeign, 40) || '—',
        adultsEgyptian: cleanText(input?.tickets?.adultsEgyptian, 40) || '—',
        studentsForeign: cleanText(input?.tickets?.studentsForeign, 40) || '—',
        studentsEgyptian: cleanText(input?.tickets?.studentsEgyptian, 40) || '—',
    };

    const hoursRaw = Array.isArray(input?.hours) ? input.hours : [];
    const hours = hoursRaw
        .map((h) => ({
            label: cleanText(h?.label, 60),
            value: cleanText(h?.value, 160),
        }))
        .filter((h) => h.label || h.value)
        .slice(0, 10);

    const bookingUrl = cleanText(input?.bookingUrl, 500);
    if (bookingUrl && !isSafeUrl(bookingUrl)) {
        return { error: 'Booking URL must start with https:// or http://.' };
    }
    const bookingTitle = cleanText(input?.bookingTitle, 80) || `Book ${shortTitle}`;
    const bookingSub = cleanText(input?.bookingSub, 120) || 'Official booking portal';

    const image = cleanText(input?.image, 500);
    if (!image || !isSafeUrl(image)) {
        return { error: 'Please upload an image or provide a valid https:// image URL or ./assets/Pics/ path.' };
    }

    const latNum = Number(input?.lat);
    const lngNum = Number(input?.lng);
    if (!Number.isFinite(latNum) || latNum < -90 || latNum > 90) {
        return { error: 'Latitude must be a number between -90 and 90.' };
    }
    if (!Number.isFinite(lngNum) || lngNum < -180 || lngNum > 180) {
        return { error: 'Longitude must be a number between -180 and 180.' };
    }

    const legacyPage = existingLegacyPage !== undefined ? existingLegacyPage : input?.legacyPage;
    if (legacyPage && !isSafeLegacyPage(legacyPage)) {
        return { error: 'Invalid legacy page reference.' };
    }

    const place = {
        id,
        category,
        title,
        shortTitle,
        badge,
        summary,
        overview,
        tickets,
        hours: hours.length ? hours : [{ label: 'Daily:', value: 'Check official hours before visiting.' }],
        bookingUrl,
        bookingTitle,
        bookingSub,
        image,
        lat: String(Number(latNum.toFixed(6))),
        lng: String(Number(lngNum.toFixed(6))),
    };
    if (legacyPage) place.legacyPage = legacyPage;

    return { value: place };
}

function detectImageType(buf) {
    if (!buf || buf.length < 12) return null;
    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
        buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 &&
        buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a
    ) {
        return { ext: 'png', mime: 'image/png' };
    }
    // JPEG: FF D8 FF
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
        return { ext: 'jpg', mime: 'image/jpeg' };
    }
    // WebP: RIFF .... WEBP
    if (
        buf.slice(0, 4).toString('ascii') === 'RIFF' &&
        buf.slice(8, 12).toString('ascii') === 'WEBP'
    ) {
        return { ext: 'webp', mime: 'image/webp' };
    }
    return null;
}

function sanitizeUploadSlug(name) {
    return (cleanText(name, 48).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '')) || 'site';
}

/* === github === */
/* GitHub Contents API helper (zero external dependencies) */
const PLACES_PATH = 'data/places.json';

function getGitHubConfig() {
    const token = process.env.GITHUB_TOKEN?.trim();
    const repo = process.env.GITHUB_REPO?.trim();
    const branch = process.env.GITHUB_BRANCH?.trim() || 'main';
    if (!token || !repo || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) {
        return null;
    }
    return { token, repo, branch };
}

async function githubFetch(cfg, filePath, options = {}) {
    const encodedPath = filePath.split('/').map(encodeURIComponent).join('/');
    const url = `https://api.github.com/repos/${cfg.repo}/contents/${encodedPath}${options.query || ''}`;
    const res = await fetch(url, {
        method: options.method || 'GET',
        headers: {
            Authorization: `Bearer ${cfg.token}`,
            Accept: 'application/vnd.github+json',
            'X-GitHub-Api-Version': '2022-11-28',
            'User-Agent': 'Heritage-Hub-Admin',
            ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: options.body ? JSON.stringify(options.body) : undefined,
    });
    return res;
}

async function readPlacesData() {
    const cfg = getGitHubConfig();
    if (!cfg) {
        throw Object.assign(new Error('GitHub environment variables are not configured.'), { status: 500 });
    }
    const res = await githubFetch(cfg, PLACES_PATH, { query: `?ref=${encodeURIComponent(cfg.branch)}` });
    if (!res.ok) {
        const errText = await res.text();
        throw Object.assign(new Error(`Failed to read ${PLACES_PATH} from GitHub (${res.status}): ${errText.slice(0, 180)}`), { status: 502 });
    }
    const json = await res.json();
    const decoded = Buffer.from(json.content, 'base64').toString('utf8');
    return { data: JSON.parse(decoded), sha: json.sha, cfg };
}

async function writePlacesData(cfg, data, sha, commitMessage) {
    const content = Buffer.from(JSON.stringify(data, null, 2) + '\n', 'utf8').toString('base64');
    const res = await githubFetch(cfg, PLACES_PATH, {
        method: 'PUT',
        body: {
            message: commitMessage,
            content,
            sha,
            branch: cfg.branch,
        },
    });
    if (!res.ok) {
        const status = res.status === 409 ? 409 : 502;
        const msg = status === 409
            ? 'Conflict while updating places.json. Please reload and try again.'
            : `GitHub commit failed (${res.status}).`;
        throw Object.assign(new Error(msg), { status });
    }
    return res.json();
}

async function uploadImageToRepo(filePath, base64Content, commitMessage) {
    const cfg = getGitHubConfig();
    if (!cfg) {
        throw Object.assign(new Error('GitHub environment variables are not configured.'), { status: 500 });
    }
    const res = await githubFetch(cfg, filePath, {
        method: 'PUT',
        body: {
            message: commitMessage,
            content: base64Content,
            branch: cfg.branch,
        },
    });
    if (!res.ok) {
        throw Object.assign(new Error(`GitHub image upload failed (${res.status}).`), { status: 502 });
    }
    return res.json();
}

module.exports = {
    // auth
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
    // validate
    SLUG_RE,
    MAX_UPLOAD_BYTES,
    validateCategory,
    validatePlace,
    detectImageType,
    sanitizeUploadSlug,
    // github
    PLACES_PATH,
    getGitHubConfig,
    readPlacesData,
    writePlacesData,
    uploadImageToRepo,
};
