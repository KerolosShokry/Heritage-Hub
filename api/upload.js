const { verifySession, checkCsrf, readJsonBody, sendJson } = require('./_lib/auth');
const { uploadImageToRepo } = require('./_lib/github');
const { MAX_UPLOAD_BYTES, detectImageType, sanitizeUploadSlug } = require('./_lib/validate');

module.exports = async function handler(req, res) {
    if (req.method !== 'POST') {
        return sendJson(res, 405, { error: 'Method not allowed.' });
    }
    const session = verifySession(req);
    if (session.misconfigured) {
        return sendJson(res, 500, { error: 'Server auth is not configured yet.' });
    }
    if (!session.ok) {
        return sendJson(res, 401, { error: 'Unauthorized. Please sign in.' });
    }
    if (!checkCsrf(req)) {
        return sendJson(res, 403, { error: 'Invalid request origin.' });
    }

    let body;
    try {
        body = await readJsonBody(req, 4 * 1024 * 1024);
    } catch (_err) {
        return sendJson(res, 413, { error: 'Image payload too large (max 2.5 MB).' });
    }

    const rawB64 = typeof body.dataBase64 === 'string' ? body.dataBase64.replace(/^data:image\/[a-z+]+;base64,/i, '') : '';
    if (!rawB64) {
        return sendJson(res, 400, { error: 'Missing image data.' });
    }

    let buf;
    try {
        buf = Buffer.from(rawB64, 'base64');
    } catch (_err) {
        return sendJson(res, 400, { error: 'Invalid base64 image data.' });
    }

    if (buf.length === 0 || buf.length > MAX_UPLOAD_BYTES) {
        return sendJson(res, 413, { error: 'Image must be between 1 byte and 2.5 MB.' });
    }

    const detected = detectImageType(buf);
    if (!detected) {
        return sendJson(res, 400, { error: 'Only real PNG, JPEG, or WebP images are allowed.' });
    }

    const slug = sanitizeUploadSlug(body.slug || body.filename || 'site');
    const fileName = `${slug}-${Date.now()}.${detected.ext}`;
    const repoPath = `assets/Pics/${fileName}`;

    try {
        await uploadImageToRepo(repoPath, buf.toString('base64'), `admin: upload image ${fileName}`);
        return sendJson(res, 201, { path: `./${repoPath}`, mime: detected.mime });
    } catch (err) {
        return sendJson(res, err.status || 500, { error: err.message || 'Image upload failed.' });
    }
};
