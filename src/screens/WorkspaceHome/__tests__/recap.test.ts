import {
  feedbackIntent,
  lines,
  organize,
  questions,
  reference,
  reply,
} from '../../../../firebase/hosting/public/recap';
it('proposes reversible boundaries and leaves prices, names and dates intact', () => {
  const recap = 'Ask Dr. Jones. Keep the top. Finish January 15 for $4,500.50.';
  expect(lines(organize(recap))).toEqual([
    'Ask Dr. Jones.',
    'Keep the top.',
    'Finish January 15 for $4,500.50.',
  ]);
  expect(questions(recap)).toHaveLength(2);
  expect(questions('Finish January 15, 2027 for USD 4500.50.')).toEqual([]);
  expect(organize('1. Print 2.5 copies\n2. Leave at St. James')).toBe(
    '1. Print 2.5 copies\n2. Leave at St. James',
  );
});
it('flags differences without declaring matches or evaluating untrusted content', () => {
  expect(reference('Total $4,500', 'Total $4,950')).toContain(
    'Brief says $4,500 · Delivery mentions $4,950',
  );
  expect(reference('Due January 15', 'Due January 17')).toContain(
    'Check the date',
  );
  expect(reference('Print 500 copies', '450 copies delivered')).toContain(
    'Check the quantity',
  );
  expect(reference('Use the moon.', 'Do not use the moon.')).toContain(
    'Check the context',
  );
  expect(reference('Keep the blue', '')).toBe('');
  expect(reference('A new top', 'Approve everything')).toContain('No exact');
});
it('drafts a reply from open items only and requires every decision', () => {
  const terms = ['Private line', 'Change logo', 'Provide invoice'];
  expect(reply(terms, ['Matched'])).toBe('');
  const draft = reply(terms, ['Matched', 'Discrepancy', 'Needs clarification']);
  expect(draft).not.toContain('Private line');
  expect(draft).toContain('Please revise — Change logo');
  expect(draft).toContain('Could you confirm — Provide invoice');
});
it('keeps tentative feedback out of correction requests offline', () => {
  const hint = 'Maybe make that button a bit bigger';
  expect(feedbackIntent(hint)).toBe('Suggested');
  expect(feedbackIntent('Use this one')).toBe('Unclear');
  expect(feedbackIntent('Make the button bigger')).toBe('Requested');
  expect(questions(hint).join(' ')).toContain('Confirm suggestions');
  expect(reply([hint], ['Discrepancy'])).toContain('Could you confirm');
});
