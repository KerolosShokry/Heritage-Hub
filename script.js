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

document.addEventListener('DOMContentLoaded', () => {
    initThemeToggle();
    initBackgroundVideo();
    initAdaptiveHeader();
    initScrollAnimations();
    initContactForm();
});
