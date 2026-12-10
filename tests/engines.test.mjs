import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url)));

test('every ELO engine has a product URL, and every URL belongs to an ELO engine', () => {
  const engines = read('../data/elo/engines.json');
  const used = new Set(read('../data/elo/matches.json').flatMap((m) => m.ranking.flat()));
  for (const e of used) assert.ok(engines[e], `${e} has no entry in data/elo/engines.json`);
  for (const e of Object.keys(engines)) assert.ok(used.has(e), `${e} is not an ELO engine`);
});

test('product URLs are absolute https URLs', () => {
  for (const [e, { url }] of Object.entries(read('../data/elo/engines.json'))) {
    assert.equal(new URL(url).protocol, 'https:', `${e}: ${url}`);
  }
});

test('every engine has a short description and best-for use case', () => {
  for (const [e, { description, bestFor }] of Object.entries(read('../data/elo/engines.json'))) {
    assert.ok(description?.trim(), `${e} has no description`);
    assert.ok(bestFor?.trim(), `${e} has no bestFor`);
  }
});

test('every engine has a playground from the ELO engine list', async () => {
  const { PLAYGROUNDS } = await import('../assets/js/elo.mjs');
  for (const [e, { playground }] of Object.entries(read('../data/elo/engines.json'))) {
    assert.ok(PLAYGROUNDS.includes(playground), `${e}: playground "${playground}" not in ${PLAYGROUNDS.join(', ')}`);
  }
});

test('every engine has a kind listed in data/elo/kinds.json, and every kind has engines', () => {
  const kinds = read('../data/elo/kinds.json');
  for (const k of kinds) assert.ok(k.kind && k.heading?.trim() && k.description?.trim(), `incomplete kind ${JSON.stringify(k)}`);
  const names = kinds.map((k) => k.kind);
  const used = new Set();
  for (const [e, { kind }] of Object.entries(read('../data/elo/engines.json'))) {
    assert.ok(names.includes(kind), `${e}: kind "${kind}" not in ${names.join(', ')}`);
    used.add(kind);
  }
  for (const k of names) assert.ok(used.has(k), `kind "${k}" has no engines`);
});
