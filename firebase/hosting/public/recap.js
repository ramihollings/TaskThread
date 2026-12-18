// Shared between Android and the browser. These are literal reference checks,
// never a verdict on the work or a substitute for reading the evidence.
export function lines(text) {
  return text
    .split(/\r?\n/)
    .map(s => s.trim())
    .filter(Boolean);
}

export function organize(text) {
  return lines(text)
    .flatMap(line =>
      line
        .replace(/([.!?;])\s+([A-Z0-9$£€])/g, (match, mark, next, offset) => {
          if (
            mark === '.' &&
            /(?:\b(?:Mr|Mrs|Ms|Dr|St|vs|etc|Inc|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Oct|Nov|Dec)|\b[A-Z]|^\d+)$/i.test(
              line.slice(0, offset),
            )
          )
            return match;
          return mark + '\n' + next;
        })
        .split('\n'),
    )
    .join('\n');
}

const price =
  /(?:[$€£¥]|\b(?:USD|GBP|EUR|CAD|AUD|JPY)\s+)\s*\d[\d,]*(?:\.\d+)?/gi;
const date =
  /\b(?:\d{4}-\d{2}-\d{2}|(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+\d{4})?)\b/gi;
const unit =
  /\b\d+(?:\.\d+)?\s*(?:px|cm|mm|inches|kg|hours?|days?|pages?|units?|copies|seats?|files?|boxes|items?)\b/gi;
const groups = [
  ['price', price],
  ['date', date],
  ['quantity', unit],
];

// Local cues for typed feedback and older recordings. A person decides
// what to keep. A missing referent is different from an optional idea.
export function feedbackIntent(text) {
  if (
    /\b(maybe|perhaps|possibly|optional|what if|might (?:want|try)|could (?:we|also)|consider|nice to have)\b/i.test(
      text,
    )
  )
    return 'Suggested';
  if (
    /\?\s*$|\b(this one|that one|either one|not sure|tbd|to be confirmed)\b/i.test(
      text,
    )
  )
    return 'Unclear';
  return 'Requested';
}

export function questions(text) {
  const prompts = [];
  if (/\$\s*\d/.test(text) && !/\b(?:USD|AUD|CAD|NZD|SGD|HKD)\b/i.test(text))
    prompts.push('Which dollar currency applies?');
  if ((text.match(date) || []).some(value => !/\d{4}/.test(value)))
    prompts.push('Which year is the deadline?');
  if (lines(text).some(line => feedbackIntent(line) !== 'Requested'))
    prompts.push(
      'Confirm suggestions and open questions before treating them as requests.',
    );
  return prompts;
}

const normalize = text => text.toLowerCase().replace(/\s+/g, ' ').trim();
export function reference(term, evidence) {
  if (!term.trim() || !evidence.trim()) return '';
  for (const [kind, pattern] of groups) {
    const expected = term.match(pattern) || [];
    const seen = evidence.match(pattern) || [];
    if (!seen.length) continue;
    const absent = expected.find(
      value => !seen.some(other => normalize(other) === normalize(value)),
    );
    if (absent)
      return (
        'Check the ' +
        kind +
        ' · Brief says ' +
        absent +
        ' · Delivery mentions ' +
        seen.slice(0, 3).join(' / ')
      );
  }
  const words = normalize(term).replace(/[.;!?]$/, '');
  if (words.length >= 4 && normalize(evidence).includes(words))
    return 'Wording found. Check the context before deciding.';
  return 'No exact wording found. Check the delivery or ask for evidence.';
}

// A private evidence note is deliberately never a parameter of outgoing copy.
export function reply(terms, decisions) {
  if (!terms.length || terms.some((_, i) => !decisions[i])) return '';
  const open = terms.flatMap((term, i) => {
    if (decisions[i] === 'Matched') return [];
    return [
      (decisions[i] === 'Discrepancy' && feedbackIntent(term) === 'Requested'
        ? 'Please revise'
        : 'Could you confirm') +
        ' — ' +
        term,
    ];
  });
  return open.length
    ? [
        'Thanks for sending this over. Before I sign off, I have ' +
          (open.length === 1 ? 'one follow-up.' : open.length + ' follow-ups.'),
        '',
        ...open,
        '',
        'Please send an update when ready.',
      ].join('\n')
    : 'Thanks for sending this over. I checked the delivery against the brief and everything I reviewed looks right.';
}
