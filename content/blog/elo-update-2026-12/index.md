---
title: What moved in the analytics engine ELO rankings this month
date: 2026-12-03
summary: 'December 2026 update: new TPC-H and TPC-DS reports, ClickBench becomes a monthly snapshot, vendor benchmarks now count 3/5, and an honest note on why some engines moved without new results.'

authors:
  - alberttwong

tags:
  - elo-rankings
  - benchmarks
  - data-engineering
---
*Also published on [Medium](https://atwong.medium.com/what-moved-in-the-analytics-engine-elo-rankings-this-month-06049968e829).*

*Updated December 3: added Lakeserve's benchmark and the new source weighting (vendor reports count 3/5, ClickBench 4/5). Every number below, November's included, uses the new weights.*

Every month I go looking for new public benchmark reports on analytics engines and feed them into the [ELO leaderboard on this site](/rankings/). The idea is borrowed from chess: each report is a "match," every engine that finishes ahead of another takes rating points from it, and older reports count for less over time (a two-year half-life). It doesn't replace running your own workload, but it's a decent way to see which engines keep winning across many people's benchmarks instead of one vendor's.

Here's what changed between the end of November and today.

## New reports

**1. TPC-H at scale factor 30, five engines on one VM.** Firat Celik published a careful study of swapping Spark for something faster on a single node: an 8-vCPU VM with a 9 GB memory cap, data in MinIO on the same host, and two runs per query. Total time across all 22 queries:

- DuckDB 2.0.1: 55.3 s
- Sail 0.7.3: 72.0 s
- Polars 2.2.0: 72.6 s (added later in an update by Polars' creator)
- DataFusion Comet 1.2.0: 281.6 s
- Apache Spark 4.2.0: 440.1 s

All 22 answers agreed across engines. Sail and Polars are within 1% of each other here; on local files Sail leads more clearly, so the order holds. The report is also unusually open about what went wrong: Sail was killed for running out of memory on Q18 in some attempts, and Spark had frozen and failed attempts that had to be rerun. Raw data is on GitHub.

**2. TPC-H at scale factor 10 on a laptop.** A shorter post ran DuckDB 2.0.1 against Spark 4.3.0 on an Apple M4 Max with Parquet files: 2.4 s versus 42.1 s for all 22 queries, about 17x. The author checked row counts and spot-checked values, and both engines agreed. One laptop and no published raw data, so it's a lighter piece of evidence, and the match says so.

**3. Lakeserve's own TPC-H and TPC-DS benchmark.** [Lakeserve](https://contrastdb.com/lakeserve), an open-source engine for Iceberg tables, published [a benchmark](https://contrastdb.com/bench) against DuckDB, ClickHouse, Snowflake and Databricks: one 64-vCPU machine per engine (Snowflake Large and Databricks Medium sized to match), Iceberg tables in S3, warm runs. Total time for all queries:

- TPC-H at scale factor 100: Lakeserve 6.3 s, DuckDB 8.9 s, ClickHouse 24.8 s, Snowflake 26.6 s, Databricks 39.6 s
- TPC-H at scale factor 1000: Lakeserve 71.2 s, Snowflake 154.8 s, DuckDB 193.3 s, Databricks 199.4 s
- TPC-DS at scale factor 100: Lakeserve 26.8 s, DuckDB 27.7 s, Snowflake 114.5 s, Databricks 144.8 s, ClickHouse 190.4 s
- TPC-DS at scale factor 1000: Lakeserve 215.0 s, DuckDB 236.1 s, Snowflake 324.8 s, Databricks 503.8 s

It's a vendor benchmark and says so, but it's a careful one: raw per-query data and scripts are public, and it lists every failure (ClickHouse didn't finish at scale factor 1000 and rejects 9 TPC-DS queries). One open item: DuckDB's answers to 2 TPC-H queries at scale factor 1000 differ from Lakeserve's, and the authors haven't reviewed them yet. The report covers four scales and two hardware setups; I took only the single-machine runs at the two largest scales, so one vendor's report adds four matches, not sixteen.

I also checked BenchBox, which publishes many small benchmark runs. Nothing new there fell within the workloads I track this month.

## ClickBench is now a monthly snapshot

[ClickBench](https://benchmark.clickhouse.com/) is different from a blog post: it's a live leaderboard that keeps changing. Until now the site kept exactly one ClickBench match per machine and overwrote it on every refresh, so it never counted more than once.

That also meant losing history. So from this month, each refresh keeps **one ClickBench snapshot per machine per month**. A later refresh in the same month updates that month's snapshot; a new month adds a new one, and earlier months are never rewritten. The match log now shows how products' ClickBench order moves over time. November and December are both in, on both reference machines (c6a.4xlarge and the 192-core c8g.metal-48xl).

The trade-off is weight. Results that stay on the leaderboard now count again each month there's something newer, so ClickBench pulls harder on the ratings than before. There are now four snapshots in the match log, two per machine, and at ClickBench's new 4/5 weight (below) they count about as much as three independent reports.

## Vendor benchmarks now count 3/5

Adding Lakeserve raised a fair question: should a company's benchmark of its own product count as much as an independent one? I decided no. Each match now has a source weight on top of the age decay:

- **3/5** for a benchmark by the maker of one of the engines in it: its own blog or docs, a study it sponsored, a consultancy that sells it, or an analyst article written in its favour.
- **4/5** for ClickBench. ClickHouse runs it, but the scoring is public and the same for everyone and most entries are submitted by each system's own maker, so it's meant to be vendor neutral, with some bias.
- **5/5** for everything else: independent blogs, papers, BenchBox, and a vendor's benchmark that ranks only other companies' products.

The bias in a vendor report is mostly in where the vendor's own product lands; how it orders everyone else is usually fair. Twenty-two matches are tagged as vendor-run, from StarRocks, Polars, Lakeserve, esProc, ClickHouse, Exasol, Rockset, Kinetica, SingleStore, MySQL HeatWave, Onehouse Quanton and Apache Hudi. The match log shows the weight next to each one, e.g. "Vendor-run (Polars): counts 3/5". The 3/5 and 4/5 are judgment calls, not something derived, but they're better than either counting vendor reports in full or ignoring them.

## Who moved

Engines that climbed:

- **Lakeserve:** new, enters at #5 (1544), winning all four of its matches
- **LakeSail:** #16 → #8 (+10 points)
- **CedarDB:** #4 → #3 (+22), still unbeaten in all 49 of its head-to-head results
- **DataFusion:** #30 → #27 (+13)
- **ClickHouse:** #34 → #32 (+20)

Engines that slipped:

- **Databricks:** #29 → #33 (−23)
- **PostgreSQL:** #32 → #36 (−22)
- **Apache Spark:** stays last, now #37 (−22)
- **Trino:** #33 → #34 (−13)
- **Exasol:** #20 → #30 (−11)

At the top, **DuckDB** (1703) and **Polars** (1571) hold #1 and #2. CedarDB (1561) passes Snowflake (1559) for #3 by two points.

## Why they moved

This part matters, so I'll say it plainly. **ClickBench's order didn't change between November and December** on either machine. Most of the movement for ClickHouse, CedarDB, DataFusion and Exasol comes from ClickBench now counting once per month, not from anything those engines did differently.

The independent TPC-H reports are what moved LakeSail: on their own they took it from #16 to #8, and they also cost Spark and DataFusion Comet some points. Lakeserve's benchmark is what cost Databricks most of its 23 points, and Snowflake a few, even at 3/5 weight.

The new weighting changes the whole board a little, not just this month's moves. Engines that rank high mostly on their own reports lose the most, and engines that often lose in other vendors' reports win back a few points.

If you only want to know who's actually been winning new benchmarks this month: DuckDB and Sail in the two independent TPC-H reports, with Spark last in both, and Lakeserve in its own benchmark, with DuckDB a close second on TPC-DS.

## The usual caveats

- These ratings measure speed in published benchmarks, and many of those are run by vendors (which now count 3/5). They say nothing about price, features, operations or fit for your workload.
- Single-node results (like the two independent reports this month) favour single-node engines. Spark and Comet are built for clusters, so being slower on one VM isn't the whole story.
- Every match on the site links to its source and notes anything a reader should know: who ran it, what was left out, and any known defects.

## Help me find the next one

If you've published, or come across, a TPC-H, TPC-DS, SSB, Join Order Benchmark or CH-benCHmark comparison of analytics engines, send it my way. The full leaderboard and every match, with sources, are on the [rankings page](/rankings/).
