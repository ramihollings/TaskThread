import type {SpeechSegment} from '../stt/whisperEngine';
export interface MeetingSegment extends SpeechSegment {
  audioIndex: number;
}
export interface MeetingBookmark {
  id: string;
  positionMs: number;
  label: string;
}
export interface MeetingReview {
  segments: MeetingSegment[];
  bookmarks: MeetingBookmark[];
  edited: boolean;
}
export const EMPTY_REVIEW: MeetingReview = {
  segments: [],
  bookmarks: [],
  edited: false,
};
export function validateReview(
  value: unknown,
  durationMs: number,
): MeetingReview {
  const review = value as MeetingReview;
  if (
    !review ||
    !Array.isArray(review.segments) ||
    review.segments.length > 5000 ||
    !Array.isArray(review.bookmarks) ||
    review.bookmarks.length > 100 ||
    typeof review.edited !== 'boolean'
  ) {
    throw new Error(
      'Saved transcript timing is invalid. Your text and audio are retained.',
    );
  }
  if (JSON.stringify(review).length > 2000000) {
    throw new Error('Saved transcript timing is too large.');
  }
  let previous = 0;
  for (const segment of review.segments) {
    if (
      !segment ||
      typeof segment.text !== 'string' ||
      segment.text.length > 10000 ||
      !Number.isInteger(segment.audioIndex) ||
      segment.audioIndex < 0 ||
      segment.audioIndex > 20 ||
      !Number.isFinite(segment.startMs) ||
      !Number.isFinite(segment.endMs) ||
      segment.startMs < previous ||
      segment.endMs < segment.startMs ||
      segment.endMs > durationMs + 1000
    ) {
      throw new Error('Saved transcript timing is invalid.');
    }
    previous = segment.startMs;
  }
  for (const bookmark of review.bookmarks) {
    if (
      !bookmark ||
      typeof bookmark.id !== 'string' ||
      !/^[a-z0-9-]+$/.test(bookmark.id) ||
      typeof bookmark.label !== 'string' ||
      bookmark.label.length > 160 ||
      !Number.isFinite(bookmark.positionMs) ||
      bookmark.positionMs < 0 ||
      bookmark.positionMs > durationMs
    ) {
      throw new Error('Saved audio bookmark is invalid.');
    }
  }
  return review;
}
export function offsetSegments(
  segments: SpeechSegment[],
  audioIndex: number,
  durationMs: number,
): MeetingSegment[] {
  const offset = audioIndex * 180000;
  return segments
    .filter(
      segment =>
        segment.startMs < 180000 && segment.startMs + offset < durationMs,
    )
    .map(segment => ({
      ...segment,
      audioIndex,
      startMs: segment.startMs + offset,
      endMs: Math.min(durationMs, offset + 180000, segment.endMs + offset),
    }));
}
export function formatTimestamp(ms: number): string {
  const seconds = Math.floor(Math.max(0, ms) / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
/** Only lines under an explicit action section are suggestions. No dates or people inferred. */
export function actionSuggestions(summary: string): string[] {
  let inActions = false;
  const results: string[] = [];
  for (const line of summary.split('\n')) {
    const heading = line
      .trim()
      .replace(/^#+\s*/, '')
      .replace(/\*\*/g, '')
      .replace(/:$/, '');
    if (/^action items?$/i.test(heading)) {
      inActions = true;
      continue;
    }
    if (
      inActions &&
      (/^#{1,6}\s/.test(line) ||
        /^(summary|decisions|discussion|notes)$/i.test(heading))
    ) {
      break;
    }
    const action =
      inActions &&
      line.match(/^\s*(?:[-*]|\d+[.)])\s+(?:\[[ x]\]\s*)?(.+)/i)?.[1]?.trim();
    if (
      action &&
      !/^(none\b|no action|not (?:specified|agreed))/i.test(action) &&
      action.length <= 300
    ) {
      results.push(action);
    }
  }
  return [...new Set(results)].slice(0, 20);
}
export function exportMeetingText(
  title: string,
  transcript: string,
  summary: string,
  review: MeetingReview,
): string {
  return `# ${title}\n\n${summary ? `## Summary\n${summary}\n\n` : ''}## Transcript\n${transcript}\n\n${review.segments.length ? `## Original transcription timestamps${review.edited ? ' (text edited since transcription)' : ''}\n${review.segments.map(s => `[${formatTimestamp(s.startMs)}] ${s.text}`).join('\n')}\n\n` : ''}${review.bookmarks.length ? `## Bookmarks\n${review.bookmarks.map(b => `[${formatTimestamp(b.positionMs)}] ${b.label}`).join('\n')}` : ''}`;
}
