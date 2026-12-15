import React from 'react';
import {fireEvent, render, waitFor} from '../../../../jest/test-utils';
import {
  firebaseCloudClient,
  FirebaseCloudClient,
  type FirebaseNativeBridgeClient,
} from '../../../services/firebase';
import {applyContentPolicy} from '../../../services/privacy/contentPolicy';
import {ReviewConnection} from '../ReviewConnection';

const status = {
  currentUser: null,
  available: true,
  initialized: true,
  projectId: 'demo',
  appCheckMode: 'play_integrity' as const,
  telemetryEnabled: false,
};
afterEach(() => {
  jest.restoreAllMocks();
  applyContentPolicy({hydrated: true, localOnly: true});
});

it('keeps account IDs hidden until requested and sends nothing on open', async () => {
  const verify = jest
    .spyOn(firebaseCloudClient, 'verifyReviewConnection')
    .mockResolvedValue(undefined);
  const page = render(
    <ReviewConnection status={status} uid="owner" onRefresh={jest.fn()} />,
  );
  expect(page.queryByText(/Firebase UID/)).toBeNull();
  fireEvent.press(page.getByText('Connection details'));
  expect(page.getByText('Firebase UID · owner')).toBeTruthy();
  expect(verify).not.toHaveBeenCalled();
  fireEvent.press(page.getByText('Test shared reviews'));
  await page.findByText(/passed verification/);
  expect(verify).toHaveBeenCalledWith('owner', expect.anything());
  fireEvent.press(page.getByText('Hide connection details'));
  expect(page.queryByText(/passed verification/)).toBeNull();
});

it('keeps verification out of guest profiles and cancels an outstanding check on exit', async () => {
  const verify = jest
    .spyOn(firebaseCloudClient, 'verifyReviewConnection')
    .mockImplementation(() => new Promise(() => {}));
  const page = render(
    <ReviewConnection status={status} onRefresh={jest.fn()} />,
  );
  fireEvent.press(page.getByText('Connection details'));
  expect(page.queryByText('Test shared reviews')).toBeNull();
  page.rerender(
    <ReviewConnection status={status} uid="owner" onRefresh={jest.fn()} />,
  );
  fireEvent.press(page.getByText('Test shared reviews'));
  await waitFor(() => expect(verify).toHaveBeenCalledTimes(1));
  const signal = verify.mock.calls[0][1];
  page.unmount();
  expect(signal.aborted).toBe(true);
});

it('checks only the current nonanonymous account, with no workspace payload and no false success', async () => {
  applyContentPolicy({hydrated: true, localOnly: false});
  const bridge = {
    getStatus: async () => ({
      ...status,
      currentUser: {uid: 'owner', provider: 'email'},
    }),
    getDiscoveredProjectId: () => 'demo',
    getIdToken: async () => 'id',
    getAppCheckToken: jest
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValue('proof'),
  };
  const fetcher = jest
    .fn()
    .mockResolvedValueOnce({ok: true, text: async () => '{}'})
    .mockResolvedValue({ok: true, text: async () => '{"verified":true}'});
  const client = new FirebaseCloudClient(
    {projectId: 'demo', hostingOrigin: 'https://demo.web.app'},
    fetcher,
    bridge as unknown as FirebaseNativeBridgeClient,
  );
  const check = (uid = 'owner') =>
    client.verifyReviewConnection(uid, new AbortController().signal);
  await expect(check('different')).rejects.toThrow(/Sign in/);
  await expect(check()).rejects.toThrow(/verify this device/);
  expect(fetcher).not.toHaveBeenCalled();
  await expect(check()).rejects.toThrow(/did not respond/);
  await expect(check()).resolves.toBeUndefined();
  expect(fetcher).toHaveBeenCalledWith(
    'https://demo.web.app/v1/agreements',
    expect.objectContaining({
      headers: expect.objectContaining({
        Authorization: 'Bearer id',
        'X-Firebase-AppCheck': 'proof',
      }),
      body: JSON.stringify({action: 'verifyConnection', ownerUid: 'owner'}),
    }),
  );
  applyContentPolicy({hydrated: true, localOnly: true});
  await expect(check()).rejects.toThrow();
  expect(fetcher).toHaveBeenCalledTimes(2);
});
