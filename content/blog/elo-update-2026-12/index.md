---
title: What moved in the analytics engine ELO rankings this month
date: 2026-12-03
summary: 'December 2026 update: two new TPC-H reports, ClickBench becomes a monthly snapshot, and an honest note on why some engines moved without new results.'

authors:
  - alberttwong

tags:
  - elo-rankings
  - benchmarks
  - data-engineering
---
*Also published on [Medium](https://atwong.medium.com/what-moved-in-the-analytics-engine-elo-rankings-this-month-06049968e829).*

Every month I go looking for new public benchmark reports on analytics engines and feed them into the [ELO leaderboard on this site](/rankings/). The idea is borrowed from chess: each report is a "match," every engine that finishes ahead of another takes rating points from it, and older reports count for less over time (a two-year half-life). It doesn't replace running your own workload, but it's a decent way to see which engines keep winning across many people's benchmarks instead of one vendor's.

Here's what changed between the end of November and today.

## Two new TPC-H reports

**1. TPC-H at scale factor 30, five engines on one VM.** Firat Celik published a careful study of swapping Spark for something faster on a single node: an 8-vCPU VM with a 9 GB memory cap, data in MinIO on the same host, and two runs per query. Total time across all 22 queries:

- DuckDB 2.0.1: 55.3 s
- Sail 0.7.3: 72.0 s
- Polars 2.2.0: 72.6 s (added later in an update by Polars' creator)
- DataFusion Comet 1.2.0: 281.6 s
- Apache Spark 4.2.0: 440.1 s

All 22 answers agreed across engines. Sail and Polars are within 1% of each other here; on local files Sail leads more clearly, so the order holds. The report is also unusually open about what went wrong: Sail was killed for running out of memory on Q18 in some attempts, and Spark had frozen and failed attempts that had to be rerun. Raw data is on GitHub.

**2. TPC-H at scale factor 10 on a laptop.** A shorter post ran DuckDB 2.0.1 against Spark 4.3.0 on an Apple M4 Max with Parquet files: 2.4 s versus 42.1 s for all 22 queries, about 17x. The author checked row counts and spot-checked values, and both engines agreed. One laptop and no published raw data, so it's a lighter piece of evidence, and the match says so.

I also checked BenchBox, which publishes many small benchmark runs. Nothing new there fell within the workloads I track this month.

## ClickBench is now a monthly snapshot

[ClickBench](https://benchmark.clickhouse.com/) is different from a blog post: it's a live leaderboard that keeps changing. Until now the site kept exactly one ClickBench match per machine and overwrote it on every refresh, so it never counted more than once.

That also meant losing history. So from this month, each refresh keeps **one ClickBench snapshot per machine per month**. A later refresh in the same month updates that month's snapshot; a new month adds a new one, and earlier months are never rewritten. The match log now shows how products' ClickBench order moves over time. November and December are both in, on both reference machines (c6a.4xlarge and the 192-core c8g.metal-48xl).

The trade-off is weight. Results that stay on the leaderboard now count again each month there's something newer, so ClickBench pulls harder on the ratings than before. It started this month: ClickBench went from counting like two reports to about four.

## Who moved

Engines that climbed:

- **LakeSail:** #16 → #8 (+11 points)
- **CedarDB:** #4 → #3 (+27), still unbeaten in all 49 of its head-to-head results
- **DataFusion:** #30 → #23 (+17)
- **ClickHouse:** #33 → #29 (+30)

Engines that slipped:

- **Exasol:** #17 → #30 (−14)
- **PostgreSQL:** #32 → #35 (−26)
- **Apache Spark:** stays last at #36 (−24)
- **Trino:** stays at #34 (−14)

At the top, **DuckDB** (1710) and **Polars** (1586) hold #1 and #2. CedarDB passes Snowflake for #3 by just two points.

## Why they moved

This part matters, so I'll say it plainly. **ClickBench's order didn't change between November and December** on either machine. Most of the movement for ClickHouse, CedarDB, DataFusion and Exasol comes from ClickBench now counting once per month, not from anything those engines did differently.

The new TPC-H reports are what moved LakeSail. On their own they took it from #16 to #8, and they also cost Spark and DataFusion Comet some points.

If you only want to know who's actually been winning new benchmarks this month, the answer is DuckDB and Sail on TPC-H, with Spark last in both reports.

## The usual caveats

- These ratings measure speed in published benchmarks, and many of those are run by vendors. They say nothing about price, features, operations or fit for your workload.
- Single-node results (like both reports this month) favour single-node engines. Spark and Comet are built for clusters, so being slower on one VM isn't the whole story.
- Every match on the site links to its source and notes anything a reader should know: who ran it, what was left out, and any known defects.

## Help me find the next one

If you've published, or come across, a TPC-H, TPC-DS, SSB, Join Order Benchmark or CH-benCHmark comparison of analytics engines, send it my way. The full leaderboard and every match, with sources, are on the [rankings page](/rankings/).
