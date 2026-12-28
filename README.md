# Heritage Hub

An editorial digital guide to Egypt's historical museums and open-air heritage sites — featuring curated histories, admission fees, opening hours, interactive maps, and official booking links.

**Live Site:** [https://www.heritage-hub-eg.site/](https://www.heritage-hub-eg.site/)

---

## Features

- **Editorial × Liquid Glass UI:** Open stone-and-brass editorial layout paired with frosted glass navigation controls and subtle motion (`prefers-reduced-motion` and `prefers-reduced-transparency` respected).
- **Dark & Light Modes:** Persistent obsidian night mode and warm limestone light mode toggle (`hh-theme`).
- **Typography:** Paired `StretchPro` display headings, `Newsreader` editorial serif body copy, and `Jost` UI labels.
- **Museums & Open Air Sites Directory:** Filterable directory (`/places.html`) covering 12 curated museums plus extensible categories (including **Open Air Sites**).
- **Hybrid Static + Dynamic Pages:** The 12 flagship museums keep dedicated static HTML pages for instant social/Open Graph previews and SEO, while newly added destinations automatically render via `/place.html?id=<slug>`.
- **Zero-Database Admin Dashboard (`/admin.html`):** Owner-only dashboard to add, edit, or delete places, manage categories, and upload images directly into this GitHub repository via Vercel Serverless Functions — no external database to auto-pause.

### Security Architecture (Admin API)

- Server-side `scrypt` password verification (`crypto.timingSafeEqual`)
- Signed `HMAC-SHA256` `HttpOnly; SameSite=Strict` (`Secure` in HTTPS/production) session cookies
- CSRF validation (`Origin` host match + `X-Requested-With: HeritageHubAdmin`)
- In-memory per-IP login rate limiting (5 failed attempts / 15 min window)
- Strict slug/URL/coordinate validation and real image magic-byte checking (PNG, JPEG, WebP only; max 2.5 MB; rejects SVG)

---

## Tech Stack

- **Frontend:** Semantic HTML5, Vanilla CSS3 (`css/site.css`, `css/admin.css`), Vanilla JavaScript (`js/app.js`, `js/admin.js`)
- **Data Store:** Single JSON source of truth (`data/places.json`) committed to GitHub
- **Backend / API:** Zero-dependency Node.js Vercel Serverless Functions (`api/`) + GitHub Contents API
- **Hosting & Analytics:** Vercel (auto-deploys from `main`)

---

## Project Structure

```text
Heritage-Hub/
├── index.html                    # Homepage with full-bleed hero video & editorial intro
├── places.html                   # Filterable directory (Museums + Open Air Sites)
├── place.html                    # Dynamic detail renderer (?id=<slug>) for new sites
├── about.html                    # Project mission, vision & colophon
├── contact.html                  # Contact details & validated form
├── admin.html                    # Owner-only Admin Dashboard (noindex)
├── 404.html                      # Custom not-found page
├── *.html (12 museum pages)      # Static SEO/OG pages for flagship museums
├── css/
│   ├── site.css                  # Merged public stylesheet (tokens, layout, pages)
│   └── admin.css                 # Dashboard-only styles
├── js/
│   ├── app.js                    # Merged public script (theme, header, filters, detail view)
│   └── admin.js                  # Dashboard client logic
├── api/
│   ├── _lib/core.js              # Shared auth, validation & GitHub API helpers
│   ├── login.js                  # POST /api/login
│   ├── logout.js                 # POST /api/logout
│   ├── session.js                # GET  /api/session
│   ├── places.js                 # GET/POST/PUT/DELETE /api/places
│   └── upload.js                 # POST /api/upload
├── data/
│   └── places.json               # Categories & destinations dataset
├── assets/
│   ├── Fonts/StretchPro.otf      # Display typeface
│   ├── Pics/                     # Optimized WebP photography & icons
│   └── Videos/vid01.mp4          # Homepage hero background video
├── scripts/
│   └── hash-password.js          # Local scrypt hash & session secret generator
├── vercel.json                   # Cache & security headers
├── robots.txt                    # Crawler directives (disallows /admin.html & /api/)
├── sitemap.xml                   # Public sitemap (heritage-hub-eg.site)
├── favicon.ico                   # Multi-size site favicon
└── googlede46f8c3a1c778da.html   # Google Search Console verification
```

---

## Local Development

The public site requires no build step. Serve the project root over HTTP so `fetch('./data/places.json')` works:

```bash
# Using Python
python -m http.server 8000

# Or using Node / Vercel CLI (includes /api/* serverless functions)
npx vercel dev
```

Then open `http://localhost:8000` (or the URL printed by `vercel dev`).

---

## Admin Dashboard Setup

The dashboard writes directly to `data/places.json` and `assets/Pics/` through the GitHub Contents API, triggering automatic Vercel redeployments on every save.

### 1. Generate password hash & session secret

```bash
node scripts/hash-password.js "your-strong-password"
```

This prints values for `ADMIN_PASSWORD_HASH` and `SESSION_SECRET`.

### 2. Create a Fine-Grained GitHub Token

1. Go to **GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
2. Set **Repository access** to **Only select repositories** → select `Heritage-Hub`.
3. Under **Repository permissions → Contents**, select **Read and write**.

### 3. Configure Vercel Environment Variables

In **Vercel → Project Settings → Environment Variables**, add:

| Variable | Description |
| --- | --- |
| `ADMIN_USERNAME` | Owner login username |
| `ADMIN_PASSWORD_HASH` | Output `salt:hash` from `scripts/hash-password.js` |
| `SESSION_SECRET` | Random hex secret from `scripts/hash-password.js` |
| `GITHUB_REPO` | Repository slug (`OWNER/REPO`) |
| `GITHUB_BRANCH` | Target branch (e.g. `main`) |
| `GITHUB_TOKEN` | Fine-grained PAT with `Contents: Read & Write` |

> **Security:** Never commit credentials, hashes, session secrets, or GitHub tokens to the repository. Store them solely in Vercel Environment Variables.

### 4. Redeploy & Sign In

Redeploy once after saving the variables, then sign in at:

```text
https://www.heritage-hub-eg.site/admin.html
```

*(If secret variables are scoped to Production only, sign-in works on the production domain rather than Preview URLs.)*

---

## Branches & Deployment

- **`main`** — Production branch deployed automatically by Vercel to `www.heritage-hub-eg.site`.
- **`legacy`** — Archived snapshot of the original site prior to the redesign and admin dashboard.

---

## Contributors

- [**Kerolos Shokry**](https://github.com/KerolosShokry) — Project Structure & HTML Development
- [**Haidy Emad**](https://github.com/haidyemadeldinuni-png) — UI Design, CSS Styling & JavaScript Interactivity
- **Mariam Ahmed** — Data Research & Information Collection
- **Nouran Bahaa** — Data Research & Information Collection
