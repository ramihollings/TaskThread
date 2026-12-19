import {noteEntry, related, type Entry, type Hit} from './recall';
import type {Note} from '../interests/snapshot';

export type Connection = {
  headline: string;
  suggestion: string;
  assumption: string;
  topic: string;
};

// Make a comparison only when the relationship, units and subject are clear.
// Do not infer a booking, commitment or price from ambiguous or revised text.
const uncertain =
  /\b(may|maybe|might|if|possibly|could|would|changed|instead|formerly|previous|old|cancelled|canceled|not|never|no|was|were|around|approximately|between|until|per|each|about|revised|updated|tentative|probably|or|roughly|rescheduled)\b|[?~]/i;
const generic = new Set(
  'arrive arrives arrival train flight check closes ends pickup budget quote estimate total cost amount price limit maximum project payment hotel airport station travel trip local time monday tuesday wednesday thursday friday saturday sunday this that there with from have'.split(
    ' ',
  ),
);

function sharedTopic(a: Entry, b: Entry) {
  const sharedTag = a.tags.find(t => b.tags.includes(t));
  if (sharedTag) return sharedTag;
  if (a.tags.length && b.tags.length) return;
  return [...a.terms].find(
    t => t.length >= 4 && /\p{L}/u.test(t) && !generic.has(t) && b.terms.has(t),
  );
}

const budgetRole = /\b(budget|limit|cap)\b/i;
const quoteRole = /\b(quote|estimate)\b/i;
const checkInRole = /\bcheck[- ]?in (?:closes|ends)\b/i;
const arrivalRole = /\b(?:arrives?|arrival)\b/i;
function amount(text: string, role: RegExp) {
  if (!role.test(text) || (text.match(/\$/g) || []).length !== 1) return;
  const match =
    /(?:^|\s)\$((?:\d{1,3}(?:,\d{3})+|\d{1,8})(?:\.\d{2})?)(?=[.!]?(?:\s|$))/u.exec(
      text,
    );
  if (match) return Math.round(Number(match[1].replace(/,/g, '')) * 100);
}

function time(text: string, role: RegExp) {
  // A bare time can be compared conditionally. Leave actual calendar math
  // and overlapping time zones to the person checking their itinerary.
  if (
    !role.test(text) ||
    /\b(today|tomorrow|yesterday|next|overnight|monday|tuesday|wednesday|thursday|friday|saturday|sunday|utc|gmt|[ecmp][ds]t)\b/i.test(
      text,
    )
  )
    return;
  const times = [
    ...text.matchAll(/\b(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*(am|pm)\b/gi),
  ];
  if (times.length !== 1) return;
  if (/\d|:/.test(text.replace(times[0][0], ''))) return;
  const [, hour, minute, period] = times[0];
  return (
    ((+hour % 12) + (period.toLowerCase() === 'pm' ? 12 : 0)) * 60 +
    Number(minute || 0)
  );
}

export function compareNotes(a: Entry, b: Entry): Connection | undefined {
  if (a.kind !== 'Note' || b.kind !== 'Note' || a.key === b.key) return;
  const topic = sharedTopic(a, b);
  if (
    !topic ||
    [a, b].some(n => n.title.length > 280 || uncertain.test(n.title))
  )
    return;
  for (const [left, right] of [
    [a.title, b.title],
    [b.title, a.title],
  ]) {
    const budget = amount(left, budgetRole);
    const quote = amount(right, quoteRole);
    if (budget !== undefined && quote !== undefined) {
      const diff = quote - budget;
      const dollars = (Math.abs(diff) / 100).toFixed(2).replace(/\.00$/, '');
      return {
        topic,
        headline: diff
          ? 'The quote is $' +
            dollars +
            (diff > 0 ? ' over' : ' under') +
            ' budget.'
          : 'The quote matches the budget.',
        suggestion:
          diff > 0
            ? 'Ask for a breakdown before agreeing to the extra cost.'
            : 'Check whether taxes and fees are included.',
        assumption: 'Assuming the same scope and currency.',
      };
    }
    const close = time(left, checkInRole);
    const arrival = time(right, arrivalRole);
    if (close !== undefined && arrival !== undefined) {
      const gap = arrival - close;
      return {
        topic,
        headline: gap
          ? 'Arrival is ' +
            Math.abs(gap) +
            ' min ' +
            (gap > 0 ? 'after' : 'before') +
            ' check-in closes.'
          : 'Arrival is right at closing time.',
        suggestion:
          gap >= 0
            ? 'Ask the host about late check-in.'
            : 'Check travel time from the station or airport.',
        assumption: 'Assuming the same day and time zone.',
      };
    }
  }
}

// Offer an editable sentence only when the note itself names a clear subject.
// Keep the person's capitalization and never invent an amount or time.
function followUp(text: string, query: string) {
  if (text.length > 280 || uncertain.test(text)) return;
  const subject =
    /^(?:my |the )?([\p{L}'-]+(?: [\p{L}'-]+){0,2}?) (?:budget|limit|cap|estimate|quote|check[- ]?in|(?:train |flight )?arriv(?:es?|al))\b/iu.exec(
      text,
    )?.[1];
  if (
    !subject ||
    !subject
      .toLowerCase()
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .split(' ')
      .includes(query)
  )
    return;
  if (amount(text, budgetRole) !== undefined) {
    return {
      question: 'Do you have a quote to compare?',
      draft: subject + ' quote is $',
    };
  }
  if (amount(text, quoteRole) !== undefined) {
    return {
      question: 'What’s your budget for this?',
      draft: subject + ' budget is $',
    };
  }
  if (time(text, checkInRole) !== undefined) {
    return {question: 'When will you arrive?', draft: subject + ' arrival at '};
  }
  if (time(text, arrivalRole) !== undefined) {
    return {
      question: 'When does check-in close?',
      draft: subject + ' check-in closes at ',
    };
  }
}

export function savedInsight(
  note: Note,
  notes: Note[],
): {
  hit?: Hit;
  query?: string;
  connection?: Connection;
  ambiguous?: boolean;
  prompt?: ReturnType<typeof followUp>;
} {
  const item = noteEntry(note);
  const matches = related(item, notes.map(noteEntry)).filter(h => h.score >= 2);
  let candidate: {hit: Hit; connection: Connection} | undefined;
  for (const hit of matches) {
    const connection = compareNotes(item, hit.entry);
    if (!connection) continue;
    // Ranking is not evidence that one of two possible quotes is current.
    if (candidate) return {ambiguous: true, query: candidate.connection.topic};
    candidate = {hit, connection};
  }
  if (candidate) return {...candidate, query: candidate.connection.topic};
  const hit = matches[0];
  const query =
    item.tags[0] ||
    [...item.terms].find(
      t => t.length >= 4 && /\p{L}/u.test(t) && !generic.has(t),
    );
  return {
    hit,
    query,
    prompt: !hit && query ? followUp(note.text, query) : undefined,
  };
}
