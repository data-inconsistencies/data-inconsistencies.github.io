import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseDataJs, inDefaultView, selectRun, scoreEntries, rankForEngines, clickbenchMatch, upsertClickbenchMatches, CLICKBENCH_SOURCE, REFERENCE_MACHINES } from '../scripts/lib/clickbench.mjs';

const q = (t) => [t, t, t];
const entry = (system, times, over = {}) => ({
  system, date: '2026-01-01', machine: 'c6a.4xlarge', cluster_size: 1, proprietary: 'no', hardware: 'cpu',
  tuned: 'no', tags: ['column-oriented'], load_time: 100, data_size: 10e9, category: 'production',
  source: `${system.toLowerCase()}/results/x.json`, result: times.map(q), ...over,
});

test('parseDataJs reads the site data file without evaluating it', () => {
  const js = 'const data = [\n{"system":"A","result":[]}\n,{"system":"B","result":[]}\n];\n';
  assert.deepEqual(parseDataJs(js).map((d) => d.system), ['A', 'B']);
});

test('selectRun: cold is run 1, hot is min of runs 2 and 3, combined weights 3:1 hot:cold', () => {
  assert.equal(selectRun([4, 2, 3], 'cold'), 4);
  assert.equal(selectRun([4, 2, 3], 'hot'), 2);
  assert.equal(selectRun([4, 2, 3], 'combined'), (2 * 0.6 + 4 * 0.2) / 0.8);
  assert.equal(selectRun([4, null, 3], 'hot'), null);
});

test('inDefaultView applies the site defaults', () => {
  assert.ok(inDefaultView(entry('A', [1])));
  assert.ok(inDefaultView(entry('A', [1], { machine: 'Snowflake: L' })), 'cloud size names are allowed');
  assert.ok(!inDefaultView(entry('A', [1], { tuned: 'yes' })));
  assert.ok(!inDefaultView(entry('A', [1], { hardware: 'gpu' })));
  assert.ok(!inDefaultView(entry('A', [1], { category: 'enthusiast' })));
  assert.ok(!inDefaultView(entry('A', [1], { machine: 'c6a.2xlarge' })), 'small machines are off by default');
  assert.ok(!inDefaultView(entry('A', [1], { machine: 'm5.large' })), 'EC2 types outside the whitelist are hidden');
  assert.ok(!inDefaultView(entry('A', [1], { tags: ['in-memory'] })), 'combined metric excludes in-memory engines');
  assert.ok(!inDefaultView(entry('A', [1], { proprietary: undefined })), 'the open-source filter drops entries without the field');
});

test('scoreEntries: identical entries score 1, a 2x slower one scores between', () => {
  const s = scoreEntries([entry('Fast', [1, 1]), entry('Same', [1, 1]), entry('Slow', [2, 2])]);
  assert.deepEqual(s.map((e) => e.system), ['Fast', 'Same', 'Slow']);
  assert.ok(Math.abs(s[0].score - 1) < 1e-12);
  assert.ok(s[2].score > 1 && s[2].score < 2, 'only 80% of the weight is query time');
});

test('scoreEntries: a failed query costs 2x the worst time, at least 300 s', () => {
  const s = scoreEntries([entry('Ok', [1, 1]), entry('Fail', [1, null], { result: [q(1), null] })]);
  const fail = s.find((e) => e.system === 'Fail');
  assert.ok(fail.score > 10);
});

test('rankForEngines takes each engine\'s best entry and ranks one row per system', () => {
  const scored = scoreEntries([
    entry('X', [1, 1]), entry('X', [1, 1], { machine: 'c7a.metal-48xl' }),
    entry('Y (Parquet)', [2, 2]), entry('Y', [3, 3]), entry('Z', [4, 4]),
  ]);
  const r = rankForEngines(scored, { Yengine: ['Y', 'Y (Parquet)'], Missing: ['Nope'] });
  assert.equal(r.systems, 4);
  assert.equal(r.engines.Yengine.system, 'Y (Parquet)');
  assert.equal(r.engines.Yengine.rank, 2);
  assert.equal(r.engines.Missing, undefined);
});

test('mapping only names ELO engines that exist in matches.json', () => {
  const map = JSON.parse(readFileSync(new URL('../data/elo/clickbench-map.json', import.meta.url)));
  const matches = JSON.parse(readFileSync(new URL('../data/elo/matches.json', import.meta.url)));
  const engines = new Set(matches.flatMap((m) => m.ranking.flat()));
  for (const e of Object.keys(map)) assert.ok(engines.has(e), `${e} is not an ELO engine`);
});

test('clickbenchMatch ranks best entry per engine on one machine only, ties at two decimals', () => {
  const scored = [
    { system: 'A', machine: 'c8g.metal-48xl', date: '2026-03-01', score: 1.0 },
    { system: 'B', machine: 'c6a.4xlarge', date: '2026-01-05', score: 2.001 },
    { system: 'A (Parquet)', machine: 'c6a.4xlarge', date: '2026-02-01', score: 2.004 },
    { system: 'A', machine: 'c6a.4xlarge', date: '2026-02-09', score: 3.0 },
    { system: 'C', machine: 'Snowflake: L', date: '2026-04-01', score: 1.5 },
    { system: 'D', machine: 'c6a.4xlarge', date: '2026-01-01', score: 9.0 },
  ];
  const m = clickbenchMatch(scored, { Aeng: ['A', 'A (Parquet)'], Beng: ['B'], Ceng: ['C'], Deng: ['D'] }, 80, 'c6a.4xlarge');
  assert.equal(m.id, 80);
  assert.equal(m.workload, 'ClickBench');
  assert.equal(m.source, CLICKBENCH_SOURCE);
  assert.equal(m.scale, 'c6a.4xlarge', 'the machine is shown as the scale');
  assert.match(m.comment, /c6a\.4xlarge/);
  assert.deepEqual(m.ranking, [['Beng', 'Aeng'], 'Deng'], 'cloud entries and other machines are left out');
  assert.equal(m.date, '2026-02-01', 'newest result date among the entries used');
  assert.match(m.evidence, /Aeng: A \(Parquet\) ×2\.00 \(2026-02-01\)/);
  assert.ok(m.comment.length <= 280);
});

test('clickbenchMatch returns null with fewer than two engines', () => {
  assert.equal(clickbenchMatch([{ system: 'A', machine: 'c6a.4xlarge', date: '2026-01-01', score: 1 }], { A: ['A'] }, 1, 'c6a.4xlarge'), null);
});

test('upsertClickbenchMatches replaces the same month in place, with its id', () => {
  const others = [{ id: 1, workload: 'TPC-H' }, { id: 5, workload: 'SSB' }];
  const build = (date, ranking = ['X', 'Y']) => (id, machine) => ({ id, date, workload: 'ClickBench', source: CLICKBENCH_SOURCE, scale: machine, ranking });
  const first = upsertClickbenchMatches(others, ['m1', 'm2'], build('2026-11-10'));
  assert.deepEqual(first.map((m) => [m.id, m.scale]), [[1, undefined], [5, undefined], [6, 'm1'], [7, 'm2']], 'new ones get the next free ids');
  const reordered = [first[3], first[0], first[2], first[1]];
  const second = upsertClickbenchMatches(reordered, ['m1', 'm2'], build('2026-11-27', ['Y', 'X']));
  assert.deepEqual(second.map((m) => m.id), [7, 1, 6, 5], 'same month: each replaced where it was');
  assert.ok(second.filter((m) => m.scale).every((m) => m.ranking[0] === 'Y' && m.date === '2026-11-27'));
});

test('upsertClickbenchMatches keeps earlier months and appends a new month', () => {
  const build = (date, ranking = ['X', 'Y']) => (id, machine) => ({ id, date, workload: 'ClickBench', source: CLICKBENCH_SOURCE, scale: machine, ranking });
  const nov = upsertClickbenchMatches([{ id: 1, workload: 'TPC-H' }], ['m1', 'm2'], build('2026-11-27'));
  const dec = upsertClickbenchMatches(nov, ['m1', 'm2'], build('2026-12-03', ['Y', 'X']));
  assert.deepEqual(dec.map((m) => [m.id, m.scale, m.date]), [
    [1, undefined, undefined], [2, 'm1', '2026-11-27'], [3, 'm2', '2026-11-27'], [4, 'm1', '2026-12-03'], [5, 'm2', '2026-12-03'],
  ], 'November kept as it was, December appended');
  assert.deepEqual(dec.slice(1, 3).map((m) => m.ranking), [['X', 'Y'], ['X', 'Y']], 'earlier month unchanged');
  const decAgain = upsertClickbenchMatches(dec, ['m1', 'm2'], build('2026-12-20'));
  assert.deepEqual(decAgain.map((m) => [m.id, m.date]), [[1, undefined], [2, '2026-11-27'], [3, '2026-11-27'], [4, '2026-12-20'], [5, '2026-12-20']],
    'a later refresh in the same month replaces only that month');
  const withdrawn = upsertClickbenchMatches(dec, ['m1'], build('2026-11-30'));
  assert.deepEqual(withdrawn.map((m) => [m.id, m.date]), [[1, undefined], [2, '2026-11-27'], [4, '2026-12-03']],
    'a month before the newest changes nothing (a newer result was withdrawn); a dropped machine loses all its matches');
  assert.deepEqual(upsertClickbenchMatches(dec, ['m1', 'm2'], () => null), dec, 'fewer than two engines → matches left as they are');
});

test('matches.json holds at most one ClickBench match per reference machine and month', () => {
  const matches = JSON.parse(readFileSync(new URL('../data/elo/matches.json', import.meta.url)));
  const cb = matches.filter((m) => m.workload === 'ClickBench');
  assert.deepEqual([...new Set(cb.map((m) => m.scale))].sort(), [...REFERENCE_MACHINES].sort());
  const keys = cb.map((m) => `${m.scale} ${m.date.slice(0, 7)}`);
  assert.equal(new Set(keys).size, keys.length, 'one per machine and month');
  for (const m of cb) assert.equal(m.source, CLICKBENCH_SOURCE);
});
