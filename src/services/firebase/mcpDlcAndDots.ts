/**
 * Firebase MCP DLC Plugin Catalog + Muse / Dots / Tag Agent Competitor Engine
 *
 * Powers four capabilities that differentiate Task Thread against Muse, Dots,
 * and Tag-based personal agents while staying 100% Google Play compliant:
 *
 * 1. **MCP Plugin Packs ("DLC" Store on Firestore `mcp_catalog/{packId}`)**:
 *    - Pure data packs (server URLs, auth metadata, companion `/skills` `SKILL.md`,
 *      and ready-made Space templates) unlocked after purchasing `taskthread_mcp_addon`
 *      and synced across devices via Firestore `users/{uid}/settings/entitlements`.
 * 2. **Smart Tagging & Auto-Dots ("Dots / Tag Agent" competitor)**:
 *    - Automatically extracts `#tags`, `@mentions`, dates, and action commitments
 *      from quick thoughts, connecting related notes, tasks, and memories into
 *      linked **Dots** (`ThoughtDot`).
 * 3. **Spatial Canvas ("Muse" competitor)**:
 *    - Organizes linked Dots, documents, and tasks onto named 2D spatial boards
 *      (`CanvasCard` with `x`, `y`, `cluster`, `tags`, and connections) that can
 *      be rendered or converted into a live Space.
 * 4. **Instant Today Pulse ("Morning / Daily Briefing")**:
 *    - Synthesizes open project tasks, recent Dots, active MCP plugins, and
 *      pending approvals into an instant, zero-latency briefing on `ThreadHomeScreen`.
 */

import type {McpAuthKind} from '../mcp/types';
import type {SpaceDataRow, SpaceKind} from '../spaces/types';

export interface McpDlcSkillSpec {
  name: string;
  command: string;
  description: string;
  instructions: string;
}

export interface McpDlcSpaceSpec {
  name: string;
  kind: SpaceKind;
  description: string;
  data: SpaceDataRow[];
}

export interface McpPluginPack {
  id: string;
  title: string;
  tagline: string;
  category: 'engineering' | 'knowledge' | 'cloud' | 'productivity';
  version: string;
  server: {
    name: string;
    url: string;
    authKind: McpAuthKind;
    authHint: string;
  };
  companionSkill: McpDlcSkillSpec;
  companionSpace?: McpDlcSpaceSpec;
}

/**
 * Official downloadable MCP DLC packs mirrored in Firestore `mcp_catalog/{packId}`.
 * Contains ONLY structured configuration, prompt instructions, and Space data rows
 * (zero executable code — 100% Google Play compliant).
 */
export const OFFICIAL_MCP_DLC_PACKS: readonly McpPluginPack[] = [
  {
    id: 'dlc_mcp_github_shiproom',
    title: 'GitHub Shiproom Pack',
    tagline: 'MCP Server + /ship-check Skill + PR Triage Board Space',
    category: 'engineering',
    version: '1.2.0',
    server: {
      name: 'GitHub',
      url: 'https://api.githubcopilot.com/mcp/',
      authKind: 'oauth',
      authHint: 'OAuth sign-in with GitHub (stored in device Keychain).',
    },
    companionSkill: {
      name: 'Shiproom Readiness Check',
      command: 'ship-check',
      description:
        'Audit open PRs, CI status, and release blockers via GitHub MCP.',
      instructions:
        'Use connected GitHub MCP tools to inspect open pull requests and recent workflow runs. Group findings into: Ready to Merge, Failing Checks, and Needs Review.',
    },
    companionSpace: {
      name: 'PR & Release Shiproom',
      kind: 'board',
      description: 'Live release triage board paired with GitHub MCP.',
      data: [
        {
          title: 'Review open PR queue',
          detail: 'Run /ship-check in chat',
          status: 'Doing',
        },
        {title: 'Verify Android 16 KB page alignment', status: 'Done'},
      ],
    },
  },
  {
    id: 'dlc_mcp_notion_second_brain',
    title: 'Notion Second-Brain Pack',
    tagline: 'MCP Server + /notion-sync Skill + Reading & Wiki Tracker',
    category: 'knowledge',
    version: '1.1.0',
    server: {
      name: 'Notion',
      url: 'https://mcp.notion.com/mcp',
      authKind: 'oauth',
      authHint: 'Sign in with Notion (OAuth).',
    },
    companionSkill: {
      name: 'Notion Second-Brain Distiller',
      command: 'notion-sync',
      description:
        'Turn messy chat notes and Dots into structured Notion pages.',
      instructions:
        'Search the user’s Notion workspace first to avoid duplicates, then format the conversation into clean headings, tags, and action items before proposing an update.',
    },
    companionSpace: {
      name: 'Knowledge & Reading Queue',
      kind: 'tracker',
      description:
        'Tracks research pages and distilled insights across Notion and local Dots.',
      data: [{title: 'Distill weekly meeting captures', status: 'To do'}],
    },
  },
  {
    id: 'dlc_mcp_cloudflare_ops',
    title: 'Cloudflare Edge Ops Pack',
    tagline: 'MCP Server + /edge-audit Skill + Incident Status Planner',
    category: 'cloud',
    version: '1.0.0',
    server: {
      name: 'Cloudflare API',
      url: 'https://mcp.cloudflare.com/mcp',
      authKind: 'oauth',
      authHint: 'Sign in with Cloudflare (OAuth) or API Bearer token.',
    },
    companionSkill: {
      name: 'Edge & DNS Health Audit',
      command: 'edge-audit',
      description:
        'Inspect Workers, DNS records, and Zero Trust posture safely.',
      instructions:
        'Perform read-only inspections of Cloudflare zones and Workers first. Summarize anomalies clearly and always ask confirmation before any DNS or route mutation.',
    },
  },
];

// ===============================================================
// Dots & Smart Tag Engine (Competitor to Dots / Tag Agent / Muse)
// ===============================================================

export type DotIntent = 'idea' | 'commitment' | 'question' | 'reference';

export interface ThoughtDot {
  id: string;
  text: string;
  tags: string[];
  mentions: string[];
  intent: DotIntent;
  linkedDotIds: string[];
  canvasPosition: {x: number; y: number; cluster: string};
  createdAt: number;
}

const HASHTAG_RE = /(?:^|\s)#([a-zA-Z0-9_-]{2,32})/g;
const MENTION_RE = /(?:^|\s)@([a-zA-Z0-9_.-]{2,32})/g;

const TOPIC_KEYWORDS: Array<{tag: string; regex: RegExp}> = [
  {tag: 'meeting', regex: /\b(meeting|call|sync|standup|agenda)\b/i},
  {
    tag: 'code',
    regex: /\b(bug|deploy|pr|commit|api|firebase|android|build)\b/i,
  },
  {tag: 'design', regex: /\b(ui|ux|canvas|layout|theme|icon|figma)\b/i},
  {tag: 'urgent', regex: /\b(urgent|asap|blocker|today|deadline)\b/i},
  {tag: 'finance', regex: /\b(budget|invoice|price|billing|cost|pay)\b/i},
];

export function classifyDotIntent(text: string): DotIntent {
  const clean = text.trim();
  if (
    /\?$/.test(clean) ||
    /^(how|what|why|when|where|who|should)\b/i.test(clean)
  ) {
    return 'question';
  }
  if (
    /\b(todo|need to|must|will|follow up|send|schedule|call|finish|by tomorrow|by friday)\b/i.test(
      clean,
    )
  ) {
    return 'commitment';
  }
  if (
    /https?:\/\//i.test(clean) ||
    /\b(article|paper|doc|link|read)\b/i.test(clean)
  ) {
    return 'reference';
  }
  return 'idea';
}

export function extractSmartTagsAndMentions(text: string): {
  tags: string[];
  mentions: string[];
} {
  const tagSet = new Set<string>();
  const mentionSet = new Set<string>();

  let m: RegExpExecArray | null;
  const hashRe = new RegExp(HASHTAG_RE.source, 'g');
  while ((m = hashRe.exec(text)) !== null) {
    tagSet.add(m[1].toLowerCase());
  }

  const mentRe = new RegExp(MENTION_RE.source, 'g');
  while ((m = mentRe.exec(text)) !== null) {
    mentionSet.add(`@${m[1].toLowerCase()}`);
  }

  for (const rule of TOPIC_KEYWORDS) {
    if (rule.regex.test(text)) {
      tagSet.add(rule.tag);
    }
  }

  if (tagSet.size === 0) {
    tagSet.add('inbox');
  }

  return {
    tags: Array.from(tagSet).slice(0, 8),
    mentions: Array.from(mentionSet).slice(0, 8),
  };
}

/**
 * Connect a new Dot to existing Dots that share `#tags` or `@mentions`
 * ("connecting the dots" automatically) and assign a deterministic 2D Muse-style
 * spatial canvas coordinate grouped by primary tag cluster.
 */
export function buildConnectedThoughtDot(
  id: string,
  rawText: string,
  existingDots: readonly ThoughtDot[],
  now = Date.now(),
): ThoughtDot {
  const text = rawText.trim().slice(0, 2000);
  const {tags, mentions} = extractSmartTagsAndMentions(text);
  const intent = classifyDotIntent(text);
  const primaryCluster = tags[0] || 'inbox';

  const linkedDotIds = existingDots
    .filter(
      dot =>
        dot.tags.some(t => tags.includes(t) && t !== 'inbox') ||
        dot.mentions.some(handle => mentions.includes(handle)),
    )
    .slice(0, 8)
    .map(d => d.id);

  const clusterSiblings = existingDots.filter(
    d => d.canvasPosition.cluster === primaryCluster,
  ).length;
  const clusterIndex = Math.abs(
    primaryCluster
      .split('')
      .reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 7),
  );
  const col = clusterIndex % 3;
  const x = col * 260 + (clusterSiblings % 2) * 32;
  const y = Math.floor(clusterSiblings / 2) * 140 + ((clusterIndex >> 2) % 40);

  return {
    id,
    text,
    tags,
    mentions,
    intent,
    linkedDotIds,
    canvasPosition: {
      x,
      y,
      cluster: primaryCluster,
    },
    createdAt: now,
  };
}

export interface TodayPulseSummary {
  headline: string;
  openTasksCount: number;
  connectedDotsCount: number;
  pendingApprovalsCount: number;
  installedDlcCount: number;
  topTags: string[];
  bullets: string[];
}

export function buildTodayPulse(input: {
  openTaskTitles: string[];
  dots: readonly ThoughtDot[];
  pendingApprovalsCount: number;
  installedDlcCount: number;
}): TodayPulseSummary {
  const tagCounts = new Map<string, number>();
  for (const dot of input.dots) {
    for (const tag of dot.tags) {
      tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
    }
  }
  const topTags = Array.from(tagCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([tag]) => `#${tag}`);

  const bullets: string[] = [];
  if (input.pendingApprovalsCount > 0) {
    bullets.push(
      `${input.pendingApprovalsCount} assistant tool ${input.pendingApprovalsCount === 1 ? 'action awaits' : 'actions await'} your approval.`,
    );
  }
  if (input.openTaskTitles.length > 0) {
    bullets.push(
      `Next task: ${input.openTaskTitles[0]}${input.openTaskTitles.length > 1 ? ` (+${input.openTaskTitles.length - 1} more open)` : ''}.`,
    );
  }
  const commitments = input.dots.filter(d => d.intent === 'commitment');
  if (commitments.length > 0) {
    bullets.push(
      `Recent commitment Dot: “${commitments[0].text.slice(0, 80)}” (${commitments[0].tags.map(t => `#${t}`).join(' ')}).`,
    );
  }
  if (bullets.length === 0) {
    bullets.push(
      'Clear runway today — drop a quick #tag thought below or start a Thread.',
    );
  }

  return {
    headline:
      input.openTaskTitles.length > 0 || commitments.length > 0
        ? `${input.openTaskTitles.length} open ${input.openTaskTitles.length === 1 ? 'task' : 'tasks'} · ${input.dots.length} connected ${input.dots.length === 1 ? 'Dot' : 'Dots'}`
        : 'Ready when your next idea lands',
    openTasksCount: input.openTaskTitles.length,
    connectedDotsCount: input.dots.length,
    pendingApprovalsCount: input.pendingApprovalsCount,
    installedDlcCount: input.installedDlcCount,
    topTags,
    bullets,
  };
}
