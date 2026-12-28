const {
    clearSessionCookie,
    checkCsrf,
    sendJson,
} = require('./_lib/core');

module.exports = async function handler(req, res) {
    if (req.method !== 'POST') {
        return sendJson(res, 405, { error: 'Method not allowed.' });
    }
    if (!checkCsrf(req)) {
        return sendJson(res, 403, { error: 'Invalid request origin.' });
    }
    clearSessionCookie(res, req);
    return sendJson(res, 200, { authenticated: false });
};
