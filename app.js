import {
  BILLING_CYCLES,
  BILLING_CYCLE_LABELS,
  BILLING_CYCLE_SHORT,
  CATEGORY_META,
  SUBSCRIPTION_CATEGORIES,
  SUPPORTED_CURRENCIES,
  createSubscriptionId,
  isBillingCycle,
  isCurrencyCode,
  isSubscriptionCategory,
  isValidIsoDate,
  normalizeTags,
                
                    
                    
                    
                            
} from './core/types.js';
import {
  CURRENCY_METADATA,
  convertCurrency,
  createDefaultFxRates,
  formatCurrency,
  formatFxRatePreview,
  normalizeFxRates,
} from './core/currency.js';
import {
  addDays,
  diffDays,
  generateIcsCalendar,
  getTodayIsoDate,
  projectBillingOccurrences,
} from './core/calendar.js';
import {
  computeAnalyticsSummary,
  getSubscriptionNormalizedCosts,
                        
} from './core/analytics.js';
import {
  clearState,
  createDemoSubscriptions,
  exportStateToJson,
  exportSubscriptionsToCsv,
  loadState,
  parseSubscriptionsFromCsv,
  saveState,
  validateAndParseStateJson,
} from './core/storage.js';
import {
  escapeHtml,
  formatCompactDate,
  formatRelativeDays,
  formatShortDate,
  getCategoryColor,
} from './ui/formatters.js';
import {
  renderCashflowForecastSvg,
  renderCategoryBarsHtml,
  renderDonutChartSvg,
} from './ui/charts.js';

                                                                     
                                                            

                     
                 
                                         
                       
                              
                    
                          
                        
 

class SubWatchApp {
          state          ;
          filters            = {
    search: '',
    category: 'ALL',
    status: 'all',
    cycle: 'ALL',
    sortBy: 'nextBillingDate',
    sortDir: 'asc',
    timelineDays: 30,
  };
          editingId                = null;
          toastTimer                = null;

  constructor() {
    this.state = loadState();
  }

         init()       {
    this.applyTheme();
    this.populateStaticSelects();
    this.bindEvents();
    this.render();
    this.registerServiceWorker();
  }

          getEl                       (id        )    {
    const el = document.getElementById(id);
    if (!el) {
      throw new Error(`Missing required DOM element #${id}`);
    }
    return el     ;
  }

          persist()       {
    saveState(this.state);
  }

          applyTheme()       {
    const theme = this.state.preferences.theme;
    document.documentElement.dataset.theme = theme;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'dark' ? '#111315' : '#F6F4EF');
    }
    const themeBtn = document.getElementById('btn-theme');
    if (themeBtn) {
      themeBtn.textContent = theme === 'dark' ? 'Light' : 'Dark';
      themeBtn.setAttribute(
        'aria-label',
        theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme',
      );
    }
  }

          populateStaticSelects()       {
    const baseCurrencySelect = this.getEl                   ('select-base-currency');
    baseCurrencySelect.innerHTML = SUPPORTED_CURRENCIES.map(
      (code) =>
        `<option value="${code}">${code} (${CURRENCY_METADATA[code].symbol})</option>`,
    ).join('');
    baseCurrencySelect.value = this.state.preferences.baseCurrency;

    const filterCategory = this.getEl                   ('filter-category');
    filterCategory.innerHTML =
      `<option value="ALL">All Categories</option>` +
      SUBSCRIPTION_CATEGORIES.map(
        (cat) => `<option value="${cat}">${CATEGORY_META[cat].label}</option>`,
      ).join('');

    const filterCycle = this.getEl                   ('filter-cycle');
    filterCycle.innerHTML =
      `<option value="ALL">All Cycles</option>` +
      BILLING_CYCLES.map(
        (cycle) => `<option value="${cycle}">${BILLING_CYCLE_LABELS[cycle]}</option>`,
      ).join('');

    const formCategory = this.getEl                   ('field-category');
    formCategory.innerHTML = SUBSCRIPTION_CATEGORIES.map(
      (cat) => `<option value="${cat}">${CATEGORY_META[cat].label}</option>`,
    ).join('');

    const formCurrency = this.getEl                   ('field-currency');
    formCurrency.innerHTML = SUPPORTED_CURRENCIES.map(
      (code) =>
        `<option value="${code}">${code} — ${CURRENCY_METADATA[code].name}</option>`,
    ).join('');

    const formCycle = this.getEl                   ('field-cycle');
    formCycle.innerHTML = BILLING_CYCLES.map(
      (cycle) => `<option value="${cycle}">${BILLING_CYCLE_LABELS[cycle]}</option>`,
    ).join('');
  }

          bindEvents()       {
    // Top bar actions
    this.getEl('select-base-currency').addEventListener('change', (ev) => {
      const value = (ev.target                     ).value;
      if (isCurrencyCode(value)) {
        this.state.preferences.baseCurrency = value;
        this.persist();
        this.render();
        this.showToast(`Display currency switched to ${value}`);
      }
    });

    this.getEl('btn-theme').addEventListener('click', () => {
      this.state.preferences.theme =
        this.state.preferences.theme === 'dark' ? 'light' : 'dark';
      this.applyTheme();
      this.persist();
      this.render();
    });

    this.getEl('btn-add-sub').addEventListener('click', () => {
      this.openSubscriptionModal(null);
    });

    this.getEl('btn-load-demo').addEventListener('click', () => {
      this.loadDemoDataset();
    });

    this.getEl('btn-empty-demo').addEventListener('click', () => {
      this.loadDemoDataset();
    });

    this.getEl('btn-empty-add').addEventListener('click', () => {
      this.openSubscriptionModal(null);
    });

    this.getEl('btn-open-fx').addEventListener('click', () => {
      this.openFxModal();
    });

    this.getEl('btn-open-export').addEventListener('click', () => {
      this.openTransferModal();
    });

    this.getEl('btn-quick-ics').addEventListener('click', () => {
      this.downloadIcs();
    });

    // Filters
    this.getEl                  ('filter-search').addEventListener('input', (ev) => {
      this.filters.search = (ev.target                    ).value;
      this.renderTable();
    });

    this.getEl                   ('filter-category').addEventListener('change', (ev) => {
      const val = (ev.target                     ).value;
      this.filters.category = isSubscriptionCategory(val) ? val : 'ALL';
      this.render();
    });

    this.getEl                   ('filter-status').addEventListener('change', (ev) => {
      this.filters.status = (ev.target                     ).value                ;
      this.renderTable();
    });

    this.getEl                   ('filter-cycle').addEventListener('change', (ev) => {
      const val = (ev.target                     ).value;
      this.filters.cycle = isBillingCycle(val) ? val : 'ALL';
      this.renderTable();
    });

    this.getEl                   ('filter-sort').addEventListener('change', (ev) => {
      const val = (ev.target                     ).value;
      const [field, dir] = val.split(':')                               ;
      this.filters.sortBy = field;
      this.filters.sortDir = dir;
      this.renderTable();
    });

    this.getEl('btn-clear-category').addEventListener('click', () => {
      this.filters.category = 'ALL';
      this.getEl                   ('filter-category').value = 'ALL';
      this.render();
    });

    // Timeline range toggle
    document.querySelectorAll                   ('[data-timeline-days]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const days = Number(btn.dataset.timelineDays);
        if (days === 30 || days === 90) {
          this.filters.timelineDays = days;
          this.renderTimeline();
        }
      });
    });

    // Interactive category selection from Donut SVG & category bars
    const handleCategoryClick = (ev       ) => {
      const target = (ev.target                      )?.closest             (
        '[data-category]',
      );
      if (!target) {
        return;
      }
      const cat = target.dataset.category;
      if (!isSubscriptionCategory(cat)) {
        return;
      }
      this.filters.category = this.filters.category === cat ? 'ALL' : cat;
      this.getEl                   ('filter-category').value = this.filters.category;
      this.render();
    };

    this.getEl('donut-container').addEventListener('click', handleCategoryClick);
    this.getEl('category-bars').addEventListener('click', handleCategoryClick);

    // Table delegated row actions
    this.getEl('subscriptions-tbody').addEventListener('click', (ev) => {
      const actionBtn = (ev.target                      )?.closest                   (
        '[data-action]',
      );
      if (!actionBtn) {
        return;
      }
      const id = actionBtn.dataset.id;
      const action = actionBtn.dataset.action;
      if (!id || !action) {
        return;
      }
      if (action === 'edit') {
        this.openSubscriptionModal(id);
      } else if (action === 'toggle') {
        this.toggleSubscriptionActive(id);
      } else if (action === 'delete') {
        this.deleteSubscription(id);
      }
    });

    // Subscription form
    const subForm = this.getEl                 ('sub-form');
    subForm.addEventListener('submit', (ev) => {
      ev.preventDefault();
      this.handleSubscriptionSubmit();
    });

    for (const id of ['field-price', 'field-currency', 'field-cycle']) {
      this.getEl(id).addEventListener('input', () => this.updateFormLivePreview());
      this.getEl(id).addEventListener('change', () => this.updateFormLivePreview());
    }

    // FX Rates form
    this.getEl                 ('fx-form').addEventListener('submit', (ev) => {
      ev.preventDefault();
      this.handleFxSubmit();
    });

    this.getEl('btn-fx-reset').addEventListener('click', () => {
      this.state.fxRates = createDefaultFxRates();
      this.persist();
      this.populateFxInputs();
      this.render();
      this.showToast('FX rates restored to 2026 baseline defaults');
    });

    // Export / Import controls
    this.getEl('btn-export-ics').addEventListener('click', () => this.downloadIcs());
    this.getEl('btn-export-csv').addEventListener('click', () => this.downloadCsv());
    this.getEl('btn-export-json').addEventListener('click', () => this.downloadJson());

    this.getEl                  ('field-reminder-days').addEventListener('change', (ev) => {
      const days = Math.max(0, Math.min(30, Number((ev.target                    ).value) || 0));
      this.state.preferences.reminderDaysBefore = Math.floor(days);
      this.persist();
    });

    this.getEl                  ('field-high-cost').addEventListener('change', (ev) => {
      const value = Number((ev.target                    ).value);
      if (Number.isFinite(value) && value > 0) {
        this.state.preferences.highCostThresholdMonthly = value;
        this.persist();
        this.render();
      }
    });

    this.getEl                  ('input-import-file').addEventListener('change', (ev) => {
      const input = ev.target                    ;
      const file = input.files?.[0];
      if (file) {
        void this.handleImportFile(file);
        input.value = '';
      }
    });

    this.getEl('btn-wipe-data').addEventListener('click', () => {
      const confirmed = window.confirm(
        'Clear all locally stored subscriptions and reset preferences? Make sure you exported a JSON backup first.',
      );
      if (!confirmed) {
        return;
      }
      clearState();
      this.state = loadState();
      this.filters.category = 'ALL';
      this.getEl                   ('filter-category').value = 'ALL';
      this.getEl                   ('select-base-currency').value =
        this.state.preferences.baseCurrency;
      this.applyTheme();
      this.closeAllModals();
      this.render();
      this.showToast('All local data cleared');
    });

    // Modal close buttons & backdrop clicks
    document.querySelectorAll             ('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => this.closeAllModals());
    });

    document.querySelectorAll             ('.modal-backdrop').forEach((backdrop) => {
      backdrop.addEventListener('click', (ev) => {
        if (ev.target === backdrop) {
          this.closeAllModals();
        }
      });
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') {
        this.closeAllModals();
        return;
      }
      const target = ev.target                      ;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isTyping) {
        return;
      }
      if (ev.key === '/') {
        ev.preventDefault();
        this.getEl                  ('filter-search').focus();
      } else if (ev.key.toLowerCase() === 'n' && !ev.ctrlKey && !ev.metaKey) {
        ev.preventDefault();
        this.openSubscriptionModal(null);
      }
    });
  }

          render()       {
    const today = getTodayIsoDate();
    const summary = computeAnalyticsSummary(
      this.state.subscriptions,
      this.state.preferences,
      this.state.fxRates,
      today,
    );

    const hasSubs = this.state.subscriptions.length > 0;
    this.getEl('empty-onboarding').hidden = hasSubs;
    this.getEl('dashboard-workspace').hidden = !hasSubs;

    if (!hasSubs) {
      return;
    }

    this.renderKpiStrip(summary);
    this.renderAnalytics(summary);
    this.renderTimeline();
    this.renderTable();
  }

          renderKpiStrip(summary                  )       {
    const base = summary.baseCurrency;

    this.getEl('kpi-monthly-value').textContent = formatCurrency(
      summary.monthlyTotal,
      base,
    );
    this.getEl('kpi-monthly-sub').textContent =
      summary.activeCount > 0
        ? `Avg ${formatCurrency(summary.averageMonthlyPerActive, base)} / active plan`
        : 'No active subscriptions';

    this.getEl('kpi-annual-value').textContent = formatCurrency(
      summary.annualTotal,
      base,
    );
    this.getEl('kpi-annual-sub').textContent =
      summary.yearlySavings.totalAnnualSavingsInBase > 0
        ? `Save ~${formatCurrency(summary.yearlySavings.totalAnnualSavingsInBase, base)}/yr via annual plans`
        : 'All active plans already optimized';

    const next7 = summary.forecast.next7Days;
    this.getEl('kpi-due7-value').textContent = formatCurrency(
      next7.totalInBase,
      base,
    );
    this.getEl('kpi-due7-sub').textContent =
      next7.chargeCount > 0
        ? `${next7.chargeCount} charge${next7.chargeCount === 1 ? '' : 's'} by ${formatCompactDate(next7.endDate)}`
        : 'No charges due in next 7 days';

    this.getEl('kpi-active-value').textContent = `${summary.activeCount} / ${summary.totalCount}`;
    const metaParts           = [];
    if (summary.trialCount > 0) {
      metaParts.push(`${summary.trialCount} active trial${summary.trialCount === 1 ? '' : 's'}`);
    }
    if (summary.inactiveCount > 0) {
      metaParts.push(`${summary.inactiveCount} paused`);
    }
    this.getEl('kpi-active-sub').textContent =
      metaParts.length > 0 ? metaParts.join(' · ') : 'All plans currently active';
  }

          renderAnalytics(summary                  )       {
    const chartOpts = {
      items: summary.categoryBreakdown,
      totalMonthly: summary.monthlyTotal,
      baseCurrency: summary.baseCurrency,
      theme: this.state.preferences.theme,
      selectedCategory: this.filters.category,
    };

    this.getEl('donut-container').innerHTML = renderDonutChartSvg(chartOpts);
    this.getEl('category-bars').innerHTML = renderCategoryBarsHtml(chartOpts);

    const clearBtn = this.getEl('btn-clear-category');
    clearBtn.hidden = this.filters.category === 'ALL';

    this.getEl('forecast-chart').innerHTML = renderCashflowForecastSvg(
      summary.forecast,
      summary.baseCurrency,
    );

    // Alerts list
    const alertsEl = this.getEl('alerts-list');
    if (summary.alerts.length === 0) {
      alertsEl.innerHTML = `<p class="empty-inline">No spending or renewal warnings detected.</p>`;
    } else {
      alertsEl.innerHTML = summary.alerts
        .slice(0, 6)
        .map(
          (alert) => `
          <div class="alert-item severity-${alert.severity}">
            <div class="alert-badge">${alert.severity.toUpperCase()}</div>
            <div class="alert-body">
              <div class="alert-title">${escapeHtml(alert.title)}</div>
              <div class="alert-detail">${escapeHtml(alert.detail)}</div>
            </div>
          </div>
        `,
        )
        .join('');
    }

    // Yearly switch savings panel
    const savingsEl = this.getEl('savings-panel');
    const ys = summary.yearlySavings;
    if (ys.eligibleCount === 0) {
      savingsEl.innerHTML = `<p class="empty-inline">No monthly plans eligible for yearly switch estimation.</p>`;
    } else {
      const topCandidates = ys.candidates
        .slice(0, 4)
        .map(
          (c) => `
          <div class="savings-row">
            <span>${escapeHtml(c.subscriptionName)}</span>
            <span class="mono-num savings-gain">−${escapeHtml(formatCurrency(c.estimatedAnnualSavingsInBase, summary.baseCurrency))}/yr</span>
          </div>
        `,
        )
        .join('');

      savingsEl.innerHTML = `
        <div class="savings-summary">
          Switching <strong>${ys.eligibleCount} monthly</strong> plan${ys.eligibleCount === 1 ? '' : 's'} to annual billing (~${ys.discountPct}% typical discount) could save
          <strong class="mono-num">${escapeHtml(formatCurrency(ys.totalAnnualSavingsInBase, summary.baseCurrency))}/yr</strong>.
        </div>
        <div class="savings-list">${topCandidates}</div>
      `;
    }
  }

          renderTimeline()       {
    const today = getTodayIsoDate();
    const endIso = addDays(today, this.filters.timelineDays);
    const occurrences = projectBillingOccurrences(
      this.state.subscriptions,
      today,
      endIso,
      { includeInactive: false, includeTrials: true },
    );

    document.querySelectorAll                   ('[data-timeline-days]').forEach((btn) => {
      const active = Number(btn.dataset.timelineDays) === this.filters.timelineDays;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });

    const listEl = this.getEl('timeline-list');
    if (occurrences.length === 0) {
      listEl.innerHTML = `<p class="empty-inline">No renewals or trial deadlines scheduled in the next ${this.filters.timelineDays} days.</p>`;
      return;
    }

    const base = this.state.preferences.baseCurrency;
    const theme = this.state.preferences.theme;

    listEl.innerHTML = occurrences
      .slice(0, 18)
      .map((occ) => {
        const days = diffDays(today, occ.date);
        const rel = formatRelativeDays(days);
        const dotColor = getCategoryColor(occ.category, theme);
        const origPrice = formatCurrency(occ.price, occ.currency);
        const basePrice =
          occ.currency !== base
            ? ` · ${formatCurrency(
                convertCurrency(occ.price, occ.currency, base, this.state.fxRates),
                base,
              )}`
            : '';

        const urgencyClass =
          occ.kind === 'trial-end'
            ? 'badge-trial'
            : days <= 3
              ? 'badge-urgent'
              : days <= 7
                ? 'badge-soon'
                : 'badge-normal';

        return `
          <div class="timeline-item">
            <div class="timeline-date">
              <span class="timeline-day">${escapeHtml(formatCompactDate(occ.date))}</span>
              <span class="pill ${urgencyClass}">${escapeHtml(occ.kind === 'trial-end' ? 'Trial ends' : rel)}</span>
            </div>
            <div class="timeline-info">
              <div class="timeline-name">
                <span class="cat-dot" style="background:${dotColor}"></span>
                <span>${escapeHtml(occ.subscriptionName)}</span>
                ${!occ.autoRenew ? '<span class="pill pill-muted">Manual</span>' : ''}
              </div>
              <div class="timeline-meta">${escapeHtml(occ.provider || occ.category)} · ${BILLING_CYCLE_LABELS[occ.billingCycle]}</div>
            </div>
            <div class="timeline-amount mono-num">
              <div>${escapeHtml(origPrice)}</div>
              ${basePrice ? `<div class="timeline-sub-amount">${escapeHtml(basePrice.slice(3))}</div>` : ''}
            </div>
          </div>
        `;
      })
      .join('');
  }

          getFilteredSubscriptions()                 {
    const query = this.filters.search.trim().toLowerCase();
    const today = getTodayIsoDate();
    const base = this.state.preferences.baseCurrency;

    const filtered = this.state.subscriptions.filter((sub) => {
      if (this.filters.category !== 'ALL' && sub.category !== this.filters.category) {
        return false;
      }
      if (this.filters.cycle !== 'ALL' && sub.billingCycle !== this.filters.cycle) {
        return false;
      }
      if (this.filters.status === 'active' && !sub.active) {
        return false;
      }
      if (this.filters.status === 'paused' && sub.active) {
        return false;
      }
      if (
        this.filters.status === 'trial' &&
        !(sub.trialEndDate && sub.trialEndDate >= today)
      ) {
        return false;
      }
      if (this.filters.status === 'manual' && sub.autoRenew) {
        return false;
      }
      if (query) {
        const haystack = [
          sub.name,
          sub.provider,
          sub.category,
          sub.notes,
          ...sub.tags,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) {
          return false;
        }
      }
      return true;
    });

    const dir = this.filters.sortDir === 'asc' ? 1 : -1;
    filtered.sort((a, b) => {
      if (this.filters.sortBy === 'name') {
        return a.name.localeCompare(b.name) * dir;
      }
      if (this.filters.sortBy === 'monthlyCost') {
        const costA = getSubscriptionNormalizedCosts(a, base, this.state.fxRates).monthlyInBase;
        const costB = getSubscriptionNormalizedCosts(b, base, this.state.fxRates).monthlyInBase;
        return (costA - costB) * dir;
      }
      if (a.nextBillingDate !== b.nextBillingDate) {
        return (a.nextBillingDate < b.nextBillingDate ? -1 : 1) * dir;
      }
      return a.name.localeCompare(b.name);
    });

    return filtered;
  }

          renderTable()       {
    const rows = this.getFilteredSubscriptions();
    const tbody = this.getEl('subscriptions-tbody');
    const countLabel = this.getEl('table-count');
    countLabel.textContent = `Showing ${rows.length} of ${this.state.subscriptions.length}`;

    if (rows.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="6" class="table-empty">
            No subscriptions match your current filters.
          </td>
        </tr>
      `;
      return;
    }

    const base = this.state.preferences.baseCurrency;
    const theme = this.state.preferences.theme;
    const today = getTodayIsoDate();

    tbody.innerHTML = rows
      .map((sub) => {
        const costs = getSubscriptionNormalizedCosts(sub, base, this.state.fxRates);
        const dotColor = getCategoryColor(sub.category, theme);
        const days = diffDays(today, sub.nextBillingDate);
        const rel = formatRelativeDays(days);
        const origPrice = formatCurrency(sub.price, sub.currency);
        const baseMonthly = formatCurrency(costs.monthlyInBase, base);
        const tagsHtml = sub.tags
          .slice(0, 3)
          .map((tag) => `<span class="tag-chip">#${escapeHtml(tag)}</span>`)
          .join('');
        const trialBadge =
          sub.trialEndDate && sub.trialEndDate >= today
            ? `<span class="pill badge-trial">Trial -> ${escapeHtml(formatCompactDate(sub.trialEndDate))}</span>`
            : '';

        return `
          <tr class="${sub.active ? '' : 'row-paused'}">
            <td>
              <div class="sub-cell-main">
                <span class="cat-dot" style="background:${dotColor}" title="${escapeHtml(CATEGORY_META[sub.category].label)}"></span>
                <div>
                  <div class="sub-name">
                    ${escapeHtml(sub.name)}
                    ${!sub.active ? '<span class="pill pill-muted">Paused</span>' : ''}
                    ${trialBadge}
                  </div>
                  <div class="sub-provider">
                    ${escapeHtml(sub.provider || CATEGORY_META[sub.category].label)}
                    ${tagsHtml}
                  </div>
                </div>
              </div>
            </td>
            <td>
              <span class="cat-label">${escapeHtml(CATEGORY_META[sub.category].label)}</span>
            </td>
            <td class="num-col">
              <div class="mono-num">${escapeHtml(origPrice)}<span class="cycle-unit">/${BILLING_CYCLE_SHORT[sub.billingCycle]}</span></div>
              <div class="sub-secondary mono-num">${escapeHtml(baseMonthly)}/mo</div>
            </td>
            <td>
              <div class="mono-num">${escapeHtml(formatShortDate(sub.nextBillingDate))}</div>
              <div class="sub-secondary">${escapeHtml(rel)} · ${sub.autoRenew ? 'Auto-renew' : 'Manual'}</div>
            </td>
            <td>
              <button
                type="button"
                class="status-toggle ${sub.active ? 'is-active' : ''}"
                data-action="toggle"
                data-id="${escapeHtml(sub.id)}"
                title="Toggle active or paused"
              >
                ${sub.active ? 'Active' : 'Paused'}
              </button>
            </td>
            <td class="actions-col">
              <button type="button" class="btn-ghost btn-xs" data-action="edit" data-id="${escapeHtml(sub.id)}">Edit</button>
              <button type="button" class="btn-ghost btn-xs btn-danger-text" data-action="delete" data-id="${escapeHtml(sub.id)}">Delete</button>
            </td>
          </tr>
        `;
      })
      .join('');
  }

          openSubscriptionModal(id               )       {
    this.editingId = id;
    const modal = this.getEl('modal-sub');
    const title = this.getEl('modal-sub-title');
    const submitBtn = this.getEl('btn-sub-submit');
    const form = this.getEl                 ('sub-form');
    form.reset();

    if (id) {
      const existing = this.state.subscriptions.find((s) => s.id === id);
      if (!existing) {
        return;
      }
      title.textContent = `Edit ${existing.name}`;
      submitBtn.textContent = 'Save Changes';
      this.getEl                  ('field-name').value = existing.name;
      this.getEl                  ('field-provider').value = existing.provider;
      this.getEl                   ('field-category').value = existing.category;
      this.getEl                  ('field-price').value = String(existing.price);
      this.getEl                   ('field-currency').value = existing.currency;
      this.getEl                   ('field-cycle').value = existing.billingCycle;
      this.getEl                  ('field-next-date').value = existing.nextBillingDate;
      this.getEl                  ('field-trial-date').value = existing.trialEndDate ?? '';
      this.getEl                  ('field-tags').value = existing.tags.join(', ');
      this.getEl                     ('field-notes').value = existing.notes;
      this.getEl                  ('field-autorenew').checked = existing.autoRenew;
      this.getEl                  ('field-active').checked = existing.active;
    } else {
      title.textContent = 'Add Subscription';
      submitBtn.textContent = 'Add Subscription';
      this.getEl                   ('field-currency').value =
        this.state.preferences.baseCurrency;
      this.getEl                   ('field-cycle').value = 'monthly';
      this.getEl                  ('field-next-date').value = addDays(getTodayIsoDate(), 14);
      this.getEl                  ('field-autorenew').checked = true;
      this.getEl                  ('field-active').checked = true;
    }

    this.updateFormLivePreview();
    modal.hidden = false;
    this.getEl                  ('field-name').focus();
  }

          updateFormLivePreview()       {
    const price = Number(this.getEl                  ('field-price').value);
    const currencyRaw = this.getEl                   ('field-currency').value;
    const cycleRaw = this.getEl                   ('field-cycle').value;
    const previewEl = this.getEl('form-cost-preview');

    if (
      !Number.isFinite(price) ||
      price < 0 ||
      !isCurrencyCode(currencyRaw) ||
      !isBillingCycle(cycleRaw)
    ) {
      previewEl.textContent = 'Enter a valid price to preview normalized spend.';
      return;
    }

    const base = this.state.preferences.baseCurrency;
    const cost = getSubscriptionNormalizedCosts(
      {
        id: 'preview',
        name: 'preview',
        provider: '',
        category: 'Other',
        price,
        currency: currencyRaw,
        billingCycle: cycleRaw,
        nextBillingDate: getTodayIsoDate(),
        autoRenew: true,
        trialEndDate: null,
        notes: '',
        tags: [],
        active: true,
      },
      base,
      this.state.fxRates,
    );

    previewEl.textContent = `Normalized in ${base}: ${formatCurrency(cost.monthlyInBase, base)} / month · ${formatCurrency(cost.annualInBase, base)} / year`;
  }

          handleSubscriptionSubmit()       {
    const name = this.getEl                  ('field-name').value.trim();
    const provider = this.getEl                  ('field-provider').value.trim();
    const categoryRaw = this.getEl                   ('field-category').value;
    const price = Number(this.getEl                  ('field-price').value);
    const currencyRaw = this.getEl                   ('field-currency').value;
    const cycleRaw = this.getEl                   ('field-cycle').value;
    const nextBillingDate = this.getEl                  ('field-next-date').value.trim();
    const trialRaw = this.getEl                  ('field-trial-date').value.trim();
    const tagsRaw = this.getEl                  ('field-tags').value;
    const notes = this.getEl                     ('field-notes').value.trim();
    const autoRenew = this.getEl                  ('field-autorenew').checked;
    const active = this.getEl                  ('field-active').checked;

    if (!name) {
      this.showToast('Subscription name is required.', true);
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      this.showToast('Enter a valid non-negative price.', true);
      return;
    }
    if (!isCurrencyCode(currencyRaw) || !isBillingCycle(cycleRaw) || !isSubscriptionCategory(categoryRaw)) {
      this.showToast('Please check category, currency, and billing cycle.', true);
      return;
    }
    if (!isValidIsoDate(nextBillingDate)) {
      this.showToast('Next billing date must be a valid YYYY-MM-DD date.', true);
      return;
    }
    if (trialRaw !== '' && !isValidIsoDate(trialRaw)) {
      this.showToast('Trial end date must be empty or a valid YYYY-MM-DD date.', true);
      return;
    }

    const nowIso = new Date().toISOString();
    if (this.editingId) {
      const idx = this.state.subscriptions.findIndex((s) => s.id === this.editingId);
      if (idx >= 0) {
        const existing = this.state.subscriptions[idx] ;
        this.state.subscriptions[idx] = {
          ...existing,
          name,
          provider,
          category: categoryRaw,
          price,
          currency: currencyRaw,
          billingCycle: cycleRaw,
          nextBillingDate,
          autoRenew,
          trialEndDate: trialRaw || null,
          notes,
          tags: normalizeTags(tagsRaw),
          active,
          updatedAt: nowIso,
        };
        this.showToast(`Updated ${name}`);
      }
    } else {
      const created               = {
        id: createSubscriptionId(),
        name,
        provider,
        category: categoryRaw,
        price,
        currency: currencyRaw,
        billingCycle: cycleRaw,
        nextBillingDate,
        autoRenew,
        trialEndDate: trialRaw || null,
        notes,
        tags: normalizeTags(tagsRaw),
        active,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      this.state.subscriptions.push(created);
      this.showToast(`Added ${name}`);
    }

    this.persist();
    this.closeAllModals();
    this.render();
  }

          toggleSubscriptionActive(id        )       {
    const sub = this.state.subscriptions.find((s) => s.id === id);
    if (!sub) {
      return;
    }
    sub.active = !sub.active;
    sub.updatedAt = new Date().toISOString();
    this.persist();
    this.render();
    this.showToast(`${sub.name} marked as ${sub.active ? 'active' : 'paused'}`);
  }

          deleteSubscription(id        )       {
    const sub = this.state.subscriptions.find((s) => s.id === id);
    if (!sub) {
      return;
    }
    const confirmed = window.confirm(`Delete "${sub.name}" from your local tracker?`);
    if (!confirmed) {
      return;
    }
    this.state.subscriptions = this.state.subscriptions.filter((s) => s.id !== id);
    this.persist();
    this.render();
    this.showToast(`Deleted ${sub.name}`);
  }

          loadDemoDataset()       {
    if (this.state.subscriptions.length > 0) {
      const confirmed = window.confirm(
        'Replace your current list with the 2026 demo subscription stack (12 items)?',
      );
      if (!confirmed) {
        return;
      }
    }
    this.state.subscriptions = createDemoSubscriptions(getTodayIsoDate());
    this.filters.category = 'ALL';
    this.getEl                   ('filter-category').value = 'ALL';
    this.persist();
    this.render();
    this.showToast('Loaded 2026 demo portfolio (12 subscriptions)');
  }

          openFxModal()       {
    this.populateFxInputs();
    this.getEl('modal-fx').hidden = false;
  }

          populateFxInputs()       {
    const grid = this.getEl('fx-rates-grid');
    grid.innerHTML = SUPPORTED_CURRENCIES.map((code) => {
      const meta = CURRENCY_METADATA[code];
      const val = this.state.fxRates[code];
      const disabled = code === 'USD' ? 'disabled' : '';
      return `
        <label class="fx-field">
          <span class="fx-code">${code} <small>${escapeHtml(meta.name)}</small></span>
          <input
            type="number"
            step="any"
            min="0.0001"
            name="fx_${code}"
            value="${val}"
            ${disabled}
          />
          <span class="fx-preview">${escapeHtml(formatFxRatePreview(code, this.state.fxRates))}</span>
        </label>
      `;
    }).join('');
  }

          handleFxSubmit()       {
    const form = this.getEl                 ('fx-form');
    const data = new FormData(form);
    const next                          = { USD: 1 };
    for (const code of SUPPORTED_CURRENCIES) {
      if (code === 'USD') {
        continue;
      }
      next[code] = data.get(`fx_${code}`);
    }
    this.state.fxRates = normalizeFxRates(next);
    this.persist();
    this.closeAllModals();
    this.render();
    this.showToast('Custom FX rates saved locally');
  }

          openTransferModal()       {
    this.getEl                  ('field-reminder-days').value = String(
      this.state.preferences.reminderDaysBefore,
    );
    this.getEl                  ('field-high-cost').value = String(
      this.state.preferences.highCostThresholdMonthly,
    );
    this.getEl('import-status').textContent = '';
    this.getEl('modal-transfer').hidden = false;
  }

          triggerDownload(filename        , content        , mimeType        )       {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

          downloadIcs()       {
    const active = this.state.subscriptions.filter((s) => s.active);
    if (active.length === 0) {
      this.showToast('Add at least one active subscription to export .ics reminders.', true);
      return;
    }
    const ics = generateIcsCalendar(this.state.subscriptions, {
      reminderDaysBefore: this.state.preferences.reminderDaysBefore,
      includeInactive: false,
      includeTrials: true,
    });
    const stamp = getTodayIsoDate();
    this.triggerDownload(
      `subwatch-renewals-${stamp}.ics`,
      ics,
      'text/calendar;charset=utf-8',
    );
    this.showToast(
      `Exported ${active.length} active renewal schedule${active.length === 1 ? '' : 's'} (.ics)`,
    );
  }

          downloadCsv()       {
    if (this.state.subscriptions.length === 0) {
      this.showToast('Nothing to export yet.', true);
      return;
    }
    const csv = exportSubscriptionsToCsv(this.state.subscriptions);
    this.triggerDownload(
      `subwatch-subscriptions-${getTodayIsoDate()}.csv`,
      csv,
      'text/csv;charset=utf-8',
    );
    this.showToast(`Exported ${this.state.subscriptions.length} rows (.csv)`);
  }

          downloadJson()       {
    const json = exportStateToJson(this.state);
    this.triggerDownload(
      `subwatch-backup-${getTodayIsoDate()}.json`,
      json,
      'application/json;charset=utf-8',
    );
    this.showToast('Full local backup exported (.json)');
  }

          async handleImportFile(file      )                {
    const statusEl = this.getEl('import-status');
    try {
      const text = await file.text();
      const lower = file.name.toLowerCase();

      if (lower.endsWith('.json')) {
        const result = validateAndParseStateJson(text);
        if (!result.ok) {
          statusEl.textContent = `JSON import failed: ${result.error}`;
          this.showToast(result.error, true);
          return;
        }
        this.state = result.data;
        this.persist();
        this.applyTheme();
        this.getEl                   ('select-base-currency').value =
          this.state.preferences.baseCurrency;
        this.render();
        const warnNote =
          result.warnings.length > 0 ? ` (${result.warnings.length} warning(s))` : '';
        statusEl.textContent = `Restored ${result.data.subscriptions.length} subscriptions from JSON${warnNote}.`;
        this.showToast(`Restored ${result.data.subscriptions.length} subscriptions from JSON`);
        return;
      }

      if (lower.endsWith('.csv')) {
        const result = parseSubscriptionsFromCsv(text);
        if (result.subscriptions.length === 0) {
          const reason = result.errors[0] ?? 'No valid subscription rows found.';
          statusEl.textContent = `CSV import failed: ${reason}`;
          this.showToast(reason, true);
          return;
        }
        const existingIds = new Set(this.state.subscriptions.map((s) => s.id));
        let added = 0;
        for (const sub of result.subscriptions) {
          const item = existingIds.has(sub.id)
            ? { ...sub, id: createSubscriptionId() }
            : sub;
          existingIds.add(item.id);
          this.state.subscriptions.push(item);
          added += 1;
        }
        this.persist();
        this.render();
        const errSuffix =
          result.errors.length > 0 ? ` (${result.errors.length} skipped)` : '';
        statusEl.textContent = `Imported ${added} subscription(s) from CSV${errSuffix}.`;
        this.showToast(`Imported ${added} subscription(s) from CSV`);
        return;
      }

      statusEl.textContent = 'Unsupported file type. Choose a .json backup or .csv export.';
      this.showToast('Please select a .json or .csv file.', true);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to read file.';
      statusEl.textContent = `Import error: ${message}`;
      this.showToast(message, true);
    }
  }

          closeAllModals()       {
    for (const id of ['modal-sub', 'modal-fx', 'modal-transfer']) {
      const el = document.getElementById(id);
      if (el) {
        el.hidden = true;
      }
    }
    this.editingId = null;
  }

          showToast(message        , isError = false)       {
    const toast = this.getEl('toast');
    toast.textContent = message;
    toast.classList.toggle('is-error', isError);
    toast.classList.add('is-visible');
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
    }
    this.toastTimer = window.setTimeout(() => {
      toast.classList.remove('is-visible');
    }, 3400);
  }

          registerServiceWorker()       {
    if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
      navigator.serviceWorker.register('./sw.js').catch(() => {
        // Offline SW registration can fail on unsupported local contexts; app still works normally.
      });
    }
  }
}

if (typeof document !== 'undefined') {
  const app = new SubWatchApp();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => app.init());
  } else {
    app.init();
  }
}


//# sourceURL=app.ts