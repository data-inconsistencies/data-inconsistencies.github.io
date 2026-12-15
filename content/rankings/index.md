---
title: "Analytics Engine ELO Rankings: OLAP Databases, Data Warehouses & Query Engines"
summary: Which analytics engine is fastest? ELO rankings of ClickHouse, DuckDB, Snowflake, Spark, Trino and other OLAP engines, built from every public benchmark.
# Search and share title; the H1 keeps the full one above, which search results would cut off.
seo:
  title: "Analytics Engine ELO Rankings: OLAP & Data Warehouses"
type: rankings
layout: single
commentable: true
date: 2025-07-01
---

Benchmarks lie. But if we collect all of them, a clearer picture emerges. Each public
benchmark report (TPC-H, TPC-DS, SSB, Join Order Benchmark, …) is a **match**:
sometimes 1-on-1, sometimes a 4- or 6-way battle. Every engine starts at **1500**, and the
ratings update after each match, oldest first. Older reports count for less: a match's weight halves every two years.

**Analytics engine = OLAP engine.** We use the terms interchangeably: OLAP (online analytical processing)
databases, data warehouses, SQL query engines and dataframe libraries that run large scans, joins and
aggregations. Transactional (OLTP) databases appear only when a benchmark puts them against OLAP engines.
See the [rankings by type](#by-type) for each kind on its own.
