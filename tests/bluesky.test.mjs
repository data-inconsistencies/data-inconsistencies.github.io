import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newMatches, groupByReport, formatPost, postsFor, displayUrl, graphemeLength, MAX_GRAPHEMES } from '../scripts/lib/bluesky.mjs';

const SRC = 'https://github.com/redis/redis-adbc-driver/blob/main/benchmarks/olap-release/results/main906-sf01-ec2-2026-12-08/README.md';
const m = (id, over = {}) => ({ id, date: '2026-12-08', source: `https://example.com/${id}`, workload: 'TPC-H', ranking: ['A', 'B'], ...over });
const redis = ['SSB', 'TPC-H', 'TPC-DS'].map((workload, i) => m(92 + i, {
  source: SRC, workload, scale: 'SF 0.1', vendor: 'Redis', ranking: ['DuckDB', 'ClickHouse', 'PostgreSQL', 'Redis'],
}));

const bytes = (s) => new TextEncoder().encode(s);
const facetText = (post, f) => new TextDecoder().decode(bytes(post.text).slice(f.index.byteStart, f.index.byteEnd));

test('newMatches: only ids not seen before, ignoring edits and ClickBench snapshots', () => {
  const before = [m(1), m(2)];
  const after = [m(1), m(2, { ranking: ['B', 'A'] }), m(3), m(4, { workload: 'ClickBench', source: 'https://benchmark.clickhouse.com/' })];
  assert.deepEqual(newMatches(before, after).map((x) => x.id), [3]);
  assert.deepEqual(newMatches(undefined, [m(1)]).map((x) => x.id), [1]);
  assert.deepEqual(newMatches([m(1)], [m(1)]), []);
});

test('groupByReport: one group per source URL, in file order', () => {
  const groups = groupByReport([m(1), ...redis, m(2)]);
  assert.deepEqual(groups.map((g) => g.map((x) => x.id)), [[1], [92, 93, 94], [2]]);
});

test('formatPost: same ranking across suites shares a line; vendor note; links as facets', () => {
  const post = formatPost(redis);
  assert.match(post.text, /^New on the query-engine ELO rankings \(vendor-run by Redis\):/);
  assert.match(post.text, /\nSSB, TPC-H, TPC-DS · SF 0\.1: DuckDB > ClickHouse > PostgreSQL > Redis\n/);
  assert.equal(post.facets.length, 2);
  assert.equal(post.facets[0].features[0].uri, SRC);
  assert.equal(post.facets[1].features[0].uri, 'https://data-inconsistencies.github.io/rankings/');
  assert.equal(facetText(post, post.facets[0]), displayUrl(SRC));
  assert.equal(facetText(post, post.facets[1]), 'data-inconsistencies.github.io/rankings/');
  assert.ok(graphemeLength(post.text) <= MAX_GRAPHEMES);
});

test('formatPost: ties joined with "=", no vendor note without vendor, different rankings on separate lines', () => {
  const post = formatPost([
    m(91, { ranking: [['Amazon EMR', 'Apache Iceberg'], ['Databricks', 'Delta Lake']], scale: 'SF 1000' }),
    m(95, { workload: 'TPC-DS', ranking: ['Delta Lake', 'Apache Iceberg'], source: 'https://example.com/91' }),
  ]);
  assert.doesNotMatch(post.text, /vendor-run/);
  assert.match(post.text, /\nTPC-H · SF 1000: Amazon EMR = Apache Iceberg > Databricks = Delta Lake\nTPC-DS: Delta Lake > Apache Iceberg\n/);
});

test('formatPost: long rankings are cut with "…" to fit 300 graphemes, links kept intact', () => {
  const engines = Array.from({ length: 40 }, (_, i) => `Engine Number ${i + 1}`);
  const post = formatPost([m(1, { ranking: engines }), m(2, { workload: 'TPC-DS', ranking: [...engines].reverse() })]);
  assert.ok(graphemeLength(post.text) <= MAX_GRAPHEMES, `${graphemeLength(post.text)} graphemes`);
  assert.match(post.text, /TPC-H: Engine Number 1 > .* > …\n/);
  assert.match(post.text, /TPC-DS: Engine Number 40 > .* > …\n/);
  for (const f of post.facets) assert.equal(facetText(post, f), displayUrl(f.features[0].uri));
});

test('formatPost: many lines drop from the end with a count; a giant tie is cut as text', () => {
  const many = Array.from({ length: 30 }, (_, i) => m(i, { workload: `Suite ${i}`, source: 'https://example.com/x', ranking: [`A${i}`, 'B'] }));
  const post = formatPost(many);
  assert.ok(graphemeLength(post.text) <= MAX_GRAPHEMES);
  assert.match(post.text, /…and \d+ more\n/);

  const tie = formatPost([m(1, { ranking: [Array.from({ length: 60 }, (_, i) => `Tied ${i}`)] })]);
  assert.ok(graphemeLength(tie.text) <= MAX_GRAPHEMES);
  assert.match(tie.text, /…\n\nSource: /);
  for (const f of tie.facets) assert.equal(facetText(tie, f), displayUrl(f.features[0].uri));
});

test('facet byte offsets account for multi-byte characters', () => {
  const post = formatPost([m(1, { ranking: ['Café ☕ Engine', 'Ünïcode DB'] })]);
  for (const f of post.facets) assert.equal(facetText(post, f), displayUrl(f.features[0].uri));
});

test('displayUrl drops the scheme and cuts long URLs with "…"', () => {
  assert.equal(displayUrl('https://www.example.com/a'), 'example.com/a');
  const shown = displayUrl(SRC);
  assert.equal(graphemeLength(shown), 40);
  assert.ok(shown.startsWith('github.com/redis/') && shown.endsWith('…'));
});

test('postsFor: one post per new report, with the ids it covers; site is configurable', () => {
  const posts = postsFor([m(1)], [m(1), ...redis, m(95)], { site: 'https://example.org/' });
  assert.deepEqual(posts.map((p) => p.ids), [[92, 93, 94], [95]]);
  assert.equal(posts[1].facets[1].features[0].uri, 'https://example.org/rankings/');
});
