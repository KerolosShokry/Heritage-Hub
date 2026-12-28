/* Heritage Hub - Merged Public Client Script (core + places directory + dynamic place detail) */
(function () {
'use strict';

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

/* === script.js === */
/* Heritage Hub - Client Interactions */

(function redirectLegacyNetlifyHost() {
    if (window.location.hostname === 'heritage-hub-eg.netlify.app') {
        const target =
            'https://www.heritage-hub-eg.site' +
            window.location.pathname +
            window.location.search +
            window.location.hash;
        window.location.replace(target);
    }
})();

function prefersReducedMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function initBackgroundVideo() {
    const video = document.getElementById('bg-video');
    if (!video) return;

    const saveData = navigator.connection && navigator.connection.saveData;
    if (prefersReducedMotion() || saveData) {
        video.pause();
        video.removeAttribute('autoplay');
    }
}

function initAdaptiveHeader() {
    const header = document.querySelector('.site-header');
    if (!header) return;

    let ticking = false;
    function updateHeader() {
        header.classList.toggle('is-scrolled', window.scrollY > 36);
        ticking = false;
    }

    window.addEventListener(
        'scroll',
        () => {
            if (!ticking) {
                window.requestAnimationFrame(updateHeader);
                ticking = true;
            }
        },
        { passive: true }
    );
    updateHeader();
}

function initScrollAnimations() {
    if (prefersReducedMotion() || !('IntersectionObserver' in window)) {
        return;
    }

    const targets = document.querySelectorAll('[data-reveal]');
    if (!targets.length) return;

    const observer = new IntersectionObserver(
        (entries) => {
            entries.forEach((entry) => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('fade-in');
                    entry.target.classList.remove('scroll-hidden');
                    observer.unobserve(entry.target);
                }
            });
        },
        { threshold: 0.05, rootMargin: '0px 0px -40px 0px' }
    );

    targets.forEach((el) => {
        el.classList.add('scroll-hidden');
        observer.observe(el);
    });
}

function initContactForm() {
    const form = document.querySelector('[data-contact-form]');
    if (!form) return;

    const statusEl = form.querySelector('.form-status');
    const submitBtn = form.querySelector('button[type="submit"]');
    const fields = Array.from(form.querySelectorAll('input, textarea'));

    function setFieldError(field, message) {
        const errEl = document.getElementById(field.id + '-error');
        field.setAttribute('aria-invalid', message ? 'true' : 'false');
        if (errEl) {
            errEl.textContent = message || '';
        }
    }

    function validateField(field) {
        const val = field.value.trim();
        if (field.required && !val) {
            setFieldError(field, 'This field is required.');
            return false;
        }
        if (field.type === 'email' && val) {
            const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val);
            if (!emailOk) {
                setFieldError(field, 'Please enter a valid email address.');
                return false;
            }
        }
        if (field.id === 'message' && val && val.length < 10) {
            setFieldError(field, 'Please enter at least 10 characters.');
            return false;
        }
        setFieldError(field, '');
        return true;
    }

    fields.forEach((field) => {
        field.addEventListener('blur', () => validateField(field));
        field.addEventListener('input', () => {
            if (field.getAttribute('aria-invalid') === 'true') {
                validateField(field);
            }
        });
    });

    form.addEventListener('submit', async (event) => {
        event.preventDefault();

        let firstInvalid = null;
        let allValid = true;
        fields.forEach((field) => {
            if (!validateField(field)) {
                allValid = false;
                if (!firstInvalid) firstInvalid = field;
            }
        });

        if (!allValid) {
            if (statusEl) {
                statusEl.hidden = false;
                statusEl.className = 'form-status is-error';
                statusEl.textContent = 'Please correct the highlighted fields and try again.';
            }
            if (firstInvalid) firstInvalid.focus();
            return;
        }

        const endpoint = form.dataset.formEndpoint;
        if (!endpoint) {
            if (statusEl) {
                statusEl.hidden = false;
                statusEl.className = 'form-status is-info';
                statusEl.textContent =
                    'Your message passed validation, but direct form delivery is not connected yet. Please reach out to Heritage Hub on Facebook or Instagram.';
            }
            return;
        }

        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.setAttribute('aria-busy', 'true');
            submitBtn.textContent = 'Sending...';
        }

        try {
            const response = await fetch(endpoint, {
                method: 'POST',
                headers: { Accept: 'application/json' },
                body: new FormData(form),
            });
            if (!response.ok) throw new Error('Request failed');
            form.reset();
            fields.forEach((f) => setFieldError(f, ''));
            if (statusEl) {
                statusEl.hidden = false;
                statusEl.className = 'form-status is-info';
                statusEl.textContent = 'Thank you! Your message has been sent.';
            }
        } catch (_err) {
            if (statusEl) {
                statusEl.hidden = false;
                statusEl.className = 'form-status is-error';
                statusEl.textContent =
                    'Could not send your message right now. Please try again later or message us on Facebook or Instagram.';
            }
        } finally {
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.removeAttribute('aria-busy');
                submitBtn.textContent = 'Send Message';
            }
        }
    });
}

function initThemeToggle() {
    const toggleBtn = document.querySelector('[data-theme-toggle]');
    const themeColorMeta = document.querySelector('meta[name="theme-color"]');

    function getTheme() {
        const attr = document.documentElement.getAttribute('data-theme');
        return attr === 'light' ? 'light' : 'dark';
    }

    function applyTheme(theme) {
        document.documentElement.setAttribute('data-theme', theme);
        try {
            localStorage.setItem('hh-theme', theme);
        } catch (_err) {
            /* ignore storage restrictions */
        }
        if (themeColorMeta) {
            themeColorMeta.setAttribute('content', theme === 'light' ? '#f5f0e7' : '#0d0c0b');
        }
        if (toggleBtn) {
            const isLight = theme === 'light';
            const label = isLight ? 'Switch to dark mode' : 'Switch to light mode';
            toggleBtn.setAttribute('aria-label', label);
            toggleBtn.setAttribute('title', label);
            toggleBtn.setAttribute('aria-pressed', isLight ? 'true' : 'false');
        }
    }

    applyTheme(getTheme());

    if (toggleBtn) {
        toggleBtn.addEventListener('click', () => {
            applyTheme(getTheme() === 'light' ? 'dark' : 'light');
        });
    }
}


/* === places.js === */
function initPlacesDirectory() {
    const grid = document.querySelector('.places-featured');
    const filterBar = document.getElementById('places-filter-bar');
    if (!grid || !filterBar) return;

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
}

/* === place.js === */
function renderDynamicPlace() {
    const root = document.getElementById('dynamic-place-root');
    const status = document.getElementById('place-status');
    if (!root) return;

    function showNotFound(msg) {
        if (status) status.textContent = msg;
        const link = document.createElement('a');
        link.className = 'hero-btn hero-btn-primary';
        link.style.marginTop = '1.5rem';
        link.href = 'places.html';
        link.textContent = 'Browse all places';
        root.appendChild(link);
    }

    const params = new URLSearchParams(window.location.search);
    const id = (params.get('id') || '').trim().toLowerCase();
    if (!id) {
        showNotFound('No destination specified.');
        return;
    }

    fetch('./data/places.json', { cache: 'no-cache' })
        .then((res) => {
            if (!res.ok) throw new Error('Failed to load');
            return res.json();
        })
        .then((data) => {
            const place = (data.places || []).find((p) => p.id === id);
            if (!place) {
                showNotFound('We could not find that destination.');
                return;
            }
            if (status) status.remove();

            document.title = `Heritage Hub - ${place.title}`;
            const desc = document.querySelector('meta[name="description"]');
            if (desc) desc.setAttribute('content', place.summary || place.title);

            // Cover Banner
            const cover = document.createElement('div');
            cover.className = 'museum-cover';
            cover.setAttribute('role', 'img');
            cover.setAttribute('aria-label', place.title);
            if (isSafeUrl(place.image)) {
                cover.style.backgroundImage = `url("${place.image.replace(/"/g, '%22')}")`;
            }
            const titleWrap = document.createElement('div');
            titleWrap.className = 'museum-title-wrap';
            const h1 = document.createElement('h1');
            h1.className = 'museum-title';
            h1.textContent = place.title;
            titleWrap.appendChild(h1);
            cover.appendChild(titleWrap);

            // Two-column layout
            const layout = document.createElement('div');
            layout.className = 'museum-layout';
            const mainCol = document.createElement('div');
            mainCol.className = 'museum-main';

            // Overview
            const overview = document.createElement('article');
            overview.className = 'museum-block';
            const ovH2 = document.createElement('h2');
            ovH2.textContent = 'Overview';
            overview.appendChild(ovH2);
            (place.overview || []).forEach((para) => {
                const p = document.createElement('p');
                p.textContent = para;
                overview.appendChild(p);
            });
            mainCol.appendChild(overview);

            // Admission Table
            const tableBlock = document.createElement('div');
            tableBlock.className = 'museum-block';
            const resp = document.createElement('div');
            resp.className = 'table-responsive';
            const table = document.createElement('table');
            table.className = 'ticket-table';
            const cap = document.createElement('caption');
            cap.textContent = 'Admission Fees';
            const thead = document.createElement('thead');
            const htr = document.createElement('tr');
            ['Category', 'Foreigners', 'Egyptians'].forEach((label) => {
                const th = document.createElement('th');
                th.scope = 'col';
                th.textContent = label;
                htr.appendChild(th);
            });
            thead.appendChild(htr);
            const tbody = document.createElement('tbody');
            [
                ['Adults', place.tickets?.adultsForeign || '—', place.tickets?.adultsEgyptian || '—'],
                ['Students', place.tickets?.studentsForeign || '—', place.tickets?.studentsEgyptian || '—'],
            ].forEach(([cat, f, e]) => {
                const tr = document.createElement('tr');
                const th = document.createElement('th');
                th.scope = 'row';
                th.textContent = cat;
                const td1 = document.createElement('td');
                td1.textContent = f;
                const td2 = document.createElement('td');
                td2.textContent = e;
                tr.append(th, td1, td2);
                tbody.appendChild(tr);
            });
            table.append(cap, thead, tbody);
            resp.appendChild(table);
            tableBlock.appendChild(resp);
            mainCol.appendChild(tableBlock);

            // Opening Hours
            const hoursArt = document.createElement('article');
            hoursArt.className = 'museum-block';
            const hrH2 = document.createElement('h2');
            hrH2.textContent = 'Opening Hours';
            const ul = document.createElement('ul');
            (place.hours || []).forEach((h) => {
                const li = document.createElement('li');
                if (h.label) {
                    const strong = document.createElement('strong');
                    strong.textContent = h.label + ' ';
                    li.appendChild(strong);
                }
                li.appendChild(document.createTextNode(h.value || ''));
                ul.appendChild(li);
            });
            hoursArt.append(hrH2, ul);
            mainCol.appendChild(hoursArt);

            // Location Map
            const locArt = document.createElement('article');
            locArt.className = 'museum-block location-card';
            const locH2 = document.createElement('h2');
            locH2.textContent = 'Location';
            const q = encodeURIComponent(`${place.lat},${place.lng}`);
            const iframe = document.createElement('iframe');
            iframe.title = `Map showing ${place.title}`;
            iframe.src = `https://maps.google.com/maps?q=${q}&hl=en&z=16&output=embed`;
            iframe.width = '600';
            iframe.height = '320';
            iframe.allowFullscreen = true;
            iframe.loading = 'lazy';
            iframe.referrerPolicy = 'no-referrer-when-downgrade';
            const mapLink = document.createElement('a');
            mapLink.className = 'text-link';
            mapLink.href = `https://www.google.com/maps/search/?api=1&query=${q}`;
            mapLink.target = '_blank';
            mapLink.rel = 'noopener noreferrer';
            mapLink.textContent = 'Open in Google Maps →';
            locArt.append(locH2, iframe, mapLink);
            mainCol.appendChild(locArt);

            // Sidebar
            const aside = document.createElement('aside');
            aside.className = 'museum-sidebar';
            aside.setAttribute('aria-label', 'Quick facts and booking');
            const sLabel = document.createElement('span');
            sLabel.className = 'sidebar-label';
            sLabel.textContent = 'Quick Facts';
            const dl = document.createElement('dl');
            dl.className = 'sidebar-facts';
            [
                ['Adults (Foreigners)', place.tickets?.adultsForeign || '—'],
                ['Adults (Egyptians)', place.tickets?.adultsEgyptian || '—'],
                ['Students (Foreigners)', place.tickets?.studentsForeign || '—'],
                ['Students (Egyptians)', place.tickets?.studentsEgyptian || '—'],
            ].forEach(([dtTxt, ddTxt]) => {
                const row = document.createElement('div');
                row.className = 'sidebar-fact';
                const dt = document.createElement('dt');
                dt.textContent = dtTxt;
                const dd = document.createElement('dd');
                dd.textContent = ddTxt;
                row.append(dt, dd);
                dl.appendChild(row);
            });
            aside.append(sLabel, dl);

            if (place.bookingUrl && isSafeUrl(place.bookingUrl)) {
                const cta = document.createElement('a');
                cta.className = 'hero-btn hero-btn-primary booking-cta';
                cta.href = place.bookingUrl;
                cta.target = '_blank';
                cta.rel = 'noopener noreferrer';
                cta.textContent = `${place.bookingTitle || 'Official Booking'} →`;
                aside.appendChild(cta);
            }
            const note = document.createElement('p');
            note.className = 'booking-note';
            note.textContent = `${place.bookingSub || 'Official booking portal'}. Always confirm current hours before visiting.`;
            aside.appendChild(note);

            layout.append(mainCol, aside);
            root.append(cover, layout);
        })
        .catch(() => showNotFound('Could not load destination data right now.'));
}

document.addEventListener('DOMContentLoaded', () => {
    initThemeToggle();
    initBackgroundVideo();
    initAdaptiveHeader();
    initScrollAnimations();
    initContactForm();
    initPlacesDirectory();
    renderDynamicPlace();
});
})();
