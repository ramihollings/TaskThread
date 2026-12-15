import type {Firestore, DocumentReference} from 'firebase-admin/firestore';

export const morning = 'wake_morning_brief';
export const evening = 'wake_evening_brief';
export const nightly = 'wake_3am_dream';
const localHours = {[morning]: 8, [evening]: 18, [nightly]: 3};
export type Wake = keyof typeof localHours;

const minute = 60000;
const day = 1440 * minute;

// Search for the first minute reaching the next wall-clock slot. The UTC
// offset may change between today and tomorrow, including by half an hour.
export function wakeSlot(now: number, zone: string, kind: Wake) {
  const format = new Intl.DateTimeFormat('en-CA', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const local = (time: number) => {
    const p = Object.fromEntries(
      format.formatToParts(time).map(x => [x.type, x.value]),
    );
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
  };
  const here = local(now);
  const today = Math.floor(here / day) * day;
  const slot = today + localHours[kind] * 60 * minute;
  const target = slot > here ? slot : slot + day;
  let left = Math.floor(now / minute),
    right = left + 27 * 60;
  while (left + 1 < right) {
    const mid = Math.floor((left + right) / 2);
    if (local(mid * minute) >= target) right = mid;
    else left = mid;
  }
  return {
    reached: here >= slot,
    nextRunAt: right * minute,
    date: new Date(today).toISOString().slice(0, 10),
  };
}

type Summary = {status: 'ready' | 'no-notes' | 'not-configured'; text?: string};
type Summarize = (notes: string[]) => Promise<Summary>;

export async function runWake(
  db: Firestore,
  ref: DocumentReference,
  kind: Wake,
  now: number,
  summarize?: Summarize,
) {
  if (!/^users\/[^/]+\/wakes\/[^/]+$/.test(ref.path) || ref.id !== kind) return;
  const user = ref.parent.parent!;
  const claim = await db.runTransaction(async tx => {
    const data = (await tx.get(ref)).data();
    if (
      !data?.enabled ||
      data.id !== kind ||
      !Number.isSafeInteger(data.nextRunAt) ||
      data.nextRunAt > now ||
      data.leaseUntil > now
    )
      return;
    let slot;
    try {
      if (data.version !== 2 || typeof data.timeZone !== 'string')
        throw new Error();
      slot = wakeSlot(now, data.timeZone, kind);
    } catch {
      // Legacy placeholders and invalid time zones require a fresh opt-in.
      tx.update(ref, {enabled: false});
      return;
    }
    const {date, nextRunAt} = slot;
    if (!slot.reached || data.lastRunDate === date) {
      tx.update(ref, {nextRunAt});
      return;
    }
    const complete = {
      lastRunAt: now,
      lastRunDate: date,
      nextRunAt,
      leaseUntil: null,
    };
    if (kind !== nightly) {
      // The app builds the brief from private local tasks after this signal.
      tx.update(ref, complete);
      return;
    }
    const leaseUntil = now + 5 * minute;
    tx.update(ref, {leaseUntil});
    return {complete, leaseUntil, revision: data.updatedAt};
  });
  if (!claim || !summarize) return;

  // Daily logs are partitioned in UTC. Only the last completed UTC log is used.
  const logDate = new Date(now - day).toISOString().slice(0, 10);
  const lines = (await user.collection('dailyNotes').doc(logDate).get()).data()
    ?.lines;
  const notes = Array.isArray(lines)
    ? lines
        .filter((line): line is string => typeof line === 'string')
        .slice(-50)
    : [];
  const current = (await ref.get()).data();
  if (
    !current?.enabled ||
    current.leaseUntil !== claim.leaseUntil ||
    current.updatedAt !== claim.revision
  )
    return;
  const result: Summary = notes.length
    ? await summarize(notes)
    : {status: 'no-notes'};
  await db.runTransaction(async tx => {
    const fresh = (await tx.get(ref)).data();
    if (
      !fresh?.enabled ||
      fresh.leaseUntil !== claim.leaseUntil ||
      fresh.updatedAt !== claim.revision
    )
      return;
    // Keep the private suggestion separate from user-edited core memory.
    tx.set(user.collection('wakeResults').doc(kind), {
      ...result,
      logDate,
      createdAt: now,
    });
    tx.update(ref, claim.complete);
  });
}
