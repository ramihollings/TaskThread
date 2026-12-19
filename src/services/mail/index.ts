import {makeAutoObservable, observable, runInAction} from 'mobx';
import * as Keychain from 'react-native-keychain';

import mailbox, {type MailItem} from '../../specs/NativeMailbox';
import {
  isContentNetworkAllowed,
  withContentRequest,
} from '../privacy/contentPolicy';

export type {MailItem};
const service = 'taskthread-readonly-mail';
const addressPattern = /^[a-z\d_+.'-]{1,64}@[a-z\d.-]+$/i;
const hostPattern = /^([a-z\d]([a-z\d-]{0,61}[a-z\d])?\.)+[a-z]{2,63}$/i;
const storageError =
  'Couldn’t access secure storage. Unlock your device and try again.';
const providerHosts: Record<string, string> = {
  'gmail.com': 'imap.gmail.com',
  'googlemail.com': 'imap.gmail.com',
  'icloud.com': 'imap.mail.me.com',
  'me.com': 'imap.mail.me.com',
  'mac.com': 'imap.mail.me.com',
  'yahoo.com': 'imap.mail.yahoo.com',
  'fastmail.com': 'imap.fastmail.com',
};

type Login = {address: string; host: string; password: string};

export function suggestedHost(address: string): string {
  const domain = address.trim().split('@')[1]?.toLowerCase();
  return Object.prototype.hasOwnProperty.call(providerHosts, domain)
    ? providerHosts[domain]
    : '';
}

export function validAddress(address: string) {
  return (
    address.length <= 254 &&
    addressPattern.test(address) &&
    hostPattern.test(address.split('@')[1])
  );
}

function validate({address, host, password}: Login): string {
  if (!validAddress(address)) return 'Enter your full email address.';
  if (
    host.length > 253 ||
    !hostPattern.test(host) ||
    /\.(local|localhost|internal)$/i.test(host)
  ) {
    return 'Use the IMAP hostname from your provider, without a port or URL.';
  }
  if (!password.trim() || password.length > 256 || /[\r\n]/.test(password))
    return 'Enter an app password from your mail provider.';
  return '';
}

async function credentials(): Promise<Login | null> {
  const saved = await Keychain.getGenericPassword({service});
  if (!saved) return null;
  const {host, address} = JSON.parse(saved.username);
  const value = {host, address, password: saved.password};
  if (validate(value)) throw new Error(storageError);
  return value;
}

function problem(error: unknown): string {
  if (!isContentNetworkAllowed())
    return 'Mail is paused by your privacy settings.';
  switch ((error as {code?: string})?.code) {
    case 'E_AUTH':
      return 'Sign-in was declined. Check your app password and that IMAP is enabled.';
    case 'E_BUSY':
      return 'The previous check is ending. Try again in a moment.';
    case 'E_MODULE':
      return 'This version of Task Thread can’t open a mailbox.';
    default:
      return 'Couldn’t check mail securely. Check your network and IMAP server.';
  }
}

// Mail previews stay in RAM. Only a deliberate clip in the inbox can create a durable note.
export class MailStore {
  account = '';
  host = '';
  items: MailItem[] = [];
  checkedAt = 0;
  busy = false;
  error = '';
  private active: AbortController | null = null;
  private loaded = false;
  private removing = false;

  constructor() {
    makeAutoObservable<this, 'active'>(
      this,
      {items: observable.shallow, active: false},
      {autoBind: true},
    );
  }

  get connected() {
    return !!this.account;
  }

  // Local hydration must never contact an IMAP server.
  async load() {
    if (this.loaded || this.busy) return;
    this.busy = true;
    try {
      const saved = await credentials();
      runInAction(() => {
        this.account = saved?.address ?? '';
        this.host = saved?.host ?? '';
        this.loaded = true;
        this.error = '';
      });
    } catch {
      runInAction(() => {
        this.error = storageError;
      });
    } finally {
      runInAction(() => {
        this.busy = false;
      });
    }
  }

  async connect(address: string, host: string, password: string) {
    if (this.connected || this.busy) return false;
    const login = {
      address: address.trim(),
      host: host.trim().toLowerCase(),
      password,
    };
    this.error = validate(login);
    return !this.error && this.check(login);
  }

  async refresh() {
    return this.connected && !this.busy && this.check();
  }

  private async check(login?: Login) {
    this.busy = true;
    this.error = '';
    const controller = new AbortController();
    this.active = controller;
    let storing = !login;
    try {
      const saved = login ?? (await credentials());
      if (!saved) throw new Error(storageError);
      storing = false;
      const messages = await withContentRequest(
        'Mail',
        async signal => {
          const bridge = mailbox;
          if (!bridge) {
            throw Object.assign(new Error('Mail unavailable'), {
              code: 'E_MODULE',
            });
          }
          const stop = () => bridge.cancel();
          signal.addEventListener('abort', stop);
          try {
            return await bridge.read(saved.host, saved.address, saved.password);
          } finally {
            signal.removeEventListener('abort', stop);
          }
        },
        controller.signal,
      );
      if (controller.signal.aborted) return false;
      if (login) {
        // Never persist a password that failed verification.
        storing = true;
        const {host, address, password} = login;
        const stored = await Keychain.setGenericPassword(
          JSON.stringify({host, address}),
          password,
          {service},
        );
        if (!stored) throw new Error(storageError);
      }
      runInAction(() => {
        this.account = saved.address;
        this.host = saved.host;
        this.items = messages;
        this.checkedAt = Date.now();
        this.loaded = true;
      });
      return true;
    } catch (error) {
      if (!controller.signal.aborted)
        runInAction(() => {
          this.error = storing ? storageError : problem(error);
        });
      return false;
    } finally {
      if (this.active === controller)
        runInAction(() => {
          this.active = null;
          this.busy = false;
        });
    }
  }

  async disconnect() {
    if (!this.connected || this.removing) return false;
    this.removing = true;
    this.active?.abort();
    this.active = null;
    this.items = [];
    this.checkedAt = 0;
    this.busy = true;
    this.error = '';
    try {
      if (!(await Keychain.resetGenericPassword({service})))
        throw new Error(storageError);
      runInAction(() => {
        this.account = '';
        this.host = '';
      });
      return true;
    } catch {
      runInAction(() => {
        this.error =
          'Mail previews cleared. Your login is still saved. Try disconnecting again.';
      });
      return false;
    } finally {
      runInAction(() => {
        this.busy = false;
        this.removing = false;
      });
    }
  }

  async compose(to = '', subject = '', body = '') {
    const address = to.trim();
    if ((address && !validAddress(address)) || body.length > 12000)
      return false;
    return openDraft(
      address,
      subject.replace(/[\r\n]/g, ' ').slice(0, 240),
      body,
    );
  }

  async reply(item: Pick<MailItem, 'sender' | 'title'>) {
    if (!validAddress(item.sender)) return false;
    const title = item.title.replace(/[\r\n]/g, ' ').slice(0, 240);
    return openDraft(item.sender, /^re:/i.test(title) ? title : 'Re: ' + title);
  }
}

async function openDraft(address: string, subject: string, body = '') {
  try {
    return (await mailbox?.compose(address, subject, body)) ?? false;
  } catch {
    return false;
  }
}

export const mail = new MailStore();
