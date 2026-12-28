/* Dynamic Places Gallery & Category Filter (Museums + Open Air Sites)
 * Reads ./data/places.json over HTTP/HTTPS while leaving static HTML cards as fallback for SEO / file://
 */

(function initPlacesDirectory() {
    const grid = document.querySelector('.places-featured');
    const filterBar = document.getElementById('places-filter-bar');
    if (!grid || !filterBar) return;

    function isSafeUrl(url) {
        if (typeof url !== 'string') return false;
        if (/^\.\/assets\/Pics\/[A-Za-z0-9._-]+$/.test(url)) return true;
        try {
            const p = new URL(url);
            return p.protocol === 'https:' || p.protocol === 'http:';
        } catch (_err) {
            return false;
        }
    }

    let categories = [];
    let places = [];
    const params = new URLSearchParams(window.location.search);
    let activeCat = (params.get('category') || 'all').toLowerCase();

    function renderFilters() {
        filterBar.textContent = '';
        const list = [{ id: 'all', label: 'All Places' }, ...categories];
        list.forEach((cat) => {
            const count =
                cat.id === 'all'
                    ? places.length
                    : places.filter((p) => p.category === cat.id).length;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'filter-pill';
            btn.setAttribute('aria-pressed', activeCat === cat.id ? 'true' : 'false');
            btn.textContent = cat.label + ' ';
            const span = document.createElement('span');
            span.className = 'filter-count';
            span.textContent = String(count);
            btn.appendChild(span);
            btn.addEventListener('click', () => {
                activeCat = cat.id;
                const url = new URL(window.location.href);
                if (activeCat === 'all') url.searchParams.delete('category');
                else url.searchParams.set('category', activeCat);
                window.history.replaceState({}, '', url);
                renderFilters();
                renderCards();
            });
            filterBar.appendChild(btn);
        });
    }

    function renderCards() {
        grid.textContent = '';
        const filtered =
            activeCat === 'all' ? places : places.filter((p) => p.category === activeCat);

        if (!filtered.length) {
            const empty = document.createElement('p');
            empty.className = 'places-empty';
            const label = categories.find((c) => c.id === activeCat)?.label || 'this category';
            empty.textContent = `No destinations have been added under ${label} yet. Check back soon.`;
            grid.appendChild(empty);
            return;
        }

        filtered.forEach((p, idx) => {
            const article = document.createElement('article');
            article.className = 'featured-card';

            const media = document.createElement('div');
            media.className = 'card-media';
            const img = document.createElement('img');
            img.className = 'featured-card-image';
            img.src = isSafeUrl(p.image) ? p.image : './assets/Pics/pic07.webp';
            img.alt = p.title;
            img.width = 1200;
            img.height = 900;
            img.decoding = 'async';
            if (idx >= 3) img.loading = 'lazy';
            const badge = document.createElement('span');
            badge.className = 'card-category';
            badge.textContent = p.badge || 'Egypt';
            media.append(img, badge);

            const copy = document.createElement('div');
            copy.className = 'featured-copy';
            const h2 = document.createElement('h2');
            h2.textContent = p.shortTitle || p.title;
            const summary = document.createElement('p');
            summary.textContent = p.summary || '';
            const a = document.createElement('a');
            a.className = 'place-btn';
            a.href = p.legacyPage ? p.legacyPage : `place.html?id=${encodeURIComponent(p.id)}`;
            a.textContent = 'View Details →';
            copy.append(h2, summary, a);

            article.append(media, copy);
            grid.appendChild(article);
        });
    }

    fetch('./data/places.json', { cache: 'no-cache' })
        .then((res) => {
            if (!res.ok) throw new Error('Could not load places.json');
            return res.json();
        })
        .then((data) => {
            if (!Array.isArray(data.places) || !Array.isArray(data.categories)) return;
            categories = data.categories;
            places = data.places;
            if (activeCat !== 'all' && !categories.some((c) => c.id === activeCat)) {
                activeCat = 'all';
            }
            renderFilters();
            renderCards();
        })
        .catch(() => {
            /* Graceful fallback: leave static museum HTML cards visible when opened via file:// */
            filterBar.hidden = true;
        });
})();
