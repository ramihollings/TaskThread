/* eslint-env node, es2022 */
// Operator CLI only. No entry point in the app, Hosting, or deployed functions.
// Reviews only the exact public synthetic fixtures. No paths or URLs from callers.
const {createHash} = require('node:crypto');
const {readFileSync, writeFileSync} = require('node:fs');
const {join} = require('node:path');
const {
  analyzeEvidence,
  inspectEvidence,
  EVIDENCE_MODEL,
} = require('../lib/evidence');
const {checkAccess} = require('./evidence-lab.cjs');

const project = 'task-thread-e8aad';
const demo = join(__dirname, '../../hosting/public/demo');
const hashes = {
  A: 'a2af0c0243896ff5bee93550444ca451da598162ea89300bb99499958149bf95',
  B: 'c41da60caf029a74ac5a0f386664cf3d48df15cfe636acbe971e7c73be599d74',
  C: '0125421ec36c2b141ba84500215a05f9bc8a4c248b2c8ffa00dfab26d07f87bd',
};
const proofSha256 =
  '80b569650211d19191436e0a69695cd78bcdc1339749cb2e27de70e827b739a0';
const names = Object.keys(hashes);
const limitCents = 2500;
const reserveCents = 2000;
const now = () => new Date().toISOString();
const month = () => now().slice(0, 7);

function check(ok, message) {
  if (!ok) throw new Error(message);
}

function asset(name, digest) {
  const bytes = readFileSync(join(demo, name));
  check(
    createHash('sha256').update(bytes).digest('hex') === digest,
    'Unexpected demo file.',
  );
  return bytes.toString('base64');
}

async function loadMedia(take) {
  check(names.includes(take), 'Unknown take.');
  return inspectEvidence(
    asset('revision.png', proofSha256),
    asset('review-' + take + '.mp4', hashes[take]),
  );
}

// Reserve before sending. Settle conservatively at the higher long-context
// rates including a margin for standard cache writes, rounded up to cents.
// The provider hard limit is independent. Recheck rates before a launch.
function estimate(usage) {
  const {input_tokens: input, output_tokens: output} = usage || {};
  check(
    Number.isSafeInteger(input) &&
      input > 0 &&
      input <= 922000 &&
      Number.isSafeInteger(output) &&
      output > 0 &&
      output <= 4096,
    'Usage unavailable. Reservation retained.',
  );
  return Math.ceil((20 * input + 60 * output) / 10000);
}

function storage(token, send = fetch) {
  const url =
    'https://firestore.googleapis.com/v1/projects/' +
    project +
    '/databases/(default)/documents/evidenceLimits/astra-launch';
  async function google(endpoint, options = {}) {
    const res = await send(endpoint, {
      ...options,
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
      headers: {
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/json',
      },
    });
    if (res.status === 404 && endpoint === url) return null;
    check(
      res.ok,
      'Google request stopped (' +
        res.status +
        '). Check permissions or budget status.',
    );
    return res.json();
  }
  return {
    async read() {
      const doc = await google(url);
      if (!doc) return null;
      return {
        version: doc.updateTime,
        state: JSON.parse(doc.fields.ledger.stringValue),
      };
    },
    async write(state, version) {
      // Create-only or compare-and-set. A stale runner can never claim a second slot.
      const precondition = version
        ? 'updateTime=' + encodeURIComponent(version)
        : 'exists=false';
      const doc = await google(url + '?currentDocument.' + precondition, {
        method: 'PATCH',
        body: JSON.stringify({
          fields: {ledger: {stringValue: JSON.stringify(state)}},
        }),
      });
      check(doc.updateTime, 'Missing write confirmation.');
      return doc.updateTime;
    },
    async key() {
      const secret = await google(
        'https://secretmanager.googleapis.com/v1/projects/' +
          project +
          '/secrets/TASKTHREAD_LAUNCH_OPENAI_KEY/versions/latest:access',
      );
      const key = Buffer.from(secret.payload.data, 'base64').toString().trim();
      check(/^sk-[!-~]+$/.test(key), 'Check the dedicated launch secret.');
      return key;
    },
  };
}

function publicReplay(state) {
  const takes = names.map(take => {
    const record = state.results[take];
    check(
      record &&
        record.take === take &&
        record.model === 'gpt-6.3-astra' &&
        record.clipSha256 === hashes[take] &&
        record.proofSha256 === proofSha256 &&
        record.suggestions.length &&
        record.suggestions.length <= 20,
      'Missing or stale result.',
    );
    const {model, clipSha256, capturedAt, durationMs} = record;
    // Only validated public evidence fields, never raw responses or billing data.
    const suggestions = record.suggestions.map(
      ({
        term,
        status,
        source,
        startMs,
        endMs,
        location,
        observation,
        next,
      }) => ({
        term,
        status,
        source,
        startMs,
        endMs,
        location,
        observation,
        next,
      }),
    );
    return {
      take,
      model,
      clipSha256,
      proofSha256,
      capturedAt,
      durationMs,
      suggestions,
    };
  });
  return {version: 1, takes};
}

async function run(args, db, analyze = analyzeEvidence, verify = checkAccess) {
  const command = args.join(' ');
  const generate = command === '--generate --confirmed-hard-limit';
  check(
    generate ||
      [
        '--init-budget',
        '--status',
        '--check-access',
        '--review',
        '--publish-reviewed',
      ].includes(command),
    'Specify an operator command. Generation requires a confirmed provider hard limit.',
  );
  let doc = await db.read();
  if (!doc && command === '--init-budget') {
    const state = {
      limitCents,
      month: month(),
      spentCents: 0,
      pending: null,
      results: {},
    };
    doc = {state, version: await db.write(state)};
  }
  check(doc?.version, 'Initialize the launch budget first.');
  const {state} = doc;
  let {version} = doc;
  check(
    state.limitCents === limitCents &&
      /^\d{4}-\d\d$/.test(state.month) &&
      state.month <= month() &&
      Number.isSafeInteger(state.spentCents) &&
      state.spentCents >= 0 &&
      state.spentCents <= limitCents &&
      state.results &&
      !Array.isArray(state.results) &&
      typeof state.results === 'object',
    'Invalid budget.',
  );
  if (command === '--check-access') return verify(await db.key());
  if (command === '--review') return state.results;
  if (command === '--publish-reviewed') {
    const replay = publicReplay(state);
    for (const take of replay.takes)
      check(
        (await loadMedia(take.take)).durationMs === take.durationMs,
        'Media changed.',
      );
    writeFileSync(
      join(demo, 'replays.json'),
      JSON.stringify(replay, null, 2) + '\n',
    );
    return {exported: names};
  }

  if (generate) {
    check(EVIDENCE_MODEL === 'gpt-6.3-astra', 'Recheck model pricing.');
    let key;
    for (const take of names) {
      if (Object.hasOwn(state.results, take)) continue;
      check(
        state.pending === null,
        'Reconcile the previous reservation with OpenAI before retrying.',
      );
      if (state.month < month()) {
        state.month = month();
        state.spentCents = 0;
      }
      check(
        state.spentCents + reserveCents <= limitCents,
        'Insufficient launch budget.',
      );
      const media = await loadMedia(take);
      if (!key) {
        key = await db.key();
        await verify(key);
      }
      state.pending = {take, reserveCents, startedAt: now()};
      version = await db.write(state, version);
      check(month() === state.month, 'UTC month changed. Check reservation.');
      // Never retry, refund on failure, or publish directly from a provider response.
      const {result, usage} = await analyze(
        key,
        media,
        [],
        AbortSignal.timeout(47000),
      );
      const cents = estimate(usage);
      check(
        cents <= reserveCents && month() === state.month,
        'Review usage before continuing.',
      );
      state.spentCents += cents;
      state.results[take] = {
        take,
        model: EVIDENCE_MODEL,
        clipSha256: hashes[take],
        proofSha256,
        capturedAt: now(),
        durationMs: media.durationMs,
        suggestions: result.suggestions,
      };
      state.pending = null;
      version = await db.write(state, version);
    }
  }
  return {
    month: state.month,
    limitCents,
    spentCents: state.spentCents,
    pending: state.pending,
    completed: Object.keys(state.results),
  };
}

module.exports = {run, storage, loadMedia, publicReplay, estimate};
if (require.main === module) {
  const {applicationDefault} = require('firebase-admin/app');
  applicationDefault()
    .getAccessToken()
    .then(auth => run(process.argv.slice(2), storage(auth.access_token)))
    .then(result => console.log(JSON.stringify(result, null, 2)))
    .catch(() => {
      console.error(
        'Stopped. Check credentials, command, and --status before continuing. Never retry a pending take.',
      );
      process.exitCode = 1;
    });
}
