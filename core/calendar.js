import {
  BILLING_CYCLE_SHORT,
  isValidIsoDate,
                    
                    
} from './types.js';
import { formatCurrency } from './currency.js';

                                    
                        
                                  
                                
 

                                    
                                  
                                    
                            
                                              
                                      
                         
                                              
                                      
                              
                                         
 

                                   
                                 
                                       
                                     
                                   
                             
 

export function getTodayIsoDate(now       = new Date())         {
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const day = now.getDate();
  return formatIsoDate(year, month, day);
}

export function parseIsoDate(isoDate        )                    {
  if (!isValidIsoDate(isoDate)) {
    throw new RangeError(`Invalid ISO calendar date: "${isoDate}" (expected YYYY-MM-DD)`);
  }
  return {
    year: Number(isoDate.slice(0, 4)),
    month: Number(isoDate.slice(5, 7)),
    day: Number(isoDate.slice(8, 10)),
  };
}

export function formatIsoDate(year        , month        , day        )         {
  const y = String(year).padStart(4, '0');
  const m = String(month).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function daysInMonth(year        , month        )         {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function toEpochDay(isoDate        )         {
  const { year, month, day } = parseIsoDate(isoDate);
  return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
}

export function diffDays(fromIso        , toIso        )         {
  return toEpochDay(toIso) - toEpochDay(fromIso);
}

export function addDays(isoDate        , days        )         {
  const { year, month, day } = parseIsoDate(isoDate);
  const utc = new Date(Date.UTC(year, month - 1, day + days));
  return formatIsoDate(
    utc.getUTCFullYear(),
    utc.getUTCMonth() + 1,
    utc.getUTCDate(),
  );
}

export function addMonthsClamped(
  isoDate        ,
  monthsToAdd        ,
  anchorDay         ,
)         {
  const { year, month, day } = parseIsoDate(isoDate);
  const targetAnchor = anchorDay ?? day;
  const totalMonths = year * 12 + (month - 1) + monthsToAdd;
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonth = ((totalMonths % 12) + 12) % 12 + 1;
  const clampedDay = Math.min(targetAnchor, daysInMonth(nextYear, nextMonth));
  return formatIsoDate(nextYear, nextMonth, clampedDay);
}

export function advanceBillingDate(
  isoDate        ,
  cycle              ,
  steps = 1,
  anchorDay         ,
)         {
  if (steps === 0) {
    return isoDate;
  }
  switch (cycle) {
    case 'weekly':
      return addDays(isoDate, 7 * steps);
    case 'monthly':
      return addMonthsClamped(isoDate, steps, anchorDay);
    case 'quarterly':
      return addMonthsClamped(isoDate, 3 * steps, anchorDay);
    case 'yearly':
      return addMonthsClamped(isoDate, 12 * steps, anchorDay);
  }
}

export function resolveNextOccurrenceOnOrAfter(
  startIso        ,
  cycle              ,
  referenceIso        ,
)                                      {
  const anchorDay = parseIsoDate(startIso).day;
  if (startIso >= referenceIso) {
    return { date: startIso, anchorDay };
  }

  let step = 1;
  if (cycle === 'weekly') {
    const gap = diffDays(startIso, referenceIso);
    step = Math.max(1, Math.ceil(gap / 7));
    let candidate = advanceBillingDate(startIso, cycle, step, anchorDay);
    while (candidate < referenceIso) {
      step += 1;
      candidate = advanceBillingDate(startIso, cycle, step, anchorDay);
    }
    return { date: candidate, anchorDay };
  }

  const startParts = parseIsoDate(startIso);
  const refParts = parseIsoDate(referenceIso);
  const monthsPerCycle = cycle === 'monthly' ? 1 : cycle === 'quarterly' ? 3 : 12;
  const monthDiff =
    (refParts.year - startParts.year) * 12 + (refParts.month - startParts.month);
  step = Math.max(1, Math.floor(monthDiff / monthsPerCycle));
  let candidate = advanceBillingDate(startIso, cycle, step, anchorDay);
  while (candidate < referenceIso) {
    step += 1;
    candidate = advanceBillingDate(startIso, cycle, step, anchorDay);
  }
  return { date: candidate, anchorDay };
}

export function projectBillingOccurrences(
  subscriptions                         ,
  rangeStartIso        ,
  rangeEndIso        ,
  options                                                         = {},
)                      {
  parseIsoDate(rangeStartIso);
  parseIsoDate(rangeEndIso);
  if (rangeEndIso < rangeStartIso) {
    return [];
  }

  const occurrences                      = [];
  const includeInactive = options.includeInactive ?? false;
  const includeTrials = options.includeTrials ?? false;

  for (const sub of subscriptions) {
    if (!includeInactive && !sub.active) {
      continue;
    }
    if (!isValidIsoDate(sub.nextBillingDate)) {
      continue;
    }

    const { date: firstDate, anchorDay } = resolveNextOccurrenceOnOrAfter(
      sub.nextBillingDate,
      sub.billingCycle,
      rangeStartIso,
    );

    let current = firstDate;
    let stepIndex = 0;
    const MAX_ITERATIONS = 520; // Safety guard (10 years of weekly occurrences)
    while (current <= rangeEndIso && stepIndex < MAX_ITERATIONS) {
      occurrences.push({
        subscriptionId: sub.id,
        subscriptionName: sub.name,
        provider: sub.provider,
        category: sub.category,
        date: current,
        price: sub.price,
        currency: sub.currency,
        billingCycle: sub.billingCycle,
        autoRenew: sub.autoRenew,
        kind: 'renewal',
      });
      stepIndex += 1;
      current = advanceBillingDate(firstDate, sub.billingCycle, stepIndex, anchorDay);
    }

    if (
      includeTrials &&
      sub.trialEndDate &&
      isValidIsoDate(sub.trialEndDate) &&
      sub.trialEndDate >= rangeStartIso &&
      sub.trialEndDate <= rangeEndIso
    ) {
      occurrences.push({
        subscriptionId: sub.id,
        subscriptionName: sub.name,
        provider: sub.provider,
        category: sub.category,
        date: sub.trialEndDate,
        price: sub.price,
        currency: sub.currency,
        billingCycle: sub.billingCycle,
        autoRenew: sub.autoRenew,
        kind: 'trial-end',
      });
    }
  }

  occurrences.sort((a, b) => {
    if (a.date !== b.date) {
      return a.date < b.date ? -1 : 1;
    }
    if (a.kind !== b.kind) {
      return a.kind === 'trial-end' ? -1 : 1;
    }
    return a.subscriptionName.localeCompare(b.subscriptionName);
  });

  return occurrences;
}

/**
 * Escapes RFC 5545 TEXT values (Section 3.3.11).
 */
export function escapeIcsText(value        )         {
  return value
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\n/g, '\\n');
}

const utf8Encoder = new TextEncoder();

/**
 * Folds an iCalendar content line to <= 75 UTF-8 octets per RFC 5545 Section 3.1.
 */
export function foldIcsLine(line        , maxOctets = 75)         {
  if (utf8Encoder.encode(line).length <= maxOctets) {
    return line;
  }

  const segments           = [];
  let current = '';
  let currentBytes = 0;
  let limit = maxOctets;

  for (const char of line) {
    const charBytes = utf8Encoder.encode(char).length;
    if (currentBytes + charBytes > limit && current.length > 0) {
      segments.push(current);
      current = ` ${char}`;
      currentBytes = 1 + charBytes;
      limit = maxOctets;
    } else {
      current += char;
      currentBytes += charBytes;
    }
  }
  if (current.length > 0) {
    segments.push(current);
  }
  return segments.join('\r\n');
}

function formatIcsDateCompact(isoDate        )         {
  return isoDate.replace(/-/g, '');
}

function formatUtcTimestamp(date      )         {
  const y = String(date.getUTCFullYear()).padStart(4, '0');
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mm = String(date.getUTCMinutes()).padStart(2, '0');
  const ss = String(date.getUTCSeconds()).padStart(2, '0');
  return `${y}${m}${d}T${hh}${mm}${ss}Z`;
}

function cycleToRrule(cycle              )         {
  switch (cycle) {
    case 'weekly':
      return 'FREQ=WEEKLY';
    case 'monthly':
      return 'FREQ=MONTHLY';
    case 'quarterly':
      return 'FREQ=MONTHLY;INTERVAL=3';
    case 'yearly':
      return 'FREQ=YEARLY';
  }
}

function sanitizeUidPart(raw        )         {
  return raw.replace(/[^A-Za-z0-9._-]/g, '-');
}

/**
 * Generates an RFC 5545 compliant iCalendar (.ics) document with recurring
 * VEVENT entries and VALARM reminders ready for Apple Calendar, Google Calendar,
 * and Outlook.
 */
export function generateIcsCalendar(
  subscriptions                         ,
  options                   = {},
)         {
  const calendarName = options.calendarName ?? 'SubWatch Local Renewals';
  const reminderDays = Math.max(0, Math.floor(options.reminderDaysBefore ?? 3));
  const includeInactive = options.includeInactive ?? false;
  const includeTrials = options.includeTrials ?? true;
  const dtStamp = formatUtcTimestamp(options.dtStampUtc ?? new Date());

  const lines           = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SubWatch Local//Subscription Tracker 1.0//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
  ];

  const triggerValue = reminderDays === 0 ? '-PT0M' : `-P${reminderDays}D`;

  for (const sub of subscriptions) {
    if (!includeInactive && !sub.active) {
      continue;
    }
    if (!isValidIsoDate(sub.nextBillingDate)) {
      continue;
    }

    const formattedPrice = formatCurrency(sub.price, sub.currency);
    const shortCycle = BILLING_CYCLE_SHORT[sub.billingCycle];
    const startCompact = formatIcsDateCompact(sub.nextBillingDate);
    const endCompact = formatIcsDateCompact(addDays(sub.nextBillingDate, 1));

    const descriptionParts = [
      `Provider: ${sub.provider || sub.name}`,
      `Category: ${sub.category}`,
      `Amount: ${formattedPrice} (${sub.billingCycle})`,
      `Auto-renew: ${sub.autoRenew ? 'Enabled' : 'Manual renewal required'}`,
    ];
    if (sub.tags.length > 0) {
      descriptionParts.push(`Tags: ${sub.tags.join(', ')}`);
    }
    if (sub.notes.trim().length > 0) {
      descriptionParts.push(`Notes: ${sub.notes.trim()}`);
    }

    const summary = `Renewal: ${sub.name} (${formattedPrice}/${shortCycle})`;
    const alarmText = `Upcoming subscription renewal in ${reminderDays} day${reminderDays === 1 ? '' : 's'}: ${sub.name} (${formattedPrice})`;

    const { day: anchorDay } = parseIsoDate(sub.nextBillingDate);
    const needsClampedRdates =
      anchorDay >= 29 &&
      (sub.billingCycle === 'monthly' ||
        sub.billingCycle === 'quarterly' ||
        sub.billingCycle === 'yearly');

    let recurrenceLine = `RRULE:${cycleToRrule(sub.billingCycle)}`;
    if (needsClampedRdates) {
      const count = sub.billingCycle === 'monthly' ? 24 : sub.billingCycle === 'quarterly' ? 8 : 5;
      const rdates           = [];
      for (let step = 1; step <= count; step += 1) {
        rdates.push(
          formatIcsDateCompact(
            advanceBillingDate(sub.nextBillingDate, sub.billingCycle, step, anchorDay),
          ),
        );
      }
      recurrenceLine = `RDATE;VALUE=DATE:${rdates.join(',')}`;
    }

    lines.push(
      'BEGIN:VEVENT',
      `UID:subwatch-${sanitizeUidPart(sub.id)}@subwatch.local`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART;VALUE=DATE:${startCompact}`,
      `DTEND;VALUE=DATE:${endCompact}`,
      recurrenceLine,
      `SUMMARY:${escapeIcsText(summary)}`,
      `DESCRIPTION:${escapeIcsText(descriptionParts.join('\n'))}`,
      `CATEGORIES:${escapeIcsText(sub.category)}`,
      'TRANSP:TRANSPARENT',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `TRIGGER:${triggerValue}`,
      `DESCRIPTION:${escapeIcsText(alarmText)}`,
      'END:VALARM',
      'END:VEVENT',
    );

    if (includeTrials && sub.trialEndDate && isValidIsoDate(sub.trialEndDate)) {
      const trialStart = formatIcsDateCompact(sub.trialEndDate);
      const trialEnd = formatIcsDateCompact(addDays(sub.trialEndDate, 1));
      const trialSummary = `Trial ends: ${sub.name} (${formattedPrice}/${shortCycle} after)`;
      const trialDesc = `Free trial ends for ${sub.name} (${sub.provider || sub.name}). Cancel beforehand if you do not want to be billed ${formattedPrice}.`;

      lines.push(
        'BEGIN:VEVENT',
        `UID:subwatch-trial-${sanitizeUidPart(sub.id)}@subwatch.local`,
        `DTSTAMP:${dtStamp}`,
        `DTSTART;VALUE=DATE:${trialStart}`,
        `DTEND;VALUE=DATE:${trialEnd}`,
        `SUMMARY:${escapeIcsText(trialSummary)}`,
        `DESCRIPTION:${escapeIcsText(trialDesc)}`,
        'CATEGORIES:Trial,Subscription',
        'TRANSP:TRANSPARENT',
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        'TRIGGER:-P1D',
        `DESCRIPTION:${escapeIcsText(`Trial ending tomorrow: ${sub.name}`)}`,
        'END:VALARM',
        'END:VEVENT',
      );
    }
  }

  lines.push('END:VCALENDAR');

  return `${lines.map((line) => foldIcsLine(line)).join('\r\n')}\r\n`;
}


//# sourceURL=core/calendar.ts