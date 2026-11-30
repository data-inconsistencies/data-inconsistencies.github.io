// Default leaderboard view (first playground, all workloads), for Hugo to print into /rankings/
// so crawlers and no-JS readers see the standings. The page's script redraws it on load.
import { computeRatings, leaderboard, PLAYGROUNDS } from '../../assets/js/elo.mjs';

export function buildSnapshot(matches, engines) {
  const playgroundOf = Object.fromEntries(Object.entries(engines).map(([e, v]) => [e, v.playground]));
  const playground = PLAYGROUNDS[0];
  const result = computeRatings(matches, { playground, playgroundOf });
  const board = leaderboard(result.ratings).map((r) => ({
    engine: r.engine,
    rating: Math.round(r.rating),
    lastDelta: Math.round(r.lastDelta),
    wins: r.wins, losses: r.losses, draws: r.draws,
    played: r.played,
    lastDate: r.lastDate,
  }));
  return { playground, matches: result.matches.length, board };
}
