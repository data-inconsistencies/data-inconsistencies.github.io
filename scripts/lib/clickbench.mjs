// Port of the default ranking on https://benchmark.clickhouse.com/ (ClickBench's index.html,
// renderSummary/relativeQueryTime/metricExcludes). Pure: no network. See docs/elo/spec.md.

const CONSTANT_TIME_ADD = 0.01;
const MISSING_RESULT_PENALTY = 2;
const MISSING_RESULT_TIME = 300;
const SHARE = { load: 0.1, size: 0.1, cold: 0.2, hot: 0.6 };

// Machines shown by default: the AWS whitelist minus the small/odd ones the site leaves unselected,
// plus every non-EC2 machine name (cloud service sizes such as "Snowflake: L").
const DEFAULT_AWS_MACHINES = new Set(['c6a.4xlarge', 'c7a.metal-48xl', 'c8g.metal-48xl', 'p5.4xlarge']);
const AWS_MACHINE = /^[a-z]+[0-9]+[a-z]*\.[0-9a-z-]+$/;
const DEFAULT_CATEGORIES = new Set(['elite', 'production', 'challenger', 'retired']);

// data.generated.js is `const data = [ {...}\n,{...}\n];` — one JSON object per line.
// Parse it as JSON instead of evaluating downloaded code.
export function parseDataJs(js) {
  const start = js.indexOf('[');
  const end = js.lastIndexOf(']');
  if (start < 0 || end < start) throw new Error('Unrecognized ClickBench data file');
  return JSON.parse(js.slice(start, end + 1));
}

export function inDefaultView(e) {
  const tags = e.tags ?? [];
  const machineShown = AWS_MACHINE.test(e.machine) ? DEFAULT_AWS_MACHINES.has(e.machine) : true;
  return machineShown
    && e.tuned === 'no'
    && (e.proprietary === 'yes' || e.proprietary === 'no')
    && (e.hardware === 'cpu' || !e.hardware)
    && DEFAULT_CATEGORIES.has(e.category)
    && tags.length > 0
    && !e.hide
    && !tags.includes('in-memory'); // excluded from the Combined metric
}

export function selectRun(timings, metric) {
  if (timings == null) return null;
  const cold = timings[0];
  const hot = timings[1] !== null && timings[2] !== null ? Math.min(timings[1], timings[2]) : null;
  if (metric === 'cold') return cold;
  if (metric === 'hot') return hot;
  return hot !== null && cold !== null ? (hot * SHARE.hot + cold * SHARE.cold) / (SHARE.hot + SHARE.cold) : null;
}

function relativeQueryTime(baseline, e, metric) {
  const fallback = MISSING_RESULT_PENALTY * Math.max(MISSING_RESULT_TIME, ...e.result.map((t) => selectRun(t, metric)));
  let acc = 0;
  let used = 0;
  baseline.forEach((runs, i) => {
    const base = selectRun(runs, metric);
    if (base === null || !Number.isFinite(base)) return;
    const curr = selectRun(e.result[i], metric) ?? fallback;
    acc += Math.log((CONSTANT_TIME_ADD + curr) / (CONSTANT_TIME_ADD + base));
    used++;
  });
  return used ? Math.exp(acc / used) : null;
}

const excludesCold = (e) => (e.tags ?? []).includes('in-memory') || (e.tags ?? []).includes('no-cold');
const excludesLoad = (e) => !(e.load_time >= 5) || (e.tags ?? []).includes('stateless') || (e.tags ?? []).includes('in-memory');
const excludesSize = (e) => !(e.data_size >= 1e9);

// Returns the entries in the default view with their Combined score, best (lowest) first.
export function scoreEntries(data) {
  const shown = data.filter(inDefaultView);
  if (!shown.length) return [];
  const numQueries = shown[0].result.length;
  const coldCandidates = shown.filter((e) => !excludesCold(e));
  const baseline = [...Array(numQueries).keys()].map((qi) => [0, 1, 2].map((run) =>
    Math.min(...(run === 0 ? coldCandidates : shown).map((e) => e.result[qi]?.[run]).filter((x) => x != null))));
  const minLoad = Math.min(...shown.filter((e) => !excludesLoad(e)).map((e) => e.load_time));
  const minSize = Math.min(...shown.filter((e) => !excludesSize(e)).map((e) => e.data_size));

  return shown.map((e) => {
    const noCold = excludesCold(e);
    const noLoad = excludesLoad(e);
    const noSize = excludesSize(e);
    let log = (noCold ? SHARE.cold + SHARE.hot : SHARE.hot) * Math.log(relativeQueryTime(baseline, e, 'hot'));
    if (!noCold) log += SHARE.cold * Math.log(relativeQueryTime(baseline, e, 'cold'));
    if (!noLoad) log += SHARE.load * Math.log(e.load_time / minLoad);
    if (!noSize) log += SHARE.size * Math.log(e.data_size / minSize);
    if (noLoad || noSize) log /= 1 - (noLoad ? SHARE.load : 0) - (noSize ? SHARE.size : 0);
    return { system: e.system, machine: e.machine, date: e.date, source: e.source, score: Math.exp(log) };
  }).sort((a, b) => a.score - b.score);
}

// mapping: { eloEngine: [clickbench system names] }. Rank is among systems, one row per system.
export function rankForEngines(scored, mapping) {
  const bestPerSystem = [];
  const seen = new Set();
  for (const s of scored) if (!seen.has(s.system)) { seen.add(s.system); bestPerSystem.push(s); }
  const rankOf = new Map(bestPerSystem.map((s, i) => [s.system, i + 1]));

  const engines = {};
  for (const [engine, systems] of Object.entries(mapping)) {
    const best = bestPerSystem.find((s) => systems.includes(s.system));
    if (best) engines[engine] = { ...best, rank: rankOf.get(best.system) };
  }
  return { systems: bestPerSystem.length, engines };
}

// The ClickBench matches (docs/elo/spec.md, "ClickBench matches"): one per reference machine, best
// entry per engine on that machine, ordered by Combined score; equal scores at two decimals tie.
export const CLICKBENCH_SOURCE = 'https://benchmark.clickhouse.com/';
export const REFERENCE_MACHINES = ['c6a.4xlarge', 'c8g.metal-48xl'];
const comment = (machine) => 'Run and published by ClickHouse. One flat table (web analytics hits), so no joins: it tests scans, '
  + `filters and aggregation. Only entries on the ${machine} machine, which leaves out cloud services.`;

export function clickbenchMatch(scored, mapping, id, machine) {
  const best = [];
  for (const [engine, systems] of Object.entries(mapping)) {
    const e = scored.filter((s) => s.machine === machine && systems.includes(s.system))
      .sort((a, b) => a.score - b.score)[0];
    if (e) best.push({ engine, ...e, rounded: e.score.toFixed(2) });
  }
  if (best.length < 2) return null;
  best.sort((a, b) => a.score - b.score || a.engine.localeCompare(b.engine));

  const ranking = [];
  for (let i = 0; i < best.length;) {
    let j = i;
    while (j + 1 < best.length && best[j + 1].rounded === best[i].rounded) j++;
    const group = best.slice(i, j + 1).map((b) => b.engine);
    ranking.push(group.length > 1 ? group : group[0]);
    i = j + 1;
  }
  const date = best.map((b) => b.date).sort().at(-1);
  return {
    id,
    date,
    source: CLICKBENCH_SOURCE,
    workload: 'ClickBench',
    scale: machine,
    ranking,
    comment: comment(machine),
    evidence: `ClickBench default view, Combined score (lower is better, ×1.00 = best of all entries), `
      + `${machine} only, best entry per product: `
      + best.map((b) => `${b.engine}: ${b.system} ×${b.rounded} (${b.date})`).join('; ')
      + `. Dated to the newest of these results; written by npm run clickbench, which updates this match while`
      + ` that month is the newest and then keeps it as the month's snapshot.`,
  };
}

const isClickbench = (m) => m.workload === 'ClickBench' && m.source === CLICKBENCH_SOURCE;
const monthOf = (m) => String(m.date ?? '').slice(0, 7);

// One ClickBench match per machine per month (docs/elo/spec.md, "ClickBench matches"). For each machine,
// build(id, machine) gives the current snapshot. Same month as the machine's newest match: replace it in
// place, keeping its id. Later month: append it with the next free id, keeping earlier months. Earlier
// month, or null (fewer than two engines): leave the machine's matches as they are.
// ClickBench matches for machines not in the list are removed.
export function upsertClickbenchMatches(matches, machines, build) {
  let out = matches.filter((m) => !isClickbench(m) || machines.includes(m.scale));
  for (const machine of machines) {
    let i = -1;
    out.forEach((m, k) => { if (isClickbench(m) && m.scale === machine && (i < 0 || m.date > out[i].date)) i = k; });
    const nextId = Math.max(0, ...out.map((m) => m.id)) + 1;
    const draft = build(nextId, machine);
    if (!draft) continue;
    if (i < 0 || monthOf(draft) > monthOf(out[i])) { out.push(draft); continue; }
    if (monthOf(draft) === monthOf(out[i])) out[i] = { ...draft, id: out[i].id };
  }
  return out;
}
