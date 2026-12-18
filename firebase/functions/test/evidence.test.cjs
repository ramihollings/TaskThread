const {test} = require('node:test');
const assert = require('node:assert/strict');
const {
  analyzeEvidence,
  inspectEvidence,
  validateEvidence,
} = require('../lib/evidence');
const image =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aKcAAAAASUVORK5CYII=';
const clip = new Blob(['synthetic video'], {type: 'video/mp4'});
const media = {
  imageUrl: 'data:image/png;base64,' + image,
  clip,
  durationMs: 9800,
};
const line = {
  term: 'Keep the name',
  status: 'Matched',
  source: 'Keep the name',
  startMs: 2400,
  endMs: 5000,
  location: 'Top edge',
  observation: 'Name visible',
  next: '',
  clear: true,
};
const call = {
  type: 'video_read_call',
  execution: 'server',
  file_id: 'file-test',
  call_id: 'c',
  status: 'completed',
};
const read = {
  type: 'video_read_call_output',
  call_id: 'c',
  status: 'completed',
  execution: 'server',
  output: {frames: [{timestamp_seconds: 3}], audio: {start_seconds: 0}},
};
const message = suggestions => ({
  type: 'message',
  status: 'completed',
  content: [{type: 'output_text', text: JSON.stringify({suggestions})}],
});
const response = (rows = [line], events = [call, read]) => ({
  status: 'completed',
  output: [...events, message(rows)],
  usage: {input_tokens: 100, output_tokens: 20},
});
const evaluate = (data, terms = [line.term]) =>
  validateEvidence(data, media, terms, 'file-test');
const ok = value => Response.json(value);

test('reject invalid files before upload, including misleading size or type', async () => {
  assert.deepEqual(await inspectEvidence(image), {
    imageUrl: media.imageUrl,
    durationMs: 0,
    clip: undefined,
  });
  for (const input of [
    [],
    [''],
    ['http://example.org'],
    [image + '!'],
    ['a'.repeat(3_000_000)],
    [undefined, image],
    [image, Buffer.from('0000ftypBAD').toString('base64')],
  ]) {
    await assert.rejects(inspectEvidence(...input), {status: 400});
  }
});

test('each confirmed line needs its own evidence in order, no approval or silently guessed all-clear', () => {
  const second = {
    ...line,
    term: 'Choose the design',
    clear: false,
    status: 'Needs clarification',
    next: 'Which one?',
  };
  const terms = [line.term, second.term];
  assert.deepEqual(
    evaluate(response([line, second]), terms).suggestions.map(r => r.status),
    ['Matched', 'Needs clarification'],
  );
  for (const bad of [
    [],
    [line],
    [line, line],
    [second, line],
    [line, {...second, status: 'Matched'}],
    [line, {...second, next: ''}],
    [line, {...second, status: 'Draft', clear: true}],
  ]) {
    assert.throws(() => evaluate(response(bad), terms));
  }
  for (const bad of [
    {startMs: -1},
    {startMs: 3000.4},
    {endMs: 9900},
    {startMs: 4000},
    {endMs: 2300},
    {location: ''},
    {observation: ''},
    {status: 'Discrepancy'},
    {source: '\u202ehidden'},
    {clear: false},
  ]) {
    assert.throws(() => evaluate(response([{...line, ...bad}])));
  }
});
test('require both audio and timed frame data for the uploaded file and completed calls', () => {
  for (const events of [
    [],
    [call],
    [read],
    [call, {...read, output: 'failed'}],
    [call, {...read, output: {audio: {start_seconds: 0}}}],
    [call, {...read, output: {frames: [{timestamp_seconds: 3}]}}],
    [{...call, file_id: 'file-other'}, read],
    [call, {...read, call_id: 'other'}],
    [{...call, status: 'incomplete'}, read],
  ]) {
    assert.throws(() => evaluate(response([line], events)));
  }
  assert.throws(() => evaluate({...response(), status: 'incomplete'}));
  assert.throws(() =>
    evaluate({
      status: 'completed',
      output: [call, read, {...message([]), content: [{type: 'refusal'}]}],
    }),
  );
});

test('a clip alone can only produce draft terms and unanswered questions', () => {
  const draft = {...line, intent: 'Requested', status: 'Draft', location: '', observation: ''};
  const data = {clip, durationMs: 9800};
  assert.equal(
    validateEvidence(response([draft]), data, [], 'file-test').suggestions[0]
      .status,
    'Draft',
  );
  assert.throws(() => validateEvidence(response(), data, [], 'file-test'));
  assert.throws(() =>
    validateEvidence(
      response([{...draft, term: 'One\nTwo'}]),
      data,
      [],
      'file-test',
    ),
  );
});
test('an image with written terms uses no file API or tools, and cannot invent timestamps', async () => {
  const data = await inspectEvidence(image);
  const item = {...line, startMs: null, endMs: null, source: 'invented'};
  const {result} = await analyzeEvidence(
    'dummy',
    data,
    [line.term],
    new AbortController().signal,
    async (url, init) => {
      assert.equal(url, 'https://api.openai.com/v1/responses');
      const body = JSON.parse(init.body);
      assert.equal(body.tools, undefined);
      assert.equal(body.input[0].content[0].image_url, media.imageUrl);
      return ok(response([item], []));
    },
  );
  assert.equal(result.suggestions[0].source, line.term);
  assert.throws(() => validateEvidence(response(), data, [line.term]));
});
test('bounded single request with neutral filename, no persistent response, explicit expiry and cleanup', async () => {
  const actions = [];
  const {usage} = await analyzeEvidence(
    'dummy',
    media,
    [line.term],
    new AbortController().signal,
    async (url, init) => {
      assert.equal(init.redirect, 'error');
      actions.push(init.method + ' ' + url.split('/v1/')[1]);
      if (init.method === 'DELETE') return ok({id: 'file-test', deleted: true});
      if (url.endsWith('/files')) {
        assert.equal(init.body.get('purpose'), 'user_data');
        assert.equal(init.body.get('file').name, 'review.mp4');
        assert.equal(init.body.get('expires_after[seconds]'), '3600');
        return ok({id: 'file-test'});
      }
      const data = JSON.parse(init.body);
      assert.equal(data.store, false);
      assert.equal(data.model, 'gpt-6.3-astra');
      assert.equal(data.max_tool_calls, 4);
      assert.equal(data.max_output_tokens, 4096);
      assert.equal(data.text.format.strict, true);
      assert.deepEqual(data.tools, [{type: 'video_read', execution: 'server'}]);
      assert.equal(data.input[0].content[0].file_id, 'file-test');
      return ok(response());
    },
  );
  assert.equal(usage.input_tokens, 100);
  assert.deepEqual(actions, [
    'POST files',
    'POST responses',
    'DELETE files/file-test',
  ]);
});
test('deletes even on cancellation, refusal and provider error, with no silent retries or leaked messages', async () => {
  for (const failure of ['cancel', 'invalid', 'provider', 'delete', 'path']) {
    const abort = new AbortController();
    let deletions = 0,
      calls = 0;
    await assert.rejects(
      analyzeEvidence('dummy', media, [], abort.signal, async (url, init) => {
        if (init.method === 'DELETE') {
          assert.equal(init.signal.aborted, false);
          deletions++;
          return ok({deleted: failure !== 'delete', id: 'file-test'});
        }
        if (url.endsWith('/files'))
          return ok({id: failure === 'path' ? 'file-../secret' : 'file-test'});
        calls++;
        if (failure === 'cancel') {
          abort.abort();
          throw new Error('private');
        }
        if (failure === 'provider')
          return new Response('private', {status: 429});
        return ok(failure === 'invalid' ? {} : response());
      }),
      error =>
        error.status === (failure === 'delete' ? 503 : 502) &&
        !error.message.includes('private'),
    );
    assert.equal(deletions, failure === 'path' ? 0 : 1);
    assert.equal(calls, failure === 'path' ? 0 : 1);
  }
});

test('Google uses short-lived credentials, inline images and a fixed partner route only', async () => {
  const snapshot = await inspectEvidence(image);
  let tokens = 0;
  const target = {
    project: 'demo-taskthread',
    token: async () => {
      tokens++;
      return 'runtime-token';
    },
  };
  const signal = new AbortController().signal;
  const actions = [];
  const send = async (url, init) => {
    actions.push(url);
    assert.equal(init.headers.Authorization, 'Bearer runtime-token');
    assert.equal(init.redirect, 'error');
    const body = JSON.parse(init.body);
    assert.equal(body.model, 'gpt-6.3-astra');
    assert.equal(body.store, false);
    assert.equal(body.tools, undefined);
    assert.equal(body.text.format.strict, true);
    assert.equal(body.input[0].content[0].image_url, snapshot.imageUrl);
    return ok(response([{...line, startMs: null, endMs: null}], []));
  };
  for (const [config, data] of [
    [target, media],
    [{...target, project: '../other'}, snapshot],
  ]) {
    await assert.rejects(
      analyzeEvidence(config, data, [line.term], signal, send),
    );
  }
  assert.equal(tokens, 0);
  const {result} = await analyzeEvidence(
    target,
    snapshot,
    [line.term],
    signal,
    send,
  );
  assert.equal(result.suggestions[0].status, 'Matched');
  assert.equal(tokens, 1);
  assert.deepEqual(actions, [
    'https://aiplatform.googleapis.com/v1/projects/demo-taskthread/locations/global/publishers/openai/v1/responses',
  ]);
  let count = 0;
  await assert.rejects(
    analyzeEvidence(target, snapshot, [line.term], signal, async () => {
      count++;
      return new Response('no access', {status: 403});
    }),
    {status: 502},
  );
  assert.equal(count, 1);
});

test('access check requests only model metadata, without media or inference', async () => {
  const {checkAccess} = require('./evidence-lab.cjs');
  const {EVIDENCE_MODEL} = require('../lib/evidence');
  let calls = 0;
  const result = await checkAccess('fake-test-key', async (url, options) => {
    calls++;
    assert.equal(url, 'https://api.openai.com/v1/models/' + EVIDENCE_MODEL);
    assert.equal(options.method, 'GET');
    assert.equal(options.body, undefined);
    assert.equal(options.redirect, 'error');
    assert.equal(options.headers.Authorization, 'Bearer fake-test-key');
    return Response.json({id: EVIDENCE_MODEL});
  });
  assert.equal(calls, 1);
  assert.equal(result.model, EVIDENCE_MODEL);
  assert.doesNotMatch(JSON.stringify(result), /fake-test-key/);
});

test('access errors never echo a key, response body, or request details', async () => {
  const {checkAccess} = require('./evidence-lab.cjs');
  await assert.rejects(
    checkAccess('', () => assert.fail()),
    /missing/,
  );
  await assert.rejects(
    checkAccess('secret', () => {
      throw Error('secret');
    }),
    /network and retry\.$/,
  );
  for (const status of [401, 403, 404, 429, 500]) {
    await assert.rejects(
      checkAccess('secret', () => new Response('secret', {status})),
      error => !error.message.includes('secret'),
    );
  }
  await assert.rejects(
    checkAccess('secret', () => Response.json({id: 'other'})),
    /did not confirm/,
  );
});

test('recorded suggestions need an explicit intent and ambiguous choices cannot become drafts', () => {
  const parse = intent => validateEvidence(response([{...line, status:'Draft', intent, location:'', observation:''}]), {durationMs:9800}, [], 'file-test');
  assert.equal(parse('Suggested').suggestions[0].intent, 'Suggested');
  for (const intent of [undefined, 'Approved', 'Unclear']) assert.throws(() => parse(intent));
  assert.equal(evaluate(response([{...line,intent:'Suggested'}])).suggestions[0].intent, undefined);
});
