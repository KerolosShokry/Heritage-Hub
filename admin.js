/* Heritage Hub - Admin Dashboard Client (DOM-safe, zero innerHTML XSS) */

(function initAdminDashboard() {
    const CSRF_HEADER = { 'X-Requested-With': 'HeritageHubAdmin' };

    const loadingEl = document.getElementById('admin-loading');
    const loginView = document.getElementById('admin-login-view');
    const dashView = document.getElementById('admin-dashboard-view');
    const userLabel = document.getElementById('admin-user-label');
    const loginForm = document.getElementById('login-form');
    const loginStatus = document.getElementById('login-status');
    const loginSubmit = document.getElementById('login-submit');
    const toastEl = document.getElementById('admin-toast');

    const tbody = document.getElementById('admin-places-tbody');
    const filterBar = document.getElementById('admin-filter-bar');
    const searchInput = document.getElementById('admin-search-input');

    const placeModal = document.getElementById('place-modal');
    const placeForm = document.getElementById('place-form');
    const placeModalTitle = document.getElementById('place-modal-title');
    const placeFormErr = document.getElementById('place-form-error');
    const placeSaveBtn = document.getElementById('place-save-btn');
    const hoursRows = document.getElementById('hours-rows');
    const imageInput = document.getElementById('f-image');
    const imageFile = document.getElementById('f-image-file');
    const imagePreviewWrap = document.getElementById('image-preview-wrap');
    const imagePreview = document.getElementById('image-preview');
    const uploadStatus = document.getElementById('upload-status');

    const catModal = document.getElementById('categories-modal');
    const catList = document.getElementById('categories-list');
    const catForm = document.getElementById('category-form');
    const catFormErr = document.getElementById('category-form-error');

    const delModal = document.getElementById('delete-modal');
    const delText = document.getElementById('delete-modal-text');
    const confirmDelBtn = document.getElementById('confirm-delete-btn');

    let state = {
        categories: [],
        places: [],
        activeCategory: 'all',
        search: '',
        deleteTarget: null,
        slugEdited: false,
    };

    function slugify(str) {
        return String(str || '')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .slice(0, 64);
    }

    function showToast(message, isError = false) {
        toastEl.hidden = false;
        toastEl.className = isError ? 'admin-alert is-error' : 'admin-alert';
        toastEl.textContent = message;
    }

    function showFormError(el, msg) {
        if (!msg) {
            el.hidden = true;
            el.textContent = '';
        } else {
            el.hidden = false;
            el.textContent = msg;
        }
    }

    async function apiFetch(url, options = {}) {
        const res = await fetch(url, {
            credentials: 'same-origin',
            ...options,
            headers: {
                'Content-Type': 'application/json',
                ...CSRF_HEADER,
                ...(options.headers || {}),
            },
        });
        let json = {};
        try {
            json = await res.json();
        } catch (_err) {
            json = {};
        }
        return { ok: res.ok, status: res.status, data: json };
    }

    function setView(mode) {
        loadingEl.hidden = mode !== 'loading';
        loginView.hidden = mode !== 'login';
        dashView.hidden = mode !== 'dashboard';
    }

    function categoryLabel(id) {
        const found = state.categories.find((c) => c.id === id);
        return found ? found.label : id;
    }

    function renderStats() {
        document.getElementById('stat-total').textContent = String(state.places.length);
        document.getElementById('stat-museums').textContent = String(
            state.places.filter((p) => p.category === 'museum').length
        );
        document.getElementById('stat-open-air').textContent = String(
            state.places.filter((p) => p.category === 'open-air').length
        );
        document.getElementById('stat-categories').textContent = String(state.categories.length);
    }

    function renderFilters() {
        filterBar.textContent = '';
        const items = [{ id: 'all', label: 'All' }, ...state.categories];
        items.forEach((cat) => {
            const count =
                cat.id === 'all'
                    ? state.places.length
                    : state.places.filter((p) => p.category === cat.id).length;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'filter-pill';
            btn.setAttribute('aria-pressed', state.activeCategory === cat.id ? 'true' : 'false');
            btn.textContent = cat.label + ' ';
            const span = document.createElement('span');
            span.className = 'filter-count';
            span.textContent = String(count);
            btn.appendChild(span);
            btn.addEventListener('click', () => {
                state.activeCategory = cat.id;
                renderFilters();
                renderTable();
            });
            filterBar.appendChild(btn);
        });
    }

    function renderTable() {
        tbody.textContent = '';
        const q = state.search.trim().toLowerCase();
        const filtered = state.places.filter((p) => {
            const catOk = state.activeCategory === 'all' || p.category === state.activeCategory;
            const qOk =
                !q ||
                p.title.toLowerCase().includes(q) ||
                (p.shortTitle || '').toLowerCase().includes(q) ||
                (p.badge || '').toLowerCase().includes(q) ||
                p.id.toLowerCase().includes(q);
            return catOk && qOk;
        });

        if (!filtered.length) {
            const tr = document.createElement('tr');
            const td = document.createElement('td');
            td.colSpan = 5;
            td.textContent = 'No places match this filter yet. Click "+ Add Place" to create one.';
            tr.appendChild(td);
            tbody.appendChild(tr);
            return;
        }

        filtered.forEach((p) => {
            const tr = document.createElement('tr');

            const tdPlace = document.createElement('td');
            const wrap = document.createElement('div');
            wrap.className = 'admin-place-cell';
            const img = document.createElement('img');
            img.className = 'admin-thumb';
            img.src = p.image;
            img.alt = p.title;
            img.loading = 'lazy';
            const info = document.createElement('div');
            const name = document.createElement('span');
            name.className = 'admin-place-name';
            name.textContent = p.title;
            const slug = document.createElement('span');
            slug.className = 'admin-place-slug';
            slug.textContent = p.id;
            info.append(name, slug);
            wrap.append(img, info);
            tdPlace.appendChild(wrap);

            const tdCat = document.createElement('td');
            const badge = document.createElement('span');
            badge.className = 'admin-cat-badge';
            badge.textContent = categoryLabel(p.category);
            tdCat.appendChild(badge);

            const tdBadge = document.createElement('td');
            tdBadge.textContent = p.badge || '—';

            const tdPrice = document.createElement('td');
            tdPrice.textContent = `${p.tickets?.adultsForeign || '—'} / ${p.tickets?.adultsEgyptian || '—'}`;

            const tdActions = document.createElement('td');
            const actions = document.createElement('div');
            actions.className = 'admin-row-actions';

            const viewLink = document.createElement('a');
            viewLink.className = 'row-btn';
            viewLink.href = p.legacyPage ? p.legacyPage : `place.html?id=${encodeURIComponent(p.id)}`;
            viewLink.target = '_blank';
            viewLink.rel = 'noopener noreferrer';
            viewLink.textContent = 'View';

            const editBtn = document.createElement('button');
            editBtn.type = 'button';
            editBtn.className = 'row-btn';
            editBtn.textContent = 'Edit';
            editBtn.addEventListener('click', () => openPlaceModal('edit', p));

            const delBtn = document.createElement('button');
            delBtn.type = 'button';
            delBtn.className = 'row-btn row-btn-danger';
            delBtn.textContent = 'Delete';
            delBtn.addEventListener('click', () => {
                state.deleteTarget = p;
                delText.textContent = `Remove "${p.title}" from data/places.json on GitHub?`;
                delModal.showModal();
            });

            actions.append(viewLink, editBtn, delBtn);
            tdActions.appendChild(actions);

            tr.append(tdPlace, tdCat, tdBadge, tdPrice, tdActions);
            tbody.appendChild(tr);
        });
    }

    function renderCategorySelect(selectedId) {
        const sel = document.getElementById('f-category');
        sel.textContent = '';
        state.categories.forEach((c) => {
            const opt = document.createElement('option');
            opt.value = c.id;
            opt.textContent = c.label;
            if (c.id === selectedId) opt.selected = true;
            sel.appendChild(opt);
        });
    }

    function renderCategoriesModalList() {
        catList.textContent = '';
        state.categories.forEach((c) => {
            const li = document.createElement('li');
            li.className = 'cat-item';
            const left = document.createElement('div');
            const strong = document.createElement('strong');
            strong.textContent = c.label;
            const small = document.createElement('small');
            small.textContent = c.id;
            left.append(strong, small);

            const usedCount = state.places.filter((p) => p.category === c.id).length;
            const right = document.createElement('button');
            right.type = 'button';
            right.className = 'row-btn row-btn-danger';
            right.textContent = usedCount > 0 ? `${usedCount} used` : 'Delete';
            right.disabled = usedCount > 0;
            right.addEventListener('click', async () => {
                showFormError(catFormErr, '');
                const res = await apiFetch('/api/places', {
                    method: 'DELETE',
                    body: JSON.stringify({ type: 'category', id: c.id }),
                });
                if (!res.ok) {
                    showFormError(catFormErr, res.data.error || 'Could not delete category.');
                    return;
                }
                state.categories = res.data.categories;
                state.places = res.data.places;
                renderAll();
                renderCategoriesModalList();
                showToast(`Deleted category "${c.label}". Vercel will update in ~15–30s.`);
            });

            li.append(left, right);
            catList.appendChild(li);
        });
    }

    function addHourRow(label = '', value = '') {
        const row = document.createElement('div');
        row.className = 'hour-row';

        const g1 = document.createElement('div');
        g1.className = 'form-group';
        const l1 = document.createElement('label');
        l1.textContent = 'Label';
        const i1 = document.createElement('input');
        i1.type = 'text';
        i1.className = 'hour-label';
        i1.placeholder = 'Daily:';
        i1.value = label;
        g1.append(l1, i1);

        const g2 = document.createElement('div');
        g2.className = 'form-group';
        const l2 = document.createElement('label');
        l2.textContent = 'Hours';
        const i2 = document.createElement('input');
        i2.type = 'text';
        i2.className = 'hour-value';
        i2.placeholder = '09:00 AM – 05:00 PM';
        i2.value = value;
        g2.append(l2, i2);

        const rm = document.createElement('button');
        rm.type = 'button';
        rm.className = 'row-btn row-btn-danger';
        rm.textContent = 'Remove';
        rm.addEventListener('click', () => {
            if (hoursRows.children.length > 1) row.remove();
        });

        row.append(g1, g2, rm);
        hoursRows.appendChild(row);
    }

    function updateImagePreview(url) {
        if (url && (/^\.\/assets\/Pics\/[A-Za-z0-9._-]+$/.test(url) || /^https?:\/\//i.test(url))) {
            imagePreview.src = url;
            imagePreviewWrap.hidden = false;
        } else {
            imagePreviewWrap.hidden = true;
        }
    }

    function openPlaceModal(mode, place = null) {
        placeForm.reset();
        showFormError(placeFormErr, '');
        uploadStatus.textContent = 'PNG, JPEG, or WebP up to 2.5 MB — uploads straight to assets/Pics/.';
        document.getElementById('place-mode').value = mode;
        hoursRows.textContent = '';

        const idInput = document.getElementById('f-id');
        if (mode === 'edit' && place) {
            placeModalTitle.textContent = `Edit ${place.shortTitle || place.title}`;
            renderCategorySelect(place.category);
            document.getElementById('f-badge').value = place.badge || '';
            document.getElementById('f-title').value = place.title || '';
            document.getElementById('f-short-title').value = place.shortTitle || '';
            idInput.value = place.id;
            idInput.readOnly = true;
            state.slugEdited = true;
            document.getElementById('f-summary').value = place.summary || '';
            document.getElementById('f-overview').value = (place.overview || []).join('\n\n');
            document.getElementById('f-af').value = place.tickets?.adultsForeign || '';
            document.getElementById('f-ae').value = place.tickets?.adultsEgyptian || '';
            document.getElementById('f-sf').value = place.tickets?.studentsForeign || '';
            document.getElementById('f-se').value = place.tickets?.studentsEgyptian || '';
            document.getElementById('f-lat').value = place.lat || '';
            document.getElementById('f-lng').value = place.lng || '';
            document.getElementById('f-booking-url').value = place.bookingUrl || '';
            document.getElementById('f-booking-title').value = place.bookingTitle || '';
            document.getElementById('f-booking-sub').value = place.bookingSub || '';
            imageInput.value = place.image || '';
            updateImagePreview(place.image || '');
            const hrs = place.hours?.length ? place.hours : [{ label: 'Daily:', value: '' }];
            hrs.forEach((h) => addHourRow(h.label, h.value));
        } else {
            placeModalTitle.textContent = 'Add New Place';
            renderCategorySelect(state.activeCategory === 'open-air' ? 'open-air' : state.categories[0]?.id);
            idInput.readOnly = false;
            state.slugEdited = false;
            imagePreviewWrap.hidden = true;
            addHourRow('Daily:', '09:00 AM to 05:00 PM');
        }
        placeModal.showModal();
    }

    function renderAll() {
        renderStats();
        renderFilters();
        renderTable();
    }

    async function loadPlaces() {
        const res = await apiFetch('/api/places', { method: 'GET' });
        if (res.status === 401) {
            setView('login');
            return false;
        }
        if (!res.ok) {
            showToast(res.data.error || 'Could not load places from GitHub.', true);
            return false;
        }
        state.categories = Array.isArray(res.data.categories) ? res.data.categories : [];
        state.places = Array.isArray(res.data.places) ? res.data.places : [];
        renderAll();
        return true;
    }

    /* Events */
    document.getElementById('toggle-password').addEventListener('click', (e) => {
        const input = document.getElementById('login-password');
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        e.currentTarget.textContent = show ? 'Hide' : 'Show';
        e.currentTarget.setAttribute('aria-pressed', show ? 'true' : 'false');
    });

    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        showFormError(loginStatus, '');
        const username = document.getElementById('login-username').value.trim();
        const password = document.getElementById('login-password').value;
        if (!username || !password) {
            showFormError(loginStatus, 'Please enter both username and password.');
            return;
        }
        loginSubmit.disabled = true;
        loginSubmit.textContent = 'Signing in...';
        const res = await apiFetch('/api/login', {
            method: 'POST',
            body: JSON.stringify({ username, password }),
        });
        loginSubmit.disabled = false;
        loginSubmit.textContent = 'Sign In';
        if (!res.ok) {
            showFormError(loginStatus, res.data.error || 'Sign in failed.');
            return;
        }
        userLabel.textContent = res.data.username || username;
        document.getElementById('login-password').value = '';
        setView('dashboard');
        await loadPlaces();
    });

    document.getElementById('btn-logout').addEventListener('click', async () => {
        await apiFetch('/api/logout', { method: 'POST' });
        state.places = [];
        setView('login');
    });

    document.getElementById('btn-add-place').addEventListener('click', () => openPlaceModal('create'));
    document.getElementById('btn-manage-categories').addEventListener('click', () => {
        showFormError(catFormErr, '');
        renderCategoriesModalList();
        catModal.showModal();
    });
    document.getElementById('btn-add-hour').addEventListener('click', () => addHourRow('', ''));
    searchInput.addEventListener('input', (e) => {
        state.search = e.target.value;
        renderTable();
    });

    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const dlg = document.getElementById(btn.dataset.closeModal);
            if (dlg) dlg.close();
        });
    });

    document.getElementById('f-title').addEventListener('input', (e) => {
        if (document.getElementById('place-mode').value === 'create' && !state.slugEdited) {
            document.getElementById('f-id').value = slugify(e.target.value);
        }
    });
    document.getElementById('f-id').addEventListener('input', () => {
        state.slugEdited = true;
    });
    document.getElementById('c-label').addEventListener('input', (e) => {
        document.getElementById('c-id').value = slugify(e.target.value);
    });
    imageInput.addEventListener('input', (e) => updateImagePreview(e.target.value.trim()));

    imageFile.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (file.size > 2.5 * 1024 * 1024) {
            uploadStatus.textContent = 'File is larger than 2.5 MB. Please compress it first.';
            return;
        }
        uploadStatus.textContent = 'Uploading image to GitHub...';
        const reader = new FileReader();
        reader.onload = async () => {
            const slug = slugify(document.getElementById('f-id').value || document.getElementById('f-title').value || 'site');
            const res = await apiFetch('/api/upload', {
                method: 'POST',
                body: JSON.stringify({ dataBase64: reader.result, slug }),
            });
            if (!res.ok) {
                uploadStatus.textContent = res.data.error || 'Image upload failed.';
                return;
            }
            imageInput.value = res.data.path;
            updateImagePreview(reader.result);
            uploadStatus.textContent = `Uploaded as ${res.data.path}. Save the form to publish.`;
        };
        reader.readAsDataURL(file);
    });

    placeForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        showFormError(placeFormErr, '');

        const mode = document.getElementById('place-mode').value;
        const hours = Array.from(hoursRows.querySelectorAll('.hour-row')).map((row) => ({
            label: row.querySelector('.hour-label').value.trim(),
            value: row.querySelector('.hour-value').value.trim(),
        }));

        const payload = {
            id: document.getElementById('f-id').value.trim().toLowerCase(),
            category: document.getElementById('f-category').value,
            title: document.getElementById('f-title').value.trim(),
            shortTitle: document.getElementById('f-short-title').value.trim(),
            badge: document.getElementById('f-badge').value.trim(),
            summary: document.getElementById('f-summary').value.trim(),
            overview: document.getElementById('f-overview').value,
            tickets: {
                adultsForeign: document.getElementById('f-af').value.trim(),
                adultsEgyptian: document.getElementById('f-ae').value.trim(),
                studentsForeign: document.getElementById('f-sf').value.trim(),
                studentsEgyptian: document.getElementById('f-se').value.trim(),
            },
            hours,
            lat: document.getElementById('f-lat').value,
            lng: document.getElementById('f-lng').value,
            bookingUrl: document.getElementById('f-booking-url').value.trim(),
            bookingTitle: document.getElementById('f-booking-title').value.trim(),
            bookingSub: document.getElementById('f-booking-sub').value.trim(),
            image: imageInput.value.trim(),
        };

        placeSaveBtn.disabled = true;
        placeSaveBtn.textContent = 'Saving...';
        const res = await apiFetch('/api/places', {
            method: mode === 'edit' ? 'PUT' : 'POST',
            body: JSON.stringify({ place: payload }),
        });
        placeSaveBtn.disabled = false;
        placeSaveBtn.textContent = 'Save to GitHub';

        if (!res.ok) {
            showFormError(placeFormErr, res.data.error || 'Could not save place.');
            return;
        }
        state.categories = res.data.categories;
        state.places = res.data.places;
        renderAll();
        placeModal.close();
        showToast(
            `${mode === 'edit' ? 'Updated' : 'Added'} "${payload.title}" in GitHub — Vercel will publish it live in ~15–30 seconds.`
        );
    });

    catForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        showFormError(catFormErr, '');
        const label = document.getElementById('c-label').value.trim();
        const id = document.getElementById('c-id').value.trim().toLowerCase();
        const res = await apiFetch('/api/places', {
            method: 'POST',
            body: JSON.stringify({ type: 'category', category: { id, label } }),
        });
        if (!res.ok) {
            showFormError(catFormErr, res.data.error || 'Could not add category.');
            return;
        }
        state.categories = res.data.categories;
        state.places = res.data.places;
        catForm.reset();
        renderAll();
        renderCategoriesModalList();
        showToast(`Added category "${label}". Vercel will publish it live in ~15–30 seconds.`);
    });

    confirmDelBtn.addEventListener('click', async () => {
        const target = state.deleteTarget;
        if (!target) return;
        confirmDelBtn.disabled = true;
        const res = await apiFetch('/api/places', {
            method: 'DELETE',
            body: JSON.stringify({ type: 'place', id: target.id }),
        });
        confirmDelBtn.disabled = false;
        if (!res.ok) {
            showToast(res.data.error || 'Could not delete place.', true);
            delModal.close();
            return;
        }
        state.categories = res.data.categories;
        state.places = res.data.places;
        state.deleteTarget = null;
        renderAll();
        delModal.close();
        showToast(`Deleted "${target.title}". Vercel will publish the change in ~15–30 seconds.`);
    });

    /* Boot */
    (async () => {
        const res = await apiFetch('/api/session', { method: 'GET' });
        if (res.ok && res.data.authenticated) {
            userLabel.textContent = res.data.username || 'admin';
            setView('dashboard');
            await loadPlaces();
        } else {
            setView('login');
            if (res.status === 500) {
                showFormError(loginStatus, res.data.error || 'Server auth is not configured yet. See ADMIN_SETUP.md.');
            }
        }
    })();
})();
