# Finding new ELO matches (monthly, by hand)

To add a single report you already have, start with [CONTRIBUTING.md](../../CONTRIBUTING.md).

A GitHub issue labelled `elo-reminder` is opened on the 1st of each month and assigned to the
committers (`.github/workflows/monthly-reminder.yaml`). Use this runbook to answer it.

## Option A: the script (needs an Anthropic API key)

```bash
npm ci
ANTHROPIC_API_KEY=sk-ant-... npm run find-matches           # dry run: prints candidates
ANTHROPIC_API_KEY=sk-ant-... npm run find-matches -- --write # appends them to data/elo/matches.json
```

The script asks Claude (Opus 5.5, with web search and fetch) for reports newer than the newest
match, then validates them with `scripts/lib/candidates.mjs` (canonical engine names, duplicate
check on URL + workload + date, basic validation). Each added match carries an `evidence` note.

## Option B: Claude Code (no API key)

Open this repo in Claude Code and ask:

> Follow docs/elo/finding-matches.md: search for public benchmark reports published after the
> newest match in data/elo/matches.json, read each one, and add the valid ones through
> mergeCandidates in scripts/lib/candidates.mjs.

What it should do, and what to check it did:

1. Search for TPC-H, TPC-DS, SSB, Join Order Benchmark (JOB) and ClickBench-style
   comparisons of analytics engines published after the newest `date` in
   `data/elo/matches.json`. Include pages republished with new results. Skip
   benchmark.clickhouse.com itself: `npm run clickbench` keeps its monthly snapshot matches.
2. Read each report (not search snippets). Record `date`, `source`, `workload`, `ranking` (fastest
   first; nested array = tie) and one sentence of `evidence` naming the table or figure used.
   Set `vendor` to the ranked engine whose maker ran, published or paid for the report (its own blog or
   docs, a sponsored study, a consultancy that sells it, an analyst article written in its favour); leave it out for independent reports. It makes
   the match count 3/5 (spec, "Source weight").
   Add a `comment` (at most 280 characters, shown to visitors) when a reader should know something:
   vendor-run, engines or queries left out, different hardware, known defects.
   - Skip CH-benCHmark: too few reports to be worth a filter. Its one recorded match stays in
     `matches.json` but is not rated (`UNRATED_WORKLOADS` in `elo.mjs`).
   - JOB means all 113 queries. Skip JOB-light, JOB-Complex, CEB, single-variant subsets, and papers
     that swap optimizers inside one engine.
   - BenchBox (`https://benchbox.dev/results/query?benchmark=tpch`, also `ssb`, `tpcds`, `joinorder`) is a
     list of runs, not a report. One match = all runs of one benchmark at one scale on one run date,
     when at least two engines ran. Leave out a scale when all its engines (the same set, or a subset)
     are also in one larger-scale match that day, in the same order; a different order is a match. Rank by the list's "Geomean latency" column. Set `scale` (`SF 1`) and
     use `...?benchmark=tpch&sf=1.0` as `source`. Leave out runs that did not finish every query
     ("Partial pass", or a valid query count below 22 / 13 / 103 / 113) and DuckLake (same engine as DuckDB).
     Keep runs BenchBox marks defective, unofficial or unvalidated, and say so in `comment`, as well as
     when the machines differ. Read every page, sorted by the Result ID column: sorted by date, paging
     repeats some runs and hides others.
3. Decide the order with "How to rank a report" below. Skip reports with no clear overall order. When results are only in images, use the raw data if
   the authors publish it, or skip.
4. Run the candidates through `mergeCandidates(existing, candidates, { aliases })` from
   `scripts/lib/candidates.mjs`, append the `added` entries and remove the
   `superseded` ids. Never hand-edit ids.
5. `npm test`, then open a PR listing each match and any judgement calls.

## How to rank a report

These rules decide the cases where two people could read the same report differently. Some matches added
before December 2026 don't follow them; follow the rules, not those matches.

1. **Metric.** Use the report's own headline measure (total time, geometric mean, or whatever it
   summarizes with). If it has none, use the total time over all queries. If another measure gives a
   different order, say so in `comment`.
2. **Cold or warm.** Use the one the report leads with: its headline, or the column its main table is
   sorted by. If it treats both equally, use warm. If the other gives a different order, say so in
   `comment` or `evidence`.
3. **One configuration per engine.** Use the one in the report's main comparison; if that is unclear,
   the default settings. Prefer a released version over a development build. If only a development build
   was tested, use it and name the build in `evidence`.
4. **SQL and hand-written plans.** If an engine was run both ways, rank its SQL result. A result from
   queries written in the engine's public API (such as Polars LazyFrames) counts when there is no SQL
   result; say so in `comment`. Leave out an engine whose plans were built only for the benchmark and
   can't be used for other queries.
5. **Queries that failed.** Leave out an engine that finished less than 90% of the benchmark's queries.
   If every remaining engine finished at least 90%, rank them on the queries they all finished, and give
   the number in `comment`. A list of separate runs (rule 6) is stricter: use only complete runs.
6. **Separate runs.** Combine runs into one match only when they share the benchmark, scale, data, test
   program, machine size and run date. Never combine different reports. If an engine ran more than once
   that day and the order depends on which run you pick, skip the match. A report that itself combines
   runs from several days can be used as published; say so in `comment`.
7. **Several scales.** Add the largest scale. Add a smaller one as its own match only when its order
   differs or it has an engine the larger one lacks (`mergeCandidates` drops the rest). Set `scale` on each.
8. **Ties.** Record a tie only when the report calls the engines equal, their results are the same as
   printed, or the gap is within the noise the report states. A small gap is not a tie, and neither is a
   different order by another measure: mention those in `comment`.
9. **Withdrawn or provisional results.** Leave out results the publisher has withdrawn, and don't fill the
   gap with numbers from another run. Results the publisher is still rechecking can be used if `comment`
   says so. When the page is republished with new results, add that as a new match with the new date.
10. **Date.** Use the publication date. If the page has none, use the date of the commit that added the
    results, then the release date of the newest version tested, and say which in `evidence`.
11. **New engines.** Add an engine when people outside the project can get it and run their own queries on
    it, and it has a public page to link to. Alpha versions are fine. Don't add forks, experimental
    branches, or a product that runs another ranked engine unchanged (DuckLake counts as DuckDB).

When you leave out an engine that the report tested, name it and give the reason in `comment`, above all
if it finished first. If these rules don't settle a case, choose, and list it as a judgement call in the PR.

## Before merging (either option)

- Open every source and confirm the date, workload and finishing order.
- Check the order against "How to rank a report", and that `evidence` names the configuration used.
- New spelling of an engine name? Add it to `data/elo/aliases.json` instead of creating a new player.
- New engine? Add its product URL, `description`, `bestFor` and `kind` to `data/elo/engines.json` (a test fails otherwise) and, if it is
  on ClickBench, its systems to `data/elo/clickbench-map.json`.
- Close the month's `elo-reminder` issue.
