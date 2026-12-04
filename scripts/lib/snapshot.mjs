// Default leaderboard view (first playground, all workloads), for Hugo to print into /rankings/
// so crawlers and no-JS readers see the standings and match log. The page's script redraws both on load.
import { computeRatings, leaderboard, sourceNote, PLAYGROUNDS } from '../../assets/js/elo.mjs';

// Same rounding as the page's fmtD (Math.abs(d).toFixed(0)), so printed and redrawn numbers agree.
const roundDelta = (d) => (Math.abs(d) < 0.5 ? 0 : Math.sign(d) * Number(Math.abs(d).toFixed(0)));

export function buildSnapshot(matches, engines) {
  const playgroundOf = Object.fromEntries(Object.entries(engines).map(([e, v]) => [e, v.playground]));
  const playground = PLAYGROUNDS[0];
  const result = computeRatings(matches, { playground, playgroundOf });
  const board = leaderboard(result.ratings).map((r) => ({
    engine: r.engine,
    rating: Math.round(r.rating),
    lastDelta: roundDelta(r.lastDelta),
    wins: r.wins, losses: r.losses, draws: r.draws,
    played: r.played,
    lastDate: r.lastDate,
  }));
  // Newest first, as the page lists them.
  const log = result.matches.slice().reverse().map((m) => ({
    id: m.id,
    label: m.scale ? `${m.workload} ${m.scale}` : m.workload,
    date: m.date,
    weight: m.weight.toFixed(2),
    ...(sourceNote(m) ? { sourceNote: sourceNote(m) } : {}),
    source: m.source,
    host: new URL(m.source).hostname.replace(/^www\./, ''),
    placings: m.placings.map((p) => ({ place: p.place, engine: p.engine, delta: roundDelta(m.deltas[p.engine]) })),
    ...(m.comment ? { comment: m.comment } : {}),
    ...(m.evidence ? { evidence: m.evidence } : {}),
  }));
  return { playground, matches: result.matches.length, board, log };
}
