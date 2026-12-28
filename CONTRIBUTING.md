# Contributing a benchmark report

The [rankings](https://data-inconsistencies.github.io/rankings/) are built from public benchmark reports.
Each report is one or more matches in `data/elo/matches.json`. These steps work for people and for coding
agents. No API key is needed, only Node 22 or newer.

## What qualifies

- The report is public, and compares at least two analytics engines on TPC-H, TPC-DS, SSB, the Join Order
  Benchmark or a similar analytics benchmark.
- It gives a clear overall order. Reports by an engine's own maker are welcome; they count 3/5.
- Older reports are welcome too: use their original date.
- Don't add results from benchmark.clickhouse.com. A script imports those.

## Add a match

1. Read the report itself, not a summary or search result.
2. Work out the order with [How to rank a report](docs/elo/finding-matches.md#how-to-rank-a-report). It
   covers cold and warm runs, failed queries, ties, hand-written plans and new engines.
3. Save the match as `candidates.json` in the repo root (don't commit it):

   ```json
   [
     {
       "date": "2026-11-27",
       "source": "https://example.com/benchmark",
       "workload": "TPC-H",
       "scale": "SF 100",
       "ranking": ["DuckDB", ["Polars", "DataFusion"], "Trino"],
       "vendor": "",
       "comment": "Run on one laptop. Trino used its default settings.",
       "evidence": "Results table, total of 22 queries: DuckDB 2.0.1 10.1 s, Polars 2.2.0 and DataFusion 55 14.0 s, Trino 484 40.2 s."
     }
   ]
   ```

   | Field | What to put in it |
   |---|---|
   | `date` | Publication date, `YYYY-MM-DD` |
   | `source` | Public link to the report |
   | `workload` | `TPC-H`, `TPC-DS`, `SSB`, `Join Order Benchmark`, or the benchmark's name |
   | `scale` | Data size, such as `SF 100`; leave empty if not stated |
   | `ranking` | Fastest first; engines in an inner list tie. Use the names already in `data/elo/engines.json` |
   | `vendor` | The ranked engine whose maker ran, published or paid for the report; empty if independent |
   | `comment` | What visitors should know, at most 280 characters: who ran it, what was left out, known problems |
   | `evidence` | The table or figure you used, with versions and numbers, so others can check the order |

4. Add it to the data. This assigns the id, fixes engine names and skips duplicates:

   ```bash
   npm run add-matches -- candidates.json
   ```

5. If an engine is new, add it to `data/elo/engines.json` with all the fields the other entries have. If
   it is only a new spelling of an existing engine, add the spelling to `data/elo/aliases.json` instead.
6. Run `npm test`.
7. Open a pull request that lists each match with its source and order, and any judgement calls. A
   maintainer checks every match against its source before merging.

If you'd rather not open a pull request, post the link in the discussion on the
[rankings page](https://data-inconsistencies.github.io/rankings/#discussion).

How ratings are calculated is in [docs/elo/spec.md](docs/elo/spec.md).
