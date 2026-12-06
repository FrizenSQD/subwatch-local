import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { AppState, Subscription } from '../src/core/types.ts';
import { createDefaultFxRates } from '../src/core/currency.ts';
import {
  DEFAULT_PREFERENCES,
  STORAGE_KEY,
  clearState,
  createDemoSubscriptions,
  exportStateToJson,
  exportSubscriptionsToCsv,
  loadState,
  parseSubscriptionsFromCsv,
  saveState,
  validateAndParseStateJson,
  type StorageLike,
} from '../src/core/storage.ts';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

describe('storage, JSON validation, CSV roundtrip, and demo dataset', () => {
  it('roundtrips full AppState through JSON backup and schema validation', () => {
    const state: AppState = {
      schemaVersion: 1,
      preferences: {
        ...DEFAULT_PREFERENCES,
        baseCurrency: 'EUR',
        theme: 'light',
        reminderDaysBefore: 5,
      },
      fxRates: {
        ...createDefaultFxRates(),
        EUR: 0.91,
      },
      subscriptions: createDemoSubscriptions('2026-06-01').slice(0, 3),
    };

    const json = exportStateToJson(state);
    const parsed = validateAndParseStateJson(json);

    assert.equal(parsed.ok, true);
    if (parsed.ok) {
      assert.equal(parsed.warnings.length, 0);
      assert.equal(parsed.data.preferences.baseCurrency, 'EUR');
      assert.equal(parsed.data.preferences.theme, 'light');
      assert.equal(parsed.data.preferences.reminderDaysBefore, 5);
      assert.equal(parsed.data.fxRates.EUR, 0.91);
      assert.equal(parsed.data.subscriptions.length, 3);
      assert.equal(parsed.data.subscriptions[0]!.name, 'Claude Pro');
    }
  });

  it('rejects malformed JSON, unsupported schema versions, and invalid subscription fields', () => {
    const badSyntax = validateAndParseStateJson('{invalid');
    assert.equal(badSyntax.ok, false);

    const badVersion = validateAndParseStateJson(
      JSON.stringify({ schemaVersion: 99, subscriptions: [] }),
    );
    assert.equal(badVersion.ok, false);

    const missingSubs = validateAndParseStateJson(JSON.stringify({ schemaVersion: 1 }));
    assert.equal(missingSubs.ok, false);

    const invalidDate = validateAndParseStateJson(
      JSON.stringify({
        schemaVersion: 1,
        subscriptions: [
          {
            id: 'x',
            name: 'Broken Plan',
            provider: 'Acme',
            category: 'AI',
            price: 10,
            currency: 'USD',
            billingCycle: 'monthly',
            nextBillingDate: '2026-02-30',
          },
        ],
      }),
    );
    assert.equal(invalidDate.ok, false);

    const negativePrice = validateAndParseStateJson(
      JSON.stringify({
        schemaVersion: 1,
        subscriptions: [
          {
            id: 'x',
            name: 'Negative Plan',
            category: 'AI',
            price: -5,
            currency: 'USD',
            billingCycle: 'monthly',
            nextBillingDate: '2026-06-15',
          },
        ],
      }),
    );
    assert.equal(negativePrice.ok, false);
  });

  it('handles duplicate IDs and unknown categories gracefully with warnings', () => {
    const raw = JSON.stringify({
      schemaVersion: 1,
      subscriptions: [
        {
          id: 'dup_1',
          name: 'Service One',
          category: 'LegacyCategory',
          price: 12,
          currency: 'USD',
          billingCycle: 'monthly',
          nextBillingDate: '2026-06-15',
        },
        {
          id: 'dup_1',
          name: 'Service Two',
          category: 'AI',
          price: 20,
          currency: 'EUR',
          billingCycle: 'monthly',
          nextBillingDate: '2026-06-20',
        },
      ],
    });

    const parsed = validateAndParseStateJson(raw);
    assert.equal(parsed.ok, true);
    if (parsed.ok) {
      assert.equal(parsed.data.subscriptions[0]!.category, 'Other');
      assert.notEqual(
        parsed.data.subscriptions[0]!.id,
        parsed.data.subscriptions[1]!.id,
      );
      assert.ok(parsed.warnings.length >= 2);
    }
  });

  it('roundtrips CSV with quoted commas, escaped quotes, and multiline notes', () => {
    const subs: Subscription[] = [
      {
        id: 'csv_1',
        name: 'Claude "Max", Team Edition',
        provider: 'Anthropic, PBC',
        category: 'AI',
        price: 100,
        currency: 'USD',
        billingCycle: 'monthly',
        nextBillingDate: '2026-07-01',
        autoRenew: true,
        trialEndDate: '2026-06-20',
        notes: 'Line 1: shared with "core" team,\nLine 2: review quarterly.',
        tags: ['ai', 'team', 'priority'],
        active: true,
      },
      {
        id: 'csv_2',
        name: 'Mullvad VPN',
        provider: 'Mullvad',
        category: 'VPN',
        price: 5,
        currency: 'EUR',
        billingCycle: 'monthly',
        nextBillingDate: '2026-07-10',
        autoRenew: false,
        trialEndDate: null,
        notes: '',
        tags: [],
        active: false,
      },
    ];

    const csv = `\uFEFF${exportSubscriptionsToCsv(subs)}`; // Test BOM support too
    const imported = parseSubscriptionsFromCsv(csv);

    assert.equal(imported.errors.length, 0);
    assert.equal(imported.subscriptions.length, 2);

    const first = imported.subscriptions[0]!;
    assert.equal(first.id, 'csv_1');
    assert.equal(first.name, 'Claude "Max", Team Edition');
    assert.equal(first.provider, 'Anthropic, PBC');
    assert.equal(
      first.notes,
      'Line 1: shared with "core" team,\nLine 2: review quarterly.',
    );
    assert.equal(first.trialEndDate, '2026-06-20');
    assert.deepEqual(first.tags, ['ai', 'team', 'priority']);
    assert.equal(first.autoRenew, true);
    assert.equal(first.active, true);

    const second = imported.subscriptions[1]!;
    assert.equal(second.autoRenew, false);
    assert.equal(second.active, false);
    assert.equal(second.trialEndDate, null);
  });

  it('reports clear errors when required CSV headers are missing', () => {
    const result = parseSubscriptionsFromCsv('name,provider\r\nClaude,Anthropic\r\n');
    assert.equal(result.subscriptions.length, 0);
    assert.equal(result.errors.length, 1);
    assert.match(result.errors[0]!, /missing required column/i);
  });

  it('persists to LocalStorage, clears cleanly, and recovers from corrupted storage', () => {
    const mem = createMemoryStorage();
    const initial = loadState(mem);
    assert.equal(initial.subscriptions.length, 0);

    const state: AppState = {
      ...initial,
      subscriptions: createDemoSubscriptions('2026-06-01').slice(0, 2),
    };
    assert.equal(saveState(state, mem), true);

    const loaded = loadState(mem);
    assert.equal(loaded.subscriptions.length, 2);

    // Corrupt storage manually
    mem.setItem(STORAGE_KEY, 'not-valid-json{{{');
    const recovered = loadState(mem);
    assert.equal(recovered.subscriptions.length, 0);

    clearState(mem);
    assert.equal(mem.getItem(STORAGE_KEY), null);
  });

  it('provides a realistic 2026 demo dataset with diverse currencies, cycles, trials, and alerts', () => {
    const demo = createDemoSubscriptions('2026-06-01');
    assert.ok(demo.length >= 10);

    const uniqueIds = new Set(demo.map((s) => s.id));
    assert.equal(uniqueIds.size, demo.length);

    const currencies = new Set(demo.map((s) => s.currency));
    assert.ok(currencies.size >= 3, 'Demo dataset should span multiple currencies');

    const cycles = new Set(demo.map((s) => s.billingCycle));
    assert.ok(cycles.has('monthly'));
    assert.ok(cycles.has('quarterly'));
    assert.ok(cycles.has('yearly'));

    assert.ok(demo.some((s) => s.trialEndDate !== null), 'Should include an active trial');
    assert.ok(
      demo.some((s) => s.tags.includes('unused')),
      'Should include an unused-tagged review candidate',
    );
    assert.ok(
      demo.some((s) => s.autoRenew === false),
      'Should include a manual-renewal service',
    );
  });
});
