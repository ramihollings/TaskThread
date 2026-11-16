import {formatTaskDueDate, parseTaskDueDate} from '../taskDates';

describe('task due dates', () => {
  it('round trips an explicit local calendar day and allows clearing it', () => {
    const date = parseTaskDueDate('2028-02-29');
    expect(formatTaskDueDate(date)).toBe('2028-02-29');
    expect(new Date(date!).getHours()).toBe(23);
    expect(parseTaskDueDate(' ')).toBeNull();
    expect(formatTaskDueDate(null)).toBe('');
  });
  it.each(['2027-02-29', '2026-04-31', '2026-13-01', 'tomorrow', '11/12/2026'])(
    'refuses ambiguous or nonexistent dates: %s',
    value => {
      expect(() => parseTaskDueDate(value)).toThrow(/YYYY-MM-DD/);
    },
  );
});
