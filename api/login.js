const {
    getAuthConfig,
    safeEqualString,
    verifyPassword,
    createSessionToken,
    setSessionCookie,
    checkCsrf,
    getClientIp,
    isRateLimited,
    recordFailedAttempt,
    clearFailedAttempts,
    readJsonBody,
    sendJson,
} = require('./_lib/core');

module.exports = async function handler(req, res) {
    if (req.method !== 'POST') {
        return sendJson(res, 405, { error: 'Method not allowed.' });
    }
    if (!checkCsrf(req)) {
        return sendJson(res, 403, { error: 'Invalid request origin.' });
    }

    const cfg = getAuthConfig();
    if (!cfg) {
        return sendJson(res, 500, { error: 'Admin authentication is not configured on the server yet.' });
    }

    const ip = getClientIp(req);
    if (isRateLimited(ip)) {
        return sendJson(res, 429, { error: 'Too many failed attempts. Please wait 15 minutes and try again.' });
    }

    let body;
    try {
        body = await readJsonBody(req, 16 * 1024);
    } catch (_err) {
        return sendJson(res, 400, { error: 'Invalid request body.' });
    }

    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    const userOk = safeEqualString(username, cfg.username);
    const passOk = verifyPassword(password, cfg.passwordHash);

    if (!userOk || !passOk) {
        recordFailedAttempt(ip);
        return sendJson(res, 401, { error: 'Invalid username or password.' });
    }

    clearFailedAttempts(ip);
    const token = createSessionToken(cfg.username, cfg.sessionSecret);
    setSessionCookie(res, token, req);
    return sendJson(res, 200, { authenticated: true, username: cfg.username });
};
