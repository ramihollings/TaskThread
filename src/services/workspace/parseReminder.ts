import {formatTaskDueDate, parseTaskDueDate} from './taskDates';
import {WORKSPACE_LIMITS} from './types';

const weekdays =
  'sunday monday tuesday wednesday thursday friday saturday'.split(' ');
const day = String.raw`(?:today|(?:the\s+)?day\s+after\s+tomorrow|tomorrow|in\s+\d{1,3}\s+(?:days?|weeks?)|\d{4}-\d{2}-\d{2}|(?:(?:this|next)\s+)?(?:${weekdays.join('|')}))`;
const time = String.raw`(?:\d{1,2}(?::\d{2})?\s*[ap]m|\d{1,2}:\d{2}|noon|midnight)`;
const offset = String.raw`in\s+(\d{1,3})\s+(min(?:ute)?s?|h(?:ou)?rs?)`;
// Require a complete date or an unambiguous time. No fuzzy edits to the title.
const when = new RegExp(
  String.raw`(?:^|\s)(?:${offset}|(?:on\s+)?(${day})(?:\s+(?:at\s+)?(${time}))?|at\s+(${time}))[.!]?$`,
  'i',
);

function withTime(date: Date, text: string) {
  const clock = text
    .toLowerCase()
    .replace('noon', '12pm')
    .replace('midnight', '12am');
  const parts = /^(\d{1,2})(?::(\d{2}))?\s*([ap]m)?$/.exec(clock);
  if (!parts || (!parts[2] && !parts[3])) return null;
  const [, h, m = '0', meridiem] = parts;
  if (+m > 59 || (meridiem ? +h < 1 || +h > 12 : +h > 23)) return null;
  const hour = meridiem ? (+h % 12) + (meridiem === 'pm' ? 12 : 0) : +h;
  const expectedDay = date.getDate();
  date.setHours(hour, +m, 0, 0);
  // Reject skipped wall-clock times during daylight-saving transitions.
  return date.getDate() === expectedDay &&
    date.getHours() === hour &&
    date.getMinutes() === +m
    ? date.getTime()
    : null;
}

export function formatTaskDeadline(value: number | null) {
  const dayText = formatTaskDueDate(value);
  if (!dayText || value === null) return '';
  const date = new Date(value);
  if (date.getSeconds() === 59 && date.getMilliseconds() === 999)
    return dayText;
  return (
    dayText +
    ' ' +
    String(date.getHours()).padStart(2, '0') +
    ':' +
    String(date.getMinutes()).padStart(2, '0')
  );
}

/** Keep date-only task semantics. A manually entered local time is optional. */
export function parseTaskDeadline(text: string) {
  const timed = /^(\d{4}-\d{2}-\d{2})\s+(.+)$/.exec(text.trim());
  if (!timed) return parseTaskDueDate(text);
  const result = withTime(new Date(parseTaskDueDate(timed[1])!), timed[2]);
  if (result === null)
    throw new Error('Enter a valid local time, such as 15:30 or 3:30 pm.');
  return result;
}

export function parseReminder(text: string, now = new Date()) {
  const raw = text.trim();
  // Recurring requests need a recurrence editor. Never convert one to a single date.
  if (
    raw.length > WORKSPACE_LIMITS.taskTitle ||
    /\b(?:every|each|weekly|daily|monthly)\b/i.test(raw)
  )
    return null;
  const prefix = /^remind me\s+(.+?)\s+to\s+(.+)$/i.exec(raw);
  // Handle “Remind me tomorrow at noon to call Sam” as well as a trailing date.
  const phrase =
    prefix && when.exec(prefix[1])?.index === 0
      ? prefix[2] + ' ' + prefix[1]
      : raw.replace(/^remind me to\s+/i, '');
  const match = when.exec(phrase);
  if (!match) return null;
  const title = phrase.slice(0, match.index).trim();
  const [, amount, unit, dayText, timeText, timeOnly] = match;
  let date = new Date(now.getTime());
  let startsAt: number | null = null;
  if (amount) {
    if (!+amount) return null;
    const minutes = Number(amount) * (/^m/i.test(unit) ? 1 : 60);
    startsAt = now.getTime() + minutes * 60000;
    date = new Date(startsAt);
  } else {
    const value = dayText?.toLowerCase();
    if (value && /^\d/.test(value)) {
      try {
        date = new Date(parseTaskDueDate(value)!);
      } catch {
        return null;
      }
    } else if (value && value !== 'today') {
      const relative = /^in\s+(\d+)\s+([dw])/.exec(value);
      const target = weekdays.indexOf(value.replace(/^(?:this|next)\s+/, ''));
      const days = relative
        ? Number(relative[1]) * (relative[2] === 'w' ? 7 : 1)
        : value === 'tomorrow'
          ? 1
          : value.endsWith('tomorrow')
            ? 2
            : (target - date.getDay() + 7) % 7 || 7;
      if (!days) return null;
      date.setDate(date.getDate() + days);
    }
    if (timeText || timeOnly) {
      const clock = timeText || timeOnly;
      startsAt = withTime(date, clock);
      if (startsAt !== null && timeOnly && startsAt <= now.getTime()) {
        date.setDate(date.getDate() + 1);
        startsAt = withTime(date, clock);
      }
      if (startsAt === null || startsAt <= now.getTime()) return null;
    }
  }
  const dueAt = date.setHours(23, 59, 59, 999);
  return {title, dueAt, startsAt};
}
