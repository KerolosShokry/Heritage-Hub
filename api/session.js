const {
    verifySession,
    sendJson,
} = require('./_lib/core');

module.exports = async function handler(req, res) {
    if (req.method !== 'GET') {
        return sendJson(res, 405, { error: 'Method not allowed.' });
    }
    const session = verifySession(req);
    if (session.misconfigured) {
        return sendJson(res, 500, { error: 'Admin authentication is not configured yet. See ADMIN_SETUP.md.' });
    }
    if (!session.ok) {
        return sendJson(res, 401, { authenticated: false });
    }
    return sendJson(res, 200, { authenticated: true, username: session.username });
};
