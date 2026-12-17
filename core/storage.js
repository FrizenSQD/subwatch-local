import {
  createSubscriptionId,
  isBillingCycle,
  isCurrencyCode,
  isSubscriptionCategory,
  isValidIsoDate,
  normalizeTags,
                
                    
                       
} from './types.js';
import { createDefaultFxRates, normalizeFxRates } from './currency.js';
import { addDays, getTodayIsoDate } from './calendar.js';

export const STORAGE_KEY = 'subwatch_local_state_v1';

export const DEFAULT_PREFERENCES                            = {
  baseCurrency: 'USD',
  theme: 'dark',
  highCostThresholdMonthly: 35,
  yearlyDiscountEstimatePct: 16,
  reminderDaysBefore: 3,
};

                              
                                      
                                            
                                
 

                                 
                                                                        
                                                   

export function createDefaultState()           {
  return {
    schemaVersion: 1,
    preferences: { ...DEFAULT_PREFERENCES },
    fxRates: createDefaultFxRates(),
    subscriptions: [],
  };
}

export function normalizePreferences(
  raw         ,
)                  {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_PREFERENCES };
  }
  const obj = raw                           ;
  const baseCurrency = isCurrencyCode(obj.baseCurrency)
    ? obj.baseCurrency
    : DEFAULT_PREFERENCES.baseCurrency;
  const theme = obj.theme === 'light' || obj.theme === 'dark'
    ? obj.theme
    : DEFAULT_PREFERENCES.theme;
  const highCostThresholdMonthly =
    typeof obj.highCostThresholdMonthly === 'number' &&
    Number.isFinite(obj.highCostThresholdMonthly) &&
    obj.highCostThresholdMonthly > 0
      ? obj.highCostThresholdMonthly
      : DEFAULT_PREFERENCES.highCostThresholdMonthly;
  const yearlyDiscountEstimatePct =
    typeof obj.yearlyDiscountEstimatePct === 'number' &&
    Number.isFinite(obj.yearlyDiscountEstimatePct) &&
    obj.yearlyDiscountEstimatePct >= 0 &&
    obj.yearlyDiscountEstimatePct <= 50
      ? obj.yearlyDiscountEstimatePct
      : DEFAULT_PREFERENCES.yearlyDiscountEstimatePct;
  const reminderDaysBefore =
    typeof obj.reminderDaysBefore === 'number' &&
    Number.isFinite(obj.reminderDaysBefore) &&
    obj.reminderDaysBefore >= 0 &&
    obj.reminderDaysBefore <= 30
      ? Math.floor(obj.reminderDaysBefore)
      : DEFAULT_PREFERENCES.reminderDaysBefore;

  return {
    baseCurrency,
    theme,
    highCostThresholdMonthly,
    yearlyDiscountEstimatePct,
    reminderDaysBefore,
  };
}

export function validateSubscriptionRecord(
  raw         ,
  index = 0,
)                                 {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: `Subscription at index ${index} must be an object.` };
  }
  const obj = raw                           ;
  const warnings           = [];

  const name = typeof obj.name === 'string' ? obj.name.trim() : '';
  if (!name) {
    return { ok: false, error: `Subscription at index ${index} is missing a valid "name".` };
  }

  const price =
    typeof obj.price === 'number'
      ? obj.price
      : typeof obj.price === 'string' && obj.price.trim() !== ''
        ? Number(obj.price)
        : NaN;
  if (!Number.isFinite(price) || price < 0) {
    return {
      ok: false,
      error: `Subscription "${name}" has an invalid non-negative "price".`,
    };
  }

  if (!isCurrencyCode(obj.currency)) {
    return {
      ok: false,
      error: `Subscription "${name}" has unsupported currency "${String(obj.currency)}".`,
    };
  }

  if (!isBillingCycle(obj.billingCycle)) {
    return {
      ok: false,
      error: `Subscription "${name}" has invalid billingCycle "${String(obj.billingCycle)}".`,
    };
  }

  if (!isValidIsoDate(obj.nextBillingDate)) {
    return {
      ok: false,
      error: `Subscription "${name}" has invalid nextBillingDate "${String(obj.nextBillingDate)}" (expected YYYY-MM-DD).`,
    };
  }

  let category = obj.category;
  if (!isSubscriptionCategory(category)) {
    warnings.push(`Unknown category "${String(category)}" on "${name}" defaulted to "Other".`);
    category = 'Other';
  }

  let trialEndDate                = null;
  if (obj.trialEndDate !== null && obj.trialEndDate !== undefined && obj.trialEndDate !== '') {
    if (!isValidIsoDate(obj.trialEndDate)) {
      return {
        ok: false,
        error: `Subscription "${name}" has invalid trialEndDate "${String(obj.trialEndDate)}" (expected YYYY-MM-DD).`,
      };
    }
    trialEndDate = obj.trialEndDate;
  }

  const id =
    typeof obj.id === 'string' && obj.id.trim().length > 0
      ? obj.id.trim()
      : createSubscriptionId();
  const provider =
    typeof obj.provider === 'string' ? obj.provider.trim() : '';
  const notes =
    typeof obj.notes === 'string' ? obj.notes : '';
  const autoRenew =
    typeof obj.autoRenew === 'boolean' ? obj.autoRenew : true;
  const active =
    typeof obj.active === 'boolean' ? obj.active : true;

  let tags           = [];
  if (Array.isArray(obj.tags)) {
    tags = normalizeTags(obj.tags.filter((item)                 => typeof item === 'string'));
  } else if (typeof obj.tags === 'string') {
    tags = normalizeTags(obj.tags);
  }

  const subscription               = {
    id,
    name,
    provider,
    category,
    price,
    currency: obj.currency,
    billingCycle: obj.billingCycle,
    nextBillingDate: obj.nextBillingDate,
    autoRenew,
    trialEndDate,
    notes,
    tags,
    active,
    createdAt: typeof obj.createdAt === 'string' ? obj.createdAt : undefined,
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : undefined,
  };

  return { ok: true, data: subscription, warnings };
}

export function exportStateToJson(state          )         {
  const payload           = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    preferences: normalizePreferences(state.preferences),
    fxRates: normalizeFxRates(state.fxRates),
    subscriptions: state.subscriptions,
  };
  return `${JSON.stringify(payload, null, 2)}\n`;
}

export function validateAndParseStateJson(rawJson        )                             {
  if (typeof rawJson !== 'string' || rawJson.trim().length === 0) {
    return { ok: false, error: 'Backup JSON is empty.' };
  }

  let parsed         ;
  try {
    parsed = JSON.parse(rawJson);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Syntax error';
    return { ok: false, error: `Invalid JSON syntax: ${message}` };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Backup root must be a JSON object.' };
  }

  const root = parsed                           ;
  if (root.schemaVersion !== undefined && root.schemaVersion !== 1) {
    return {
      ok: false,
      error: `Unsupported backup schemaVersion "${String(root.schemaVersion)}" (expected 1).`,
    };
  }

  if (!Array.isArray(root.subscriptions)) {
    return { ok: false, error: 'Backup JSON must contain a "subscriptions" array.' };
  }

  const warnings           = [];
  const subscriptions                 = [];
  const seenIds = new Set        ();

  for (let i = 0; i < root.subscriptions.length; i += 1) {
    const check = validateSubscriptionRecord(root.subscriptions[i], i);
    if (!check.ok) {
      return check;
    }
    warnings.push(...check.warnings);
    const sub = check.data;
    if (seenIds.has(sub.id)) {
      const reassignedId = createSubscriptionId();
      warnings.push(`Duplicate subscription id "${sub.id}" reassigned to "${reassignedId}".`);
      subscriptions.push({ ...sub, id: reassignedId });
      seenIds.add(reassignedId);
    } else {
      subscriptions.push(sub);
      seenIds.add(sub.id);
    }
  }

  const state           = {
    schemaVersion: 1,
    exportedAt: typeof root.exportedAt === 'string' ? root.exportedAt : undefined,
    preferences: normalizePreferences(root.preferences),
    fxRates: normalizeFxRates(
      root.fxRates && typeof root.fxRates === 'object'
        ? (root.fxRates                                    )
        : undefined,
    ),
    subscriptions,
  };

  return { ok: true, data: state, warnings };
}

function getDefaultStorage()                     {
  try {
    if (typeof globalThis.localStorage !== 'undefined') {
      return globalThis.localStorage;
    }
  } catch {
    // Restricted storage context (e.g. sandboxed iframe / private mode)
  }
  return null;
}

export function loadState(storage                     = getDefaultStorage())           {
  if (!storage) {
    return createDefaultState();
  }
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) {
      return createDefaultState();
    }
    const parsed = validateAndParseStateJson(raw);
    if (!parsed.ok) {
      return createDefaultState();
    }
    return parsed.data;
  } catch {
    return createDefaultState();
  }
}

export function saveState(
  state          ,
  storage                     = getDefaultStorage(),
)          {
  if (!storage) {
    return false;
  }
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function clearState(storage                     = getDefaultStorage())       {
  if (!storage) {
    return;
  }
  try {
    storage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage removal errors
  }
}

const CSV_COLUMNS = [
  'id',
  'name',
  'provider',
  'category',
  'price',
  'currency',
  'billingCycle',
  'nextBillingDate',
  'autoRenew',
  'trialEndDate',
  'tags',
  'active',
  'notes',
]         ;

function escapeCsvCell(value        )         {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function exportSubscriptionsToCsv(subscriptions                         )         {
  const rows           = [CSV_COLUMNS.join(',')];

  for (const sub of subscriptions) {
    const values = [
      sub.id,
      sub.name,
      sub.provider,
      sub.category,
      String(sub.price),
      sub.currency,
      sub.billingCycle,
      sub.nextBillingDate,
      sub.autoRenew ? 'true' : 'false',
      sub.trialEndDate ?? '',
      sub.tags.join(';'),
      sub.active ? 'true' : 'false',
      sub.notes,
    ];
    rows.push(values.map(escapeCsvCell).join(','));
  }

  return `${rows.join('\r\n')}\r\n`;
}

/**
 * RFC 4180 compliant CSV parser supporting quoted commas, escaped quotes (""),
 * embedded newlines, CRLF/LF endings, and optional UTF-8 BOM.
 */
export function parseCsvMatrix(csvText        )             {
  const input = csvText.charCodeAt(0) === 0xfeff ? csvText.slice(1) : csvText;
  const rows             = [];
  let row           = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i] ;

    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"' && cell.length === 0) {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r') {
      if (input[i + 1] === '\n') {
        i += 1;
      }
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  return rows.filter((r) => !(r.length === 1 && r[0] .trim() === ''));
}

function parseCsvBoolean(value                    , defaultValue         )          {
  if (value === undefined || value.trim() === '') {
    return defaultValue;
  }
  const lowered = value.trim().toLowerCase();
  if (lowered === 'true' || lowered === '1' || lowered === 'yes') {
    return true;
  }
  if (lowered === 'false' || lowered === '0' || lowered === 'no') {
    return false;
  }
  return defaultValue;
}

                                  
                                         
                            
                              
 

export function parseSubscriptionsFromCsv(csvText        )                  {
  const matrix = parseCsvMatrix(csvText);
  if (matrix.length < 2) {
    return {
      subscriptions: [],
      errors: ['CSV must include a header row and at least one subscription row.'],
      warnings: [],
    };
  }

  const headers = matrix[0] .map((h) => h.trim().toLowerCase());
  const headerIndex = new Map                ();
  headers.forEach((header, idx) => {
    headerIndex.set(header, idx);
  });

  const requiredHeaders = ['name', 'price', 'currency', 'billingcycle', 'nextbillingdate'];
  const missingHeaders = requiredHeaders.filter((h) => !headerIndex.has(h));
  if (missingHeaders.length > 0) {
    return {
      subscriptions: [],
      errors: [`CSV is missing required column(s): ${missingHeaders.join(', ')}`],
      warnings: [],
    };
  }

  const getField = (row          , key        )         => {
    const idx = headerIndex.get(key);
    return idx !== undefined && idx < row.length ? row[idx]  : '';
  };

  const subscriptions                 = [];
  const errors           = [];
  const warnings           = [];

  for (let rowIdx = 1; rowIdx < matrix.length; rowIdx += 1) {
    const row = matrix[rowIdx] ;
    const rawRecord = {
      id: getField(row, 'id').trim() || createSubscriptionId(),
      name: getField(row, 'name').trim(),
      provider: getField(row, 'provider').trim(),
      category: getField(row, 'category').trim() || 'Other',
      price: Number(getField(row, 'price').trim()),
      currency: getField(row, 'currency').trim().toUpperCase(),
      billingCycle: getField(row, 'billingcycle').trim().toLowerCase(),
      nextBillingDate: getField(row, 'nextbillingdate').trim(),
      autoRenew: parseCsvBoolean(getField(row, 'autorenew'), true),
      trialEndDate: getField(row, 'trialenddate').trim() || null,
      tags: normalizeTags(getField(row, 'tags')),
      active: parseCsvBoolean(getField(row, 'active'), true),
      notes: getField(row, 'notes'),
    };

    const result = validateSubscriptionRecord(rawRecord, rowIdx - 1);
    if (!result.ok) {
      errors.push(`Row ${rowIdx + 1}: ${result.error}`);
    } else {
      subscriptions.push(result.data);
      warnings.push(...result.warnings.map((w) => `Row ${rowIdx + 1}: ${w}`));
    }
  }

  return { subscriptions, errors, warnings };
}

/**
 * Realistic 2026 personal + developer subscription portfolio so first-time
 * visitors can immediately inspect multi-currency totals, trials, alerts,
 * cashflow forecasting, and .ics export in one click.
 */
export function createDemoSubscriptions(
  referenceDateIso         = getTodayIsoDate(),
)                 {
  const stamp = new Date().toISOString();
  return [
    {
      id: 'demo_claude_pro',
      name: 'Claude Pro',
      provider: 'Anthropic',
      category: 'AI',
      price: 20,
      currency: 'USD',
      billingCycle: 'monthly',
      nextBillingDate: addDays(referenceDateIso, 2),
      autoRenew: true,
      trialEndDate: null,
      notes: 'Primary daily coding & architecture assistant.',
      tags: ['ai', 'work', 'essential'],
      active: true,
      createdAt: stamp,
      updatedAt: stamp,
    },
    {
      id: 'demo_chatgpt_plus',
      name: 'ChatGPT Plus',
      provider: 'OpenAI',
      category: 'AI',
      price: 20,
      currency: 'USD',
      billingCycle: 'monthly',
      nextBillingDate: addDays(referenceDateIso, 6),
      autoRenew: true,
      trialEndDate: null,
      notes: 'Voice mode, image tasks, and deep research fallback.',
      tags: ['ai', 'research'],
      active: true,
      createdAt: stamp,
      updatedAt: stamp,
    },
    {
      id: 'demo_cursor_pro',
      name: 'Cursor Pro',
      provider: 'Anysphere',
      category: 'DevTools',
      price: 20,
      currency: 'USD',
      billingCycle: 'monthly',
      nextBillingDate: addDays(referenceDateIso, 11),
      autoRenew: true,
      trialEndDate: null,
      notes: 'AI-native editor for TypeScript and Go repos.',
      tags: ['ide', 'work', 'essential'],
      active: true,
      createdAt: stamp,
      updatedAt: stamp,
    },
    {
      id: 'demo_vercel_pro',
      name: 'Vercel Pro',
      provider: 'Vercel',
      category: 'Cloud',
      price: 20,
      currency: 'USD',
      billingCycle: 'monthly',
      nextBillingDate: addDays(referenceDateIso, 15),
      autoRenew: true,
      trialEndDate: null,
      notes: 'Preview deployments and edge hosting for side projects.',
      tags: ['hosting', 'frontend'],
      active: true,
      createdAt: stamp,
      updatedAt: stamp,
    },
    {
      id: 'demo_hetzner_cx32',
      name: 'Hetzner Cloud CX32',
      provider: 'Hetzner',
      category: 'Cloud',
      price: 12.9,
      currency: 'EUR',
      billingCycle: 'monthly',
      nextBillingDate: addDays(referenceDateIso, 4),
      autoRenew: true,
      trialEndDate: null,
      notes: 'Falkenstein VPS running self-hosted backups and Docker apps.',
      tags: ['vps', 'eu', 'essential'],
      active: true,
      createdAt: stamp,
      updatedAt: stamp,
    },
    {
      id: 'demo_mullvad_vpn',
      name: 'Mullvad VPN',
      provider: 'Mullvad',
      category: 'VPN',
      price: 5,
      currency: 'EUR',
      billingCycle: 'monthly',
      nextBillingDate: addDays(referenceDateIso, 8),
      autoRenew: false,
      trialEndDate: null,
      notes: 'Prepaid account voucher — top up manually before expiry.',
      tags: ['privacy', 'travel'],
      active: true,
      createdAt: stamp,
      updatedAt: stamp,
    },
    {
      id: 'demo_spotify_duo',
      name: 'Spotify Duo',
      provider: 'Spotify',
      category: 'Streaming',
      price: 14.99,
      currency: 'EUR',
      billingCycle: 'monthly',
      nextBillingDate: addDays(referenceDateIso, 18),
      autoRenew: true,
      trialEndDate: null,
      notes: 'Shared music & podcasts plan.',
      tags: ['music', 'shared'],
      active: true,
      createdAt: stamp,
      updatedAt: stamp,
    },
    {
      id: 'demo_linear_plus',
      name: 'Linear Plus',
      provider: 'Linear',
      category: 'Productivity',
      price: 14,
      currency: 'USD',
      billingCycle: 'monthly',
      nextBillingDate: addDays(referenceDateIso, 5),
      autoRenew: true,
      trialEndDate: addDays(referenceDateIso, 5),
      notes: 'Evaluating roadmap & cycles before trial converts.',
      tags: ['planning', 'trial'],
      active: true,
      createdAt: stamp,
      updatedAt: stamp,
    },
    {
      id: 'demo_github_copilot',
      name: 'GitHub Copilot Pro',
      provider: 'GitHub',
      category: 'DevTools',
      price: 100,
      currency: 'USD',
      billingCycle: 'yearly',
      nextBillingDate: addDays(referenceDateIso, 54),
      autoRenew: true,
      trialEndDate: null,
      notes: 'Annual plan saved 17% compared to monthly billing.',
      tags: ['git', 'yearly'],
      active: true,
      createdAt: stamp,
      updatedAt: stamp,
    },
    {
      id: 'demo_figma_pro',
      name: 'Figma Professional',
      provider: 'Figma',
      category: 'Productivity',
      price: 45,
      currency: 'USD',
      billingCycle: 'quarterly',
      nextBillingDate: addDays(referenceDateIso, 26),
      autoRenew: true,
      trialEndDate: null,
      notes: 'Design systems and interactive UI specs.',
      tags: ['design', 'ui'],
      active: true,
      createdAt: stamp,
      updatedAt: stamp,
    },
    {
      id: 'demo_perplexity_pro',
      name: 'Perplexity Pro',
      provider: 'Perplexity AI',
      category: 'AI',
      price: 20,
      currency: 'USD',
      billingCycle: 'monthly',
      nextBillingDate: addDays(referenceDateIso, 21),
      autoRenew: true,
      trialEndDate: null,
      notes: 'Significant overlap with Claude and ChatGPT — review before renewing.',
      tags: ['ai', 'search', 'unused'],
      active: true,
      createdAt: stamp,
      updatedAt: stamp,
    },
    {
      id: 'demo_icloud_2tb',
      name: 'iCloud+ 2TB',
      provider: 'Apple',
      category: 'Cloud',
      price: 8.99,
      currency: 'GBP',
      billingCycle: 'monthly',
      nextBillingDate: addDays(referenceDateIso, 13),
      autoRenew: true,
      trialEndDate: null,
      notes: 'Encrypted photo library and Private Relay.',
      tags: ['mobile', 'backup'],
      active: true,
      createdAt: stamp,
      updatedAt: stamp,
    },
  ];
}


//# sourceURL=core/storage.ts