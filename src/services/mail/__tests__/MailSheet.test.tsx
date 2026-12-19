import React from 'react';
import {fireEvent, render, waitFor} from '@testing-library/react-native';
import * as Keychain from 'react-native-keychain';
import {MailSheet} from '../../../screens/inbox/MailSheet';
import mailbox from '../../../specs/NativeMailbox';
import {applyContentPolicy} from '../../privacy/contentPolicy';

jest.mock('../../../specs/NativeMailbox', () => ({
  read: jest.fn(),
  cancel: jest.fn(),
  compose: jest.fn(),
}));

it('keeps login private, loads one mailbox on demand and confirms removal', async () => {
  applyContentPolicy({hydrated: true, localOnly: false});
  (Keychain.getGenericPassword as jest.Mock).mockResolvedValue(false);
  (Keychain.setGenericPassword as jest.Mock).mockResolvedValue(true);
  (Keychain.resetGenericPassword as jest.Mock).mockResolvedValue(true);
  (mailbox!.read as jest.Mock).mockResolvedValue([]);
  const view = render(<MailSheet onClose={jest.fn()} />);
  const email = await view.findByLabelText('Email address');
  await waitFor(() => expect(email.props.editable).toBe(true));
  fireEvent.changeText(email, 'reader@example.org');
  expect(view.getByLabelText('IMAP server')).toBeTruthy();
  fireEvent.changeText(email, 'reader@gmail.com');
  fireEvent.press(view.getByText('Where do I get an app password?'));
  expect(view.getByText(/2-Step Verification/)).toBeTruthy();
  expect(view.queryByLabelText('IMAP server')).toBeNull();
  expect(view.getByText(/imap.gmail.com/)).toBeTruthy();
  const password = view.getByLabelText('App password');
  expect(password.props.secureTextEntry).toBe(true);
  fireEvent.changeText(password, 'test only');
  expect(mailbox!.read).not.toHaveBeenCalled();
  fireEvent.press(view.getByText('Connect & check mail'));
  expect(await view.findByText('View inbox')).toBeTruthy();
  expect(mailbox!.read).toHaveBeenCalledWith(
    'imap.gmail.com',
    'reader@gmail.com',
    'testonly',
  );
  fireEvent.press(view.getByText('Write email'));
  fireEvent.changeText(view.getByLabelText('To'), 'person@example.org');
  fireEvent.changeText(view.getByLabelText('Subject'), 'Ideas');
  fireEvent.changeText(view.getByLabelText('Message'), 'Notes');
  fireEvent.press(view.getByText('Cancel'));
  expect(mailbox!.compose).not.toHaveBeenCalled();
  fireEvent.press(view.getByText('Keep writing'));
  expect(view.getByLabelText('Message').props.value).toBe('Notes');
  (mailbox!.compose as jest.Mock).mockResolvedValueOnce(true);
  fireEvent.press(view.getByText('Review in mail app'));
  expect(await view.findByText('View inbox')).toBeTruthy();
  expect(mailbox!.compose).toHaveBeenCalledWith(
    'person@example.org',
    'Ideas',
    'Notes',
  );
  fireEvent.press(view.getByText('Disconnect email'));
  expect(Keychain.resetGenericPassword).not.toHaveBeenCalled();
  fireEvent.press(view.getByText('Disconnect'));
  expect(await view.findByLabelText('App password')).toBeTruthy();
  expect(view.getByLabelText('App password').props.value).toBe('');
  expect(Keychain.resetGenericPassword).toHaveBeenCalledTimes(1);
});
