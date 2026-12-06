import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  SUPPORTED_CURRENCIES,
  type CurrencyCode,
} from '../src/core/types.ts';
import {
  CURRENCY_METADATA,
  DEFAULT_FX_RATES,
  convertCurrency,
  formatCurrency,
  getExchangeRate,
  normalizeFxRates,
  roundMoney,
} from '../src/core/currency.ts';

describe('currency module', () => {
  it('supports all 9 required currencies with metadata and positive default rates', () => {
    const expected: CurrencyCode[] = [
      'USD',
      'EUR',
      'GBP',
      'RUB',
      'JPY',
      'CAD',
      'AUD',
      'CHF',
      'CNY',
    ];
    assert.deepEqual([...SUPPORTED_CURRENCIES], expected);
    for (const code of expected) {
      assert.ok(CURRENCY_METADATA[code].symbol.length > 0);
      assert.ok(DEFAULT_FX_RATES[code] > 0);
    }
    assert.equal(DEFAULT_FX_RATES.USD, 1);
  });

  it('returns exact amount on same-currency conversion and zero on zero', () => {
    assert.equal(convertCurrency(19.99, 'EUR', 'EUR'), 19.99);
    assert.equal(convertCurrency(0, 'USD', 'JPY'), 0);
    assert.equal(getExchangeRate('GBP', 'GBP'), 1);
  });

  it('converts across currencies accurately and preserves roundtrip symmetry', () => {
    const eurToUsd = convertCurrency(92, 'EUR', 'USD', DEFAULT_FX_RATES);
    assert.ok(Math.abs(eurToUsd - 100) < 1e-9);

    const rubToEur = convertCurrency(8850, 'RUB', 'EUR', DEFAULT_FX_RATES);
    assert.ok(Math.abs(rubToEur - 92) < 1e-9);

    const backToRub = convertCurrency(rubToEur, 'EUR', 'RUB', DEFAULT_FX_RATES);
    assert.ok(Math.abs(backToRub - 8850) < 1e-9);
  });

  it('respects custom editable FX rates while rejecting invalid values and keeping USD=1', () => {
    const custom = normalizeFxRates({
      USD: 99,
      EUR: 0.85,
      RUB: '95.25',
      GBP: -2,
      JPY: Number.NaN,
      CNY: 0,
    });

    assert.equal(custom.USD, 1);
    assert.equal(custom.EUR, 0.85);
    assert.equal(custom.RUB, 95.25);
    assert.equal(custom.GBP, DEFAULT_FX_RATES.GBP);
    assert.equal(custom.JPY, DEFAULT_FX_RATES.JPY);
    assert.equal(custom.CNY, DEFAULT_FX_RATES.CNY);

    const converted = convertCurrency(85, 'EUR', 'USD', custom);
    assert.ok(Math.abs(converted - 100) < 1e-9);
  });

  it('rounds JPY to 0 decimals and other currencies to 2 decimals', () => {
    assert.equal(roundMoney(1510.6, 'JPY'), 1511);
    assert.equal(roundMoney(19.995, 'USD'), 20);
    assert.equal(roundMoney(12.344, 'EUR'), 12.34);

    const formattedUsd = formatCurrency(20, 'USD');
    const formattedJpy = formatCurrency(1500, 'JPY');
    assert.match(formattedUsd, /20\.00/);
    assert.match(formattedJpy, /1,500/);
    assert.doesNotMatch(formattedJpy, /\.\d+/);
  });

  it('throws on non-finite amount or non-positive exchange rate', () => {
    assert.throws(() => convertCurrency(Number.NaN, 'USD', 'EUR'), RangeError);
    assert.throws(
      () =>
        convertCurrency(10, 'USD', 'EUR', {
          ...DEFAULT_FX_RATES,
          EUR: 0,
        }),
      RangeError,
    );
  });
});
