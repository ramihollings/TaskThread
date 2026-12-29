/**
 * Classify a plain-language Space description into a kind, a title, and the
 * connected app it would refresh from.
 *
 * Pure and unit-tested; the chat talent (create_space) calls this, and the
 * model may override any field — classification is a default, not a rule.
 * No network, no store access.
 */
import type {SpaceKind, SpaceSource} from './types';
import {DEFAULT_REFRESH_MINUTES} from './types';

export interface ClassifiedSpace {
  kind: SpaceKind;
  title: string;
  toolkitSlug: string;
  appLabel: string;
  refreshMinutes: number;
}

interface AppHint {
  slug: string;
  label: string;
  keywords: RegExp;
}

const APP_HINTS: AppHint[] = [
  {
    slug: 'googlecalendar',
    label: 'Google Calendar',
    keywords:
      /\b(calendar|event|meeting|schedule|appointment|meal plan|meals|week|day plan|planner|plan next)\b/i,
  },
  {
    slug: 'gmail',
    label: 'Gmail',
    keywords: /\b(email|mail|inbox|newsletter|receipt|invoice|order)\b/i,
  },
  {
    slug: 'github',
    label: 'GitHub',
    keywords: /\b(github|repo|repository|issue|pull request|pr |code)\b/i,
  },
  {
    slug: 'slack',
    label: 'Slack',
    keywords: /\b(slack|channel|team chat|standup)\b/i,
  },
  {
    slug: 'notion',
    label: 'Notion',
    keywords:
      /\b(notion|note|wiki|knowledge base|reading list|move|moving|house|project)\b/i,
  },
];

const TRACKER_HINT =
  /\b(track|tracker|workout|run|running|weight|habit|sleep|steps|expense|spending|budget|mood|water|calorie|gym|streak)\b/i;
const PLANNER_HINT =
  /\b(plan|planner|planning|schedule|meal|menu|week|itinerary|roadmap|study plan|routine)\b/i;
const BOARD_HINT =
  /\b(board|kanban|move|moving|house|project|launch|tasks?|todo|to-?do|pipeline|backlog)\b/i;

function titleCase(s: string): string {
  return s.replace(/\b\w/g, c => c.toUpperCase());
}

/** Derive a short screen title from the description. */
export function titleFromDescription(description: string): string {
  const cleaned = description
    .trim()
    .replace(
      /^(please\s+)?(create|make|build|add|set up|show me|give me)\s+(a|an|the)?\s*/i,
      '',
    )
    .replace(/^(a|an|the)\s+/i, '')
    .replace(/\s+(for me|please)\s*$/i, '')
    .trim();
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return 'My Space';
  }
  const title = titleCase(words.slice(0, 5).join(' '));
  return title.length > 48 ? `${title.slice(0, 47)}…` : title;
}

export function classifySpaceDescription(description: string): ClassifiedSpace {
  const text = (description ?? '').trim();
  let kind: SpaceKind = 'tracker';
  if (BOARD_HINT.test(text)) {
    kind = 'board';
  } else if (PLANNER_HINT.test(text)) {
    kind = 'planner';
  } else if (TRACKER_HINT.test(text)) {
    kind = 'tracker';
  }

  const app = APP_HINTS.find(h => h.keywords.test(text));
  const toolkitSlug = app?.slug ?? 'gmail';
  const appLabel = app?.label ?? 'Gmail';

  // Planners refresh more often (events change through the day); boards
  // and trackers default to hourly.
  const refreshMinutes = kind === 'planner' ? 30 : DEFAULT_REFRESH_MINUTES;

  return {
    kind,
    title: titleFromDescription(text),
    toolkitSlug,
    appLabel,
    refreshMinutes,
  };
}

/** Build the SpaceSource for a classified description, given which apps are
 *  actually connected (from Composio). Unconnected is not an error — the
 *  Space still works with on-device/manual data and says so plainly. */
export function sourceFor(
  classified: ClassifiedSpace,
  connectedToolkits: string[],
): SpaceSource {
  const connected = connectedToolkits.includes(classified.toolkitSlug);
  return {
    toolkitSlug: classified.toolkitSlug,
    label: classified.appLabel,
    connected,
    enrichmentNote: connected
      ? `Refreshes from ${classified.appLabel}.`
      : `Connect ${classified.appLabel} in Settings → Advanced → Connected apps to refresh this Space automatically. Until then it uses what you add on this device.`,
  };
}
