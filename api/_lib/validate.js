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

module.exports = {
    SLUG_RE,
    MAX_UPLOAD_BYTES,
    validateCategory,
    validatePlace,
    detectImageType,
    sanitizeUploadSlug,
};
