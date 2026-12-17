import {
  SUBSCRIPTION_CATEGORIES,
                    
                    
               
                    
                            
                       
} from './types.js';
import {
  DEFAULT_FX_RATES,
  convertCurrency,
  formatCurrency,
  roundMoney,
} from './currency.js';
import {
  addDays,
  diffDays,
  getTodayIsoDate,
  projectBillingOccurrences,
                         
} from './calendar.js';

export const CYCLES_PER_YEAR                                         = {
  weekly: 52,
  monthly: 12,
  quarterly: 4,
  yearly: 1,
};

                                             
                                   
                                  
                                 
                                
 

                                        
                                          
                         
                                
                               
                              
 

                                                          
                                
                             
 

                                 
                        
                             
                           
                               
                               
                                   
 

                                   
                                 
                                     
                                      
                                      
 

                                         
                                  
                                    
                            
                                       
                                         
                                                
 

                                             
                               
                                 
                                            
                                                
 

                       
               
                  
            
                    
                       

                                                            

                                    
                      
                           
                                   
                                  
                                    
                         
                          
                                       
 

                                   
                                      
                                 
                               
                                 
                              
                              
                                
                               
                                           
                           
                                        
                                   
           
                                                      
                                      
                                                     
                                       
 

export function toAnnualAmount(price        , cycle              )         {
  if (!Number.isFinite(price) || price < 0) {
    throw new RangeError(`Price must be a finite non-negative number, received ${price}`);
  }
  return price * CYCLES_PER_YEAR[cycle];
}

export function toMonthlyAmount(price        , cycle              )         {
  return toAnnualAmount(price, cycle) / 12;
}

export function getSubscriptionNormalizedCosts(
  sub              ,
  baseCurrency              ,
  rates                    = DEFAULT_FX_RATES,
)                             {
  const originalAnnual = toAnnualAmount(sub.price, sub.billingCycle);
  const originalMonthly = originalAnnual / 12;
  const annualInBase = convertCurrency(originalAnnual, sub.currency, baseCurrency, rates);
  const monthlyInBase = annualInBase / 12;

  return {
    originalMonthly,
    originalAnnual,
    monthlyInBase,
    annualInBase,
  };
}

export function calculateCategoryBreakdown(
  subscriptions                         ,
  baseCurrency              ,
  rates                    = DEFAULT_FX_RATES,
)                          {
  const totals = new Map 
                         
                                                      
   ();

  for (const category of SUBSCRIPTION_CATEGORIES) {
    totals.set(category, { count: 0, monthly: 0, annual: 0 });
  }

  let grandMonthly = 0;
  for (const sub of subscriptions) {
    if (!sub.active) {
      continue;
    }
    const cost = getSubscriptionNormalizedCosts(sub, baseCurrency, rates);
    const bucket = totals.get(sub.category);
    if (bucket) {
      bucket.count += 1;
      bucket.monthly += cost.monthlyInBase;
      bucket.annual += cost.annualInBase;
    }
    grandMonthly += cost.monthlyInBase;
  }

  const items                          = [];
  for (const [category, data] of totals.entries()) {
    if (data.count === 0) {
      continue;
    }
    const percentage = grandMonthly > 0 ? (data.monthly / grandMonthly) * 100 : 0;
    items.push({
      category,
      count: data.count,
      monthlyTotal: roundMoney(data.monthly, baseCurrency),
      annualTotal: roundMoney(data.annual, baseCurrency),
      percentage: Math.round(percentage * 10) / 10,
    });
  }

  items.sort((a, b) => {
    if (b.monthlyTotal !== a.monthlyTotal) {
      return b.monthlyTotal - a.monthlyTotal;
    }
    return a.category.localeCompare(b.category);
  });

  return items;
}

function buildCashflowBucket(
  subscriptions                         ,
  baseCurrency              ,
  rates                   ,
  referenceDate        ,
  days        ,
)                 {
  const endDate = addDays(referenceDate, days);
  const projected = projectBillingOccurrences(subscriptions, referenceDate, endDate, {
    includeInactive: false,
    includeTrials: false,
  });

  let total = 0;
  const events                  = projected.map((occ) => {
    const amountInBase = convertCurrency(occ.price, occ.currency, baseCurrency, rates);
    total += amountInBase;
    return {
      ...occ,
      amountInBase: roundMoney(amountInBase, baseCurrency),
      daysUntil: diffDays(referenceDate, occ.date),
    };
  });

  return {
    days,
    startDate: referenceDate,
    endDate,
    totalInBase: roundMoney(total, baseCurrency),
    chargeCount: events.length,
    events,
  };
}

export function calculateCashflowForecast(
  subscriptions                         ,
  baseCurrency              ,
  rates                    = DEFAULT_FX_RATES,
  referenceDateIso         = getTodayIsoDate(),
)                   {
  return {
    referenceDate: referenceDateIso,
    next7Days: buildCashflowBucket(subscriptions, baseCurrency, rates, referenceDateIso, 7),
    next30Days: buildCashflowBucket(subscriptions, baseCurrency, rates, referenceDateIso, 30),
    next90Days: buildCashflowBucket(subscriptions, baseCurrency, rates, referenceDateIso, 90),
  };
}

export function calculateYearlySwitchSavings(
  subscriptions                         ,
  baseCurrency              ,
  rates                    = DEFAULT_FX_RATES,
  discountPct = 16,
)                             {
  const clampedPct = Math.min(50, Math.max(0, discountPct));
  const rate = clampedPct / 100;
  const candidates                           = [];
  let totalSavings = 0;

  for (const sub of subscriptions) {
    if (!sub.active || sub.billingCycle !== 'monthly' || sub.price <= 0) {
      continue;
    }
    const cost = getSubscriptionNormalizedCosts(sub, baseCurrency, rates);
    const annual = cost.annualInBase;
    const savings = annual * rate;
    const yearlyEstimate = annual - savings;
    totalSavings += savings;

    candidates.push({
      subscriptionId: sub.id,
      subscriptionName: sub.name,
      provider: sub.provider,
      currentAnnualInBase: roundMoney(annual, baseCurrency),
      estimatedYearlyInBase: roundMoney(yearlyEstimate, baseCurrency),
      estimatedAnnualSavingsInBase: roundMoney(savings, baseCurrency),
    });
  }

  candidates.sort(
    (a, b) => b.estimatedAnnualSavingsInBase - a.estimatedAnnualSavingsInBase,
  );

  return {
    discountPct: clampedPct,
    eligibleCount: candidates.length,
    totalAnnualSavingsInBase: roundMoney(totalSavings, baseCurrency),
    candidates,
  };
}

const UNUSED_TAGS = new Set(['unused', 'rarely-used', 'cancel-candidate', 'review']);

                                        
                                     
                                             
 

export function detectSubscriptionAlerts(
  subscriptions                         ,
  baseCurrency              ,
  rates                    = DEFAULT_FX_RATES,
  options                        = {},
)                      {
  const refDate = options.referenceDateIso ?? getTodayIsoDate();
  const threshold = options.highCostThresholdMonthly ?? 40;
  const alerts                      = [];

  const activeSubs = subscriptions.filter((sub) => sub.active);
  const totalMonthly = activeSubs.reduce((sum, sub) => {
    return sum + getSubscriptionNormalizedCosts(sub, baseCurrency, rates).monthlyInBase;
  }, 0);

  for (const sub of subscriptions) {
    const cost = getSubscriptionNormalizedCosts(sub, baseCurrency, rates);
    const monthlyRounded = roundMoney(cost.monthlyInBase, baseCurrency);

    if (!sub.active) {
      if (sub.autoRenew) {
        alerts.push({
          id: `paused-autorenew:${sub.id}`,
          type: 'paused-autorenew',
          severity: 'info',
          subscriptionId: sub.id,
          subscriptionName: sub.name,
          title: `${sub.name} is paused but marked auto-renew`,
          detail: 'Verify cancellation in the provider billing portal to avoid unexpected charges.',
          monthlyImpactInBase: monthlyRounded,
        });
      }
      continue;
    }

    // 1. Trial ending soon or expired
    if (sub.trialEndDate) {
      const daysLeft = diffDays(refDate, sub.trialEndDate);
      if (daysLeft >= 0 && daysLeft <= 7) {
        alerts.push({
          id: `trial-ending:${sub.id}`,
          type: 'trial-ending',
          severity: daysLeft <= 2 ? 'critical' : 'warning',
          subscriptionId: sub.id,
          subscriptionName: sub.name,
          title:
            daysLeft === 0
              ? `${sub.name} trial ends today`
              : `${sub.name} trial ends in ${daysLeft} day${daysLeft === 1 ? '' : 's'}`,
          detail: `Converts to ${formatCurrency(sub.price, sub.currency)} (${sub.billingCycle}) on ${sub.trialEndDate}.`,
          monthlyImpactInBase: monthlyRounded,
        });
      }
    }

    // 2. Unused / review-tagged active subscription
    const matchedUnusedTag = sub.tags.find((tag) => UNUSED_TAGS.has(tag.toLowerCase()));
    if (matchedUnusedTag) {
      alerts.push({
        id: `unused:${sub.id}`,
        type: 'unused',
        severity: 'warning',
        subscriptionId: sub.id,
        subscriptionName: sub.name,
        title: `${sub.name} flagged as "${matchedUnusedTag}"`,
        detail: `Cancelling saves ${formatCurrency(cost.annualInBase, baseCurrency)}/yr (${formatCurrency(cost.monthlyInBase, baseCurrency)}/mo).`,
        monthlyImpactInBase: monthlyRounded,
      });
    }

    // 3. High-cost alert (absolute threshold or outsized portfolio share)
    const sharePct = totalMonthly > 0 ? (cost.monthlyInBase / totalMonthly) * 100 : 0;
    const isOverThreshold = cost.monthlyInBase >= threshold;
    const isOutsizedShare = activeSubs.length >= 3 && sharePct >= 30;
    if (isOverThreshold || isOutsizedShare) {
      alerts.push({
        id: `high-cost:${sub.id}`,
        type: 'high-cost',
        severity: 'warning',
        subscriptionId: sub.id,
        subscriptionName: sub.name,
        title: `High-cost plan: ${sub.name}`,
        detail: isOverThreshold
          ? `${formatCurrency(cost.monthlyInBase, baseCurrency)}/mo exceeds your ${formatCurrency(threshold, baseCurrency)}/mo alert threshold.`
          : `Accounts for ${sharePct.toFixed(1)}% of your total monthly subscription spend.`,
        monthlyImpactInBase: monthlyRounded,
      });
    }

    // 4. Manual renewal coming up within 14 days
    if (!sub.autoRenew) {
      const daysUntilRenewal = diffDays(refDate, sub.nextBillingDate);
      if (daysUntilRenewal >= 0 && daysUntilRenewal <= 14) {
        alerts.push({
          id: `manual-renewal:${sub.id}`,
          type: 'manual-renewal',
          severity: daysUntilRenewal <= 3 ? 'warning' : 'info',
          subscriptionId: sub.id,
          subscriptionName: sub.name,
          title: `Manual renewal due for ${sub.name}`,
          detail: `Auto-renew is off — renew manually by ${sub.nextBillingDate} (${formatCurrency(sub.price, sub.currency)}) to prevent interruption.`,
          monthlyImpactInBase: monthlyRounded,
        });
      }
    }
  }

  const severityRank                                = {
    critical: 0,
    warning: 1,
    info: 2,
  };

  alerts.sort((a, b) => {
    const rankDiff = severityRank[a.severity] - severityRank[b.severity];
    if (rankDiff !== 0) {
      return rankDiff;
    }
    return b.monthlyImpactInBase - a.monthlyImpactInBase;
  });

  return alerts;
}

export function computeAnalyticsSummary(
  subscriptions                         ,
  preferences                           ,
  rates                    = DEFAULT_FX_RATES,
  referenceDateIso         = getTodayIsoDate(),
)                   {
  const baseCurrency = preferences.baseCurrency;
  let activeCount = 0;
  let inactiveCount = 0;
  let trialCount = 0;
  let rawMonthlyTotal = 0;
  let rawAnnualTotal = 0;
  let mostExpensive                                                               = null;

  for (const sub of subscriptions) {
    if (!sub.active) {
      inactiveCount += 1;
      continue;
    }
    activeCount += 1;
    if (sub.trialEndDate && sub.trialEndDate >= referenceDateIso) {
      trialCount += 1;
    }
    const cost = getSubscriptionNormalizedCosts(sub, baseCurrency, rates);
    rawMonthlyTotal += cost.monthlyInBase;
    rawAnnualTotal += cost.annualInBase;

    if (!mostExpensive || cost.monthlyInBase > mostExpensive.monthlyInBase) {
      mostExpensive = {
        subscription: sub,
        monthlyInBase: roundMoney(cost.monthlyInBase, baseCurrency),
      };
    }
  }

  const monthlyTotal = roundMoney(rawMonthlyTotal, baseCurrency);
  const annualTotal = roundMoney(rawAnnualTotal, baseCurrency);
  const averageMonthlyPerActive =
    activeCount > 0 ? roundMoney(rawMonthlyTotal / activeCount, baseCurrency) : 0;

  return {
    baseCurrency,
    referenceDate: referenceDateIso,
    activeCount,
    inactiveCount,
    totalCount: subscriptions.length,
    trialCount,
    monthlyTotal,
    annualTotal,
    averageMonthlyPerActive,
    mostExpensive,
    categoryBreakdown: calculateCategoryBreakdown(subscriptions, baseCurrency, rates),
    forecast: calculateCashflowForecast(subscriptions, baseCurrency, rates, referenceDateIso),
    yearlySavings: calculateYearlySwitchSavings(
      subscriptions,
      baseCurrency,
      rates,
      preferences.yearlyDiscountEstimatePct,
    ),
    alerts: detectSubscriptionAlerts(subscriptions, baseCurrency, rates, {
      referenceDateIso,
      highCostThresholdMonthly: preferences.highCostThresholdMonthly,
    }),
  };
}


//# sourceURL=core/analytics.ts