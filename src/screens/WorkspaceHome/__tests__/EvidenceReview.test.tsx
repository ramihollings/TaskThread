import React from 'react';
import * as RNFS from '@dr.pogodin/react-native-fs';
import {pick} from '@react-native-documents/picker';
import {act, fireEvent, render, waitFor} from '../../../../jest/test-utils';
import {applyContentPolicy} from '../../../services/privacy/contentPolicy';
import {
  firebaseCloudClient,
  FirebaseCloudClient,
  type FirebaseNativeBridgeClient,
} from '../../../services/firebase';
import NativeEvidencePlayer from '../../../specs/NativeEvidencePlayer';
import NativeBoundedFile from '../../../specs/NativeBoundedFile';
import {AgreementEditor} from '../Agreements';

jest.mock('@dr.pogodin/react-native-fs', () => ({
  ...jest.requireActual('@dr.pogodin/react-native-fs'),
  hash: jest.fn(),
}));
jest.mock('@react-native-documents/picker', () => ({
  pick: jest.fn(),
  errorCodes: {OPERATION_CANCELED: 'cancel'},
  isErrorWithCode: () => false,
}));
jest.mock('../../../specs/NativeBoundedFile', () => ({
  copyFile: jest.fn().mockResolvedValue(400),
  cancelCopy: jest.fn().mockResolvedValue(null),
}));
jest.mock('../../../specs/NativeEvidencePlayer', () => ({
  play: jest.fn().mockResolvedValue(null),
}));

const row = {
  status: 'Draft' as const,
  term: 'Keep the brand',
  source: 'Keep the brand',
  location: '',
  observation: '',
  next: '',
  startMs: 2500,
  endMs: 5000,
};
const editor = () =>
  render(<AgreementEditor uid="owner" cloud onClose={jest.fn()} />, {
    withSafeArea: true,
  });
const openCheck = async () => {
  const item = {
    id: 'id',
    reviewer: 'Robin',
    version: 4,
    history: [
      {
        terms: 'Keep the brand',
        author: 'owner' as const,
        proposedAt: 1,
        confirmedAt: 2,
      },
    ],
    deliveries: [],
    accessUntil: 10,
    updatedAt: 2,
  };
  const service = jest
    .spyOn(firebaseCloudClient, 'agreement')
    .mockResolvedValue({items: [item]});
  const page = editor();
  fireEvent.press(page.getByText('Open shared agreements'));
  fireEvent.press(await page.findByText('Robin'));
  fireEvent.press(await page.findByText('Check a delivery'));
  fireEvent.changeText(
    page.getByLabelText('Delivery and evidence'),
    'My private draft',
  );
  fireEvent.press(await page.findByText('Check with Task Thread'));
  fireEvent.press(await page.findByText('Choose image'));
  await page.findByText('I have permission · Send once');
  return {page, service};
};

beforeEach(() => {
  applyContentPolicy({hydrated: true, localOnly: false});
  (pick as jest.Mock).mockResolvedValue([
    {uri: 'content://picked/file', name: 'private-name.mp4', size: 400},
  ]);
  (RNFS.readFile as jest.Mock).mockResolvedValue('encoded');
  (RNFS.unlink as jest.Mock).mockResolvedValue(null);
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
  applyContentPolicy({hydrated: true, localOnly: true});
});

it('requires permission, plays the cited moment and lets the owner adopt only clear draft terms', async () => {
  const api = jest
    .spyOn(firebaseCloudClient, 'evidence')
    .mockResolvedValueOnce({suggestions: [], provider: 'openai'})
    .mockResolvedValueOnce({
      suggestions: [
        row,
        {
          ...row,
          term: 'Which design?',
          status: 'Needs clarification',
          next: 'Moon or sun?',
        },
      ],
    });
  const page = editor();
  fireEvent.press(page.getByText('New recap'));
  fireEvent.press(await page.findByText('Draft from a recording'));
  fireEvent.press(await page.findByText('Choose recording'));
  const send = await page.findByText('I have permission · Send once');
  expect(api).toHaveBeenCalledTimes(1);
  expect(api.mock.calls[0][1]).toEqual({mode: 'available'});
  expect(RNFS.readFile).not.toHaveBeenCalled();
  expect(NativeBoundedFile?.copyFile).toHaveBeenCalledWith(
    'content://picked/file',
    expect.stringMatching(/\.mp4$/),
    6291456,
    expect.any(String),
  );
  fireEvent.press(send);
  await page.findByText('Moon or sun?');
  expect(api).toHaveBeenLastCalledWith(
    'owner',
    {mode: 'draft', provider: 'openai', video: 'encoded', consent: true},
    expect.anything(),
  );
  expect(page.getByLabelText('Terms').props.value).toBe('');
  let finishPlayback!: () => void;
  (NativeEvidencePlayer?.play as jest.Mock).mockImplementationOnce(
    () =>
      new Promise<void>(resolve => {
        finishPlayback = resolve;
      }),
  );
  fireEvent.press(page.getAllByText('Play 0:02.5 – 0:05.0')[0]);
  expect(NativeEvidencePlayer?.play).toHaveBeenCalledWith(
    expect.any(String),
    2500,
  );
  expect(page.getByText('Playing recording…')).toBeTruthy();
  await act(async () => {
    finishPlayback();
  });
  expect(page.queryByText('Playing recording…')).toBeNull();
  fireEvent.press(page.getByText('Use clear terms in draft'));
  expect(page.getByLabelText('Terms').props.value).toBe('Keep the brand');
  expect(RNFS.unlink).toHaveBeenCalledTimes(1);
});

it('never shares evidence or applies a match automatically, replacing the image clears suggestions', async () => {
  const api = jest
    .spyOn(firebaseCloudClient, 'evidence')
    .mockResolvedValueOnce({suggestions: [], provider: 'openai'})
    .mockResolvedValueOnce({
      suggestions: [
        {
          ...row,
          status: 'Matched',
          startMs: null,
          endMs: null,
          location: 'Header',
          observation: 'Name present',
        },
      ],
    });
  const {page, service} = await openCheck();
  fireEvent.press(page.getByText('I have permission · Send once'));
  await page.findByText('Name present');
  expect(api.mock.calls[1][1]).toEqual({
    mode: 'check',
    provider: 'openai',
    id: 'id',
    version: 4,
    image: 'encoded',
    consent: true,
  });
  fireEvent.press(page.getByText('Save shared check'));
  expect(service).toHaveBeenCalledTimes(1);
  fireEvent.press(page.getByText('Change image'));
  await page.findByText('I have permission · Send once');
  expect(page.queryByText('Name present')).toBeNull();
  expect(RNFS.unlink).toHaveBeenCalledTimes(1);
  expect(page.getByLabelText('Delivery and evidence').props.value).toBe(
    'My private draft',
  );
});
it('rejects a changed revision while retaining the manual review', async () => {
  jest
    .spyOn(firebaseCloudClient, 'evidence')
    .mockResolvedValueOnce({suggestions: [], provider: 'openai'})
    .mockRejectedValueOnce({status: 409});
  const {page} = await openCheck();
  fireEvent.press(page.getByText('I have permission · Send once'));
  await page.findByText(/The agreement changed/);
  expect(page.getByLabelText('Delivery and evidence').props.value).toBe(
    'My private draft',
  );
});
it('ignores a late response and removes the copy after cancel', async () => {
  let finish!: () => void;
  const api = jest
    .spyOn(firebaseCloudClient, 'evidence')
    .mockResolvedValueOnce({suggestions: [], provider: 'openai'})
    .mockImplementationOnce(
      () =>
        new Promise(resolve => {
          finish = () => resolve({suggestions: [row]});
        }),
    );
  const {page} = await openCheck();
  fireEvent.press(page.getByText('I have permission · Send once'));
  await waitFor(() => expect(api).toHaveBeenCalledTimes(2));
  fireEvent.press(page.getByText('Cancel analysis'));
  expect(api.mock.calls[1][2]?.aborted).toBe(true);
  await act(async () => finish());
  expect(page.queryByText('Draft · Keep the brand')).toBeNull();
  expect(RNFS.unlink).toHaveBeenCalledTimes(1);
});

it('blocks private mode and a mismatched site before reading credentials or uploading data', async () => {
  const fetcher = jest.fn(async () => ({
    ok: true,
    status: 200,
    text: async () => '{"suggestions":[]}',
  }));
  const bridge = {
    getDiscoveredProjectId: () => 'demo',
    getStatus: async () => ({
      projectId: 'demo',
      currentUser: {uid: 'owner', provider: 'google'},
    }),
    getIdToken: jest.fn().mockResolvedValue('auth'),
    getAppCheckToken: jest.fn().mockResolvedValue('attestation'),
  };
  const client = (origin: string) =>
    new FirebaseCloudClient(
      {
        hostingOrigin: origin,
        projectId: 'demo',
        functionsBaseUrl: origin + '/v1',
      },
      fetcher,
      bridge as unknown as FirebaseNativeBridgeClient,
    );
  const command = {
    mode: 'draft' as const,
    provider: 'openai' as const,
    video: 'private',
    consent: true as const,
  };
  const valid = client('https://demo.web.app');
  applyContentPolicy({hydrated: true, localOnly: true});
  await expect(valid.evidence('owner', command)).rejects.toThrow();
  applyContentPolicy({hydrated: true, localOnly: false});
  await expect(
    client('https://unrelated.web.app').evidence('owner', command),
  ).rejects.toThrow();
  expect(fetcher).not.toHaveBeenCalled();
  expect(bridge.getIdToken).not.toHaveBeenCalled();
  await valid.evidence('owner', command);
  expect(fetcher).toHaveBeenCalledWith(
    'https://demo.web.app/v1/evidence',
    expect.objectContaining({
      headers: expect.objectContaining({
        Authorization: 'Bearer auth',
        'X-Firebase-AppCheck': 'attestation',
      }),
      body: expect.stringContaining('"requestId"'),
    }),
  );
});

it('keeps private analysis out of the editor when enrollment is unavailable', async () => {
  const service = jest
    .spyOn(firebaseCloudClient, 'evidence')
    .mockRejectedValue({status: 503});
  const page = editor();
  fireEvent.press(page.getByText('New recap'));
  await waitFor(() => expect(service).toHaveBeenCalledTimes(1));
  expect(page.queryByText('Draft from a recording')).toBeNull();
  expect(page.getByLabelText('Terms')).toBeTruthy();
  expect(pick).not.toHaveBeenCalled();
});

it('only attaches a replay with explicit consent and clears it on a file change', async () => {
  const api = jest
    .spyOn(firebaseCloudClient, 'evidence')
    .mockResolvedValueOnce({suggestions: [], provider: 'openai'})
    .mockResolvedValue({
      suggestions: [
        {
          ...row,
          status: 'Matched',
          startMs: null,
          endMs: null,
          location: 'Top',
          observation: 'Correct',
        },
      ],
    });
  (RNFS.hash as jest.Mock).mockResolvedValue('a'.repeat(64));
  const {page, service} = await openCheck();
  fireEvent.press(page.getByText('I have permission · Send once'));
  fireEvent.press(await page.findByText('Keep private replay when I save'));
  await page.findByText('Remove private replay from this check');
  fireEvent.press(page.getByText('Change image'));
  await page.findByText('I have permission · Send once');
  fireEvent.press(page.getByText('Discrepancy'));
  fireEvent.press(page.getByText('Save shared check'));
  await waitFor(() => expect(service).toHaveBeenCalledTimes(2));
  expect(service.mock.calls[1][1]).toEqual({
    action: 'check',
    version: 4,
    id: 'id',
    findings: ['Discrepancy'],
    evidence: 'My private draft',
  });
  expect(api).toHaveBeenCalledTimes(2);
});

it('preserves a different human finding alongside private suggestions, replays only a matching file and never re-runs AI', async () => {
  const suggestions = [
    {
      ...row,
      status: 'Matched' as const,
      location: 'Top',
      observation: 'Correct',
    },
  ];
  const replay = {
    suggestions,
    imageHash: 'a'.repeat(64),
    videoHash: 'b'.repeat(64),
  };
  const api = jest
    .spyOn(firebaseCloudClient, 'evidence')
    .mockResolvedValueOnce({suggestions: [], provider: 'openai'})
    .mockResolvedValue({suggestions});
  const hash = RNFS.hash as jest.Mock;
  hash
    .mockResolvedValueOnce(replay.imageHash)
    .mockResolvedValueOnce(replay.videoHash)
    .mockResolvedValueOnce('c'.repeat(64))
    .mockResolvedValueOnce(replay.videoHash);
  const {page, service} = await openCheck();
  fireEvent.press(page.getByText('Choose recording'));
  await page.findByText('Play recording');
  fireEvent.press(page.getByText('I have permission · Send once'));
  fireEvent.press(await page.findByText('Keep private replay when I save'));
  await page.findByText('Remove private replay from this check');
  service
    .mockResolvedValueOnce({
      agreement: {
        id: 'id',
        reviewer: 'Robin',
        version: 5,
        accessUntil: 20,
        updatedAt: 3,
        history: [
          {
            terms: 'Keep the brand',
            author: 'owner',
            proposedAt: 1,
            confirmedAt: 2,
          },
        ],
        deliveries: [
          {
            revision: 1,
            checkedAt: 3,
            evidence: 'My private draft',
            findings: ['Discrepancy'],
          },
        ],
        replayChecks: [1],
      },
    })
    .mockResolvedValueOnce({replay});
  fireEvent.press(page.getByText('Discrepancy'));
  fireEvent.press(page.getByText('Save shared check'));
  fireEvent.press(await page.findByText('History and access'));
  expect(service.mock.calls[1][1]).toEqual({
    action: 'checkWithReplay',
    id: 'id',
    version: 4,
    findings: ['Discrepancy'],
    evidence: 'My private draft',
    replay,
  });
  fireEvent.press(page.getByText('Replay check 1'));
  await page.findByText('You recorded · Discrepancy');
  expect(page.getByText('Matched · Keep the brand')).toBeTruthy();
  fireEvent.press(page.getByText('Choose recording'));
  await page.findByText(/differs from the original/);
  expect(NativeEvidencePlayer?.play).not.toHaveBeenCalled();
  expect(page.queryByText('Play 0:02.5 – 0:05.0')).toBeNull();
  fireEvent.press(page.getByText('Choose recording'));
  fireEvent.press(await page.findByText('Play 0:02.5 – 0:05.0'));
  await waitFor(() =>
    expect(NativeEvidencePlayer?.play).toHaveBeenCalledWith(
      expect.any(String),
      2500,
    ),
  );
  expect(api).toHaveBeenCalledTimes(2);
  expect(service).toHaveBeenLastCalledWith('owner', {
    action: 'replay',
    version: 5,
    id: 'id',
    check: 1,
  });
});

it('limits the Google pilot to images and binds one-time permission to the disclosed provider', async () => {
  const api = jest
    .spyOn(firebaseCloudClient, 'evidence')
    .mockResolvedValueOnce({suggestions: [], provider: 'google'})
    .mockResolvedValueOnce({suggestions: [], provider: 'openai'});
  const {page} = await openCheck();
  expect(page.queryByText('Choose recording')).toBeNull();
  expect(page.getByText(/OpenAI through Google Cloud/)).toBeTruthy();
  expect(page.getByText(/Google Cloud may log/)).toBeTruthy();
  expect(api).toHaveBeenCalledTimes(1);
  fireEvent.press(page.getByText('I have permission · Send once'));
  await waitFor(() => expect(api).toHaveBeenCalledTimes(2));
  expect(api.mock.calls[1][1]).toEqual({
    mode: 'check',
    provider: 'google',
    id: 'id',
    version: 4,
    consent: true,
    image: 'encoded',
  });
});

it('compares a delivery locally with no enrollment, upload, or retained photo', async () => {
  const api = jest.spyOn(firebaseCloudClient, 'evidence');
  const page = render(
    <AgreementEditor
      uid="anon_test"
      cloud={false}
      initial="Keep the brand"
      onClose={jest.fn()}
    />,
    {withSafeArea: true},
  );
  fireEvent.press(page.getByText('Check privately'));
  fireEvent.press(page.getByText('Choose image'));
  await page.findByLabelText('Selected delivery');
  expect(page.queryByText('I have permission · Send once')).toBeNull();
  expect(page.queryByText('Choose recording')).toBeNull();
  expect(RNFS.readFile).not.toHaveBeenCalled();
  expect(api).not.toHaveBeenCalled();
  fireEvent.press(page.getByText('Cancel private check'));
  expect(RNFS.unlink).toHaveBeenCalledWith(expect.stringMatching(/\.image$/));
  expect(page.getByLabelText('Terms').props.value).toBe('Keep the brand');
});

it('discards an unreadable private image and preserves the written evidence', async () => {
  const page = render(
    <AgreementEditor
      uid="anon_test"
      cloud={false}
      initial="Use a moon"
      onClose={jest.fn()}
    />,
    {withSafeArea: true},
  );
  fireEvent.press(page.getByText('Check privately'));
  fireEvent.changeText(page.getByLabelText('Delivery and evidence'), 'My note');
  fireEvent.press(page.getByText('Choose image'));
  fireEvent(await page.findByLabelText('Selected delivery'), 'error');
  expect(page.queryByLabelText('Selected delivery')).toBeNull();
  expect(page.getByText(/Couldn’t display this image/)).toBeTruthy();
  expect(page.getByLabelText('Delivery and evidence').props.value).toBe(
    'My note',
  );
  expect(page.getByText('Choose image')).toBeTruthy();
  expect(RNFS.unlink).toHaveBeenCalledWith(expect.stringMatching(/\.image$/));
});
