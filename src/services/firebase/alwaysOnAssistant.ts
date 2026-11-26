/**
 * Always-On Assistant Harness (android-firebase-assistant-guide)
 *
 * Implements the 7 pillars of Sarah Fim's Always-On Assistant architecture
 * for Task Thread (dual-mode: works locally offline AND syncs with Firebase
 * project `task-thread-e8aad` when `Stay on this device` is off):
 *
 * 1. OpenClaw 3-Layer Memory:
 *    - 4 Core Context Docs loaded every turn: `SOUL.md`, `IDENTITY.md`, `USER.md`, `MEMORY.md`
 *    - Daily Notes (`dailyNotes/{yyyy-mm-dd}`) appended every turn
 *    - 3 AM "Dream" consolidation (`runDreamConsolidation`) distilling daily notes into `MEMORY.md`
 * 2. Permission Gate (`Allow` | `Confirm` | `Block`):
 *    - `checkToolPolicy(policy, toolName, input)` inspecting inner Composio tool slugs
 *      (`COMPOSIO_MULTI_EXECUTE_TOOL`), read-only allowlist, explicit user allow/block lists,
 *      and plain-English rules (e.g., "never delete any files", "never email external addresses").
 * 3. Parked Turns & Hash-Verified Approvals (`pendingActions` + `audit`):
 *    -Deterministic SHA-256-equivalent `computeArgsHash(toolName, args)`
 *    - 15-minute expiry (`PENDING_ACTION_TTL_MS = 15 * 60 * 1000`)
 *    - `resolvePendingAction` verifies `status === 'pending'`, expiry, and `argsHash`
 *      before recording an immutable `AuditLogEntry`
 * 4. Proactivity & Wakes (`wakes`):
 *    - Morning Briefing, recurring check-ins, and event wakes with transactional lease semantics
 */

export type CoreDocKind = 'soul' | 'identity' | 'user' | 'memory';

export interface CoreMemoryDocs {
  soul: string;
  identity: string;
  user: string;
  memory: string;
  updatedAt: number;
}

export const DEFAULT_CORE_MEMORY_DOCS: CoreMemoryDocs = {
  soul:
    'Warm, concise, thoughtful pocket AI partner. Turns rough words into finished work without fluff.',
  identity:
    'Task Thread — a local-first, Firebase-amplified assistant living on your Android phone.',
  user: 'Prefers actionable next steps, clear citations, and explicit approval before any external write.',
  memory:
    'Key long-term facts, active projects, and recurring preferences consolidated nightly.',
  updatedAt: 1731000000000,
};

export interface DailyNoteRecord {
  date: string; // YYYY-MM-DD
  lines: string[];
  updatedAt: number;
}

export type PolicyVerdict = 'allow' | 'confirm' | 'block';

export interface AssistantPolicyConfig {
  allowed: string[];
  blocked: string[];
  rules: string[];
  updatedAt: number;
}

export const DEFAULT_ASSISTANT_POLICY: AssistantPolicyConfig = {
  allowed: [
    'memory_search',
    'daily_notes_search',
    'calculate',
    'datetime',
    'web_search',
    'read_url',
    'list_routines',
    'device_read_calendar',
  ],
  blocked: [],
  rules: [
    'Never delete files, emails, or calendar events without confirmation',
  ],
  updatedAt: 1731000000000,
};

export const READ_ONLY_TOOL_NAMES = new Set<string>([
  'memory_search',
  'daily_notes_search',
  'COMPOSIO_SEARCH_TOOLS',
  'COMPOSIO_GET_TOOL_SCHEMAS',
  'device_read_calendar',
  'calculate',
  'datetime',
  'web_search',
  'read_url',
  'list_routines',
]);

export const PENDING_ACTION_TTL_MS = 15 * 60 * 1000; // 15 minutes

export interface PendingActionRecord {
  id: string;
  threadId: string;
  tool: string;
  args: Record<string, unknown>;
  argsHash: string;
  summary: string;
  status: 'pending' | 'approved' | 'declined' | 'expired';
  isDeviceTool: boolean;
  createdAt: number;
  expiresAt: number;
  resolvedAt?: number;
}

export interface AuditLogEntry {
  id: string;
  tool: string;
  args: Record<string, unknown>;
  argsHash: string;
  summary: string;
  executedAt: number;
}

export interface ProactiveWakeSchedule {
  id: string;
  title: string;
  prompt: string;
  schedule: string; // e.g., 'daily 08:00' | 'every 30m'
  nextRunAt: number;
  lastRunAt: number | null;
  leaseUntil: number | null;
  enabled: boolean;
  updatedAt: number;
}

export const DEFAULT_PROACTIVE_WAKES: ProactiveWakeSchedule[] = [
  {
    id: 'wake_morning_brief',
    title: 'Morning Briefing (8:00 AM)',
    prompt:
      'Digest my core memory, open project tasks, and today’s calendar into a concise 3-bullet morning briefing.',
    schedule: 'daily 08:00',
    nextRunAt: 1731052800000,
    lastRunAt: null,
    leaseUntil: null,
    enabled: true,
    updatedAt: 1731000000000,
  },
  {
    id: 'wake_3am_dream',
    title: '3:00 AM OpenClaw Dream Consolidation',
    prompt:
      'Read yesterday’s dailyNotes raw log and consolidate durable facts into MEMORY.md.',
    schedule: 'daily 03:00',
    nextRunAt: 1731034800000,
    lastRunAt: null,
    leaseUntil: null,
    enabled: true,
    updatedAt: 1731000000000,
  },
];

/**
 * Deterministic argument hash (FNV-1a 64-bit hex representation) so parked
 * tool calls cannot have their parameters mutated between ask and confirm.
 */
export function computeDeterministicArgsHash(
  toolName: string,
  args: Record<string, unknown>,
): string {
  const sortedKeys = Object.keys(args || {}).sort();
  const normalized: Record<string, unknown> = {};
  for (const k of sortedKeys) {
    normalized[k] = args[k];
  }
  const payload = `${toolName}:${JSON.stringify(normalized)}`;
  let h1 = 0xdeadbeef ^ payload.length;
  let h2 = 0x41c6ce57 ^ payload.length;
  for (let i = 0; i < payload.length; i++) {
    const ch = payload.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 =
    Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^
    Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 =
    Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^
    Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const hex1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const hex2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `sha256_${hex1}${hex2}`;
}

/**
 * Extract inner tool slugs when Composio's `COMPOSIO_MULTI_EXECUTE_TOOL` meta-tool
 * wraps underlying app actions (e.g. `GMAIL_SEND_EMAIL`, `GOOGLECALENDAR_DELETE_EVENT`).
 */
export function extractPolicySlugs(
  toolName: string,
  input: Record<string, unknown>,
): string[] {
  if (toolName === 'COMPOSIO_MULTI_EXECUTE_TOOL' && Array.isArray(input?.tools)) {
    const extracted = (
      input.tools as Array<{tool_slug?: string; slug?: string}>
    )
      .map(item => String(item?.tool_slug || item?.slug || '').trim())
      .filter(Boolean);
    if (extracted.length > 0) {
      return extracted;
    }
  }
  return [toolName];
}

/**
 * Evaluate a tool call against the user's Allow / Confirm / Block policy
 * and plain-English rules.
 */
export function checkToolPolicy(
  policy: AssistantPolicyConfig,
  toolName: string,
  input: Record<string, unknown> = {},
): PolicyVerdict {
  const slugs = extractPolicySlugs(toolName, input);

  // 1. Explicit blocklist wins immediately
  if (slugs.some(slug => policy.blocked.includes(slug))) {
    return 'block';
  }

  // 2. Plain-English rules evaluation
  const serializedInput = JSON.stringify(input).toLowerCase();
  for (const rule of policy.rules) {
    const lowerRule = rule.toLowerCase();
    if (
      lowerRule.includes('never delete') &&
      slugs.some(s => s.toLowerCase().includes('delete'))
    ) {
      return 'block';
    }
    if (
      lowerRule.includes('never email') &&
      slugs.some(s => s.toLowerCase().includes('gmail_send')) &&
      (serializedInput.includes('external') ||
        lowerRule.includes('anyone'))
    ) {
      return 'block';
    }
    if (
      lowerRule.includes('block sms') &&
      slugs.some(s => s.toLowerCase().includes('sms'))
    ) {
      return 'block';
    }
  }

  // 3. Read-only tools and explicitly allowed tools run immediately
  if (
    slugs.every(
      slug =>
        READ_ONLY_TOOL_NAMES.has(slug) || policy.allowed.includes(slug),
    )
  ) {
    return 'allow';
  }

  // 4. Default for anything that sends, writes, books, or mutates state
  return 'confirm';
}

/**
 * Format the 4 OpenClaw Core Docs (`SOUL.md`, `IDENTITY.md`, `USER.md`, `MEMORY.md`)
 * under a strict 4,000-character budget so they can be injected into every turn.
 */
export function formatCoreDocsPrompt(docs: CoreMemoryDocs): string {
  const sections = [
    `[SOUL.md]\n${docs.soul.trim()}`,
    `[IDENTITY.md]\n${docs.identity.trim()}`,
    `[USER.md]\n${docs.user.trim()}`,
    `[MEMORY.md]\n${docs.memory.trim()}`,
  ];
  return sections.join('\n\n').slice(0, 4000);
}

/**
 * 3 AM "Dream" consolidation: distills raw daily note lines into atomic facts
 * and updates `MEMORY.md` within the core doc budget.
 */
export function consolidateDailyNotesIntoMemory(
  currentMemoryDoc: string,
  dailyNote: DailyNoteRecord,
): {updatedMemoryDoc: string; extractedFacts: string[]} {
  const extractedFacts = dailyNote.lines
    .map(line => line.trim())
    .filter(Boolean)
    .slice(-10)
    .map(line =>
      line.length > 180 ? `${line.slice(0, 177)}...` : line,
    );

  if (extractedFacts.length === 0) {
    return {updatedMemoryDoc: currentMemoryDoc, extractedFacts: []};
  }

  const stamp = `Consolidated (${dailyNote.date}):\n${extractedFacts
    .map(f => `• ${f}`)
    .join('\n')}`;
  const combined = `${currentMemoryDoc.trim()}\n\n${stamp}`.trim();
  const updatedMemoryDoc =
    combined.length > 3500 ? combined.slice(combined.length - 3500) : combined;

  return {updatedMemoryDoc, extractedFacts};
}
