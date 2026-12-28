# CLAUDE.md

Hugo Blox (Tailwind v4, `github.com/HugoBlox/kit/modules/blox`) landing site, deployed to GitHub Pages by `.github/workflows/publish.yaml`.

## Commands
- Test ELO engine: `npm test` (node:test, no deps; needs Node 22+)
- Build: `npm ci` once (Tailwind CLI + preact for the theme), then `hugo --gc --minify` — CI pins Hugo
  **0.170.1**, the standard (non-extended) build, in `.github/workflows/publish.yaml`, `netlify.toml` and
  `hugoblox.yaml` — keep all three in step. Use `build:`, never the removed `_build:`, in front matter.
- Theme config is HugoBlox schema v2: everything under `hugoblox:` in `config/_default/params.yaml`
  (logo = `assets/media/logo.png`). `security.exec.allow` must keep `tailwindcss` (Hugo ≥0.165 dropped it).
  `layouts/_partials/functions/process_responsive_image.html` overrides a theme bug (images narrower than
  400px) — drop it once upstream fixes that.
- SEO: `layouts/_partials/blox/preact-wrapper.html` overrides the theme's (blox v0.12.0) to print a hidden text copy of
  each Preact block (hero H1 etc.) for crawlers; `hooks/body-end/seo-fallback.html` removes it after render. Re-copy
  the theme file when bumping blox. Tag/category pages are `private` (noindex, out of sitemap) via the cascade in hugo.yaml.
  /rankings/ lastmod (sitemap.xml, JSON-LD `dateModified`) is `updated` in the snapshot — the newest commit touching its
  data, page or `elo.mjs` — via `layouts/_partials/functions/lastmod.html`; `layouts/sitemap.xml` and
  `layouts/_partials/jsonld/webpage.html` are theme copies that call it (re-copy them too when bumping blox).
  `layouts/_partials/jsonld/article.html` overrides the theme's so blog posts list all authors by the names in
  `content/authors/`. `layouts/sitemap.xml` also adds /landscape/ (published from its own repo). Share image for pages without
  a featured one: `assets/media/sharing.png` (1200x630). `seo.title` in front matter = shorter search title, H1 unchanged.
- Preview: `hugo server`

## ELO rankings
- Data: `data/elo/matches.json` (one object per benchmark report; `ranking` is 1st → last, nested array = tie).
  Every match needs a unique `id`, ISO `date`, public `source` URL, and `workload`. Set `vendor` (a ranked engine) when its
  maker ran or paid for the report: it counts 3/5, ClickBench 4/5, everything else 5/5 (`sourceWeight` in `elo.mjs`).
- Adding a match by hand: steps in `CONTRIBUTING.md`, rules for the order in "How to rank a report" in `docs/elo/finding-matches.md`
  (the one place for them; `buildPrompt` in `candidates.mjs` carries a short version, keep it in step). `npm run add-matches -- <file>` merges candidates.
- Engine: `assets/js/elo.mjs` — pure ES module shared by the page and the tests. Keep it dependency-free.
- Page: `content/rankings/index.md` + `layouts/rankings/single.html` (ratings computed client-side). For crawlers,
  `npm run snapshot` (`scripts/lib/snapshot.mjs`) writes the default view to `data/elo/snapshot.json` (gitignored) and
  Hugo prints it into the table and match log; publish.yaml and netlify.toml run it before `hugo`. Without it the table starts empty.
- Spec / intent / plan: `docs/elo/`. Change the spec before changing the algorithm.
- Discovery: `npm run find-matches` (dry run) / `-- --write` asks Claude to find new reports; needs
  `ANTHROPIC_API_KEY`. Helpers in `scripts/lib/candidates.mjs` stay pure (tests import them without
  `npm ci`). Run by hand monthly (runbook `docs/elo/finding-matches.md`); `.github/workflows/monthly-reminder.yaml`
  emails the committers via an assigned issue and refreshes ClickBench. New name variants go in
  `data/elo/aliases.json`.
- ClickBench column: `npm run clickbench` rewrites `data/elo/clickbench.json` (no key needed);
  `scripts/lib/clickbench.mjs` ports ClickBench's default "Combined" ranking — re-check it against
  benchmark.clickhouse.com if their index.html scoring changes. Product → ClickBench systems mapping:
  `data/elo/clickbench-map.json` (add an entry when a new ELO engine appears).
  It also keeps one `ClickBench` match per machine in `REFERENCE_MACHINES` (c6a.4xlarge, c8g.metal-48xl; `scale` = machine)
  per month (month of its newest result date) in `matches.json`, as a snapshot history: a refresh replaces the current
  month's match in place with the same id, and a new month appends one; earlier months are never rewritten.
  Don't add ClickBench matches by hand.
- Bluesky: `.github/workflows/bluesky-new-matches.yaml` posts one Bluesky post per new report (new match ids grouped by
  `source`; ClickBench snapshots skipped) when `matches.json` changes on main. Text/facets/diff in `scripts/lib/bluesky.mjs`
  (pure, tests in `tests/bluesky.test.mjs`); `npm run bluesky -- --head <rev> --dry-run` previews. Secrets `BLUESKY_HANDLE`,
  `BLUESKY_APP_PASSWORD`; without them it only prints. More than 5 new reports in one push is not posted (`--max-reports`);
  post such a batch by hand with the workflow's `max_reports` input.
- Benchmark descriptions under the workload buttons: `data/elo/workloads.json` (a test fails if a workload has none).
- Product links: `data/elo/engines.json` (url, one-line `description`, `bestFor` use case and `playground` per engine; a test fails if an ELO engine or field is missing). `playground` (`Engines` | `Table formats`, list in `PLAYGROUNDS` in `elo.mjs`) puts the engine in a separate league; set it when adding an engine. `kind` (one of `data/elo/kinds.json`) files it under "Rankings by type" (OLAP database, data warehouse, SQL query engine, dataframe library, …). Shown as the "What it is" / "Best for" leaderboard columns.
  Engine names on /rankings/ link there and send GA4 event `engine_click`
  (engine, link_url, link_location, workload_filter). GA is `G-GV8QDDVB6Q` in params.yaml and only
  loads in production builds, not `hugo server`.
- Google Analytics starts on page load (`assets/js/analytics.mjs`, tests in `tests/analytics.test.mjs`; the partial
  `layouts/_partials/blox-analytics/services/google_analytics.html` overrides the theme's). It only loads in production
  builds, so `window.gtag` may not exist: check it before sending an event.
- Brevo starts on page load (`assets/js/brevo.mjs`, tests in `tests/brevo.test.mjs`).
- No cookie banner: CookieHub was removed (its account only allowed the old domain, so it never started here and GA never loaded).
- WebMCP: `assets/js/webmcp.mjs` defines the agent tools on /rankings/ (tests in `tests/webmcp.test.mjs`, spec section
  in `docs/elo/spec.md`). Keep it import-free; bad input returns `{error}`, never throws; view changes go through
  `setView()` in `single.html`. Chrome origin-trial token: `webmcp.originTrialToken` in params.yaml (empty = flag only).
- Comments: GitHub Discussions via giscus (`comments` in params.yaml; thread repo `data-inconsistencies/website-comments`),
  only on pages with `commentable: true`. `layouts/_partials/comments/giscus.html` overrides the theme's partial so the
  widget follows the light/dark toggle.
- Use canonical engine names (`ClickHouse`, `Apache Spark`, `Trino`, `DataFusion`) — a new spelling creates a new player.

## Conventions
- Bug in the engine: add a failing test in `tests/elo.test.mjs` first, then fix.
- Run `npm test` and a pinned-Hugo build before calling work done.
