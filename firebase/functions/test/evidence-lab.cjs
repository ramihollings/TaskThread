// Offline by default. Only use synthetic or explicitly authorized test assets.
// No captions, filenames, expected answers or previous responses enter the prompt.
const {readFileSync} = require('node:fs');
const {randomInt} = require('node:crypto');
const {join} = require('node:path');
const {
  EVIDENCE_MODEL,
  inspectEvidence,
  evidencePrompt,
  analyzeEvidence,
} = require('../lib/evidence');

// Separate from --live. No files, inference request, Firebase or Google credentials.
async function checkAccess(key, send = fetch) {
  if (!key?.trim())
    throw Error('OPENAI_API_KEY is missing from the test process.');
  let response;
  try {
    response = await send(
      'https://api.openai.com/v1/models/' + encodeURIComponent(EVIDENCE_MODEL),
      {
        method: 'GET',
        headers: {Authorization: 'Bearer ' + key.trim()},
        signal: AbortSignal.timeout(10000),
        redirect: 'error',
      },
    );
    if (response.ok && (await response.json()).id === EVIDENCE_MODEL) {
      return {
        model: EVIDENCE_MODEL,
        result:
          'Visible to the direct OpenAI project. Video support and Google Cloud access remain untested.',
      };
    }
  } catch {
    throw Error(
      'Could not verify model visibility. Check the network and retry.',
    );
  }
  const reason = {
    401: 'OpenAI could not authenticate the key.',
    403: 'Check the key permissions and project access.',
    404: 'The model was not visible to this project.',
    429: 'OpenAI rate limited the check. Try again later.',
  };
  throw Error(
    reason[response.status] || 'OpenAI did not confirm model visibility.',
  );
}

async function experiment() {
  const [directory, flag, ...extra] = process.argv.slice(2);
  if (directory === '--check-access') {
    if (flag !== undefined) throw Error('Run --check-access on its own.');
    console.log(JSON.stringify(await checkAccess(process.env.OPENAI_API_KEY)));
    return;
  }
  if (!directory || (flag && flag !== '--live') || extra.length)
    throw Error('Provide an extracted test folder and optionally --live.');
  const live = flag === '--live';
  if (live && !process.env.OPENAI_API_KEY)
    throw Error('Set OPENAI_API_KEY in the test process before a live run.');
  const image = readFileSync(join(directory, 'revision.png'), 'base64');
  const cases = ['A', 'B', 'C'];
  for (let i = cases.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [cases[i], cases[j]] = [cases[j], cases[i]];
  }
  const inputs = await Promise.all(
    cases.map(async name => {
      const video = readFileSync(
        join(directory, 'review-' + name + '.mp4'),
        'base64',
      );
      return {name, media: await inspectEvidence(image, video)};
    }),
  );
  for (const {name, media} of inputs) {
    const payload = evidencePrompt(media, [], 'file-placeholder');
    const record = {
      take: name,
      live,
      model: payload.model,
      bytes: media.clip.size,
      durationMs: media.durationMs,
      inputs: payload.input[0].content.map(c => c.type),
    };
    if (!live) {
      console.log(
        JSON.stringify({
          ...record,
          result: 'Input validated. No model request.',
        }),
      );
      continue;
    }
    const start = performance.now();
    try {
      const {result, usage} = await analyzeEvidence(
        process.env.OPENAI_API_KEY,
        media,
        [],
        AbortSignal.timeout(47000),
      );
      const elapsedMs = Math.round(performance.now() - start);
      const estimate =
        usage && usage.input_tokens <= 272000
          ? (8 * usage.input_tokens + 40 * usage.output_tokens) / 1e6
          : null;
      console.log(
        JSON.stringify({
          ...record,
          elapsedMs,
          usage,
          standardUncachedEstimateUSD: estimate,
          ...result,
          allMarkedMatched: result.suggestions.every(
            s => s.status === 'Matched',
          ),
        }),
      );
    } catch (error) {
      console.log(
        JSON.stringify({
          ...record,
          elapsedMs: Math.round(performance.now() - start),
          status: error.status,
          result: 'Incomplete. Check provider activity before repeating.',
        }),
      );
      process.exitCode = 1;
      break;
    }
  }
}
module.exports = {checkAccess};
if (require.main === module)
  experiment().catch(error => {
    console.error(
      error.code === 'ENOENT'
        ? 'Missing a test clip or revision.png.'
        : error.message,
    );
    process.exitCode = 1;
  });
