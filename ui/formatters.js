import {
  CATEGORY_META,
                            
                 
} from '../core/types.js';
import { parseIsoDate } from '../core/calendar.js';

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
]         ;

export function escapeHtml(input        )         {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getCategoryColor(
  category                      ,
  theme           ,
)         {
  const meta = CATEGORY_META[category];
  return theme === 'dark' ? meta.colorDark : meta.colorLight;
}

export function formatShortDate(isoDate        )         {
  try {
    const { year, month, day } = parseIsoDate(isoDate);
    const monthLabel = MONTH_NAMES[month - 1] ?? 'Jan';
    return `${monthLabel} ${day}, ${year}`;
  } catch {
    return isoDate;
  }
}

export function formatCompactDate(isoDate        )         {
  try {
    const { month, day } = parseIsoDate(isoDate);
    const monthLabel = MONTH_NAMES[month - 1] ?? 'Jan';
    return `${monthLabel} ${day}`;
  } catch {
    return isoDate;
  }
}

export function formatRelativeDays(daysUntil        )         {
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


//# sourceURL=ui/formatters.ts