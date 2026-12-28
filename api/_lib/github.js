/* GitHub Contents API helper (zero external dependencies) */
const PLACES_PATH = 'data/places.json';

function getGitHubConfig() {
    const token = process.env.GITHUB_TOKEN?.trim();
    const repo = process.env.GITHUB_REPO?.trim();
    const branch = process.env.GITHUB_BRANCH?.trim() || 'main';
    if (!token || !repo || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) {
        return null;
    }
    return { token, repo, branch };
}

async function githubFetch(cfg, filePath, options = {}) {
    const encodedPath = filePath.split('/').map(encodeURIComponent).join('/');
    const url = `https://api.github.com/repos/${cfg.repo}/contents/${encodedPath}${options.query || ''}`;
    const res = await fetch(url, {
        method: options.method || 'GET',
        headers: {
            Authorization: `Bearer ${cfg.token}`,
            Accept: 'application/vnd.github+json',
            'X-GitHub-Api-Version': '2022-11-28',
            'User-Agent': 'Heritage-Hub-Admin',
            ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: options.body ? JSON.stringify(options.body) : undefined,
    });
    return res;
}

async function readPlacesData() {
    const cfg = getGitHubConfig();
    if (!cfg) {
        throw Object.assign(new Error('GitHub environment variables are not configured.'), { status: 500 });
    }
    const res = await githubFetch(cfg, PLACES_PATH, { query: `?ref=${encodeURIComponent(cfg.branch)}` });
    if (!res.ok) {
        const errText = await res.text();
        throw Object.assign(new Error(`Failed to read ${PLACES_PATH} from GitHub (${res.status}): ${errText.slice(0, 180)}`), { status: 502 });
    }
    const json = await res.json();
    const decoded = Buffer.from(json.content, 'base64').toString('utf8');
    return { data: JSON.parse(decoded), sha: json.sha, cfg };
}

async function writePlacesData(cfg, data, sha, commitMessage) {
    const content = Buffer.from(JSON.stringify(data, null, 2) + '\n', 'utf8').toString('base64');
    const res = await githubFetch(cfg, PLACES_PATH, {
        method: 'PUT',
        body: {
            message: commitMessage,
            content,
            sha,
            branch: cfg.branch,
        },
    });
    if (!res.ok) {
        const status = res.status === 409 ? 409 : 502;
        const msg = status === 409
            ? 'Conflict while updating places.json. Please reload and try again.'
            : `GitHub commit failed (${res.status}).`;
        throw Object.assign(new Error(msg), { status });
    }
    return res.json();
}

async function uploadImageToRepo(filePath, base64Content, commitMessage) {
    const cfg = getGitHubConfig();
    if (!cfg) {
        throw Object.assign(new Error('GitHub environment variables are not configured.'), { status: 500 });
    }
    const res = await githubFetch(cfg, filePath, {
        method: 'PUT',
        body: {
            message: commitMessage,
            content: base64Content,
            branch: cfg.branch,
        },
    });
    if (!res.ok) {
        throw Object.assign(new Error(`GitHub image upload failed (${res.status}).`), { status: 502 });
    }
    return res.json();
}

module.exports = {
    PLACES_PATH,
    getGitHubConfig,
    readPlacesData,
    writePlacesData,
    uploadImageToRepo,
};
