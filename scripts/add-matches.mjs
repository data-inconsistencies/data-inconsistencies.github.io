// Adds hand-written candidates to data/elo/matches.json (see CONTRIBUTING.md). No network, no API key.
// Usage: npm run add-matches -- candidates.json [--dry-run]
import { readFileSync, writeFileSync } from 'node:fs';
import { mergeCandidates } from './lib/candidates.mjs';

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const file = args.find((a) => !a.startsWith('--'));
if (!file) {
  console.error('Usage: npm run add-matches -- candidates.json [--dry-run]');
  process.exit(1);
}

const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
const dataPath = new URL('../data/elo/matches.json', import.meta.url);
const existing = read(dataPath);
const aliases = read(new URL('../data/elo/aliases.json', import.meta.url));
const engines = read(new URL('../data/elo/engines.json', import.meta.url));

const { added, skipped, superseded } = mergeCandidates(existing, [read(file)].flat(), { aliases });
for (const { candidate, reason } of skipped) console.log(`skipped  ${candidate.source}: ${reason}`);
for (const m of added) {
  const order = m.ranking.map((e) => (Array.isArray(e) ? `(${e.join(' = ')})` : e)).join(' > ');
  console.log(`added    #${m.id} ${m.date} ${m.workload} ${m.scale ?? ''}: ${order}`);
  for (const e of m.ranking.flat()) if (!engines[e]) console.log(`         new engine "${e}": add it to data/elo/engines.json`);
}
for (const id of superseded) console.log(`removed  #${id}: same order at a larger scale of the same report`);

if (added.length && !dryRun) {
  const kept = existing.filter((m) => !superseded.includes(m.id));
  writeFileSync(dataPath, `${JSON.stringify([...kept, ...added], null, 2)}\n`);
}
if (skipped.length) process.exitCode = 1;
