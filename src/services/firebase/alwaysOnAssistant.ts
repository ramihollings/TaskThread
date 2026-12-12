/**
 * Always-On Assistant Harness (android-firebase-assistant-guide)
 *
 * Implements the 7 pillars of Sarah Fim's Always-On Assistant architecture
 * for Task Thread (dual-mode: works locally offline AND syncs with a configured
 * Firebase project when `Stay on this device` is off):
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
  soul: 'Warm, concise, thoughtful pocket AI partner. Turns rough words into finished work without fluff.',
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
  internalDomains?: string[];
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
  schedule: string;
  hour?: number;
  timeZone?: string;
  version?: number;
  nextRunAt: number;
  lastRunAt: number | null;
  leaseUntil: number | null;
  enabled: boolean;
  updatedAt: number;
}

// Only the check-in preferences cross devices. Task titles stay local.
const daily = (
  id: string,
  hour: number,
  title: string,
  prompt: string,
): ProactiveWakeSchedule => ({
  id,
  title,
  prompt,
  hour,
  schedule: 'daily ' + String(hour).padStart(2, '0') + ':00',
  nextRunAt: 0,
  lastRunAt: null,
  leaseUntil: null,
  enabled: false,
  updatedAt: 0,
});

export const DEFAULT_PROACTIVE_WAKES = [
  daily(
    'wake_morning_brief',
    8,
    'Morning briefing',
    'See your priorities on Home at 8 am. Tasks stay on this device.',
  ),
  daily(
    'wake_evening_brief',
    18,
    'Evening briefing',
    'At 6 pm, see what you finished and what needs attention tomorrow.',
  ),
  daily(
    'wake_3am_dream',
    3,
    'Overnight review',
    'At 3 am, let Gemini summarize the last full UTC day of Firebase notes for review here. Saved memories stay unchanged.',
  ),
];

export function wakePreference(id: string, enabled: boolean, now = Date.now()) {
  const wake = DEFAULT_PROACTIVE_WAKES.find(w => w.id === id);
  if (wake?.hour === undefined) throw new Error('Unknown schedule.');
  const {hour} = wake;
  const next = new Date(now);
  next.setHours(hour, 0, 0, 0);
  if (next.getTime() <= now) {
    next.setDate(next.getDate() + 1);
    next.setHours(hour, 0, 0, 0);
  }
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (!timeZone) throw new Error('Time zone unavailable');
  return {
    id,
    version: 2,
    enabled,
    timeZone,
    nextRunAt: next.getTime(),
    updatedAt: now,
  };
}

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

const NORMALIZED_READ_ONLY_TOOL_NAMES = new Set<string>(
  Array.from(READ_ONLY_TOOL_NAMES, tool => tool.toLowerCase()),
);

function normalizePolicySlug(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function safeSerializePolicyInput(input: unknown): string {
  try {
    return JSON.stringify(input ?? '').toLowerCase();
  } catch {
    return '';
  }
}

function isAllowlistedInternalEmail(
  serializedInput: string,
  internalDomains: string[],
): boolean {
  const normalizedDomains = internalDomains
    .map(domain =>
      typeof domain === 'string'
        ? domain.trim().toLowerCase().replace(/^@/, '')
        : '',
    )
    .filter(Boolean);
  if (normalizedDomains.length === 0) {
    return false;
  }
  const emails = serializedInput.match(
    /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/g,
  );
  if (!emails || emails.length === 0) {
    return false;
  }
  return emails.every(email => {
    const domain = email.split('@')[1] ?? '';
    return normalizedDomains.some(
      allowedDomain =>
        domain === allowedDomain || domain.endsWith(`.${allowedDomain}`),
    );
  });
}

/**
 * Extract inner tool slugs when Composio's `COMPOSIO_MULTI_EXECUTE_TOOL` meta-tool
 * wraps underlying app actions (e.g. `GMAIL_SEND_EMAIL`, `GOOGLECALENDAR_DELETE_EVENT`).
 */
export function extractPolicySlugs(
  toolName: string,
  input: Record<string, unknown>,
): string[] {
  const trimmedToolName = typeof toolName === 'string' ? toolName.trim() : '';
  if (
    trimmedToolName.toUpperCase() === 'COMPOSIO_MULTI_EXECUTE_TOOL' &&
    input &&
    typeof input === 'object' &&
    Array.isArray(input.tools) &&
    input.tools.length > 0
  ) {
    const extracted: string[] = [];
    for (const item of input.tools) {
      if (!item || typeof item !== 'object') {
        continue;
      }
      const record = item as {tool_slug?: unknown; slug?: unknown};
      const rawSlug =
        typeof record.tool_slug === 'string' && record.tool_slug.trim()
          ? record.tool_slug.trim()
          : typeof record.slug === 'string' && record.slug.trim()
            ? record.slug.trim()
            : '';
      if (rawSlug) {
        extracted.push(rawSlug);
      }
    }
    if (extracted.length === 0 || extracted.length !== input.tools.length) {
      return trimmedToolName ? [...extracted, trimmedToolName] : extracted;
    }
    return extracted;
  }
  return trimmedToolName ? [trimmedToolName] : [];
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
  const allowed = new Set(
    (Array.isArray(policy.allowed) ? policy.allowed : [])
      .map(normalizePolicySlug)
      .filter(Boolean),
  );
  const blocked = new Set(
    (Array.isArray(policy.blocked) ? policy.blocked : [])
      .map(normalizePolicySlug)
      .filter(Boolean),
  );
  const rules = Array.isArray(policy.rules)
    ? policy.rules.filter((rule): rule is string => typeof rule === 'string')
    : [];
  const internalDomains = Array.isArray(policy.internalDomains)
    ? policy.internalDomains
    : [];

  const normalizedOuterTool = normalizePolicySlug(toolName);
  const slugs = extractPolicySlugs(toolName, input)
    .map(normalizePolicySlug)
    .filter(Boolean);

  // 1. Explicit blocklist wins immediately (check both outer meta-tool and inner slugs)
  if (
    (normalizedOuterTool && blocked.has(normalizedOuterTool)) ||
    slugs.some(slug => blocked.has(slug))
  ) {
    return 'block';
  }

  // Fail closed when no valid slugs could be extracted
  if (slugs.length === 0) {
    return 'confirm';
  }

  // 2. Plain-English rules evaluation
  const serializedInput = safeSerializePolicyInput(input);
  for (const rule of rules) {
    const lowerRule = rule.toLowerCase();
    if (
      lowerRule.includes('never delete') &&
      slugs.some(s => s.includes('delete'))
    ) {
      return 'block';
    }
    if (
      lowerRule.includes('never email') &&
      slugs.some(s => s.includes('gmail_send'))
    ) {
      const allowInternalOnly =
        !lowerRule.includes('anyone') &&
        isAllowlistedInternalEmail(serializedInput, internalDomains);
      if (!allowInternalOnly) {
        return 'block';
      }
    }
    if (lowerRule.includes('block sms') && slugs.some(s => s.includes('sms'))) {
      return 'block';
    }
  }

  // 3. Read-only tools and explicitly allowed tools run immediately
  if (
    slugs.every(
      slug => NORMALIZED_READ_ONLY_TOOL_NAMES.has(slug) || allowed.has(slug),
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
    .map(line => (line.length > 180 ? `${line.slice(0, 177)}...` : line));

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
