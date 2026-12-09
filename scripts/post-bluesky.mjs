// Announce new ELO matches on Bluesky: one post per new report (matches sharing a source URL).
// Formatting and diffing live in scripts/lib/bluesky.mjs; this file only reads git and talks to the PDS.
//
//   node scripts/post-bluesky.mjs [--base <rev>] [--head <rev>] [--dry-run] [--max-reports N]
//
// --base defaults to <head>~1 (also used when base is missing or all zeros), --head to HEAD.
// Posts only when BLUESKY_HANDLE and BLUESKY_APP_PASSWORD are set, --dry-run is not given and, on
// GitHub Actions, the ref is main; otherwise it prints the posts. BLUESKY_SERVICE (default
// https://bsky.social) picks the PDS, SITE_URL the site the rankings link points to.
import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { postsFor, DEFAULT_SITE } from './lib/bluesky.mjs';

const FILE = 'data/elo/matches.json';
const { values: args } = parseArgs({
  options: {
    base: { type: 'string' },
    head: { type: 'string', default: 'HEAD' },
    'dry-run': { type: 'boolean', default: false },
    'max-reports': { type: 'string', default: '5' },
  },
});

const git = (...a) => execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const revExists = (rev) => { try { git('rev-parse', '--verify', '--quiet', `${rev}^{commit}`); return true; } catch { return false; } };
const matchesAt = (rev) => {
  try { return JSON.parse(git('show', `${rev}:${FILE}`)); } catch { return []; } // file absent at that rev
};

const head = args.head;
const base = args.base && !/^0+$/.test(args.base) && revExists(args.base) ? args.base : `${head}~1`;
const posts = postsFor(matchesAt(base), matchesAt(head), { site: process.env.SITE_URL || DEFAULT_SITE });
console.log(`${posts.length} new report(s) in ${FILE} between ${base} and ${head}.`);
if (!posts.length) process.exit(0);

const maxReports = Number(args['max-reports']);
if (!Number.isInteger(maxReports) || maxReports < 1) {
  // NaN would make the check below always false and post everything.
  console.error(`--max-reports must be a positive integer, got "${args['max-reports']}"`);
  process.exit(1);
}
if (posts.length > maxReports) {
  // Renumbered ids or a bulk import would otherwise flood the feed.
  console.log(`::warning::${posts.length} new reports is more than --max-reports ${maxReports}; not posting. Post by hand or rerun with a higher limit.`);
  args['dry-run'] = true;
}

const { BLUESKY_HANDLE: handle, BLUESKY_APP_PASSWORD: password, GITHUB_REF: ref } = process.env;
let reason = '';
if (args['dry-run']) reason = 'dry run';
else if (ref && ref !== 'refs/heads/main') reason = `not on main (${ref})`;
else if (!handle || !password) reason = 'BLUESKY_HANDLE / BLUESKY_APP_PASSWORD not set';

if (reason) {
  if (reason.startsWith('BLUESKY')) console.log(`::notice::Skipping Bluesky posts: ${reason}.`);
  for (const p of posts) console.log(`\n--- matches ${p.ids.join(', ')} (${reason}) ---\n${p.text}\n${JSON.stringify(p.facets)}`);
  process.exit(0);
}

const service = (process.env.BLUESKY_SERVICE || 'https://bsky.social').replace(/\/$/, '');
async function xrpc(method, body, token) {
  const res = await fetch(`${service}/xrpc/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method}: HTTP ${res.status} ${json.error ?? ''} ${json.message ?? ''}`.trim());
  return json;
}

const session = await xrpc('com.atproto.server.createSession', { identifier: handle, password });
for (const p of posts) {
  const record = { $type: 'app.bsky.feed.post', text: p.text, facets: p.facets, langs: ['en'], createdAt: new Date().toISOString() };
  const { uri } = await xrpc('com.atproto.repo.createRecord', { repo: session.did, collection: 'app.bsky.feed.post', record }, session.accessJwt);
  console.log(`Posted matches ${p.ids.join(', ')}: ${uri}`);
}
