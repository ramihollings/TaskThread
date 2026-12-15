import type {EvidenceRequest} from './evidenceTypes';
import {createHash} from 'node:crypto';
import type {Firestore} from 'firebase-admin/firestore';
import {AgreementError, agreementRequest} from './agreements';
import {
  analyzeEvidence,
  inspectEvidence,
  type EvidenceTarget,
} from './evidence';

// Use one private counter across function instances. Count failed attempts too.
// Keep only the current UTC day, with no terms, files or contact information.
export async function reserveAnalysis(
  db: Firestore,
  uid: string,
  requestId: string,
) {
  if (typeof requestId !== 'string' || !/^[0-9a-f-]{36}$/.test(requestId))
    throw new AgreementError(400, 'Invalid request.');
  const day = new Date().toISOString().slice(0, 10);
  const digest = (value: string) =>
    createHash('sha256')
      .update(day + value)
      .digest('hex');
  const ref = db.collection('evidenceLimits').doc('pilot');
  await db.runTransaction(async tx => {
    const current = (await tx.get(ref)).data();
    const runs: {owner: string; id: string}[] =
      current?.day === day ? current.runs : [];
    const owner = digest(uid),
      id = digest(uid + requestId);
    if (
      runs.length >= 12 ||
      runs.filter(r => r.owner === owner).length >= 3 ||
      runs.some(r => r.id === id)
    ) {
      throw new AgreementError(
        429,
        'Analysis allowance reached or already submitted.',
      );
    }
    tx.set(ref, {day, runs: [...runs, {owner, id}]});
  });
}

export async function evidenceJob(
  db: Firestore,
  uid: string,
  request: EvidenceRequest & {requestId: string},
  target: EvidenceTarget,
  signal: AbortSignal,
) {
  const provider =
    typeof target === 'string' ? ('openai' as const) : ('google' as const);
  if (request.mode === 'available') return {suggestions: [], provider};
  if (
    request.provider !== provider ||
    (provider === 'google' &&
      (request.mode !== 'check' || request.video !== undefined))
  ) {
    throw new AgreementError(400, 'Review the current upload options.');
  }
  if (
    request.consent !== true ||
    (request.mode !== 'draft' && request.mode !== 'check') ||
    (request.mode === 'draft' ? !request.video : !request.image)
  )
    throw new AgreementError(400, 'Choose authorized media first.');

  const readTerms = async () => {
    if (request.mode === 'draft') return [];
    const view = await agreementRequest(db, uid, {
      action: 'get',
      id: request.id,
    });
    const agreement = 'agreement' in view ? view.agreement : undefined;
    const last = agreement?.history.at(-1);
    if (
      !agreement ||
      agreement.version !== request.version ||
      !last?.confirmedAt ||
      agreement.closedAt ||
      agreement.declinedAt
    )
      throw new AgreementError(409, 'Review the current agreement first.');
    return last.terms.split('\n');
  };
  const terms = await readTerms();
  const media = await inspectEvidence(
    request.mode === 'check' ? request.image : undefined,
    request.video,
  );
  signal.throwIfAborted();
  await reserveAnalysis(db, uid, request.requestId);
  signal.throwIfAborted();
  const {result} = await analyzeEvidence(target, media, terms, signal);
  signal.throwIfAborted();
  if ((await readTerms()).join('\n') !== terms.join('\n'))
    throw new AgreementError(409, 'The terms have changed.');
  return result;
}
