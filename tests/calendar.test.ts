import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isValidIsoDate, type Subscription } from '../src/core/types.ts';
import {
  addDays,
  addMonthsClamped,
  advanceBillingDate,
  escapeIcsText,
  foldIcsLine,
  generateIcsCalendar,
  projectBillingOccurrences,
} from '../src/core/calendar.ts';

function sampleSub(overrides: Partial<Subscription> = {}): Subscription {
  return {
    id: 'sub_cal_1',
    name: 'Claude Pro',
    provider: 'Anthropic, Inc.',
    category: 'AI',
    price: 20,
    currency: 'USD',
    billingCycle: 'monthly',
    nextBillingDate: '2026-06-15',
    autoRenew: true,
    trialEndDate: null,
    notes: 'Tier: Pro; seats=1\nReview before renewal',
    tags: ['ai', 'work'],
    active: true,
    ...overrides,
  };
}

describe('calendar and RFC 5545 .ics module', () => {
  it('validates real ISO calendar dates and rejects impossible dates', () => {
    assert.equal(isValidIsoDate('2026-06-15'), true);
    assert.equal(isValidIsoDate('2024-02-29'), true); // leap year
    assert.equal(isValidIsoDate('2026-02-29'), false); // non-leap year
    assert.equal(isValidIsoDate('2026-04-31'), false);
    assert.equal(isValidIsoDate('2026-13-01'), false);
    assert.equal(isValidIsoDate('15-06-2026'), false);
  });

  it('clamps end-of-month dates while preserving anchor day across months', () => {
    const feb2026 = addMonthsClamped('2026-01-31', 1, 31);
    assert.equal(feb2026, '2026-02-28');

    const mar2026 = addMonthsClamped('2026-01-31', 2, 31);
    assert.equal(mar2026, '2026-03-31');

    const leapFeb = addMonthsClamped('2024-01-31', 1, 31);
    assert.equal(leapFeb, '2024-02-29');

    assert.equal(advanceBillingDate('2026-01-31', 'quarterly', 1, 31), '2026-04-30');
    assert.equal(advanceBillingDate('2024-02-29', 'yearly', 1, 29), '2025-02-28');
    assert.equal(addDays('2026-12-30', 3), '2027-01-02');
  });

  it('projects overdue billing dates forward into the requested window', () => {
    const subs: Subscription[] = [
      sampleSub({
        id: 'old_monthly',
        nextBillingDate: '2026-01-31',
        billingCycle: 'monthly',
      }),
      sampleSub({
        id: 'trial_sub',
        name: 'Linear Plus',
        nextBillingDate: '2026-06-20',
        trialEndDate: '2026-06-10',
      }),
    ];

    const events = projectBillingOccurrences(subs, '2026-06-01', '2026-07-31', {
      includeTrials: true,
    });

    const monthlyDates = events
      .filter((e) => e.subscriptionId === 'old_monthly')
      .map((e) => e.date);
    assert.deepEqual(monthlyDates, ['2026-06-30', '2026-07-31']);

    assert.ok(
      events.some(
        (e) =>
          e.subscriptionId === 'trial_sub' &&
          e.kind === 'trial-end' &&
          e.date === '2026-06-10',
      ),
    );
  });

  it('escapes RFC 5545 special characters and folds lines at <= 75 UTF-8 octets', () => {
    const escaped = escapeIcsText('A\\B, C; D\r\nLine 2');
    assert.equal(escaped, 'A\\\\B\\, C\\; D\\nLine 2');

    const longLine = `DESCRIPTION:${'Подписка-тест-2026-'.repeat(8)}`;
    const folded = foldIcsLine(longLine);
    const segments = folded.split('\r\n');
    assert.ok(segments.length > 1);
    const encoder = new TextEncoder();
    for (let i = 0; i < segments.length; i += 1) {
      const seg = segments[i]!;
      assert.ok(
        encoder.encode(seg).length <= 75,
        `Segment ${i} exceeded 75 bytes`,
      );
      if (i > 0) {
        assert.ok(seg.startsWith(' '), 'Continuation line must start with single space');
      }
    }
    // Unfolding reproduces original text cleanly without corrupting UTF-8
    const unfolded = folded.replace(/\r\n /g, '');
    assert.equal(unfolded, longLine);
  });

  it('generates valid RFC 5545 .ics with CRLF, RRULEs, VALARM reminders, and trial events', () => {
    const subs: Subscription[] = [
      sampleSub({ id: 'm1', billingCycle: 'monthly', nextBillingDate: '2026-06-15' }),
      sampleSub({
        id: 'q1',
        name: 'Figma Pro',
        billingCycle: 'quarterly',
        nextBillingDate: '2026-07-01',
        trialEndDate: '2026-06-25',
      }),
      sampleSub({ id: 'w1', name: 'Weekly News', billingCycle: 'weekly', nextBillingDate: '2026-06-08' }),
      sampleSub({ id: 'y1', name: 'GitHub Copilot', billingCycle: 'yearly', nextBillingDate: '2026-11-10' }),
      sampleSub({ id: 'paused', name: 'Inactive', active: false }),
    ];

    const ics = generateIcsCalendar(subs, {
      reminderDaysBefore: 3,
      dtStampUtc: new Date('2026-06-01T12:00:00Z'),
    });

    // Strict CRLF line endings
    assert.ok(ics.endsWith('\r\n'));
    const withoutCrlf = ics.replace(/\r\n/g, '');
    assert.equal(withoutCrlf.includes('\n'), false);
    assert.equal(withoutCrlf.includes('\r'), false);

    // Unfold for semantic assertions
    const unfolded = ics.replace(/\r\n /g, '');
    assert.ok(unfolded.startsWith('BEGIN:VCALENDAR\r\n'));
    assert.ok(unfolded.includes('VERSION:2.0\r\n'));
    assert.ok(unfolded.includes('END:VCALENDAR\r\n'));

    // Check RRULEs for all 4 billing cycles
    assert.ok(unfolded.includes('RRULE:FREQ=WEEKLY\r\n'));
    assert.ok(unfolded.includes('RRULE:FREQ=MONTHLY\r\n'));
    assert.ok(unfolded.includes('RRULE:FREQ=MONTHLY;INTERVAL=3\r\n'));
    assert.ok(unfolded.includes('RRULE:FREQ=YEARLY\r\n'));

    // Check all-day DTSTART/DTEND (+1 day)
    assert.ok(unfolded.includes('DTSTART;VALUE=DATE:20260615\r\n'));
    assert.ok(unfolded.includes('DTEND;VALUE=DATE:20260616\r\n'));

    // Check VALARM blocks (3 days before renewal + 1 day before trial end)
    assert.ok(unfolded.includes('BEGIN:VALARM\r\nACTION:DISPLAY\r\nTRIGGER:-P3D\r\n'));
    assert.ok(unfolded.includes('UID:subwatch-trial-q1@subwatch.local\r\n'));
    assert.ok(unfolded.includes('TRIGGER:-P1D\r\n'));

    // Escaped comma/semicolon/newline in provider/notes
    assert.ok(unfolded.includes('Anthropic\\, Inc.'));
    assert.ok(unfolded.includes('Tier: Pro\\; seats=1\\nReview before renewal'));

    // Inactive subscription excluded by default
    assert.equal(unfolded.includes('subwatch-paused@subwatch.local'), false);
  });

  it('exports clamped RDATEs for short months when monthly renewal starts on Jan 31', () => {
    const sub: Subscription = {
      id: 'month-end-31',
      name: 'Month End Plan',
      provider: 'Acme',
      category: 'productivity',
      price: 15,
      currency: 'USD',
      billingCycle: 'monthly',
      nextBillingDate: '2027-01-31',
      autoRenew: true,
      active: true,
      tags: [],
      notes: '',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    };

    const ics = generateIcsCalendar([sub], {
      dtStampUtc: new Date('2027-01-01T00:00:00Z'),
    });
    const unfolded = ics.replace(/\r\n /g, '');

    assert.ok(unfolded.includes('DTSTART;VALUE=DATE:20270131\r\n'));
    assert.ok(unfolded.includes('RDATE;VALUE=DATE:20270228,20270331,20270430'));
    assert.equal(unfolded.includes('RRULE:FREQ=MONTHLY'), false);
  });
});
