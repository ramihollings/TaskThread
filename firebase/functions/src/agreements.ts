import {createHash, randomBytes, randomInt, randomUUID} from 'node:crypto';
import {FieldPath, type Firestore} from 'firebase-admin/firestore';

import type {Suggestion} from './evidenceTypes';

type Party = 'owner' | 'reviewer';
export type Finding = 'Matched' | 'Discrepancy' | 'Needs clarification';
type Revision = {
  terms: string;
  author: Party;
  proposedAt: number;
  confirmedAt?: number;
};
type ReviewNote = {message: string; at: number};
export type Replay = {
  imageHash: string;
  videoHash?: string;
  suggestions: Suggestion[];
};
export type Delivery = {
  correction?: ReviewNote & {reply?: ReviewNote};
  exception?: ReviewNote;

  revision: number;
  evidence: string;
  findings: Finding[];
  checkedAt: number;
};
export type Agreement = {
  id: string;
  reviewer: string;
  version: number;
  history: Revision[];
  deliveries: Delivery[];
  declinedAt?: number;
  closedAt?: number;
  updatedAt: number;
};
export type Reminder = {
  id: string;
  at: number;
  timeZone: string;
  paused: boolean;
  lastRunAt?: number;
  claimed?: true;
};
type PrivateSchedule = {reminder?: Reminder; reminderVersion?: number};
export type ReminderChange = {reminderVersion: number} & (
  | {action: 'scheduleReminder'; at: number; timeZone: string}
  | {action: 'pauseReminder' | 'deleteReminder'}
);
export type OwnerView = Agreement &
  PrivateSchedule & {
    accessUntil: number;
    replayChecks?: number[];
    reviewerConnected?: true;
  };
export type OwnerCommand =
  | {action: 'list'; after?: string}
  | {
      action: 'get';
      id: string;
      version?: number;
      accessUntil?: number;
      reminderVersion?: number;
    }
  | {action: 'publish'; id: string; reviewer: string; terms: string}
  | ({id: string; version: number} & (
      | {
          action:
            'confirm' | 'invite' | 'revoke' | 'close' | 'reopen' | 'delete';
        }
      | ReminderChange
      | {action: 'propose'; terms: string}
      | {action: 'check'; evidence: string; findings: Finding[]}
      | {
          action: 'checkWithReplay';
          evidence: string;
          findings: Finding[];
          replay: Replay;
        }
      | {action: 'replay' | 'forgetReplay'; check: number}
      | {action: 'requestCorrection' | 'except'; check: number; message: string}
    ));
export type OwnerResult = {
  replay?: Replay;
  unchanged?: true;
  items?: OwnerView[];
  after?: string;
  agreement?: OwnerView;
  invite?: {key: string; code: string};
};

type Access = {
  until: number;
  link?: string;
  proof?: string;
  attempts?: number;
  session?: string;
};
type RecordData = PrivateSchedule & {
  uid: string;
  agreement: Agreement;
  access: Access;
  replayChecks?: number[];
};
const hash = (input: string) =>
  createHash('sha256').update(input).digest('hex');
const secret = () => randomBytes(32).toString('hex');
const validSecret = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);

export class AgreementError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
function requireValue(condition: unknown): asserts condition {
  if (!condition)
    throw new AgreementError(400, 'Check the fields and try again.');
}
function forbidden(): never {
  throw new AgreementError(
    403,
    'Access unavailable. Check your code or ask for a new invitation.',
  );
}
function conflict(): never {
  throw new AgreementError(
    409,
    'This agreement has changed. Refresh before continuing.',
  );
}
function field(raw: unknown, max: number) {
  requireValue(typeof raw === 'string' && raw.length <= max && raw.trim());
  return raw.trim();
}
function revision(raw: unknown, author: Party, proposedAt: number): Revision {
  const lines = field(raw, 2000)
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean);
  requireValue(lines.length <= 20);
  return {terms: lines.join('\n'), author, proposedAt};
}
const validFinding = (value: unknown): value is Finding =>
  value === 'Matched' ||
  value === 'Discrepancy' ||
  value === 'Needs clarification';

// Only typed, bounded annotations belong in a replay. No media, file paths,
// raw provider payloads or client-provided identity fields are persisted.
function privateReplay(raw: unknown, lines: string[]): Replay {
  requireValue(raw && typeof raw === 'object');
  const {imageHash, videoHash, suggestions} = raw as Replay;
  requireValue(
    validSecret(imageHash) &&
      (videoHash === undefined || validSecret(videoHash)) &&
      Array.isArray(suggestions) &&
      suggestions.length === lines.length,
  );
  const text = (value: unknown, max: number, optional = false) => {
    requireValue(
      typeof value === 'string' &&
        value.length <= max &&
        (optional || value.trim()) &&
        !/[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(value),
    );
    return value.trim();
  };
  return {
    imageHash,
    ...(videoHash && {videoHash}),
    suggestions: suggestions.map((row, i) => {
      requireValue(row && row.term === lines[i] && validFinding(row.status));
      const {term, status, startMs, endMs} = row;
      if (videoHash)
        requireValue(
          typeof startMs === 'number' &&
            typeof endMs === 'number' &&
            Number.isInteger(startMs) &&
            Number.isInteger(endMs) &&
            startMs >= 0 &&
            startMs < endMs &&
            endMs <= 30000,
        );
      else requireValue(startMs === null && endMs === null);
      const unclear = status === 'Needs clarification';
      return {
        term,
        status,
        startMs,
        endMs,
        source: videoHash ? text(row.source, 350) : term,
        location: text(row.location, 200, unclear),
        observation: text(row.observation, 350, unclear),
        next: text(row.next, 300, status === 'Matched'),
      };
    }),
  };
}
const ownerView = (record: RecordData): OwnerView => ({
  ...record.agreement,
  ...(record.reminderVersion ? {reminderVersion: record.reminderVersion} : {}),
  ...(record.reminder && {reminder: record.reminder}),
  accessUntil: record.access.until,
  ...(record.access.session && {reviewerConnected: true as const}),
  ...(record.replayChecks?.length && {replayChecks: record.replayChecks}),
});

function daytime(at: number, timeZone: string) {
  try {
    const hour = Number(
      new Intl.DateTimeFormat('en-GB', {
        timeZone,
        hour: '2-digit',
        hourCycle: 'h23',
      }).format(at),
    );
    return hour >= 8 && hour < 21;
  } catch {
    return false;
  }
}

// Only the Admin SDK can reach this collection. Neither session material nor
// owner identifiers belong in the reviewer's view, including revision history.
export async function agreementRequest(
  db: Firestore,
  uid: string | null,
  input: Record<string, unknown>,
) {
  const {id, action, version} = input;
  const docs = db.collection('agreements');
  if (action === 'list' && uid) {
    let query = docs.where('uid', '==', uid).orderBy(FieldPath.documentId());
    if (input.after !== undefined) {
      requireValue(
        typeof input.after === 'string' && /^[0-9a-f-]{36}$/.test(input.after),
      );
      query = query.startAfter(input.after);
    }
    const list = await query.limit(11).get();
    return {
      ...(list.size > 10 ? {after: list.docs[9].id} : {}),
      items: list.docs
        .slice(0, 10)
        .map(d => ownerView(d.data() as RecordData))
        .sort((a, b) => b.updatedAt - a.updatedAt),
    };
  }
  requireValue(
    typeof id === 'string' &&
      /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(
        id,
      ),
  );
  const ref = docs.doc(id);
  const result = await db.runTransaction(async tx => {
    const now = Date.now();
    const snap = await tx.get(ref);
    const record = snap.data() as RecordData | undefined;
    let invite: OwnerResult['invite'];
    const issue = (): Access => {
      const key = secret(),
        code = String(randomInt(10000000, 100000000));
      invite = {key, code};
      return {
        link: hash(key),
        proof: hash(key + code),
        attempts: 0,
        until: now + 15 * 60000,
      };
    };

    if (action === 'publish' && uid) {
      if (record) conflict();
      const reviewer = field(input.reviewer, 80);
      requireValue(!/[\r\n]/.test(reviewer));
      const data: RecordData = {
        uid,
        agreement: {
          id,
          reviewer,
          version: 1,
          updatedAt: now,
          history: [revision(input.terms, 'owner', now)],
          deliveries: [],
        },
        access: issue(),
      };
      tx.create(ref, data);
      return {agreement: ownerView(data), invite};
    }
    if (!record) forbidden();
    const {agreement: a, access} = record;
    const actor = uid ? 'owner' : 'reviewer';
    const replayDoc = (check: number) =>
      ref.collection('replays').doc(String(check));
    if (uid) {
      if (uid !== record.uid) forbidden();
      if (action === 'reply') forbidden();
      if (action === 'replay') {
        const check = input.check;
        if (typeof check !== 'number' || !record.replayChecks?.includes(check))
          forbidden();
        const snapshot = await tx.get(replayDoc(check));
        if (!snapshot.exists) forbidden();
        return {replay: snapshot.data() as Replay};
      }
      if (action === 'get') {
        // Redeeming a code changes access without changing the reviewed terms.
        return version === a.version &&
          input.accessUntil === access.until &&
          (input.reminderVersion ?? 0) === (record.reminderVersion ?? 0)
          ? {unchanged: true}
          : {agreement: ownerView(record)};
      }
    } else {
      if (now >= access.until) forbidden();
      if (action === 'redeem') {
        if (!validSecret(input.key) || access.link !== hash(input.key))
          forbidden();
        requireValue(
          typeof input.code === 'string' && /^\d{8}$/.test(input.code),
        );
        if (access.proof !== hash(input.key + input.code)) {
          // Commit the failed attempt even across concurrent function instances.
          const attempts = (access.attempts ?? 0) + 1;
          tx.update(ref, {
            access: attempts >= 5 ? {until: 0} : {...access, attempts},
          });
          return null;
        }
        const session = secret();
        tx.update(ref, {
          access: {session: hash(session), until: now + 7 * 86400000},
        });
        return {agreement: a, session};
      }
      if (!validSecret(input.session) || hash(input.session) !== access.session)
        forbidden();
      if (action === 'read')
        return version === a.version ? {unchanged: true} : {agreement: a};
      if (
        action !== 'confirm' &&
        action !== 'propose' &&
        action !== 'decline' &&
        action !== 'reply'
      )
        forbidden();
    }

    const last = a.history[a.history.length - 1];
    const delivery = a.deliveries[a.deliveries.length - 1];
    // A reminder belongs to the owner. Scheduling or consuming it must never
    // change the version a reviewer is currently confirming.
    const rule = record.reminder;
    const active =
      last.confirmedAt &&
      !a.closedAt &&
      !a.declinedAt &&
      access.session &&
      access.until > now;
    const updateSchedule = (next?: Reminder) => {
      record.reminderVersion = (record.reminderVersion ?? 0) + 1;
      if (next) record.reminder = next;
      else delete record.reminder;
    };
    if (action === 'claimReminder' && uid) {
      // WorkManager may retry and two signed-in devices may race. Only one
      // transaction releases a generic notification, with no shared content.
      if (
        !active ||
        !rule ||
        rule.id !== input.reminderId ||
        rule.paused ||
        rule.claimed ||
        now - rule.at >= 86400000
      )
        return {notify: false};
      if (now < rule.at || !daytime(now, rule.timeZone))
        return {notify: false, retry: true};
      updateSchedule({...rule, claimed: true, lastRunAt: now});
      tx.set(ref, record);
      return {notify: true};
    }
    if (version !== a.version) conflict();
    if (
      uid &&
      (action === 'scheduleReminder' ||
        action === 'pauseReminder' ||
        action === 'deleteReminder')
    ) {
      if (input.reminderVersion !== (record.reminderVersion ?? 0)) conflict();
      if (action === 'scheduleReminder') {
        if (!active) conflict();
        const at = input.at;
        const timeZone = field(input.timeZone, 80);
        if (
          typeof at !== 'number' ||
          !Number.isSafeInteger(at) ||
          at <= now ||
          at >= access.until ||
          !daytime(at, timeZone)
        )
          throw new AgreementError(
            400,
            'Choose a future daytime before reviewer access ends.',
          );
        updateSchedule({
          id: randomUUID(),
          at,
          timeZone,
          paused: false,
          ...(rule?.lastRunAt && {lastRunAt: rule.lastRunAt}),
        });
      } else {
        if (!rule) conflict();
        if (action === 'deleteReminder') updateSchedule();
        else {
          if (!active || rule.claimed || rule.paused) conflict();
          updateSchedule({...rule, paused: true});
        }
      }
      tx.set(ref, record);
      return {agreement: ownerView(record)};
    }
    if (action === 'delete' && uid) {
      for (const check of record.replayChecks ?? [])
        tx.delete(replayDoc(check));
      tx.delete(ref);
      return {};
    }
    if (action === 'forgetReplay' && uid) {
      const check = input.check;
      if (typeof check !== 'number' || !record.replayChecks?.includes(check))
        forbidden();
      tx.delete(replayDoc(check));
      record.replayChecks = record.replayChecks.filter(n => n !== check);
    } else if (action === 'revoke' && uid) {
      record.access = {until: 0};
    } else if (action === 'invite' && uid && !a.declinedAt) {
      record.access = issue();
    } else if (action === 'reopen' && uid && a.closedAt) {
      delete a.closedAt;
    } else {
      if (a.closedAt || a.declinedAt) conflict();
      switch (action) {
        case 'propose': {
          requireValue(a.history.length < 30);
          const next = revision(input.terms, actor, now);
          if (next.terms === last.terms) conflict();
          a.history.push(next);
          break;
        }
        case 'confirm':
          if (last.author === actor || last.confirmedAt) conflict();
          last.confirmedAt = now;
          break;
        case 'decline':
          if (uid || last.confirmedAt || last.author === actor) conflict();
          a.declinedAt = now;
          record.access = {until: 0};
          break;
        case 'reply':
        case 'requestCorrection':
        case 'except': {
          if (
            !last.confirmedAt ||
            delivery?.revision !== a.history.length ||
            input.check !== a.deliveries.length ||
            delivery.exception ||
            delivery.findings.every(f => f === 'Matched')
          )
            conflict();
          const note = {
            at: now,
            message: field(
              input.message,
              action === 'requestCorrection' ? 2400 : 800,
            ),
          };
          if (action === 'reply') {
            if (!delivery.correction || delivery.correction.reply) conflict();
            delivery.correction.reply = note;
          } else if (action === 'except') {
            delivery.exception = note;
          } else {
            if (delivery.correction || access.until <= now || !access.session)
              conflict();
            delivery.correction = note;
          }
          break;
        }
        case 'checkWithReplay':
        case 'check': {
          if (!uid || !last.confirmedAt) conflict();
          const findings = input.findings;
          requireValue(
            a.deliveries.length < 50 &&
              Array.isArray(findings) &&
              findings.length === last.terms.split('\n').length &&
              findings.every(validFinding),
          );
          if (action === 'checkWithReplay') {
            const check = a.deliveries.length + 1;
            const replay = privateReplay(input.replay, last.terms.split('\n'));
            tx.create(replayDoc(check), replay);
            (record.replayChecks ??= []).push(check);
          }
          a.deliveries.push({
            revision: a.history.length,
            checkedAt: now,
            evidence: field(input.evidence, 800),
            findings,
          });
          break;
        }
        case 'close':
          if (
            !uid ||
            !last.confirmedAt ||
            delivery?.revision !== a.history.length ||
            (!delivery.exception &&
              !delivery.findings.every(f => f === 'Matched'))
          )
            conflict();
          a.closedAt = now;
          break;
        default:
          requireValue(false);
      }
    }
    if (
      record.reminder &&
      (record.access !== access ||
        a.closedAt ||
        a.declinedAt ||
        !a.history.at(-1)?.confirmedAt ||
        access.until <= now)
    )
      updateSchedule();
    a.version++;
    a.updatedAt = now;
    tx.set(ref, record);
    return {
      agreement: uid ? ownerView(record) : a,
      ...(invite ? {invite} : {}),
    };
  });
  if (!result) forbidden();
  return result;
}
