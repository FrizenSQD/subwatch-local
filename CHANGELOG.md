# Changelog

All notable changes to **SubWatch Local** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-06-01

### Added
- **Core TypeScript Engine (`src/core/`)** with zero external dependencies:
  - Typed subscription, category, currency, FX rate, and user preference schemas (`types.ts`).
  - 9-currency FX converter (`USD`, `EUR`, `GBP`, `RUB`, `JPY`, `CAD`, `AUD`, `CHF`, `CNY`) with editable local rates and locale formatting (`currency.ts`).
  - Billing cycle normalizer (`weekly`, `monthly`, `quarterly`, `yearly`), category breakdown percentages, 7/30/90-day cashflow forecast, smart alerts (trials, unused tags, high-cost plans, manual renewals), and monthly-to-yearly switch savings estimator (`analytics.ts`).
  - Anchor-day clamped billing schedule projection and RFC 5545 `.ics` calendar generator with `RRULE`, `VALARM` reminders (3 days early by default), text escaping, CRLF endings, and 75-octet UTF-8 line folding (`calendar.ts`).
  - LocalStorage persistence, schema-validated JSON backup/restore, RFC 4180 CSV exporter/importer, and realistic 12-item 2026 demo dataset (`storage.ts`).
- **Offline-Ready Editorial PWA (`public/`, `src/app.ts`, `src/ui/`)**:
  - Refined dark (carbon slate) and light (warm paper) themes, KPI summary strip, interactive SVG donut chart, category breakdown bars, cashflow forecast SVG, 30/90-day renewals timeline, searchable/filterable ledger table, and Add/Edit/FX/Export modals.
  - Installable `manifest.webmanifest`, scalable SVG icons, and offline Service Worker (`sw.js`) compatible with both localhost and GitHub Pages.
- **Zero-Dependency Tooling & CI (`scripts/`, `.github/workflows/ci.yml`)**:
  - `scripts/build.mjs` using Node.js 24 native `stripTypeScriptTypes` and `node --check` verification across all emitted JS files.
  - `scripts/serve.mjs` lightweight local static server (`http://127.0.0.1:4173`).
  - 26 automated unit and integration tests executed via `node --test tests/*.test.ts`.
