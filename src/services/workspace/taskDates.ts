/** A due date is a calendar day, not an inferred time or scheduled notification. */
export function parseTaskDueDate(value: string): number | null {
  const text = value.trim();
  if (!text) {
    return null;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  const invalid = () =>
    new Error('Enter a real date as YYYY-MM-DD, or leave it empty.');
  if (!match) {
    throw invalid();
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1970 || year > 9999) {
    throw invalid();
  }
  const date = new Date(year, month - 1, day, 23, 59, 59, 999);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    throw invalid();
  }
  return date.getTime();
}

export function formatTaskDueDate(value: number | null): string {
  if (value === null) {
    return '';
  }
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) {
    return '';
  }
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
