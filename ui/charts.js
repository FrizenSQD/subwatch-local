import {
  CATEGORY_META,
                    
                            
                 
} from '../core/types.js';
import { formatCurrency } from '../core/currency.js';
             
                   
                        
                              
import { escapeHtml, getCategoryColor } from './formatters.js';

                                    
                                                   
                                
                                      
                            
                                                          
 

/**
 * Renders an accessible, interactive SVG donut chart with proportional
 * stroke-dasharray arcs. Clicking any arc toggles category filtering.
 */
export function renderDonutChartSvg(options                   )         {
  const { items, totalMonthly, baseCurrency, theme, selectedCategory } = options;
  const size = 216;
  const center = size / 2;
  const radius = 78;
  const strokeWidth = 24;
  const circumference = 2 * Math.PI * radius;

  const activeItem =
    selectedCategory !== 'ALL'
      ? items.find((item) => item.category === selectedCategory) ?? null
      : null;

  const centerTitle = activeItem
    ? CATEGORY_META[activeItem.category].label
    : 'Monthly Total';
  const centerAmount = activeItem
    ? formatCurrency(activeItem.monthlyTotal, baseCurrency)
    : formatCurrency(totalMonthly, baseCurrency);
  const centerSub = activeItem
    ? `${activeItem.percentage.toFixed(1)}% · ${activeItem.count} plan${activeItem.count === 1 ? '' : 's'}`
    : `${items.reduce((acc, i) => acc + i.count, 0)} active`;

  if (items.length === 0 || totalMonthly <= 0) {
    return `
      <svg class="donut-svg" viewBox="0 0 ${size} ${size}" role="img" aria-label="No active subscriptions to chart">
        <circle
          cx="${center}"
          cy="${center}"
          r="${radius}"
          fill="none"
          stroke="var(--border-strong)"
          stroke-width="${strokeWidth}"
          stroke-dasharray="4 6"
        />
        <text x="${center}" y="${center - 4}" text-anchor="middle" class="donut-center-value">
          ${escapeHtml(formatCurrency(0, baseCurrency))}
        </text>
        <text x="${center}" y="${center + 16}" text-anchor="middle" class="donut-center-sub">
          No active spend
        </text>
      </svg>
    `.trim();
  }

  let offset = 0;
  const gap = items.length > 1 ? 2.5 : 0;

  const segments = items
    .map((item) => {
      const fraction = item.monthlyTotal / totalMonthly;
      const rawLength = fraction * circumference;
      const segmentLength = Math.max(2, rawLength - gap);
      const dashOffset = -offset;
      offset += rawLength;

      const color = getCategoryColor(item.category, theme);
      const isSelected = selectedCategory === item.category;
      const isMuted = selectedCategory !== 'ALL' && !isSelected;
      const label = CATEGORY_META[item.category].label;
      const formatted = formatCurrency(item.monthlyTotal, baseCurrency);

      return `
        <circle
          class="donut-segment ${isSelected ? 'is-selected' : ''} ${isMuted ? 'is-muted' : ''}"
          cx="${center}"
          cy="${center}"
          r="${radius}"
          fill="none"
          stroke="${color}"
          stroke-width="${isSelected ? strokeWidth + 4 : strokeWidth}"
          stroke-dasharray="${segmentLength.toFixed(2)} ${(circumference - segmentLength).toFixed(2)}"
          stroke-dashoffset="${dashOffset.toFixed(2)}"
          transform="rotate(-90 ${center} ${center})"
          data-category="${item.category}"
          tabindex="0"
          role="button"
          aria-label="${escapeHtml(`${label}: ${formatted} per month (${item.percentage.toFixed(1)}%)`)}"
        >
          <title>${escapeHtml(`${label}: ${formatted}/mo (${item.percentage.toFixed(1)}%)`)}</title>
        </circle>
      `.trim();
    })
    .join('\n');

  return `
    <svg class="donut-svg" viewBox="0 0 ${size} ${size}" role="img" aria-label="Monthly subscription spending breakdown by category">
      <circle
        cx="${center}"
        cy="${center}"
        r="${radius}"
        fill="none"
        stroke="var(--surface-subtle)"
        stroke-width="${strokeWidth}"
      />
      ${segments}
      <text x="${center}" y="${center - 16}" text-anchor="middle" class="donut-center-label">
        ${escapeHtml(centerTitle)}
      </text>
      <text x="${center}" y="${center + 8}" text-anchor="middle" class="donut-center-value">
        ${escapeHtml(centerAmount)}
      </text>
      <text x="${center}" y="${center + 27}" text-anchor="middle" class="donut-center-sub">
        ${escapeHtml(centerSub)}
      </text>
    </svg>
  `.trim();
}

export function renderCategoryBarsHtml(options                   )         {
  const { items, baseCurrency, theme, selectedCategory } = options;

  if (items.length === 0) {
    return `<p class="empty-inline">Add subscriptions or load the 2026 demo dataset to see category shares.</p>`;
  }

  return items
    .map((item) => {
      const meta = CATEGORY_META[item.category];
      const color = getCategoryColor(item.category, theme);
      const isSelected = selectedCategory === item.category;
      const amount = formatCurrency(item.monthlyTotal, baseCurrency);

      return `
        <button
          type="button"
          class="cat-bar-row ${isSelected ? 'is-selected' : ''}"
          data-category="${item.category}"
          aria-pressed="${isSelected ? 'true' : 'false'}"
        >
          <div class="cat-bar-header">
            <span class="cat-bar-name">
              <span class="cat-dot" style="background:${color}"></span>
              ${escapeHtml(meta.label)}
              <span class="cat-count">${item.count}</span>
            </span>
            <span class="cat-bar-metrics">
              <span class="mono-num">${escapeHtml(amount)}</span>
              <span class="cat-pct">${item.percentage.toFixed(1)}%</span>
            </span>
          </div>
          <div class="cat-track" aria-hidden="true">
            <div class="cat-fill" style="width:${Math.min(100, Math.max(2, item.percentage))}%;background:${color}"></div>
          </div>
        </button>
      `.trim();
    })
    .join('\n');
}

export function renderCashflowForecastSvg(
  forecast                  ,
  baseCurrency              ,
)         {
  const buckets = [
    { label: '7 Days', bucket: forecast.next7Days },
    { label: '30 Days', bucket: forecast.next30Days },
    { label: '90 Days', bucket: forecast.next90Days },
  ];

  const maxTotal = Math.max(
    1,
    ...buckets.map((entry) => entry.bucket.totalInBase),
  );

  const width = 420;
  const height = 136;
  const leftPad = 14;
  const rightPad = 14;
  const barGap = 18;
  const plotWidth = width - leftPad - rightPad;
  const barWidth = (plotWidth - barGap * 2) / 3;
  const maxBarHeight = 68;
  const baselineY = 98;

  const bars = buckets
    .map((entry, idx) => {
      const x = leftPad + idx * (barWidth + barGap);
      const ratio = entry.bucket.totalInBase / maxTotal;
      const barH = entry.bucket.totalInBase > 0 ? Math.max(6, ratio * maxBarHeight) : 3;
      const y = baselineY - barH;
      const valueLabel = formatCurrency(entry.bucket.totalInBase, baseCurrency);
      const chargeLabel = `${entry.bucket.chargeCount} charge${entry.bucket.chargeCount === 1 ? '' : 's'}`;

      return `
        <g class="forecast-bar-group">
          <rect
            x="${x.toFixed(1)}"
            y="${y.toFixed(1)}"
            width="${barWidth.toFixed(1)}"
            height="${barH.toFixed(1)}"
            rx="5"
            class="forecast-bar forecast-bar-${idx}"
          >
            <title>${escapeHtml(`${entry.label}: ${valueLabel} (${chargeLabel})`)}</title>
          </rect>
          <text x="${(x + barWidth / 2).toFixed(1)}" y="${(y - 8).toFixed(1)}" text-anchor="middle" class="forecast-svg-value">
            ${escapeHtml(valueLabel)}
          </text>
          <text x="${(x + barWidth / 2).toFixed(1)}" y="${baselineY + 16}" text-anchor="middle" class="forecast-svg-label">
            ${escapeHtml(entry.label)}
          </text>
          <text x="${(x + barWidth / 2).toFixed(1)}" y="${baselineY + 31}" text-anchor="middle" class="forecast-svg-sub">
            ${escapeHtml(chargeLabel)}
          </text>
        </g>
      `.trim();
    })
    .join('\n');

  return `
    <svg class="forecast-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Upcoming 7, 30, and 90 day cashflow forecast">
      <line x1="${leftPad}" y1="${baselineY}" x2="${width - rightPad}" y2="${baselineY}" stroke="var(--border)" stroke-width="1" />
      ${bars}
    </svg>
  `.trim();
}


//# sourceURL=ui/charts.ts