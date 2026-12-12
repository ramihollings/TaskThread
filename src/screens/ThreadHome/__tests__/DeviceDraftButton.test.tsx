import React from 'react';
import {Platform} from 'react-native';
import {fireEvent, render, waitFor} from '@testing-library/react-native';
import {DeviceDraftButton} from '../DeviceDraftButton';
import {deviceDraft} from '../../../services/firebase/deviceDraft';
import {firebaseNativeBridge} from '../../../services/firebase/firebaseNativeBridge';
import {applyContentPolicy} from '../../../services/privacy/contentPolicy';
import {isCloudUiVisible} from '../../../services/privacy/cloudVisibility';

jest.mock('../../../store/ThreadHubStore', () => ({
  threadHubStore: {user: {uid: 'owner', provider: 'password'}},
}));
jest.mock('../../../services/privacy/cloudVisibility', () => ({
  isCloudUiVisible: jest.fn(),
}));
jest.mock('../../../services/firebase/firebaseNativeBridge', () => ({
  firebaseNativeBridge: {
    getStatus: jest.fn(),
    firestoreGetDoc: jest.fn(),
    firestoreSetDoc: jest.fn(),
  },
}));
const bridge = jest.mocked(firebaseNativeBridge);
const first = {text: 'From the garden', revision: 1, updatedAt: 12345};
const account = (uid: string) =>
  ({initialized: true, currentUser: {uid, provider: 'password'}}) as Awaited<
    ReturnType<typeof bridge.getStatus>
  >;
const allow = (allowed: boolean) =>
  applyContentPolicy({hydrated: true, localOnly: !allowed});
beforeEach(() => {
  jest.replaceProperty(Platform, 'OS', 'android');
  jest.mocked(isCloudUiVisible).mockReturnValue(true);
  allow(true);
  bridge.getStatus.mockResolvedValue(account('owner'));
  bridge.firestoreGetDoc.mockResolvedValue(first);
  bridge.firestoreSetDoc.mockResolvedValue(true);
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
  allow(false);
});

it('hides the control with content connections disabled and rejects direct reads', async () => {
  jest.mocked(isCloudUiVisible).mockReturnValue(false);
  allow(false);
  const view = render(<DeviceDraftButton draft="draft" onUse={jest.fn()} />);
  expect(view.queryByLabelText('Draft on other devices')).toBeNull();
  await expect(deviceDraft('owner')).rejects.toThrow();
  expect(bridge.getStatus).not.toHaveBeenCalled();
});
it('checks native identity before writing and after reading', async () => {
  await expect(
    deviceDraft('wrong', {text: 'private', revision: 0}),
  ).rejects.toThrow();
  expect(bridge.firestoreSetDoc).not.toHaveBeenCalled();
  bridge.getStatus
    .mockResolvedValueOnce(account('owner'))
    .mockResolvedValueOnce(account('another'));
  await expect(deviceDraft('owner')).rejects.toThrow();
});
it('does not upload implicitly and offers to append instead of overwriting', async () => {
  const use = jest.fn();
  const view = render(<DeviceDraftButton draft="Local" onUse={use} />);
  expect(bridge.firestoreGetDoc).not.toHaveBeenCalled();
  fireEvent.press(view.getByLabelText('Draft on other devices'));
  fireEvent.press(await view.findByText('Append to my draft'));
  expect(use).toHaveBeenCalledWith(first.text);
  expect(bridge.firestoreGetDoc).toHaveBeenCalledWith(
    'users/owner/handoff',
    'draft',
  );
  expect(bridge.firestoreSetDoc).not.toHaveBeenCalled();
});
it('confirms replacement and clearing, advancing the revision each time', async () => {
  const view = render(<DeviceDraftButton draft="Local" onUse={jest.fn()} />);
  fireEvent.press(view.getByLabelText('Draft on other devices'));
  fireEvent.press(await view.findByText('Replace cloud draft'));
  expect(bridge.firestoreSetDoc).not.toHaveBeenCalled();
  fireEvent.press(view.getByText('Confirm replacement'));
  await view.findByText('Saved to Firebase.');
  expect(bridge.firestoreSetDoc).toHaveBeenCalledWith(
    'users/owner/handoff',
    'draft',
    {text: 'Local', revision: 2, updatedAt: expect.any(Number)},
  );
  fireEvent.press(view.getByText('Clear cloud draft'));
  expect(bridge.firestoreSetDoc).toHaveBeenCalledTimes(1);
  fireEvent.press(view.getByText('Confirm clear'));
  await view.findByText('Cloud draft cleared.');
  expect(bridge.firestoreSetDoc).toHaveBeenLastCalledWith(
    'users/owner/handoff',
    'draft',
    {text: '', revision: 3, updatedAt: expect.any(Number)},
  );
});
it('requires a fresh read on conflict and does not retry the write', async () => {
  bridge.firestoreGetDoc.mockResolvedValueOnce(null);
  bridge.firestoreSetDoc.mockRejectedValueOnce(new Error('stale'));
  const view = render(<DeviceDraftButton draft="Local" onUse={jest.fn()} />);
  fireEvent.press(view.getByLabelText('Draft on other devices'));
  fireEvent.press(await view.findByText('Save to Firebase'));
  fireEvent.press(await view.findByText('Reload draft'));
  await waitFor(() => expect(view.getByText(first.text)).toBeTruthy());
  expect(bridge.firestoreSetDoc).toHaveBeenCalledTimes(1);
});
