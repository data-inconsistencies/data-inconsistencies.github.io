import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildSnapshot } from '../scripts/lib/snapshot.mjs';
import { computeRatings, leaderboard, PLAYGROUNDS } from '../assets/js/elo.mjs';

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url)));

test('snapshot matches the page default view (first playground, all workloads)', () => {
  const matches = read('../data/elo/matches.json'), engines = read('../data/elo/engines.json');
  const snap = buildSnapshot(matches, engines);
  const playgroundOf = Object.fromEntries(Object.entries(engines).map(([e, v]) => [e, v.playground]));
  const live = leaderboard(computeRatings(matches, { playground: PLAYGROUNDS[0], playgroundOf }).ratings);
  assert.equal(snap.playground, PLAYGROUNDS[0]);
  assert.deepEqual(snap.board.map((r) => r.engine), live.map((r) => r.engine));
  assert.ok(snap.board.every((r) => Number.isInteger(r.rating) && r.played > 0));
});
