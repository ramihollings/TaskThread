import * as Keychain from 'react-native-keychain';
import mailbox from '../../../specs/NativeMailbox';
import {applyContentPolicy} from '../../privacy/contentPolicy';
import {MailStore, suggestedHost, type MailItem} from '..';

jest.mock('../../../specs/NativeMailbox', () => ({
  read: jest.fn(),
  cancel: jest.fn(),
  compose: jest.fn(),
}));

const address = 'reader@example.org';
const host = 'imap.example.org';
const password = 'test-only';
const login = {username: JSON.stringify({host, address}), password};
const service = 'taskthread-readonly-mail';
const letter: MailItem = {
  id: '123',
  title: 'Research',
  sender: 'digest@example.net',
  text: 'My notes',
  date: 1000,
  newsletter: true,
};
const read = mailbox!.read as jest.Mock;
const send = mailbox!.compose as jest.Mock;
const get = Keychain.getGenericPassword as jest.Mock;
const store = Keychain.setGenericPassword as jest.Mock;
const remove = Keychain.resetGenericPassword as jest.Mock;

function blocked(localOnly: boolean) {
  applyContentPolicy({hydrated: true, localOnly});
}

beforeEach(() => {
  jest.clearAllMocks();
  blocked(false);
  get.mockResolvedValue(login);
  store.mockResolvedValue({service});
  remove.mockResolvedValue(true);
  read.mockResolvedValue([letter]);
});

it('suggests only recognized providers without contacting them', () => {
  expect(suggestedHost('reader@GMAIL.COM')).toBe('imap.gmail.com');
  expect(suggestedHost('person@icloud.com')).toBe('imap.mail.me.com');
  expect(suggestedHost('person@gmail.com.evil.org')).toBe('');
  expect(suggestedHost('person@constructor')).toBe('');
  expect(read).not.toHaveBeenCalled();
});

it('opens only local account metadata until the person requests a refresh', async () => {
  const mail = new MailStore();
  await mail.load();
  expect(mail.connected).toBe(true);
  expect(mail.account).toBe(address);
  expect(mail.items).toEqual([]);
  expect(read).not.toHaveBeenCalled();
  expect(await mail.refresh()).toBe(true);
  expect(read).toHaveBeenCalledWith(host, address, password);
  expect(mail.items).toEqual([letter]);
  expect(store).not.toHaveBeenCalled();
  expect(JSON.stringify(mail)).not.toContain(password);
  read.mockRejectedValueOnce(Error('contains private data'));
  expect(await mail.refresh()).toBe(false);
  expect(mail.items).toEqual([letter]);
  expect(mail.error).not.toMatch(/private data/);
});

it('persists a verified account only, without the messages', async () => {
  const mail = new MailStore();
  expect(await mail.connect(address, host, password)).toBe(true);
  expect(store).toHaveBeenCalledWith(login.username, password, {service});
  expect(mail.items).toEqual([letter]);
  expect(await mail.disconnect()).toBe(true);
  expect(remove).toHaveBeenCalledWith({service});
  expect(mail.connected).toBe(false);
  expect(mail.items).toHaveLength(0);
  expect(mail.host).toBe('');
});

it('rejects invalid inputs and redacts authentication failures', async () => {
  const mail = new MailStore();
  for (const invalid of [
    '127.0.0.1',
    'mail.local',
    host + ':143',
    'https://' + host,
    'user@' + host,
  ]) {
    expect(await mail.connect(address, invalid, password)).toBe(false);
  }
  expect(await mail.connect(address + '\n', host, '\ntest')).toBe(false);
  expect(read).not.toHaveBeenCalled();
  read.mockRejectedValueOnce({code: 'E_AUTH', message: password});
  expect(await mail.connect(address, host, password)).toBe(false);
  expect(mail.error).toContain('app password');
  expect(mail.error).not.toContain(password);
  expect(mail.connected).toBe(false);
  expect(store).not.toHaveBeenCalled();
});

it('reports failed secure writes and allows retry after failed credential deletion', async () => {
  const mail = new MailStore();
  store.mockResolvedValueOnce(false);
  expect(await mail.connect(address, host, password)).toBe(false);
  expect(mail.items).toHaveLength(0);
  expect(mail.connected).toBe(false);
  expect(await mail.connect(address, host, password)).toBe(true);
  remove.mockRejectedValueOnce(Error(password));
  expect(await mail.disconnect()).toBe(false);
  expect(mail.connected).toBe(true);
  expect(mail.error).not.toContain(password);
  expect(mail.items).toHaveLength(0);
  expect(await mail.disconnect()).toBe(true);
});

it('blocks network access and discards late responses when local-only is enabled', async () => {
  const mail = new MailStore();
  blocked(true);
  expect(await mail.connect(address, host, password)).toBe(false);
  expect(read).not.toHaveBeenCalled();
  blocked(false);
  read.mockImplementationOnce(async () => {
    blocked(true);
    return [letter];
  });
  expect(await mail.connect(address, host, password)).toBe(false);
  expect(mailbox!.cancel).toHaveBeenCalled();
  expect(store).not.toHaveBeenCalled();
  expect(mail.items).toHaveLength(0);
});

it('does not let a late refresh recreate a disconnected account', async () => {
  const mail = new MailStore();
  await mail.load();
  read.mockImplementationOnce(async () => {
    await mail.disconnect();
    return [letter];
  });
  expect(await mail.refresh()).toBe(false);
  expect(mailbox!.cancel).toHaveBeenCalled();
  expect(mail.connected).toBe(false);
  expect(mail.busy).toBe(false);
  expect(mail.items).toHaveLength(0);
});

it('hands off only an explicit recipient and subject, ignoring malformed addresses', async () => {
  const mail = new MailStore();
  send.mockResolvedValueOnce(true).mockRejectedValueOnce(Error('No mail app'));
  expect(
    await mail.reply({
      ...letter,
      sender: 'attacker@example.org?bcc=extra@example.net',
    }),
  ).toBe(false);
  expect(send).not.toHaveBeenCalled();
  expect(await mail.reply(letter)).toBe(true);
  expect(send).toHaveBeenCalledWith(letter.sender, 'Re: Research', '');
  expect(await mail.compose()).toBe(false);
  expect(send).toHaveBeenCalledWith('', '', '');
});

it('validates draft handoff and keeps body line breaks out of headers', async () => {
  const mail = new MailStore();
  expect(
    await mail.compose('user@example.org?bcc=other', 'title', 'secret'),
  ).toBe(false);
  expect(send).not.toHaveBeenCalled();
  send.mockResolvedValueOnce(true);
  expect(
    await mail.compose('user@example.org', 'Title\nnext', 'Body\nMore'),
  ).toBe(true);
  expect(send).toHaveBeenCalledWith(
    'user@example.org',
    'Title next',
    'Body\nMore',
  );
});
