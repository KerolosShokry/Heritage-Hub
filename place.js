/* Dynamic destination page renderer for places added via /admin.html (XSS-safe DOM building) */

(function renderDynamicPlace() {
    const root = document.getElementById('dynamic-place-root');
    const status = document.getElementById('place-status');
    if (!root) return;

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
})();
