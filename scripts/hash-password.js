/* Generate secure scrypt password hash and session secret for Heritage Hub Admin.
 * Usage: node scripts/hash-password.js "YourStrongPassword"
 */
const crypto = require('crypto');

const password = process.argv[2];
if (!password || password.length < 10) {
    console.error('Usage: node scripts/hash-password.js "YourStrongPassword (min 10 chars)"');
    process.exit(1);
}

const salt = crypto.randomBytes(16).toString('hex');
const derived = crypto.scryptSync(password, salt, 64).toString('hex');
const sessionSecret = crypto.randomBytes(32).toString('hex');

console.log('\nAdd these Environment Variables in Vercel -> Project Settings -> Environment Variables:\n');
console.log('ADMIN_USERNAME=your_username');
console.log(`ADMIN_PASSWORD_HASH=${salt}:${derived}`);
console.log(`SESSION_SECRET=${sessionSecret}`);
console.log('GITHUB_REPO=OWNER/REPO_NAME');
console.log('GITHUB_BRANCH=main');
console.log('GITHUB_TOKEN=github_pat_... (Fine-grained PAT: Contents Read & Write ONLY on this repo)\n');
