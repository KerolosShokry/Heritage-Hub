const { verifySession, checkCsrf, readJsonBody, sendJson } = require('./_lib/auth');
const { readPlacesData, writePlacesData } = require('./_lib/github');
const { validateCategory, validatePlace } = require('./_lib/validate');

module.exports = async function handler(req, res) {
    const session = verifySession(req);
    if (session.misconfigured) {
        return sendJson(res, 500, { error: 'Server auth is not configured yet. See ADMIN_SETUP.md.' });
    }
    if (!session.ok) {
        return sendJson(res, 401, { error: 'Unauthorized. Please sign in.' });
    }

    if (req.method !== 'GET' && !checkCsrf(req)) {
        return sendJson(res, 403, { error: 'Invalid request origin.' });
    }

    try {
        if (req.method === 'GET') {
            const { data } = await readPlacesData();
            return sendJson(res, 200, data);
        }

        const body = await readJsonBody(req, 256 * 1024);
        const { data, sha, cfg } = await readPlacesData();
        const categories = Array.isArray(data.categories) ? [...data.categories] : [];
        const places = Array.isArray(data.places) ? [...data.places] : [];
        const catIds = new Set(categories.map((c) => c.id));

        if (req.method === 'POST') {
            if (body.type === 'category') {
                const { value, error } = validateCategory(body.category);
                if (error) return sendJson(res, 400, { error });
                if (catIds.has(value.id)) return sendJson(res, 409, { error: 'A category with that ID already exists.' });
                categories.push(value);
                const next = { categories, places };
                await writePlacesData(cfg, next, sha, `admin: add category "${value.label}"`);
                return sendJson(res, 201, next);
            }

            const { value, error } = validatePlace(body.place, catIds);
            if (error) return sendJson(res, 400, { error });
            if (places.some((p) => p.id === value.id)) {
                return sendJson(res, 409, { error: 'A place with that Slug ID already exists.' });
            }
            places.push(value);
            const next = { categories, places };
            await writePlacesData(cfg, next, sha, `admin: add place "${value.title}"`);
            return sendJson(res, 201, next);
        }

        if (req.method === 'PUT') {
            const targetId = typeof body.place?.id === 'string' ? body.place.id.trim().toLowerCase() : '';
            const idx = places.findIndex((p) => p.id === targetId);
            if (idx === -1) return sendJson(res, 404, { error: 'Place not found.' });
            const { value, error } = validatePlace(body.place, catIds, places[idx].legacyPage);
            if (error) return sendJson(res, 400, { error });
            places[idx] = value;
            const next = { categories, places };
            await writePlacesData(cfg, next, sha, `admin: update place "${value.title}"`);
            return sendJson(res, 200, next);
        }

        if (req.method === 'DELETE') {
            if (body.type === 'category') {
                const cid = typeof body.id === 'string' ? body.id.trim().toLowerCase() : '';
                if (!catIds.has(cid)) return sendJson(res, 404, { error: 'Category not found.' });
                if (places.some((p) => p.category === cid)) {
                    return sendJson(res, 409, { error: 'Cannot delete a category that still has places assigned to it.' });
                }
                const next = { categories: categories.filter((c) => c.id !== cid), places };
                await writePlacesData(cfg, next, sha, `admin: delete category "${cid}"`);
                return sendJson(res, 200, next);
            }

            const pid = typeof body.id === 'string' ? body.id.trim().toLowerCase() : '';
            const target = places.find((p) => p.id === pid);
            if (!target) return sendJson(res, 404, { error: 'Place not found.' });
            const next = { categories, places: places.filter((p) => p.id !== pid) };
            await writePlacesData(cfg, next, sha, `admin: delete place "${target.title}"`);
            return sendJson(res, 200, next);
        }

        return sendJson(res, 405, { error: 'Method not allowed.' });
    } catch (err) {
        return sendJson(res, err.status || 500, { error: err.message || 'Server error.' });
    }
};
