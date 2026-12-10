// Write data/elo/snapshot.json (gitignored): the default leaderboard, printed into /rankings/ by Hugo.
// Run before `hugo` (publish.yaml and netlify.toml do). Usage: npm run snapshot
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { buildSnapshot } from './lib/snapshot.mjs';

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const matches = read('../data/elo/matches.json');
const snap = buildSnapshot(matches, read('../data/elo/engines.json'));

// When /rankings/ last changed: the newest commit touching its data, page or rating engine. Hugo uses it as
// the page's lastmod in sitemap.xml and JSON-LD (layouts/_partials/functions/lastmod.html). Without git
// history, fall back to the newest match date.
let updated = '';
try {
  updated = execFileSync('git', ['log', '-1', '--format=%cI', '--', 'data/elo', 'content/rankings', 'layouts/rankings', 'assets/js/elo.mjs'],
    { cwd: new URL('..', import.meta.url), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
} catch {}
snap.updated = updated || matches.reduce((max, m) => (m.date > max ? m.date : max), '');

writeFileSync(new URL('../data/elo/snapshot.json', import.meta.url), `${JSON.stringify(snap, null, 2)}\n`);
console.log(`snapshot: ${snap.board.length} engines, ${snap.matches} matches, #1 ${snap.board[0]?.engine}, updated ${snap.updated}`);
