/**
 * Spaces — pinned, generated screens (tracker / planner / board).
 *
 * A Space is created from a plain-language chat description, rendered as a
 * self-contained HTML page inside a sandboxed WebView (see render.ts), and
 * refreshed from a connected app through the existing Composio tools — never
 * by live network inside the WebView.
 *
 * Play-safe (prod lane): Spaces are Task Thread Pro only, gated in ONE place
 * (`checkPro` in the talent engine, mirroring BrowserEngines/RoutinesEngine).
 * Refresh runs only while the app is open (a foreground timer); there is no
 * background service and nothing refreshes when the app is closed.
 */

export type SpaceKind = 'tracker' | 'planner' | 'board';

/** One row of data shown on a Space. All fields are untrusted when they come
 *  from a connected app — render.ts HTML-escapes every value. */
export interface SpaceDataRow {
  title: string;
  detail?: string;
  status?: string;
}

/** Which connected app a Space refreshes from. `toolkitSlug` is a Composio
 *  toolkit slug (gmail, googlecalendar, github, slack, notion). */
export interface SpaceSource {
  toolkitSlug: string;
  /** Human label for the app, e.g. "Google Calendar". */
  label: string;
  /** Whether that app is connected in Composio right now. */
  connected: boolean;
  /** Plain-language note shown when the app is not connected. */
  enrichmentNote: string;
}

export interface SpaceSnapshot {
  name: string;
  kind: SpaceKind;
  description: string;
  data: SpaceDataRow[];
}

export interface SpaceRevision {
  id: string;
  savedAt: number;
  reason: string;
  snapshot: SpaceSnapshot;
}

export interface Space {
  id: string;
  name: string;
  kind: SpaceKind;
  /** The user's own description, kept for the model / re-generation. */
  description: string;
  source: SpaceSource;
  /** Refresh cadence in minutes. 0 = manual refresh only. */
  refreshMinutes: number;
  pinned: boolean;
  createdAt: number;
  updatedAt: number;
  lastRefreshedAt: number | null;
  /** Plain-language outcome of the last refresh (or why it did not run). */
  lastRefreshNote: string | null;
  /** On-device / manual rows shown when no connected app feeds the Space. */
  data: SpaceDataRow[];
  /** Local content snapshots; old records gain history on their next edit. */
  revisions?: SpaceRevision[];
}

export const SPACE_KINDS: SpaceKind[] = ['tracker', 'planner', 'board'];

export const KIND_LABELS: Record<SpaceKind, string> = {
  tracker: 'Tracker',
  planner: 'Planner',
  board: 'Board',
};

/** Allowed refresh cadences (minutes). 0 = refresh only when the user asks. */
export const REFRESH_INTERVALS_MINUTES = [
  0, 15, 30, 60, 180, 360, 1440,
] as const;
export const DEFAULT_REFRESH_MINUTES = 60;

export const SPACES_STORAGE_KEY = 'taskthread.spaces.v1';

/** Maximum rows a Space keeps from a refresh (same spirit as the 8k-char
 *  Composio result cap: bounded, no unbounded growth from remote data). */
export const MAX_SPACE_ROWS = 50;

export function isSpaceKind(value: unknown): value is SpaceKind {
  return typeof value === 'string' && (SPACE_KINDS as string[]).includes(value);
}

export function normalizeRefreshMinutes(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return DEFAULT_REFRESH_MINUTES;
  }
  const rounded = Math.round(value);
  if ((REFRESH_INTERVALS_MINUTES as readonly number[]).includes(rounded)) {
    return rounded;
  }
  // Snap to the nearest allowed interval (never below 15 unless manual).
  if (rounded <= 0) {
    return 0;
  }
  let best = DEFAULT_REFRESH_MINUTES;
  let bestDiff = Infinity;
  for (const allowed of REFRESH_INTERVALS_MINUTES) {
    if (allowed === 0) {
      continue;
    }
    const diff = Math.abs(allowed - rounded);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = allowed;
    }
  }
  return best;
}

/** Validate a parsed Space; returns an error string or null when valid. */
export function validateSpace(space: unknown): string | null {
  if (typeof space !== 'object' || space === null) {
    return 'space must be an object';
  }
  const s = space as Record<string, unknown>;
  if (typeof s.id !== 'string' || !s.id) {
    return 'space id is required';
  }
  if (typeof s.name !== 'string' || !s.name.trim()) {
    return 'space name is required';
  }
  if (!isSpaceKind(s.kind)) {
    return 'space kind must be tracker, planner, or board';
  }
  if (typeof s.description !== 'string') {
    return 'space description is required';
  }
  const source = s.source as Record<string, unknown> | undefined;
  if (
    !source ||
    typeof source.toolkitSlug !== 'string' ||
    !source.toolkitSlug ||
    typeof source.label !== 'string' ||
    !source.label
  ) {
    return 'space source is required';
  }
  if (!Array.isArray(s.data)) {
    return 'space data must be an array';
  }
  if (
    s.data.some(
      row =>
        !row ||
        typeof row !== 'object' ||
        typeof row.title !== 'string' ||
        (row.detail !== undefined && typeof row.detail !== 'string') ||
        (row.status !== undefined && typeof row.status !== 'string'),
    )
  ) {
    return 'space data contains an unreadable item';
  }
  if (
    typeof s.createdAt !== 'number' ||
    !Number.isFinite(s.createdAt) ||
    typeof s.updatedAt !== 'number' ||
    !Number.isFinite(s.updatedAt)
  ) {
    return 'space dates are invalid';
  }
  return null;
}

/** Human label for a refresh cadence, for the screen and the chat summary. */
export function refreshLabel(minutes: number): string {
  if (minutes <= 0) {
    return 'Manual refresh only';
  }
  if (minutes < 60) {
    return `Every ${minutes} minutes`;
  }
  if (minutes === 60) {
    return 'Every hour';
  }
  if (minutes % 60 === 0 && minutes < 1440) {
    return `Every ${minutes / 60} hours`;
  }
  if (minutes === 1440) {
    return 'Every day';
  }
  return `Every ${minutes} minutes`;
}
