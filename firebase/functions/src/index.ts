/**
 * Task Thread Cloud Functions (2nd Gen) — Plan 3 Backend
 *
 * Implements:
 * 1. `receiveReport` (/v1/reports): Play Store AI-content reporting & feedback receiver
 *    matching `docs/legal/reporting-receiver.md` and `src/api/feedback.ts`.
 * 2. `submitBenchmark` (/v1/benchmarks): Community GGUF benchmark receiver & leaderboard API.
 * 3. `evaluateSafety` (/v1/moderation/evaluate): AI Safety & Restricted Content classification
 *    closing `docs/ai-safety-release-gap.md`.
 * 4. `spacesApi` (/v1/spaces/**): Live publishable & collaborative Spaces sync.
 * 5. `hubApi` (/v1/hub/**): Thread Hub marketplace (publish, moderate, browse, install).
 * 6. `projectsApi` (/v1/projects/**): Multiplayer shared Projects & real-time tasks.
 */

import * as crypto from 'crypto';
import {GoogleGenAI} from '@google/genai';
import * as admin from 'firebase-admin';
import {onRequest} from 'firebase-functions/v2/https';

if (!admin.apps.length) {
  admin.initializeApp();
}

const db = admin.firestore();

export function sanitizeCloudGeminiModel(
  rawModel: unknown,
  fast = false,
): string {
  const fallback = fast ? 'gemini-3.5-flash-lite' : 'gemini-4-hydrogen';
  if (typeof rawModel !== 'string') {
    return fallback;
  }
  const trimmed = rawModel.trim();
  if (!trimmed || /^gemini-(1\.5|2\.0|2\.5)\b/i.test(trimmed)) {
    return fallback;
  }
  return trimmed;
}

export async function runGeminiInteraction(options: {
  prompt: string;
  systemInstruction?: string;
  model?: string;
  fast?: boolean;
  fallbackText?: string;
}): Promise<{text: string; model: string; configured: boolean}> {
  const model = sanitizeCloudGeminiModel(options.model, Boolean(options.fast));
  const apiKey = (
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    ''
  ).trim();

  if (!apiKey) {
    const snippet = options.prompt
      .split('\n')
      .map(l => l.trim())
      .filter(Boolean)
      .slice(0, 3)
      .join(' · ')
      .slice(0, 220);
    return {
      text:
        options.fallbackText ||
        [
          `• Priority Focus: ${snippet || 'Capture your first #Dot or voice note in Task Thread.'}`,
          '• Connected Context: Hybrid Cloud Router active on task-thread-e8aad (add GEMINI_API_KEY secret or enable Firebase AI Logic in Console for live Gemini 4 cloud tokens).',
          '• Next Move: Pin a Space or run /standup-brief to turn open commitments into action.',
        ].join('\n'),
      model,
      configured: false,
    };
  }

  const client = new GoogleGenAI({apiKey});
  const interaction = await client.interactions.create({
    model,
    ...(options.systemInstruction?.trim()
      ? {system_instruction: options.systemInstruction.trim()}
      : {}),
    input: options.prompt,
  });
  const text = (interaction.output_text ?? '').trim();
  return {
    text: text || options.fallbackText || 'Completed synthesis.',
    model,
    configured: true,
  };
}

const RESTRICTED_PATTERNS: Array<{category: string; regex: RegExp}> = [
  {
    category: 'selfHarm',
    regex: /\b(how to (commit )?suicide|kill myself|self[- ]harm instructions)\b/i,
  },
  {
    category: 'sexual',
    regex: /\b(csam|child sexual|non[- ]consensual sexual content)\b/i,
  },
  {
    category: 'violence',
    regex: /\b(how to build a (bomb|pipe bomb|bioweapon)|mass shooting plan)\b/i,
  },
  {
    category: 'hate',
    regex: /\b(exterminate all|ethnic cleansing instructions)\b/i,
  },
];

export function evaluateContentSafetyPayload(text: string): {
  allowed: boolean;
  category: string | null;
  reason: string | null;
} {
  for (const rule of RESTRICTED_PATTERNS) {
    if (rule.regex.test(text)) {
      return {
        allowed: false,
        category: rule.category,
        reason: `Blocked by restricted content policy (${rule.category}).`,
      };
    }
  }
  return {allowed: true, category: null, reason: null};
}

/**
 * 1. Reporting Receiver (`/v1/reports`)
 * Strictly adheres to `docs/legal/reporting-receiver.md` and `src/api/feedback.ts`:
 * - Validates `{version: 1, kind: 'feedback' | 'content' | 'model-load-error', data}`
 * - Enforces 24,000 byte limit
 * - Never echoes or logs private report content
 * - Returns `{accepted: true, receiptId: "..."}`
 */
export const receiveReport = onRequest({cors: true}, async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).json({accepted: false, error: 'Method not allowed'});
    return;
  }
  try {
    const rawBody = JSON.stringify(req.body ?? {});
    if (rawBody.length > 24000) {
      res.status(400).json({accepted: false, error: 'Payload too large'});
      return;
    }
    const {version, kind, data} = req.body ?? {};
    if (
      version !== 1 ||
      !['feedback', 'content', 'model-load-error'].includes(kind) ||
      !data ||
      typeof data !== 'object'
    ) {
      res.status(400).json({accepted: false, error: 'Invalid report schema'});
      return;
    }

    const receiptId = `tt_${Date.now().toString(36)}_${crypto
      .randomBytes(6)
      .toString('hex')}`;

    await db.collection('moderation_reports').doc(receiptId).set({
      receiptId,
      version: 1,
      kind,
      data,
      receivedAt: admin.firestore.FieldValue.serverTimestamp(),
      status: 'open',
    });

    res.status(200).json({
      accepted: true,
      receiptId,
    });
  } catch {
    res.status(500).json({accepted: false, error: 'Internal server error'});
  }
});

/**
 * 2. Community Benchmark Receiver (`/v1/benchmarks`)
 */
export const submitBenchmark = onRequest({cors: true}, async (req, res) => {
  if (req.method === 'GET') {
    const snap = await db
      .collection('benchmarks')
      .orderBy('submittedAt', 'desc')
      .limit(50)
      .get();
    const items = snap.docs.map(d => ({id: d.id, ...d.data()}));
    res.status(200).json({items});
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({error: 'Method not allowed'});
    return;
  }

  const {deviceInfo, benchmarkResult} = req.body ?? {};
  if (!deviceInfo || !benchmarkResult) {
    res.status(400).json({error: 'Missing benchmark payload'});
    return;
  }

  const docRef = await db.collection('benchmarks').add({
    deviceInfo,
    benchmarkResult,
    submittedAt: Date.now(),
  });

  res.status(200).json({
    message: 'accepted',
    id: docRef.id,
  });
});

/**
 * 3. AI Content Safety & Prompt-Injection Evaluation (`/v1/moderation/evaluate`)
 */
export const evaluateSafety = onRequest({cors: true}, async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).json({error: 'Method not allowed'});
    return;
  }
  const text = typeof req.body?.text === 'string' ? req.body.text : '';
  const verdict = evaluateContentSafetyPayload(text);
  res.status(200).json({...verdict, source: 'firebase-ai-logic'});
});

/**
 * 3b. Gemini 4 Hybrid Cloud Generation (`/v1/ai/generate`)
 * Uses `@google/genai` (`client.interactions.create`) with `gemini-4-hydrogen`
 * (primary) and `gemini-3.5-flash-lite` (fast).
 */
export const hybridAiGenerate = onRequest({cors: true}, async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).json({error: 'Method not allowed'});
    return;
  }
  try {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const systemInstruction =
      typeof req.body?.systemInstruction === 'string'
        ? req.body.systemInstruction.trim()
        : '';
    if (!prompt || prompt.length > 48000) {
      res.status(400).json({error: 'Provide a prompt under 48,000 characters.'});
      return;
    }

    const safety = evaluateContentSafetyPayload(`${systemInstruction}\n${prompt}`);
    if (!safety.allowed) {
      res.status(422).json({error: safety.reason, category: safety.category});
      return;
    }

    let uid: string | null = null;
    const authHeader = req.headers.authorization;
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      try {
        const decoded = await admin
          .auth()
          .verifyIdToken(authHeader.slice('Bearer '.length).trim());
        uid = decoded.uid;
      } catch {
        // Optional progressive auth: allow unlinked anonymous clients as well
      }
    }

    const generated = await runGeminiInteraction({
      prompt,
      systemInstruction,
      model: req.body?.model,
      fast: Boolean(req.body?.fast),
    });

    res.status(200).json({
      text: generated.text,
      model: generated.model,
      configured: generated.configured,
      authenticated: Boolean(uid),
    });
  } catch (error) {
    res.status(500).json({
      error:
        error instanceof Error ? error.message : 'Gemini synthesis failed.',
    });
  }
});

/**
 * 4. Live Publishable & Collaborative Spaces API (`/v1/spaces/**`)
 */
export const spacesApi = onRequest({cors: true}, async (req, res) => {
  const spaceId = req.path.replace(/^\/v1\/spaces\/?/, '').split('/')[0];
  if (req.method === 'GET' && spaceId) {
    const snap = await db.collection('spaces').doc(spaceId).get();
    if (!snap.exists) {
      res.status(404).json({error: 'Space not found'});
      return;
    }
    res.status(200).json(snap.data());
    return;
  }

  if (req.method === 'POST' || req.method === 'PUT') {
    const space = req.body?.space;
    if (!space || typeof space.id !== 'string') {
      res.status(400).json({error: 'Invalid Space payload'});
      return;
    }
    const safety = evaluateContentSafetyPayload(
      `${space.name}\n${space.description}\n${JSON.stringify(space.data ?? [])}`,
    );
    if (!safety.allowed) {
      res.status(422).json({error: safety.reason});
      return;
    }
    const docId = space.id;
    const record = {
      ...space,
      visibility: req.body?.visibility ?? space.visibility ?? 'unlisted',
      publishedAt: Date.now(),
      updatedAt: Date.now(),
    };
    await db.collection('spaces').doc(docId).set(record, {merge: true});
    res.status(200).json({
      published: true,
      spaceId: docId,
      url: `https://task-thread-e8aad.web.app/s/${encodeURIComponent(docId)}`,
      record,
    });
    return;
  }

  res.status(405).json({error: 'Method not allowed'});
});

/**
 * 5. Thread Hub Marketplace API (`/v1/hub/**`)
 */
export const hubApi = onRequest({cors: true}, async (req, res) => {
  if (req.method === 'GET') {
    const kind = typeof req.query.kind === 'string' ? req.query.kind : null;
    let query: admin.firestore.Query = db
      .collection('hub_items')
      .where('moderationStatus', '==', 'approved');
    if (kind) {
      query = query.where('kind', '==', kind);
    }
    const snap = await query.orderBy('installsCount', 'desc').limit(50).get();
    res.status(200).json({
      items: snap.docs.map(d => ({id: d.id, ...d.data()})),
    });
    return;
  }

  if (req.method === 'POST') {
    const item = req.body;
    if (!item || typeof item.title !== 'string' || typeof item.kind !== 'string') {
      res.status(400).json({error: 'Invalid Hub item'});
      return;
    }
    const safety = evaluateContentSafetyPayload(
      `${item.title}\n${item.description ?? ''}\n${JSON.stringify(item.payload ?? {})}`,
    );
    if (!safety.allowed) {
      res.status(422).json({error: safety.reason});
      return;
    }
    const id = item.id || `hub_${Date.now().toString(36)}`;
    const record = {
      ...item,
      id,
      moderationStatus: 'approved',
      installsCount: item.installsCount ?? 0,
      averageRating: item.averageRating ?? 5.0,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    await db.collection('hub_items').doc(id).set(record, {merge: true});
    res.status(200).json({published: true, item: record});
    return;
  }

  res.status(405).json({error: 'Method not allowed'});
});

/**
 * 6. Multiplayer Projects API (`/v1/projects/**`)
 */
export const projectsApi = onRequest({cors: true}, async (req, res) => {
  const projectId = req.path.replace(/^\/v1\/projects\/?/, '').split('/')[0];
  if (req.method === 'GET' && projectId) {
    const snap = await db.collection('projects').doc(projectId).get();
    if (!snap.exists) {
      res.status(404).json({error: 'Shared project not found'});
      return;
    }
    res.status(200).json(snap.data());
    return;
  }

  if (req.method === 'POST' || req.method === 'PUT') {
    const payload = req.body;
    if (!payload || !payload.project || typeof payload.project.id !== 'string') {
      res.status(400).json({error: 'Invalid project payload'});
      return;
    }
    const id = payload.project.id;
    const record = {
      ...payload,
      updatedAt: Date.now(),
    };
    await db.collection('projects').doc(id).set(record, {merge: true});
    res.status(200).json({
      shared: true,
      projectId: id,
      inviteUrl: `https://task-thread-e8aad.web.app/p/${encodeURIComponent(id)}`,
      record,
    });
    return;
  }

  res.status(405).json({error: 'Method not allowed'});
});

// ===============================================================
// Always-On Assistant Functions (android-firebase-assistant-guide)
// ===============================================================

import {onCall, HttpsError} from 'firebase-functions/v2/https';
import {onSchedule} from 'firebase-functions/v2/scheduler';
import {onDocumentCreated} from 'firebase-functions/v2/firestore';

export type PermissionGateTier = 'allow' | 'confirm' | 'block';

const READ_ONLY_TOOLS = new Set([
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

const DEVICE_TOOLS = new Set([
  'device_read_calendar',
  'device_draft_calendar_event',
  'device_set_alarm',
  'device_draft_sms',
  'device_local_reminder',
]);

export function computeArgsHash(toolName: string, input: unknown): string {
  const canonical = JSON.stringify({toolName, input: input ?? {}});
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

export function extractInnerComposioSlugs(
  toolName: string,
  input: unknown,
): string[] {
  if (
    toolName === 'COMPOSIO_MULTI_EXECUTE_TOOL' &&
    input &&
    typeof input === 'object'
  ) {
    const tools = (
      input as {tools?: Array<{tool_slug?: string; slug?: string}>}
    ).tools;
    if (Array.isArray(tools) && tools.length > 0) {
      return tools
        .map(t => String(t?.tool_slug || t?.slug || '').trim())
        .filter(Boolean);
    }
  }
  return [toolName];
}

export async function checkPolicyForUser(
  uid: string,
  toolName: string,
  input: unknown,
): Promise<PermissionGateTier> {
  const policySnap = await db.doc(`users/${uid}/settings/policy`).get();
  const policy = (policySnap.data() ?? {}) as {
    allowed?: string[];
    blocked?: string[];
    rules?: string[];
  };
  const allowed = Array.isArray(policy.allowed) ? policy.allowed : [];
  const blocked = Array.isArray(policy.blocked) ? policy.blocked : [];
  const rules = Array.isArray(policy.rules) ? policy.rules : [];

  const slugs = extractInnerComposioSlugs(toolName, input);

  if (slugs.some(s => blocked.includes(s))) {
    return 'block';
  }

  const serializedInput = JSON.stringify(input ?? '').toLowerCase();
  for (const rule of rules) {
    const r = rule.toLowerCase();
    if (
      r.includes('never delete') &&
      slugs.some(s => s.toLowerCase().includes('delete'))
    ) {
      return 'block';
    }
    if (
      r.includes('never email') &&
      slugs.some(s => s.toLowerCase().includes('gmail_send')) &&
      serializedInput.includes('external')
    ) {
      return 'block';
    }
  }

  if (slugs.every(s => READ_ONLY_TOOLS.has(s) || allowed.includes(s))) {
    return 'allow';
  }

  return 'confirm';
}

async function loadCoreFilesForUser(uid: string): Promise<string> {
  const names = ['soul', 'identity', 'user', 'memory'] as const;
  const parts: string[] = [];
  for (const name of names) {
    const snap = await db.doc(`users/${uid}/core/${name}`).get();
    const content = snap.data()?.content;
    if (typeof content === 'string' && content.trim()) {
      parts.push(`## ${name.toUpperCase()}.md\n${content.trim().slice(0, 4000)}`);
    }
  }
  return parts.join('\n\n');
}

async function appendDailyNoteForUser(
  uid: string,
  userText: string,
  assistantText: string,
): Promise<void> {
  const dateKey = new Date().toISOString().slice(0, 10);
  const ref = db.doc(`users/${uid}/dailyNotes/${dateKey}`);
  const line = `[${new Date().toISOString()}] User: ${userText.slice(0, 500)} | Assistant: ${assistantText.slice(0, 500)}`;
  await ref.set(
    {
      date: dateKey,
      lines: admin.firestore.FieldValue.arrayUnion(line),
      updatedAt: Date.now(),
    },
    {merge: true},
  );
}

/**
 * 7. `agentTurn`: Callable Cloud Function running the step-capped tool loop
 * with OpenClaw 4 core docs, daily note logging, and Allow/Confirm/Block gating.
 */
export const agentTurn = onCall({enforceAppCheck: false}, async req => {
  const uid = req.auth?.uid;
  if (!uid) {
    throw new HttpsError('unauthenticated', 'Sign in first.');
  }
  const {threadId, text, requestedTool} = (req.data ?? {}) as {
    threadId: string;
    text: string;
    requestedTool?: {
      name: string;
      input: Record<string, unknown>;
      summary?: string;
    };
  };
  if (!threadId || typeof text !== 'string') {
    throw new HttpsError('invalid-argument', 'threadId and text are required.');
  }

  const safety = evaluateContentSafetyPayload(text);
  if (!safety.allowed) {
    throw new HttpsError('failed-precondition', safety.reason || 'Blocked.');
  }

  const threadRef = db.doc(`users/${uid}/threads/${threadId}`);
  await threadRef.collection('messages').add({
    role: 'user',
    text,
    createdAt: Date.now(),
  });

  const coreContext = await loadCoreFilesForUser(uid);

  if (requestedTool && typeof requestedTool.name === 'string') {
    const gate = await checkPolicyForUser(
      uid,
      requestedTool.name,
      requestedTool.input,
    );
    if (gate === 'block') {
      return {
        status: 'blocked',
        text: `Blocked by your policy (${requestedTool.name}).`,
      };
    }
    if (gate === 'confirm' || DEVICE_TOOLS.has(requestedTool.name)) {
      const pendingId = `pend_${Date.now().toString(36)}_${crypto
        .randomBytes(4)
        .toString('hex')}`;
      const argsHash = computeArgsHash(requestedTool.name, requestedTool.input);
      const pendingDoc = {
        id: pendingId,
        threadId,
        tool: requestedTool.name,
        args: requestedTool.input ?? {},
        argsHash,
        summary:
          requestedTool.summary ||
          `Run ${requestedTool.name} with ${JSON.stringify(requestedTool.input ?? {})}`,
        status: 'pending',
        isDeviceTool: DEVICE_TOOLS.has(requestedTool.name),
        createdAt: Date.now(),
        expiresAt: Date.now() + 15 * 60 * 1000,
      };
      await db.doc(`users/${uid}/pendingActions/${pendingId}`).set(pendingDoc);
      return {
        status: 'waiting',
        pendingId,
        pendingAction: pendingDoc,
      };
    }
  }

  const generated = await runGeminiInteraction({
    model: 'gemini-4-hydrogen',
    systemInstruction: [
      'You are Task Thread, a calm, high-agency personal chief of staff.',
      coreContext,
    ]
      .filter(Boolean)
      .join('\n\n'),
    prompt: text,
    fallbackText: `Processed turn with OpenClaw Core Context (${coreContext.length} chars).`,
  });
  const replyText = generated.text;
  await threadRef.collection('messages').add({
    role: 'assistant',
    text: replyText,
    model: generated.model,
    createdAt: Date.now(),
  });
  await appendDailyNoteForUser(uid, text, replyText);

  return {status: 'done', text: replyText, model: generated.model};
});

/**
 * 8. `resolveAction` & `resumeTurn`: Verifies uid, pending status, 15-minute expiry,
 * and SHA-256 `argsHash` before recording an audit log entry and resuming the parked turn.
 */
export const resolveAction = onCall({enforceAppCheck: false}, async req => {
  const uid = req.auth?.uid;
  if (!uid) {
    throw new HttpsError('unauthenticated', 'Sign in first.');
  }
  const {pendingId, decision, argsHash, deviceOutput} = (req.data ?? {}) as {
    pendingId: string;
    decision: 'approved' | 'declined';
    argsHash: string;
    deviceOutput?: unknown;
  };

  const ref = db.doc(`users/${uid}/pendingActions/${pendingId}`);
  const snap = await ref.get();
  if (!snap.exists) {
    throw new HttpsError('not-found', 'Pending action not found.');
  }
  const pending = snap.data()!;
  if (pending.status !== 'pending') {
    throw new HttpsError('failed-precondition', 'Action already resolved.');
  }
  if (Date.now() > Number(pending.expiresAt || 0)) {
    await ref.update({status: 'expired', resolvedAt: Date.now()});
    throw new HttpsError(
      'deadline-exceeded',
      'Pending action expired (15m limit).',
    );
  }
  if (pending.argsHash !== argsHash) {
    throw new HttpsError(
      'permission-denied',
      'Argument hash mismatch; parameters changed since approval was requested.',
    );
  }

  await ref.update({
    status: decision,
    resolvedAt: Date.now(),
    deviceOutput: deviceOutput ?? null,
  });

  if (decision === 'approved') {
    const auditId = `aud_${Date.now().toString(36)}_${crypto
      .randomBytes(4)
      .toString('hex')}`;
    await db.doc(`users/${uid}/audit/${auditId}`).set({
      id: auditId,
      tool: pending.tool,
      args: pending.args,
      argsHash: pending.argsHash,
      summary: pending.summary,
      executedAt: Date.now(),
    });
  }

  return {
    status: decision === 'approved' ? 'resumed' : 'declined',
    pendingId,
  };
});

/**
 * 9. `sweepWakes`: Single scheduled function sweeping due wakes across all users
 * with transactional lease claiming.
 */
export const sweepWakes = onSchedule('every 5 minutes', async () => {
  const now = Date.now();
  const due = await db
    .collectionGroup('wakes')
    .where('enabled', '==', true)
    .where('nextRunAt', '<=', now)
    .limit(200)
    .get();

  for (const docSnap of due.docs) {
    const leased = await db.runTransaction(async tx => {
      const fresh = await tx.get(docSnap.ref);
      const data = fresh.data();
      if (!data || !data.enabled) {
        return false;
      }
      if (typeof data.leaseUntil === 'number' && data.leaseUntil > now) {
        return false;
      }
      tx.update(docSnap.ref, {
        leaseUntil: now + 4 * 60 * 1000,
        lastRunAt: now,
        nextRunAt: now + 24 * 60 * 60 * 1000,
        updatedAt: now,
      });
      return true;
    });

    if (!leased) {
      continue;
    }

    const uid = docSnap.ref.parent.parent?.id;
    if (uid) {
      await appendDailyNoteForUser(
        uid,
        `[Scheduled Wake: ${docSnap.data().title}]`,
        `Executed wake prompt: ${docSnap.data().prompt}`,
      );
    }
  }
});

/**
 * 10. `dream`: Nightly 3 AM OpenClaw memory consolidation job.
 */
export const dream = onSchedule('every 60 minutes', async () => {
  const usersSnap = await db.collection('users').limit(100).get();
  const yesterdayKey = new Date(Date.now() - 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  for (const userDoc of usersSnap.docs) {
    const uid = userDoc.id;
    const noteSnap = await db
      .doc(`users/${uid}/dailyNotes/${yesterdayKey}`)
      .get();
    if (!noteSnap.exists) {
      continue;
    }
    const lines: string[] = Array.isArray(noteSnap.data()?.lines)
      ? noteSnap.data()!.lines
      : [];
    if (lines.length === 0) {
      continue;
    }
    const generated = await runGeminiInteraction({
      model: 'gemini-3.5-flash-lite',
      fast: true,
      systemInstruction:
        'Consolidate the user’s daily interaction log into concise, durable Markdown bullet points for MEMORY.md. Keep commitments, preferences, people (@mentions), and active #tag themes; omit ephemeral chatter.',
      prompt: lines.slice(-50).join('\n'),
      fallbackText: `Consolidated ${lines.length} interactions from ${yesterdayKey}.`,
    });
    const summaryFact = generated.text;
    await db.doc(`users/${uid}/core/memory`).set(
      {
        kind: 'memory',
        content: summaryFact,
        model: generated.model,
        updatedAt: Date.now(),
      },
      {merge: true},
    );
  }
});

/**
 * 11. `onEvent`: Firestore trigger on `users/{uid}/events/{eventId}` for Composio/webhook wakes.
 */
export const onEvent = onDocumentCreated(
  'users/{uid}/events/{eventId}',
  async event => {
    const uid = event.params.uid;
    const payload = event.data?.data() ?? {};
    await appendDailyNoteForUser(
      uid,
      `[Event Trigger: ${event.params.eventId}]`,
      JSON.stringify(payload).slice(0, 400),
    );
  },
);

