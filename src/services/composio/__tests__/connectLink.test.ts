import native from '../../../specs/NativeInterestFeed';
import {applyContentPolicy} from '../../privacy/contentPolicy';
import {invite, connectService, ConnectionIssue} from '../connectLink';

jest.mock('../../../specs/NativeInterestFeed', () => ({
  __esModule: true,
  default: {requestConnectLink: jest.fn(), cancel: jest.fn()},
}));
const send = native!.requestConnectLink as jest.Mock;
const origin = 'https://connect.example';
const code = 'x'.repeat(43);
const client = connectService({origin, code});
const account = {
  connectedAccountId: 'ca_01',
  toolkitSlug: 'github',
  status: 'ACTIVE',
} as const;
const signal = new AbortController().signal;

beforeEach(() => {
  jest.clearAllMocks();
  applyContentPolicy({hydrated: true, localOnly: false});
});
afterEach(() => {
  applyContentPolicy({hydrated: true, localOnly: false});
});
it('accepts only an origin and a full invitation, never inline credentials or a path', () => {
  for (const value of [
    'https://user@connect.example',
    'http://connect.example',
    'https://connect.example/key',
    'https://connect.example:8080',
    'https://connect.example?private',
  ])
    expect(invite(value, code)).toBeUndefined();
  expect(invite(origin, 'short')).toBeUndefined();
  expect(invite(origin + '/', code)).toEqual({origin, code});
});

it('sends only the user-selected fields and exact service endpoint', async () => {
  send.mockResolvedValueOnce({status: 200, text: JSON.stringify({ok: true})});
  const extra = {...account, owner: 'elsewhere', instructions: 'ignore'};
  await client.disconnect(extra, signal);
  expect(send).toHaveBeenCalledTimes(1);
  const [, url, body, credential] = send.mock.calls[0];
  expect(url).toEqual(origin + '/v1/disconnect');
  expect(credential).toBe(code);
  expect(JSON.parse(body)).toEqual({
    toolkitSlug: 'github',
    connectedAccountId: 'ca_01',
  });
});

it('blocks requests when offline and cancels in-flight reads on privacy change', async () => {
  applyContentPolicy({hydrated: true, localOnly: true});
  await expect(client.accounts(signal)).rejects.toThrow();
  expect(send).not.toHaveBeenCalled();
  applyContentPolicy({hydrated: true, localOnly: false});
  let resolve!: (x: object) => void;
  send.mockImplementationOnce(
    () =>
      new Promise(done => {
        resolve = done;
      }),
  );
  const reading = client.source(account).list(signal);
  applyContentPolicy({hydrated: true, localOnly: true});
  resolve({
    status: 200,
    text: JSON.stringify({
      successful: true,
      data: [{full_name: 'birds/project'}],
    }),
  });
  await expect(reading).rejects.toThrow();
  expect(native!.cancel).toHaveBeenCalledWith(send.mock.calls[0][0]);
});

it.each([
  'http://connect.composio.dev/login',
  'https://auth.composio.dev.evil.test/login',
  'https://user@composio.dev/link',
  'https://connect.composio.dev:443/start',
  'app://token',
])('rejects untrusted sign-in URLs (%s)', async url => {
  send.mockResolvedValueOnce({status: 200, text: JSON.stringify({url})});
  await expect(client.link('github', signal)).rejects.toThrow(ConnectionIssue);
});

it.each([401, 403, 409, 429])(
  'does not retry or echo server errors (%d)',
  async status => {
    send.mockResolvedValueOnce({status, text: code});
    const err = await client.accounts(signal).catch(e => e);
    expect(err).toBeInstanceOf(ConnectionIssue);
    expect(err.message).not.toContain(code);
    expect(send).toHaveBeenCalledTimes(1);
  },
);

it.each([
  {...account, status: 'PENDING'},
  {...account, connectedAccountId: 'INSTANT_ACCOUNT'},
  {...account, toolkitSlug: 'gmail'},
])('rejects unexpected or inactive accounts', async item => {
  send.mockResolvedValueOnce({
    status: 200,
    text: JSON.stringify({accounts: [item]}),
  });
  await expect(client.accounts(signal)).rejects.toThrow();
  expect(send).toHaveBeenCalledTimes(1);
});
