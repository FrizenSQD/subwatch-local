import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Subscription } from '../src/core/types.ts';
import { DEFAULT_FX_RATES } from '../src/core/currency.ts';
import {
  calculateCashflowForecast,
  calculateCategoryBreakdown,
  calculateYearlySwitchSavings,
  computeAnalyticsSummary,
  detectSubscriptionAlerts,
  toAnnualAmount,
  toMonthlyAmount,
} from '../src/core/analytics.ts';
import { DEFAULT_PREFERENCES } from '../src/core/storage.ts';

function makeSub(overrides: Partial<Subscription>): Subscription {
  return {
    id: 'sub_1',
    name: 'Test Service',
    provider: 'Test Provider',
    category: 'AI',
    price: 20,
    currency: 'USD',
    billingCycle: 'monthly',
    nextBillingDate: '2026-06-15',
    autoRenew: true,
    trialEndDate: null,
    notes: '',
    tags: [],
    active: true,
    ...overrides,
  };
}

describe('analytics module', () => {
  it('normalizes weekly, monthly, quarterly, and yearly billing cycles accurately', () => {
    assert.equal(toAnnualAmount(10, 'weekly'), 520);
    assert.ok(Math.abs(toMonthlyAmount(10, 'weekly') - 520 / 12) < 1e-9);

    assert.equal(toAnnualAmount(20, 'monthly'), 240);
    assert.equal(toMonthlyAmount(20, 'monthly'), 20);

    assert.equal(toAnnualAmount(45, 'quarterly'), 180);
    assert.equal(toMonthlyAmount(45, 'quarterly'), 15);

    assert.equal(toAnnualAmount(120, 'yearly'), 120);
    assert.equal(toMonthlyAmount(120, 'yearly'), 10);

    for (const cycle of ['weekly', 'monthly', 'quarterly', 'yearly'] as const) {
      const annual = toAnnualAmount(29.5, cycle);
      const monthly = toMonthlyAmount(29.5, cycle);
      assert.ok(Math.abs(annual - monthly * 12) < 1e-9);
    }
  });

  it('computes multi-currency rollups and ignores paused subscriptions', () => {
    const subs: Subscription[] = [
      makeSub({ id: 'a', name: 'Claude', category: 'AI', price: 20, currency: 'USD', billingCycle: 'monthly' }),
      makeSub({ id: 'b', name: 'Hetzner', category: 'Cloud', price: 9.2, currency: 'EUR', billingCycle: 'monthly' }), // $10/mo at 0.92
      makeSub({ id: 'c', name: 'Copilot', category: 'DevTools', price: 120, currency: 'USD', billingCycle: 'yearly' }), // $10/mo
      makeSub({ id: 'd', name: 'Paused VPN', category: 'VPN', price: 50, currency: 'USD', active: false }),
    ];

    const summary = computeAnalyticsSummary(
      subs,
      { ...DEFAULT_PREFERENCES, baseCurrency: 'USD' },
      DEFAULT_FX_RATES,
      '2026-06-01',
    );

    assert.equal(summary.activeCount, 3);
    assert.equal(summary.inactiveCount, 1);
    assert.equal(summary.totalCount, 4);
    assert.equal(summary.monthlyTotal, 40);
    assert.equal(summary.annualTotal, 480);
    assert.equal(summary.mostExpensive?.subscription.id, 'a');
  });

  it('calculates sorted category breakdown percentages summing to 100%', () => {
    const subs: Subscription[] = [
      makeSub({ id: '1', category: 'AI', price: 60 }),
      makeSub({ id: '2', category: 'Cloud', price: 30 }),
      makeSub({ id: '3', category: 'VPN', price: 10 }),
    ];

    const breakdown = calculateCategoryBreakdown(subs, 'USD', DEFAULT_FX_RATES);
    assert.equal(breakdown.length, 3);
    assert.equal(breakdown[0]!.category, 'AI');
    assert.equal(breakdown[0]!.percentage, 60);
    assert.equal(breakdown[1]!.category, 'Cloud');
    assert.equal(breakdown[1]!.percentage, 30);
    assert.equal(breakdown[2]!.category, 'VPN');
    assert.equal(breakdown[2]!.percentage, 10);
    const totalPct = breakdown.reduce((sum, item) => sum + item.percentage, 0);
    assert.equal(totalPct, 100);
  });

  it('forecasts 7, 30, and 90-day cashflow with recurring weekly and monthly charges', () => {
    const subs: Subscription[] = [
      makeSub({
        id: 'weekly',
        name: 'Weekly Cloud Backup',
        price: 5,
        billingCycle: 'weekly',
        nextBillingDate: '2026-06-02',
      }),
      makeSub({
        id: 'monthly',
        name: 'Claude Pro',
        price: 20,
        billingCycle: 'monthly',
        nextBillingDate: '2026-06-05',
      }),
      makeSub({
        id: 'quarterly',
        name: 'Figma',
        price: 45,
        billingCycle: 'quarterly',
        nextBillingDate: '2026-07-15',
      }),
    ];

    const forecast = calculateCashflowForecast(subs, 'USD', DEFAULT_FX_RATES, '2026-06-01');
    // Next 7 days: June 1..June 8 -> weekly on June 2 ($5) + monthly on June 5 ($20) = $25
    assert.equal(forecast.next7Days.chargeCount, 2);
    assert.equal(forecast.next7Days.totalInBase, 25);

    // Next 30 days: June 1..July 1 -> weekly: Jun 2, 9, 16, 23, 30 (5*$5=$25) + monthly: Jun 5 ($20) = $45
    assert.equal(forecast.next30Days.chargeCount, 6);
    assert.equal(forecast.next30Days.totalInBase, 45);

    // Next 90 days: June 1..Aug 30 -> includes quarterly on Jul 15 ($45) + 3 monthly charges + 13 weekly charges
    assert.ok(forecast.next90Days.totalInBase > forecast.next30Days.totalInBase);
    assert.ok(
      forecast.next90Days.events.some((e) => e.subscriptionId === 'quarterly'),
    );
  });

  it('estimates annual switch savings only for active monthly subscriptions', () => {
    const subs: Subscription[] = [
      makeSub({ id: 'm1', name: 'Monthly A', price: 25, billingCycle: 'monthly' }), // $300/yr -> 20% = $60
      makeSub({ id: 'm2', name: 'Monthly B', price: 10, billingCycle: 'monthly' }), // $120/yr -> 20% = $24
      makeSub({ id: 'y1', name: 'Already Yearly', price: 100, billingCycle: 'yearly' }),
      makeSub({ id: 'p1', name: 'Paused Monthly', price: 50, billingCycle: 'monthly', active: false }),
    ];

    const savings = calculateYearlySwitchSavings(subs, 'USD', DEFAULT_FX_RATES, 20);
    assert.equal(savings.eligibleCount, 2);
    assert.equal(savings.totalAnnualSavingsInBase, 84);
    assert.equal(savings.candidates[0]!.subscriptionId, 'm1');
    assert.equal(savings.candidates[0]!.estimatedAnnualSavingsInBase, 60);
  });

  it('detects trial-ending, unused, high-cost, manual-renewal, and paused-autorenew alerts', () => {
    const subs: Subscription[] = [
      makeSub({
        id: 'trial',
        name: 'Linear Plus',
        price: 14,
        nextBillingDate: '2026-06-03',
        trialEndDate: '2026-06-03',
      }),
      makeSub({
        id: 'unused',
        name: 'Perplexity Pro',
        price: 20,
        tags: ['ai', 'unused'],
        nextBillingDate: '2026-06-25',
      }),
      makeSub({
        id: 'expensive',
        name: 'Enterprise GPU',
        price: 80,
        nextBillingDate: '2026-06-28',
      }),
      makeSub({
        id: 'manual',
        name: 'Mullvad VPN',
        price: 5,
        autoRenew: false,
        nextBillingDate: '2026-06-08',
      }),
      makeSub({
        id: 'paused',
        name: 'Old SaaS',
        price: 15,
        active: false,
        autoRenew: true,
      }),
    ];

    const alerts = detectSubscriptionAlerts(subs, 'USD', DEFAULT_FX_RATES, {
      referenceDateIso: '2026-06-01',
      highCostThresholdMonthly: 50,
    });

    const types = new Set(alerts.map((a) => a.type));
    assert.ok(types.has('trial-ending'));
    assert.ok(types.has('unused'));
    assert.ok(types.has('high-cost'));
    assert.ok(types.has('manual-renewal'));
    assert.ok(types.has('paused-autorenew'));

    // Critical alert (trial ending in 2 days) must be sorted first
    assert.equal(alerts[0]!.type, 'trial-ending');
    assert.equal(alerts[0]!.severity, 'critical');
  });
});
