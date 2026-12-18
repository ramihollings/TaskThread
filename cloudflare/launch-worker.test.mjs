/* eslint-env node, es2021 */
/* global Request */
import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './launch-worker.mjs';

const origin = 'https://demo.example.org';
function counter() {
  const events = [];
  const env = {COMPLETIONS: {writeDataPoint: e => events.push(e)}};
  const run = (code, headers, method = 'POST', body) =>
    worker.fetch(
      new Request(origin + '/demo/complete/' + code, {
        method,
        headers: {Origin: origin, ...headers},
        body,
      }),
      env,
    );
  return {events, run};
}
test('only the public sample code is recorded', () => {
  const {events, run} = counter();
  for (const code of ['A', 'B', 'C', 'fence']) {
    const r = run(code, {
      'User-Agent': 'secret',
      'CF-Connecting-IP': '192.0.2.3',
    });
    assert.equal(r.status, 204);
    assert.equal(r.headers.get('cache-control'), 'no-store');
    assert.deepEqual(events.pop(), {blobs: [code]});
  }
});
test('an empty stream with a zero content length counts on workerd', () => {
  const {events, run} = counter();
  assert.equal(run('A', {'Content-Length': '0'}, 'POST', '').status, 204);
  assert.deepEqual(events, [{blobs: ['A']}]);
});
test('ignore privacy signals and reject non-demo submissions', () => {
  const {events, run} = counter();
  for (const headers of [{DNT: '1'}, {'Sec-GPC': '1'}])
    assert.equal(run('C', headers).status, 204);
  for (const args of [
    ['A?draft=secret'],
    ['A/test'],
    ['private'],
    ['A', {Cookie: 'session=123'}],
    ['B', {Origin: 'https://other.test'}],
    ['C', {}, 'GET'],
    ['C', {}, 'POST', 'note'],
    ['C', {'Content-Length': '4'}, 'POST', 'note'],
  ])
    assert.equal(run(...args).status, 404);
  assert.deepEqual(events, []);
});
