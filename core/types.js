export const SUPPORTED_CURRENCIES = [
  'USD',
  'EUR',
  'GBP',
  'RUB',
  'JPY',
  'CAD',
  'AUD',
  'CHF',
  'CNY',
]         ;

                                                                 

export const SUBSCRIPTION_CATEGORIES = [
  'AI',
  'Cloud',
  'DevTools',
  'VPN',
  'Streaming',
  'Productivity',
  'Other',
]         ;

                                                                            

export const BILLING_CYCLES = [
  'weekly',
  'monthly',
  'quarterly',
  'yearly',
]         ;

                                                           

                                         

                               
                         
                              
                             
                               
 

export const CATEGORY_META                                                       = {
  AI: {
    label: 'AI & LLMs',
    colorLight: '#B84A2F',
    colorDark: '#E07A5F',
    description: 'LLMs, coding assistants, voice and image generation',
  },
  Cloud: {
    label: 'Cloud & Hosting',
    colorLight: '#2E5B88',
    colorDark: '#6BA0D4',
    description: 'VPS, edge platforms, storage, domains, databases',
  },
  DevTools: {
    label: 'DevTools',
    colorLight: '#2D6E4E',
    colorDark: '#63B387',
    description: 'IDEs, CI/CD, API tooling, monitoring, repositories',
  },
  VPN: {
    label: 'VPN & Security',
    colorLight: '#56528A',
    colorDark: '#9A96D6',
    description: 'VPNs, password managers, encrypted email, DNS',
  },
  Streaming: {
    label: 'Streaming & Media',
    colorLight: '#A8741D',
    colorDark: '#DFA94B',
    description: 'Music, video, podcasts, news, gaming passes',
  },
  Productivity: {
    label: 'Productivity',
    colorLight: '#246B6D',
    colorDark: '#5AB6B8',
    description: 'Design, project trackers, notes, calendars, office suites',
  },
  Other: {
    label: 'Other',
    colorLight: '#6F6A62',
    colorDark: '#A09A90',
    description: 'Mobile plans, memberships, fitness, misc recurring bills',
  },
};

export const BILLING_CYCLE_LABELS                                         = {
  weekly: 'Weekly',
  monthly: 'Monthly',
  quarterly: 'Quarterly',
  yearly: 'Yearly',
};

export const BILLING_CYCLE_SHORT                                         = {
  weekly: 'wk',
  monthly: 'mo',
  quarterly: 'qtr',
  yearly: 'yr',
};

                               
             
               
                   
                                 
                
                         
                             
                                        
                     
                                                   
                
                 
                  
                     
                     
 

                                                   

                                  
                             
                   
                                   
                                    
                             
 

                           
                   
                      
                               
                   
                                
 

export function isCurrencyCode(value         )                        {
  return (
    typeof value === 'string' &&
    (SUPPORTED_CURRENCIES                     ).includes(value)
  );
}

export function isSubscriptionCategory(value         )                                {
  return (
    typeof value === 'string' &&
    (SUBSCRIPTION_CATEGORIES                     ).includes(value)
  );
}

export function isBillingCycle(value         )                        {
  return (
    typeof value === 'string' &&
    (BILLING_CYCLES                     ).includes(value)
  );
}

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidIsoDate(value         )                  {
  if (typeof value !== 'string') {
    return false;
  }
  const match = ISO_DATE_PATTERN.exec(value);
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const check = new Date(Date.UTC(year, month - 1, day));
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  );
}

export function createSubscriptionId(prefix = 'sub')         {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `${prefix}_${globalThis.crypto.randomUUID().slice(0, 12)}`;
  }
  const random = Math.random().toString(36).slice(2, 10);
  const stamp = Date.now().toString(36);
  return `${prefix}_${stamp}_${random}`;
}

export function normalizeTags(input                            )           {
  const rawList = Array.isArray(input)
    ? input
    : input.split(/[,;]/);
  const seen = new Set        ();
  const result           = [];
  for (const raw of rawList) {
    const cleaned = raw.trim().toLowerCase().replace(/\s+/g, '-');
    if (cleaned.length > 0 && !seen.has(cleaned)) {
      seen.add(cleaned);
      result.push(cleaned);
    }
  }
  return result;
}


//# sourceURL=core/types.ts