import * as Keychain from 'react-native-keychain';
import {z} from 'zod';
import native from '../../specs/NativeInterestFeed';
import {withContentRequest} from '../privacy/contentPolicy';
import {linkedSource} from '../connections/composio';
import {isConnectLink} from './client';

const provider = z.enum(['github', 'googledrive', 'notion']);
const account = z.object({
  toolkitSlug: provider,
  connectedAccountId: z
    .string()
    .regex(/^[A-Za-z0-9_-]{1,128}$/)
    .refine(id => id.toLowerCase() !== 'instant_account'),
  status: z.literal('ACTIVE'),
});
const directory = z.object({accounts: z.array(account).max(100)});

export type Account = z.infer<typeof account>;
export type Invite = {origin: string; code: string};
export class ConnectionIssue extends Error {}

export function serviceOrigin(origin: string) {
  const root = origin.trim().replace(/\/$/, '');
  if (
    root.length <= 256 &&
    /^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(root)
  )
    return root.toLowerCase();
}

export function invite(origin: string, code: string): Invite | undefined {
  const root = serviceOrigin(origin);
  if (root && /^[a-z0-9_-]{32,128}$/i.test(code.trim()))
    return {origin: root, code: code.trim()};
}

// Scope both fields together. Changing the server can never reuse an old
// credential. No shared key, account directory or token in AsyncStorage.
function options(profile?: string) {
  return {
    service:
      'taskthread-connect-v1-' + (profile ? 'user-' + profile : 'device'),
  };
}

export async function loadInvite(profile?: string) {
  const saved = await Keychain.getGenericPassword(options(profile));
  return saved ? invite(saved.username, saved.password) : undefined;
}

export async function storeInvite(profile: string | undefined, value?: Invite) {
  const ok = value
    ? await Keychain.setGenericPassword(
        value.origin,
        value.code,
        options(profile),
      )
    : await Keychain.resetGenericPassword(options(profile));
  if (ok === false)
    throw new ConnectionIssue('Couldn’t update access on this device.');
}

let sequence = 0;
export function connectService(value: Invite) {
  const auth = invite(value.origin, value.code);
  if (!auth) throw new ConnectionIssue('Check the server and access code.');
  const {origin, code} = auth;
  function request(
    path: 'accounts' | 'link' | 'disconnect' | 'read',
    signal: AbortSignal,
    body?: object,
  ) {
    return withContentRequest(
      'Connect Link',
      async cancel => {
        if (!native?.requestConnectLink)
          throw new ConnectionIssue(
            'Connect Link needs the latest Android build.',
          );
        const id = 'connect-' + ++sequence;
        const abort = () => native?.cancel(id);
        cancel.addEventListener('abort', abort);
        try {
          const reply = await native.requestConnectLink(
            id,
            origin + '/v1/' + path,
            body ? JSON.stringify(body) : '',
            code,
          );
          switch (reply.status) {
            case 200:
              return JSON.parse(reply.text);
            case 401:
            case 403:
              throw new ConnectionIssue(
                'Access denied. Check your invitation or ask for a new code.',
              );
            case 409:
              throw new ConnectionIssue(
                'This connection is inactive. Refresh or reconnect the app.',
              );
            case 429:
              throw new ConnectionIssue(
                'Connection limit reached. Try again after the allowance resets.',
              );
            default:
              throw Error('Unavailable');
          }
        } finally {
          cancel.removeEventListener('abort', abort);
        }
      },
      signal,
    );
  }
  function selected(item: Account) {
    const {toolkitSlug, connectedAccountId} = account.parse(item);
    return {toolkitSlug, connectedAccountId};
  }
  return {
    async accounts(signal: AbortSignal) {
      return directory.parse(await request('accounts', signal)).accounts;
    },
    async link(toolkitSlug: Account['toolkitSlug'], signal: AbortSignal) {
      const url = (
        await request('link', signal, {
          toolkitSlug: provider.parse(toolkitSlug),
        })
      )?.url;
      if (!isConnectLink(url))
        throw new ConnectionIssue(
          'The service did not return a valid Composio link.',
        );
      return url;
    },
    async disconnect(item: Account, signal: AbortSignal) {
      if ((await request('disconnect', signal, selected(item)))?.ok !== true)
        throw Error('Unavailable');
    },
    source(item: Account) {
      return linkedSource(item, async signal => {
        const response = await request('read', signal, selected(item));
        if (response?.successful !== true) throw Error('Unavailable');
        return response.data;
      });
    },
  };
}
