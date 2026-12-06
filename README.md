# SubWatch Local

[![CI](https://github.com/FrizenSQD/subwatch-local/actions/workflows/ci.yml/badge.svg)](https://github.com/FrizenSQD/subwatch-local/actions/workflows/ci.yml)
[![Node.js](https://img.shields.io/badge/Node.js-24%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Dependencies](https://img.shields.io/badge/dependencies-0-2E5B88)](#architecture)
[![PWA](https://img.shields.io/badge/PWA-Offline%20Ready-B84A2F)](#features)
[![License: MIT](https://img.shields.io/badge/License-MIT-A8741D.svg)](./LICENSE)

**Privacy-first, zero-backend local subscription tracker PWA for 2026** — built with strict TypeScript, native Node.js 24 compilation, and zero external dependencies.

Track AI assistants, cloud servers, developer tools, VPNs, streaming plans, and mobile storage in one browser-local ledger with multi-currency FX conversion, interactive SVG analytics, 7/30/90-day cashflow forecasting, and RFC 5545 `.ics` calendar reminder exports.

---

## Why SubWatch Local in 2026?

In 2026, an everyday individual or developer stack routinely spans 10–25 recurring bills across currencies and billing cycles — Claude, ChatGPT, Cursor, Copilot, Vercel, Hetzner, Mullvad VPN, Spotify, iCloud+, Linear, and Figma. Most commercial trackers require creating cloud accounts or handing bank credentials to third-party aggregators just to monitor your own recurring expenses.

**SubWatch Local** takes the opposite stance:

- **Zero backend, zero accounts, zero telemetry.** Every subscription, custom FX rate, and preference stays exclusively in your browser's `localStorage`.
- **Zero external npm dependencies.** Built directly with Node.js 24's native `module.stripTypeScriptTypes` and `node --test`, producing clean, inspectable browser ES modules.
- **Portable open formats.** Export recurring renewal alarms to Apple Calendar, Google Calendar, or Outlook via standards-compliant RFC 5545 `.ics`, open tables in spreadsheets via RFC 4180 `.csv`, or archive full state via schema-validated `.json`.

---

## Features

- **Rich Subscription Model**: Track name, provider, category (`AI`, `Cloud`, `DevTools`, `VPN`, `Streaming`, `Productivity`, `Other`), price, currency, billing cycle (`weekly`, `monthly`, `quarterly`, `yearly`), next billing date, auto-renew flag, trial end date, tags, notes, and active/paused status.
- **Multi-Currency Conversion (9 Currencies)**: Built-in support for `USD`, `EUR`, `GBP`, `RUB`, `JPY`, `CAD`, `AUD`, `CHF`, and `CNY` with editable local FX rates (no external API calls) and clean `Intl.NumberFormat` rendering.
- **Normalized Spend & Cashflow Analytics**:
  - Monthly normalized spend and 12-month annual run rate across mixed cycles and currencies.
  - Interactive **SVG Donut Chart** and **Category Breakdown Bars** (click any arc or bar to filter the ledger).
  - **7 / 30 / 90-day Cashflow Forecast** with SVG chart and exact charge counts.
  - **Smart Alerts**: Flags ending trials (`<= 7 days`), `unused`/`review`-tagged active plans, high-cost threshold breaches, upcoming manual renewals, and paused plans still marked auto-renew.
  - **Yearly Switch Savings**: Estimates annual savings from converting eligible monthly plans to annual billing.
- **Billing Schedule & RFC 5545 `.ics` Calendar Export**:
  - Chronological 30/90-day renewals and trial deadlines timeline with anchor-day month clamping (`Jan 31 -> Feb 28 -> Mar 31`).
  - Generates RFC 5545 `.ics` files with CRLF endings, UTF-8 75-octet line folding, text escaping, `RRULE` recurrence rules, and `VALARM` reminders (default 3 days before renewal + 1 day before trial end).
- **Local Backup, CSV Roundtrip & 1-Click 2026 Demo**:
  - Schema-validated `.json` backup/restore.
  - RFC 4180 `.csv` exporter and importer handling quoted commas, escaped quotes, multiline notes, and UTF-8 BOM.
  - One-click **2026 Demo Dataset** (12 realistic AI/Cloud/DevTools/VPN/Streaming subscriptions) for instant exploration.
- **Offline-Ready Editorial PWA**:
  - High-contrast dark (carbon slate) and light (warm archival paper) themes.
  - Installable `manifest.webmanifest` and offline Service Worker (`sw.js`) using relative paths — works identically on `localhost` and GitHub Pages subpaths.
  - Keyboard shortcuts: `/` to search, `N` to add a subscription, `Esc` to close dialogs.

---

## Installation & Quick Start

Requires **Node.js 24+** (or Node 22.18+ with native `stripTypeScriptTypes`). No `npm install` is needed.

```bash
git clone https://github.com/FrizenSQD/subwatch-local.git
cd subwatch-local

# 1. Compile TypeScript (src/) -> browser ES modules (dist/) + verify syntax
npm run build

# 2. Launch the local zero-dependency PWA server
npm start
```

Open **[http://127.0.0.1:4173](http://127.0.0.1:4173)** in your browser and click **Load Realistic 2026 Demo (12 Plans)** or add your first subscription.

### Deploying to GitHub Pages or Static Hosting

Because all HTML, manifest, Service Worker, and ES module paths in `dist/` are relative (`./`), you can upload the contents of `dist/` directly to GitHub Pages, Cloudflare Pages, Netlify, or any static file server without additional configuration.

---

## Usage Examples

### Local Dev Server Options

```bash
# Custom port or host
node scripts/serve.mjs --port 8080 --host 127.0.0.1

# Or via environment variables
PORT=8080 npm start
```

### Programmatic Core Usage (Node 24+ Native TypeScript)

All business logic lives in pure, framework-free TypeScript modules under `src/core/`:

```ts
import {
  DEFAULT_FX_RATES,
  DEFAULT_PREFERENCES,
  computeAnalyticsSummary,
  createDemoSubscriptions,
  generateIcsCalendar,
} from './src/core/index.ts';

const subscriptions = createDemoSubscriptions('2026-06-01');
const summary = computeAnalyticsSummary(
  subscriptions,
  { ...DEFAULT_PREFERENCES, baseCurrency: 'EUR' },
  DEFAULT_FX_RATES,
  '2026-06-01',
);

console.log(`Monthly: €${summary.monthlyTotal} | Annual: €${summary.annualTotal}`);
console.log(`Due next 7 days: €${summary.forecast.next7Days.totalInBase}`);

// Generate Apple/Google/Outlook calendar file with 3-day VALARM reminders
const icsContent = generateIcsCalendar(subscriptions, { reminderDaysBefore: 3 });
```

---

## Architecture

```text
subwatch-local/
├── public/                     # Static PWA assets copied verbatim to dist/
│   ├── icons/
│   │   ├── icon.svg            # Scalable app icon
│   │   └── icon-maskable.svg   # Adaptive maskable PWA icon
│   ├── index.html              # Semantic HTML5 PWA shell & modals
│   ├── manifest.webmanifest    # Relative-path PWA manifest
│   ├── styles.css              # Editorial dark/light CSS system
│   └── sw.js                   # Offline-first Service Worker
├── src/
│   ├── core/                   # Pure, DOM-free domain & calculation modules
│   │   ├── types.ts            # Models, category metadata, ISO date & tag guards
│   │   ├── currency.ts         # 9-currency FX engine, custom rates, Intl formatting
│   │   ├── calendar.ts         # Anchor-clamped projection & RFC 5545 .ics generator
│   │   ├── analytics.ts        # Cycle normalization, forecasts, alerts, yearly savings
│   │   ├── storage.ts          # LocalStorage adapter, JSON validator, RFC 4180 CSV, 2026 demo
│   │   └── index.ts            # Core barrel exports
│   ├── ui/
│   │   ├── charts.ts           # Pure SVG donut, category bars, and cashflow forecast renderers
│   │   └── formatters.ts       # HTML escaping, date & relative day formatters
│   └── app.ts                  # Zero-dependency PWA UI controller
├── scripts/
│   ├── build.mjs               # Node 24 stripTypeScriptTypes compiler + .ts->.js rewrite + node --check
│   └── serve.mjs               # Zero-dependency local HTTP static server (127.0.0.1:4173)
└── tests/                      # Native node --test automated test suite (26 tests)
    ├── currency.test.ts
    ├── analytics.test.ts
    ├── calendar.test.ts
    ├── storage.test.ts
    └── integration.test.ts
```

### Zero-Dependency Build Pipeline

1. `src/**/*.ts` uses strict TypeScript (`erasableSyntaxOnly`, `verbatimModuleSyntax`) with `.ts` relative specifiers so Node 24 runs tests directly against source files without a transpilation step.
2. `scripts/build.mjs` strips types via Node 24's built-in `node:module` `stripTypeScriptTypes`, rewrites relative `.ts` module specifiers to `.js` for native browser ES module loading, copies `public/` into `dist/`, and validates every emitted `.js` file using `node --check`.

---

## Running Tests

```bash
# Run the full test suite (unit + RFC 5545/4180 + build + HTTP smoke tests)
npm test

# Or run build + tests together
npm run check
```

---

## License

MIT License — Copyright (c) 2026 Timur Tugarin. See [LICENSE](./LICENSE) for details.
