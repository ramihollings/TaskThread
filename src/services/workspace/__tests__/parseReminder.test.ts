import {
  parseReminder,
  parseTaskDeadline,
  formatTaskDeadline,
} from '../parseReminder';
import {parseTaskDueDate} from '../taskDates';

const now = new Date(2026, 11, 12, 12, 30);
it.each([
  ['Remind me in 2 days at 3 pm to review', 'review', '2026-12-14 15:00'],
  ['Visit in 3 weeks at 10 am', 'Visit', '2027-01-02 10:00'],
  ['Call the day after tomorrow at 10 am', 'Call', '2026-12-14 10:00'],
  ['Call Sam tomorrow at 3 pm', 'Call Sam', '2026-12-13 15:00'],
  ['Remind me to buy milk on Monday at 9:05am', 'buy milk', '2026-12-14 09:05'],
  ['Remind me next Friday at noon to call Dad', 'call Dad', '2026-12-18 12:00'],
  ['Pick up tickets on Saturday', 'Pick up tickets', '2026-12-19'],
  ['Take a break in 20 minutes', 'Take a break', '2026-12-12 12:50'],
  ['Email Jo in 14 hours', 'Email Jo', '2026-12-13 02:30'],
  ['Book a room in 4 weeks', 'Book a room', '2027-01-09'],
  ['Pay rent 2027-02-28 11:30 PM', 'Pay rent', '2027-02-28 23:30'],
  ['Set the table at 9:00', 'Set the table', '2026-12-13 09:00'],
  ['Submit form tomorrow at midnight', 'Submit form', '2026-12-13 00:00'],
  ['Review report today', 'Review report', '2026-12-12'],
])('previews the local date in %s', (text, title, deadline) => {
  const parsed = parseReminder(text, now)!;
  expect(parsed.title).toBe(title);
  expect(parsed.dueAt).toBe(parseTaskDueDate(deadline.slice(0, 10)));
  expect(formatTaskDeadline(parsed.startsAt ?? parsed.dueAt)).toBe(deadline);
  expect(parseTaskDeadline(deadline)).toBe(parsed.startsAt ?? parsed.dueAt);
});
it.each([
  'Meet at 3',
  'Call Sam every Wednesday at 3 pm',
  'Check in 0 days',
  'Call at 13pm',
  'In 0 minutes',
  'Email at 9:61',
  'Write tomorrow about food',
  'Call today at 8 am',
  'Call on 2027-02-30 at 1 pm',
  'Water the plants',
])('leaves ambiguous or invalid text alone: %s', text => {
  expect(parseReminder(text, now)).toBeNull();
});
it('keeps a strict optional field for explicit local dates and times', () => {
  expect(parseTaskDeadline('')).toBeNull();
  expect(parseTaskDeadline('2027-04-12 3:15pm')).toBe(
    new Date(2027, 3, 12, 15, 15).getTime(),
  );
  expect(() => parseTaskDeadline('2027-02-29 13:00')).toThrow(/real date/);
  expect(() => parseTaskDeadline('2027-02-28 24:30')).toThrow(
    /valid local time/,
  );
});
