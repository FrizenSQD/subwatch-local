import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeAnalyticsSummary } from '../src/core/analytics.ts';
import { DEFAULT_FX_RATES } from '../src/core/currency.ts';
import {
  DEFAULT_PREFERENCES,
  createDemoSubscriptions,
} from '../src/core/storage.ts';
import {
  renderCashflowForecastSvg,
  renderCategoryBarsHtml,
  renderDonutChartSvg,
} from '../src/ui/charts.ts';
import { escapeHtml, formatRelativeDays } from '../src/ui/formatters.ts';
import { buildProject } from '../scripts/build.mjs';
import { createStaticServer } from '../scripts/serve.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

function collectFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectFiles(full));
    } else {
      out.push(full);
    }
  }
  return out;
}

describe('UI SVG charts and build/PWA smoke checks', () => {
  it('renders interactive SVG donut, category bars, and cashflow forecast chart safely', () => {
    const subs = createDemoSubscriptions('2026-06-01');
    const summary = computeAnalyticsSummary(
      subs,
      DEFAULT_PREFERENCES,
      DEFAULT_FX_RATES,
      '2026-06-01',
    );

    const donut = renderDonutChartSvg({
      items: summary.categoryBreakdown,
      totalMonthly: summary.monthlyTotal,
      baseCurrency: 'USD',
      theme: 'dark',
      selectedCategory: 'ALL',
    });
    assert.ok(donut.includes('<svg'));
    assert.ok(donut.includes('data-category="AI"'));
    assert.ok(donut.includes('Monthly Total'));

    const bars = renderCategoryBarsHtml({
      items: summary.categoryBreakdown,
      totalMonthly: summary.monthlyTotal,
      baseCurrency: 'USD',
      theme: 'light',
      selectedCategory: 'AI',
    });
    assert.ok(bars.includes('is-selected'));
    assert.ok(bars.includes('AI &amp; LLMs'));

    const forecastSvg = renderCashflowForecastSvg(summary.forecast, 'USD');
    assert.ok(forecastSvg.includes('7 Days'));
    assert.ok(forecastSvg.includes('30 Days'));
    assert.ok(forecastSvg.includes('90 Days'));

    // Empty state renders cleanly
    const emptyDonut = renderDonutChartSvg({
      items: [],
      totalMonthly: 0,
      baseCurrency: 'USD',
      theme: 'dark',
      selectedCategory: 'ALL',
    });
    assert.ok(emptyDonut.includes('No active spend'));

    // XSS escaping & relative day formatting
    assert.equal(escapeHtml('<script>"&</script>'), '&lt;script&gt;&quot;&amp;&lt;/script&gt;');
    assert.equal(formatRelativeDays(0), 'Today');
    assert.equal(formatRelativeDays(1), 'Tomorrow');
    assert.equal(formatRelativeDays(5), 'In 5d');
  });

  it('builds dist/ cleanly with .js browser imports and serves PWA assets over HTTP', async () => {
    const report = buildProject({ quiet: true });
    assert.ok(report.compiledCount >= 8);
    assert.ok(report.checkedJsCount >= 9);
    assert.equal(existsSync(path.join(report.distDir, 'index.html')), true);
    assert.equal(existsSync(path.join(report.distDir, 'app.js')), true);
    assert.equal(existsSync(path.join(report.distDir, 'manifest.webmanifest')), true);
    assert.equal(existsSync(path.join(report.distDir, 'sw.js')), true);

    // Ensure no relative .ts import specifiers leak into compiled dist/*.js
    const jsFiles = collectFiles(report.distDir).filter((f) => f.endsWith('.js'));
    for (const file of jsFiles) {
      const content = readFileSync(file, 'utf8');
      assert.equal(
        /\bfrom\s+['"]\.\.?\/[^'"]+\.ts['"]/.test(content),
        false,
        `Found unrewritten .ts import in ${path.relative(ROOT_DIR, file)}`,
      );
    }

    // Smoke-test local static HTTP server on ephemeral port
    const server = createStaticServer(report.distDir);
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });

    try {
      const address = server.address();
      assert.ok(address && typeof address === 'object');
      const baseUrl = `http://127.0.0.1:${address.port}`;

      const htmlRes = await fetch(`${baseUrl}/`);
      assert.equal(htmlRes.status, 200);
      assert.match(htmlRes.headers.get('content-type') ?? '', /text\/html/);
      const htmlBody = await htmlRes.text();
      assert.ok(htmlBody.includes('<script type="module" src="./app.js"></script>'));

      const jsRes = await fetch(`${baseUrl}/app.js`);
      assert.equal(jsRes.status, 200);
      assert.match(jsRes.headers.get('content-type') ?? '', /text\/javascript/);

      const manifestRes = await fetch(`${baseUrl}/manifest.webmanifest`);
      assert.equal(manifestRes.status, 200);
      const manifest = (await manifestRes.json()) as { start_url: string; display: string };
      assert.equal(manifest.start_url, './');
      assert.equal(manifest.display, 'standalone');

      const traversalRes = await fetch(`${baseUrl}/%2e%2e/package.json`);
      assert.equal(traversalRes.status, 404);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
