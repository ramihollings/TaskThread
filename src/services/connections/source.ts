// Providers can only offer text for review. They never receive a notebook,
// an agent, or any way to save a result. The preview IS the portable record.
export type Source = {
  title: string;
  list: (signal: AbortSignal) => Promise<Candidate[]>;
};

export type Candidate = {
  title: string;
  detail: string;
  // Already returned metadata only. Ranking must never call preview().
  summary?: string;
  preview: (signal: AbortSignal) => Promise<string>;
};

export const PAGE = 8;

export function clean(value: unknown, limit = 140): string {
  if (typeof value !== 'string') return '';
  const text = value
    .replace(
      /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/gu,
      ' ',
    )
    .replace(/\s+/gu, ' ')
    .trim();
  return text.length > limit ? text.slice(0, limit).trimEnd() + '…' : text;
}

export function excerpt(
  title: string,
  origin: string,
  body: unknown,
  link?: string,
) {
  return [title, origin, link, clean(body, 2000)].filter(Boolean).join('\n');
}

export function noteText(preview: string, thread: string) {
  const tag = thread.trim().replace(/^#/, '');
  if (thread.trim() && !/^[\p{L}\p{N}_-]{1,40}$/u.test(tag)) return '';
  return tag ? preview + '\n#' + tag : preview;
}
