import React from 'react';
import {PermissionsAndroid, Platform} from 'react-native';
import {fireEvent, render, waitFor} from '../../../../jest/test-utils';
import {AgreementEditor} from '../Agreements';
import NativeFirebaseBridge from '../../../specs/NativeFirebaseBridge';
import {firebaseCloudClient} from '../../../services/firebase';
import {applyContentPolicy} from '../../../services/privacy/contentPolicy';

jest.mock('../../../specs/NativeFirebaseBridge', () => ({
  __esModule: true,
  default: {
    pickAgreementTime: jest.fn(),
    scheduleAgreementReminder: jest.fn(),
    cancelAgreementReminder: jest.fn(),
  },
}));

const bridge = NativeFirebaseBridge as jest.Mocked<
  NonNullable<typeof NativeFirebaseBridge>
>;
const item = {
  id: 'one',
  reviewer: 'Jordan',
  version: 2,
  reviewerConnected: true as const,
  history: [
    {
      terms: 'Keep North Pier',
      author: 'owner' as const,
      proposedAt: 1,
      confirmedAt: 2,
    },
  ],
  deliveries: [],
  updatedAt: 2,
  accessUntil: Date.now() + 3 * 86400000,
};
const when = new Date();
when.setDate(when.getDate() + 1);
when.setHours(11, 30, 0, 0);
const at = when.getTime();
const rule = {id: 'unique', at, paused: false, timeZone: 'UTC'};
const planned = {...item, reminder: rule, reminderVersion: 1};
const open = async (initial: typeof item = item) => {
  const api = jest
    .spyOn(firebaseCloudClient, 'agreement')
    .mockResolvedValueOnce({items: [initial]});
  const view = render(
    <AgreementEditor uid="owner" cloud onClose={jest.fn()} />,
    {withSafeArea: true},
  );
  fireEvent.press(view.getByText('Open shared agreements'));
  fireEvent.press(await view.findByText('Jordan'));
  return {api, view};
};
beforeEach(() => {
  jest.clearAllMocks();
  applyContentPolicy({hydrated: true, localOnly: false});
  bridge.pickAgreementTime.mockResolvedValue(at);
  bridge.scheduleAgreementReminder.mockResolvedValue(true);
  bridge.cancelAgreementReminder.mockResolvedValue(true);
  jest
    .spyOn(PermissionsAndroid, 'request')
    .mockResolvedValue(PermissionsAndroid.RESULTS.GRANTED);
});
afterEach(() => {
  applyContentPolicy({hydrated: true, localOnly: true});
  jest.restoreAllMocks();
});

it('shows the boundaries before scheduling and queues only the accepted rule on the choosing phone', async () => {
  const {api, view} = await open();
  fireEvent.press(view.getByText('Remind me'));
  expect(view.getByText(/No recording or message/)).toBeTruthy();
  expect(bridge.scheduleAgreementReminder).not.toHaveBeenCalled();
  fireEvent.press(view.getByText(/Choose time ·/));
  await view.findByText('Choose time · ' + when.toLocaleString());
  expect(api).toHaveBeenCalledTimes(1);
  api.mockResolvedValueOnce({agreement: planned});
  fireEvent.press(view.getByText('Set one reminder'));
  await waitFor(() =>
    expect(bridge.scheduleAgreementReminder).toHaveBeenCalledWith(
      'owner',
      'one',
      'unique',
      at,
    ),
  );
  expect(api.mock.calls[1][1]).toEqual({
    id: 'one',
    version: 2,
    action: 'scheduleReminder',
    at,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    reminderVersion: 0,
  });
  fireEvent.press(await view.findByText(/^Reminder ·/));
  api.mockResolvedValueOnce({
    agreement: {
      ...planned,
      reminder: {...rule, paused: true},
      reminderVersion: 2,
    },
  });
  fireEvent.press(view.getByText('Pause reminder'));
  await waitFor(() =>
    expect(bridge.cancelAgreementReminder).toHaveBeenCalledWith('unique'),
  );
  expect(api.mock.calls[2][1]).toEqual({
    id: 'one',
    version: 2,
    action: 'pauseReminder',
    reminderVersion: 1,
  });
  fireEvent.press(await view.findByText('Reminder paused'));
  expect(view.getByText('Resume on this phone')).toBeTruthy();
  api.mockResolvedValueOnce({agreement: {...item, reminderVersion: 3}});
  fireEvent.press(view.getByText('Delete reminder'));
  await view.findByText('Remind me');
  expect(api.mock.calls[3][1]).toEqual({
    id: 'one',
    version: 2,
    action: 'deleteReminder',
    reminderVersion: 2,
  });
});
it('does not queue another device’s rule on read and snoozes only by explicit request', async () => {
  const {api, view} = await open({
    ...planned,
    reminder: {...rule, claimed: true, lastRunAt: 123, at: 1},
  } as typeof item);
  fireEvent.press(view.getByText('Follow-up due'));
  expect(bridge.scheduleAgreementReminder).not.toHaveBeenCalled();
  expect(view.getByText(/Last alert authorized/)).toBeTruthy();
  api.mockResolvedValueOnce({
    agreement: {
      ...planned,
      reminder: {...rule, id: 'second'},
      reminderVersion: 2,
    },
  });
  fireEvent.press(view.getByText(/^Snooze until/));
  await waitFor(() =>
    expect(bridge.scheduleAgreementReminder).toHaveBeenCalledWith(
      'owner',
      'one',
      'second',
      at,
    ),
  );
  expect(bridge.cancelAgreementReminder).toHaveBeenCalledWith('unique');
  applyContentPolicy({hydrated: true, localOnly: true});
  expect(bridge.cancelAgreementReminder).toHaveBeenCalledWith('');
});
it('does not save a reminder after notification permission is refused', async () => {
  const originalOS = Platform.OS;
  try {
    Object.assign(Platform, {OS: 'android'});
    jest.spyOn(Platform, 'Version', 'get').mockReturnValue(34);
    jest
      .mocked(PermissionsAndroid.request)
      .mockResolvedValueOnce(PermissionsAndroid.RESULTS.DENIED);
    const {api, view} = await open();
    fireEvent.press(view.getByText('Remind me'));
    fireEvent.press(view.getByText('Set one reminder'));
    await view.findByText(/Notifications are off/);
    expect(api).toHaveBeenCalledTimes(1);
    expect(bridge.scheduleAgreementReminder).not.toHaveBeenCalled();
  } finally {
    Object.assign(Platform, {OS: originalOS});
  }
});
it('keeps a confirmed review manual when the guest no longer has access', async () => {
  const {view} = await open({...item, accessUntil: 1});
  expect(view.queryByText('Remind me')).toBeNull();
  expect(view.getByText('Check a delivery')).toBeTruthy();
});

it('cancels a phone alert if privacy changes while Android is saving it', async () => {
  const {api, view} = await open();
  fireEvent.press(view.getByText('Remind me'));
  bridge.scheduleAgreementReminder.mockImplementationOnce(async () => {
    applyContentPolicy({hydrated: true, localOnly: true});
    return true;
  });
  api.mockResolvedValueOnce({agreement: planned});
  fireEvent.press(view.getByText('Set one reminder'));
  await waitFor(() =>
    expect(bridge.cancelAgreementReminder).toHaveBeenLastCalledWith('unique'),
  );
  expect(bridge.cancelAgreementReminder).toHaveBeenCalledWith('');
});
