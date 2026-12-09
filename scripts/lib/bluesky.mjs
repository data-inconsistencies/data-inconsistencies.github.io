// Pure helpers for announcing new ELO matches on Bluesky (scripts/post-bluesky.mjs does the network part).
// No imports: tests load this without `npm ci`.

export const MAX_GRAPHEMES = 300; // app.bsky.feed.post text limit
export const DEFAULT_SITE = 'https://data-inconsistencies.github.io/';

const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' });
export const graphemeLength = (s) => [...segmenter.segment(s)].length;
const utf8Length = (s) => new TextEncoder().encode(s).length;

// The monthly ClickBench snapshots (scripts/lib/clickbench.mjs) are machine-written, not new reports.
const isClickbenchSnapshot = (m) => m.workload === 'ClickBench';

// Matches in `after` whose id is not in `before`, in file order. Edits to existing ids and ClickBench snapshots are ignored.
export function newMatches(before, after) {
  const seen = new Set((before ?? []).map((m) => m.id));
  return (after ?? []).filter((m) => !seen.has(m.id) && !isClickbenchSnapshot(m));
}

// One group per report: matches sharing a `source` URL, in order of first appearance.
export function groupByReport(matches) {
  const groups = new Map();
  for (const m of matches) {
    if (!groups.has(m.source)) groups.set(m.source, []);
    groups.get(m.source).push(m);
  }
  return [...groups.values()];
}

const tiers = (ranking) => ranking.map((t) => (Array.isArray(t) ? t : [t]));
const rankingKey = (ranking) => JSON.stringify(tiers(ranking));
const uniq = (xs) => [...new Set(xs)];

// "1st > 2nd = 2nd > 3rd", keeping the first `kept` places; "…" marks the cut.
function renderRanking(t, kept = t.length) {
  const shown = t.slice(0, kept).map((tier) => tier.join(' = ')).join(' > ');
  return kept < t.length ? `${shown} > …` : shown;
}

// Matches with the same ranking share a line ("SSB, TPC-H · SF 0.1: A > B"), keeping file order.
function rankingLines(group) {
  const lines = new Map();
  for (const m of group) {
    const key = rankingKey(m.ranking);
    if (!lines.has(key)) lines.set(key, { tiers: tiers(m.ranking), matches: [] });
    lines.get(key).matches.push(m);
  }
  return [...lines.values()].map(({ tiers: t, matches }) => {
    const workloads = uniq(matches.map((m) => m.workload)).join(', ');
    const scales = uniq(matches.map((m) => m.scale).filter(Boolean)).join(', ');
    return { label: scales ? `${workloads} · ${scales}` : workloads, tiers: t, kept: t.length };
  });
}

// Short display text for a link: host + path without the scheme, cut to `max` graphemes.
export function displayUrl(url, max = 40) {
  const bare = url.replace(/^https?:\/\//, '').replace(/^www\./, '');
  const chars = [...segmenter.segment(bare)].map((s) => s.segment);
  return chars.length <= max ? bare : `${chars.slice(0, max - 1).join('')}…`;
}

// Build { text, facets } for one report. Links are shortened in the text; facets carry the full URLs.
export function formatPost(group, { site = DEFAULT_SITE, max = MAX_GRAPHEMES } = {}) {
  const rankingsUrl = new URL('rankings/', site).href;
  const vendors = uniq(group.map((m) => m.vendor).filter(Boolean));
  const head = `New on the query-engine ELO rankings${vendors.length ? ` (vendor-run by ${vendors.join(', ')})` : ''}:`;
  const links = [
    ['Source', group[0].source],
    ['Rankings', rankingsUrl],
  ];
  const tail = links.map(([label, url]) => `${label}: ${displayUrl(url)}`).join('\n');

  let lines = rankingLines(group);
  let dropped = 0;
  const body = () => {
    const out = lines.map((l) => `${l.label}: ${renderRanking(l.tiers, l.kept)}`);
    if (dropped) out.push(`…and ${dropped} more`);
    return out.join('\n');
  };
  const text = () => `${head}\n\n${body()}\n\n${tail}`;

  // Shorten the longest ranking line first, down to its winner; then drop whole lines from the end.
  const width = (l) => graphemeLength(`${l.label}: ${renderRanking(l.tiers, l.kept)}`);
  while (graphemeLength(text()) > max) {
    const longest = lines.filter((l) => l.kept > 1).sort((a, b) => width(b) - width(a))[0];
    if (longest) longest.kept -= 1;
    else if (lines.length > 1) { lines = lines.slice(0, -1); dropped += 1; }
    else break;
  }
  let out = text();
  if (graphemeLength(out) > max) {
    // Last resort (a huge tie or label): cut the ranking text itself, keeping the links intact.
    const room = max - graphemeLength(`${head}\n\n\n\n${tail}`) - 1;
    const cut = [...segmenter.segment(body())].slice(0, Math.max(0, room)).map((s) => s.segment).join('');
    out = `${head}\n\n${cut}…\n\n${tail}`;
  }

  // Facet offsets are UTF-8 byte offsets into the final text.
  const facets = [];
  let from = out.length - tail.length;
  for (const [label, url] of links) {
    const shown = displayUrl(url);
    const start = out.indexOf(shown, out.indexOf(`${label}: `, from) + label.length + 2);
    const byteStart = utf8Length(out.slice(0, start));
    facets.push({
      index: { byteStart, byteEnd: byteStart + utf8Length(shown) },
      features: [{ $type: 'app.bsky.richtext.facet#link', uri: url }],
    });
    from = start + shown.length;
  }
  return { text: out, facets };
}

// All posts for a change to matches.json.
export function postsFor(before, after, opts) {
  return groupByReport(newMatches(before, after)).map((g) => ({ ids: g.map((m) => m.id), ...formatPost(g, opts) }));
}
