import {
  SUPPORTED_CURRENCIES,
                    
               
} from './types.js';

                                   
                              
                          
                        
                            
 

export const CURRENCY_METADATA                                                   = {
  USD: { code: 'USD', symbol: '$', name: 'US Dollar', decimals: 2 },
  EUR: { code: 'EUR', symbol: '€', name: 'Euro', decimals: 2 },
  GBP: { code: 'GBP', symbol: '£', name: 'British Pound', decimals: 2 },
  RUB: { code: 'RUB', symbol: '₽', name: 'Russian Ruble', decimals: 2 },
  JPY: { code: 'JPY', symbol: '¥', name: 'Japanese Yen', decimals: 0 },
  CAD: { code: 'CAD', symbol: 'C$', name: 'Canadian Dollar', decimals: 2 },
  AUD: { code: 'AUD', symbol: 'A$', name: 'Australian Dollar', decimals: 2 },
  CHF: { code: 'CHF', symbol: 'CHF', name: 'Swiss Franc', decimals: 2 },
  CNY: { code: 'CNY', symbol: '¥', name: 'Chinese Yuan', decimals: 2 },
};

/**
 * Built-in baseline FX rates expressed as units of currency per 1 USD.
 * Users can override any non-USD rate locally in settings.
 */
export const DEFAULT_FX_RATES                    = {
  USD: 1,
  EUR: 0.92,
  GBP: 0.79,
  RUB: 88.5,
  JPY: 151.0,
  CAD: 1.38,
  AUD: 1.54,
  CHF: 0.88,
  CNY: 7.24,
};

export function createDefaultFxRates()          {
  return { ...DEFAULT_FX_RATES };
}

export function normalizeFxRates(
  partial                                          ,
)          {
  const rates          = createDefaultFxRates();
  if (!partial || typeof partial !== 'object') {
    return rates;
  }
  for (const code of SUPPORTED_CURRENCIES) {
    if (code === 'USD') {
      rates.USD = 1;
      continue;
    }
    const candidate = partial[code];
    const numeric =
      typeof candidate === 'number'
        ? candidate
        : typeof candidate === 'string' && candidate.trim() !== ''
          ? Number(candidate)
          : NaN;
    if (Number.isFinite(numeric) && numeric > 0) {
      rates[code] = numeric;
    }
  }
  return rates;
}

export function getExchangeRate(
  from              ,
  to              ,
  rates                    = DEFAULT_FX_RATES,
)         {
  if (from === to) {
    return 1;
  }
  const fromRate = rates[from];
  const toRate = rates[to];
  if (!Number.isFinite(fromRate) || fromRate <= 0) {
    throw new RangeError(`Invalid FX rate for source currency ${from}`);
  }
  if (!Number.isFinite(toRate) || toRate <= 0) {
    throw new RangeError(`Invalid FX rate for target currency ${to}`);
  }
  return toRate / fromRate;
}

export function convertCurrency(
  amount        ,
  from              ,
  to              ,
  rates                    = DEFAULT_FX_RATES,
)         {
  if (!Number.isFinite(amount)) {
    throw new RangeError(`Amount must be a finite number, received ${amount}`);
  }
  if (from === to || amount === 0) {
    return amount === 0 ? 0 : amount;
  }
  return amount * getExchangeRate(from, to, rates);
}

export function roundMoney(amount        , currency               = 'USD')         {
  const decimals = CURRENCY_METADATA[currency].decimals;
  const factor = 10 ** decimals;
  return Math.round((amount + Number.EPSILON) * factor) / factor;
}

                                        
                  
                    
                                 
                                 
 

export function formatCurrency(
  amount        ,
  currency              ,
  options                        = {},
)         {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const meta = CURRENCY_METADATA[currency];
  const locale = options.locale ?? 'en-US';
  const maxDigits = options.maximumFractionDigits ?? meta.decimals;
  const minDigits = options.compact
    ? 0
    : (options.minimumFractionDigits ?? Math.min(meta.decimals, maxDigits));

  try {
    const formatter = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      currencyDisplay: 'narrowSymbol',
      notation: options.compact ? 'compact' : 'standard',
      minimumFractionDigits: minDigits,
      maximumFractionDigits: maxDigits,
    });
    return formatter.format(safeAmount);
  } catch {
    const fixed = roundMoney(safeAmount, currency).toFixed(meta.decimals);
    return `${meta.symbol}${fixed}`;
  }
}

export function formatFxRatePreview(
  currency              ,
  rates                    = DEFAULT_FX_RATES,
)         {
  if (currency === 'USD') {
    return '1 USD = 1.00 USD (Base anchor)';
  }
  const value = rates[currency];
  const decimals = value >= 50 ? 2 : 4;
  return `1 USD = ${value.toFixed(decimals)} ${currency}`;
}


//# sourceURL=core/currency.ts