// Write data/elo/snapshot.json (gitignored): the default leaderboard, printed into /rankings/ by Hugo.
// Run before `hugo` (publish.yaml and netlify.toml do). Usage: npm run snapshot
import { readFileSync, writeFileSync } from 'node:fs';
import { buildSnapshot } from './lib/snapshot.mjs';

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const snap = buildSnapshot(read('../data/elo/matches.json'), read('../data/elo/engines.json'));
writeFileSync(new URL('../data/elo/snapshot.json', import.meta.url), `${JSON.stringify(snap, null, 2)}\n`);
console.log(`snapshot: ${snap.board.length} engines, ${snap.matches} matches, #1 ${snap.board[0]?.engine}`);
