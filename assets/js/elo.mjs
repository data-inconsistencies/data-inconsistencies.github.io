// Multiplayer ELO for analytics-engine benchmark "matches".
// Pure, dependency-free ES module: used by the /rankings/ page and by `node --test tests/`.
// See docs/elo/spec.md for the algorithm.

// halfLife is in years: a match's weight halves for every halfLife years it predates asOf.
// vendorWeight / clickbenchWeight: source factors (docs/elo/spec.md, "Source weight").
export const DEFAULTS = { k: 32, initial: 1500, halfLife: 2, vendorWeight: 0.6, clickbenchWeight: 0.8 };

// Workloads kept in matches.json but not rated or listed: too few reports to be worth a filter.
export const UNRATED_WORKLOADS = ['CH-benCHmark'];
const rated = (m) => !UNRATED_WORKLOADS.includes(m.workload);

const DAY_MS = 86400000;
const YEAR_DAYS = 365.25;

// Weight of a match dated `date` seen from `asOf` (both ISO dates). halfLife Infinity/0/null = no decay.
export function matchWeight(date, asOf, halfLife = DEFAULTS.halfLife) {
  if (!halfLife || !Number.isFinite(halfLife) || !asOf) return 1;
  const ageDays = (Date.parse(asOf) - Date.parse(date)) / DAY_MS;
  return ageDays > 0 ? Math.pow(0.5, ageDays / (halfLife * YEAR_DAYS)) : 1;
}

// Factor for who produced a match: its maker's own report when the vendor is ranked, ClickBench, or neither.
// Judged on the report's full ranking, before any playground cut.
export function sourceWeight(match, { vendorWeight = DEFAULTS.vendorWeight, clickbenchWeight = DEFAULTS.clickbenchWeight } = {}) {
  if (match.vendor && match.ranking.flat().includes(match.vendor)) return vendorWeight;
  if (match.workload === 'ClickBench') return clickbenchWeight;
  return 1;
}

// Match-log label for a reduced source weight, e.g. "Vendor-run (Polars): counts 3/5"; '' at full weight.
export function sourceNote(match) {
  const sw = match.sourceWeight ?? 1;
  if (sw >= 1) return '';
  const share = `counts ${Math.round(sw * 5)}/5`;
  if (match.workload === 'ClickBench') return `ClickBench: ${share}`;
  return match.vendor ? `Vendor-run (${match.vendor}): ${share}` : share;
}

export function expected(ra, rb) {
  return 1 / (1 + Math.pow(10, (rb - ra) / 400));
}

// Separate leagues: engines are only rated against engines in the same playground (data/elo/engines.json).
export const PLAYGROUNDS = ['Engines', 'Table formats'];

// Cut a ranking down to the engines in `keep`: empty tie groups disappear, so places renumber.
function keepOnly(ranking, keep) {
  return ranking
    .map((entry) => (Array.isArray(entry) ? entry.filter(keep) : keep(entry) ? entry : null))
    .filter((entry) => entry !== null && !(Array.isArray(entry) && entry.length === 0));
}

export function workloads(matches) {
  return [...new Set(matches.filter(rated).map((m) => m.workload))].sort();
}

// ranking: ["A", ["B","C"], "D"] -> [{engine:"A",place:1},{engine:"B",place:2},{engine:"C",place:2},{engine:"D",place:3}]
function places(ranking) {
  const out = [];
  ranking.forEach((entry, i) => {
    for (const engine of Array.isArray(entry) ? entry : [entry]) out.push({ engine, place: i + 1 });
  });
  return out;
}

const byDateThenId = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id - b.id);

export function computeRatings(allMatches, opts = {}) {
  const { k, initial, workload, halfLife, playground, playgroundOf = {}, vendorWeight, clickbenchWeight } = { ...DEFAULTS, ...opts };
  // Reference date: newest match in the whole file, so every workload view shares one clock.
  const asOf = opts.asOf ?? allMatches.reduce((max, m) => (m.date > max ? m.date : max), '');
  const ratings = {};
  const history = {};
  const matches = [];

  const sorted = allMatches
    .filter(rated)
    .filter((m) => !workload || workload === 'All' || m.workload === workload)
    .map((full) => {
      const m = { ...full, sourceWeight: sourceWeight(full, { vendorWeight, clickbenchWeight }) };
      if (!playground) return m;
      const inLeague = (e) => {
        if (!playgroundOf[e]) throw new Error(`Match ${m.id}: engine "${e}" has no playground`);
        return playgroundOf[e] === playground;
      };
      return { ...m, ranking: keepOnly(m.ranking, inLeague) };
    })
    .filter((m) => m.ranking.flat().length >= 2)
    .sort(byDateThenId);

  for (const match of sorted) {
    const players = places(match.ranking);
    const names = players.map((p) => p.engine);
    if (new Set(names).size !== names.length) {
      throw new Error(`Match ${match.id}: duplicate engine in ranking`);
    }
    for (const name of names) {
      ratings[name] ??= { engine: name, rating: initial, wins: 0, losses: 0, draws: 0, played: 0, lastDelta: 0, lastDate: null };
      history[name] ??= [];
    }

    const n = players.length;
    const before = Object.fromEntries(names.map((e) => [e, ratings[e].rating]));
    const deltas = Object.fromEntries(names.map((e) => [e, 0]));

    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const a = players[i], b = players[j];
        const s = a.place < b.place ? 1 : a.place > b.place ? 0 : 0.5;
        const e = expected(before[a.engine], before[b.engine]);
        deltas[a.engine] += s - e;
        deltas[b.engine] += 1 - s - (1 - e);
        const ra = ratings[a.engine], rb = ratings[b.engine];
        if (s === 1) { ra.wins++; rb.losses++; } else if (s === 0) { ra.losses++; rb.wins++; } else { ra.draws++; rb.draws++; }
      }
    }

    const weight = matchWeight(match.date, asOf, halfLife) * match.sourceWeight;
    const scale = n > 1 ? (weight * k) / (n - 1) : 0;
    for (const name of names) {
      const d = deltas[name] * scale;
      deltas[name] = d;
      const r = ratings[name];
      r.rating = before[name] + d;
      r.lastDelta = d;
      r.lastDate = match.date;
      r.played++;
      history[name].push({ date: match.date, id: match.id, rating: r.rating });
    }

    matches.push({ ...match, placings: players, before, deltas, weight });
  }

  return { ratings, history, matches };
}

export function leaderboard(ratings) {
  return Object.values(ratings).sort((a, b) => b.rating - a.rating || a.engine.localeCompare(b.engine));
}
