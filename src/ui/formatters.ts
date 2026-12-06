import {
  CATEGORY_META,
  type SubscriptionCategory,
  type ThemeMode,
} from '../core/types.ts';
import { parseIsoDate } from '../core/calendar.ts';

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getCategoryColor(
  category: SubscriptionCategory,
  theme: ThemeMode,
): string {
  const meta = CATEGORY_META[category];
  return theme === 'dark' ? meta.colorDark : meta.colorLight;
}

export function formatShortDate(isoDate: string): string {
  try {
    const { year, month, day } = parseIsoDate(isoDate);
    const monthLabel = MONTH_NAMES[month - 1] ?? 'Jan';
    return `${monthLabel} ${day}, ${year}`;
  } catch {
    return isoDate;
  }
}

export function formatCompactDate(isoDate: string): string {
  try {
    const { month, day } = parseIsoDate(isoDate);
    const monthLabel = MONTH_NAMES[month - 1] ?? 'Jan';
    return `${monthLabel} ${day}`;
  } catch {
    return isoDate;
  }
}

export function formatRelativeDays(daysUntil: number): string {
  if (daysUntil === 0) {
    return 'Today';
  }
  if (daysUntil === 1) {
    return 'Tomorrow';
  }
  if (daysUntil > 1) {
    return `In ${daysUntil}d`;
  }
  if (daysUntil === -1) {
    return 'Yesterday';
  }
  return `${Math.abs(daysUntil)}d ago`;
}
