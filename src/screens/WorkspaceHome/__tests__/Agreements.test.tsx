import {NavigationContainer} from '@react-navigation/native';
import {renderHook} from '@testing-library/react-native';
import {useNextReview} from '../privateDrafts';
import React from 'react';
import {AppState, Share, type AppStateStatus} from 'react-native';
import * as Keychain from 'react-native-keychain';
import {act, render, fireEvent, waitFor} from '../../../../jest/test-utils';
import {
  firebaseCloudClient,
  FirebaseCloudClient,
  type FirebaseNativeBridgeClient,
} from '../../../services/firebase';
import {applyContentPolicy} from '../../../services/privacy/contentPolicy';
import {AgreementEditor} from '../Agreements';

afterEach(() => {
  jest.restoreAllMocks();
  applyContentPolicy({hydrated: true, localOnly: true});
});

const example = {
  id: 'test',
  reviewer: 'David',
  version: 1,
  history: [
    {terms: 'Replace cabinets', author: 'owner' as const, proposedAt: 1},
  ],
  accessUntil: 100,
  deliveries: [],
  updatedAt: 1,
};
const editor = (cloud = true, initial?: string) =>
  render(
    <AgreementEditor
      uid="owner"
      cloud={cloud}
      initial={initial}
      onClose={jest.fn()}
    />,
    {withSafeArea: true},
  );

it('saves a private draft without a Firebase request, media permission or invitation', async () => {
  const cloud = jest.spyOn(firebaseCloudClient, 'agreement');
  const put = jest.spyOn(Keychain, 'setGenericPassword').mockResolvedValue({
    service: 'test',
    storage: 'test' as Keychain.STORAGE_TYPE,
  });
  jest.spyOn(Keychain, 'getGenericPassword').mockResolvedValue(false);
  const page = editor(false, 'Keep the countertops');
  expect(page.queryByText('Preview for review')).toBeNull();
  fireEvent.press(page.getByText('Save on this device'));
  await page.findByText('Private draft');
  expect(put).toHaveBeenCalledWith(
    'drafts',
    expect.stringContaining('Keep the countertops'),
    expect.objectContaining({service: expect.stringContaining('owner')}),
  );
  expect(cloud).not.toHaveBeenCalled();
});

it('publishes only after preview and keeps the one-time code out of the share sheet', async () => {
  const service = jest
    .spyOn(firebaseCloudClient, 'agreement')
    .mockResolvedValue({
      agreement: example,
      invite: {code: '23456789', key: 'secret'},
    });
  jest.spyOn(firebaseCloudClient, 'config', 'get').mockReturnValue({
    hostingOrigin: 'https://example.org',
    functionsBaseUrl: 'https://example.org/v1',
    projectId: 'demo',
  });
  const share = jest
    .spyOn(Share, 'share')
    .mockResolvedValue({action: 'sharedAction'});
  const page = editor(true, 'Replace cabinets');
  expect(page.queryByLabelText('Reviewer name')).toBeNull();
  fireEvent.press(page.getByText('Invite a reviewer'));
  fireEvent.changeText(page.getByLabelText('Reviewer name'), 'David');
  fireEvent.press(page.getByText('Preview for review'));
  expect(service).not.toHaveBeenCalled();
  fireEvent.press(page.getByText('Confirm and create invitation'));
  fireEvent.press(await page.findByText('Share link only'));
  await waitFor(() =>
    expect(share).toHaveBeenCalledWith({
      message: 'https://example.org/review.html#test.secret',
    }),
  );
  expect(service).toHaveBeenCalledWith('owner', {
    action: 'publish',
    reviewer: 'David',
    terms: 'Replace cabinets',
    id: expect.any(String),
  });
});

it('requires owner confirmation of a guest amendment and one finding per term', async () => {
  const edited = {
    ...example,
    version: 2,
    history: [
      ...example.history,
      {terms: 'Keep cabinets', proposedAt: 2, author: 'reviewer' as const},
    ],
  };
  const confirmed = {
    ...edited,
    version: 3,
    history: [example.history[0], {...edited.history[1], confirmedAt: 3}],
  };
  const service = jest
    .spyOn(firebaseCloudClient, 'agreement')
    .mockResolvedValueOnce({items: [edited]})
    .mockResolvedValueOnce({agreement: confirmed})
    .mockResolvedValueOnce({
      agreement: {
        ...confirmed,
        version: 4,
        deliveries: [
          {
            revision: 2,
            checkedAt: 4,
            evidence: 'Photo',
            findings: ['Needs clarification'],
          },
        ],
      },
    });
  const page = editor();
  fireEvent.press(page.getByText('Open shared agreements'));
  fireEvent.press(await page.findByText('David'));
  expect(page.queryByText('Check a delivery')).toBeNull();
  fireEvent.press(page.getByText('Confirm this version'));
  fireEvent.press(await page.findByText('Check a delivery'));
  fireEvent.changeText(page.getByLabelText('Delivery and evidence'), 'Photo');
  fireEvent.press(page.getByText('Save shared check'));
  expect(service).toHaveBeenCalledTimes(2);
  fireEvent.press(page.getByText('Needs clarification'));
  fireEvent.press(page.getByText('Save shared check'));
  await page.findByText('Needs attention');
  expect(service).toHaveBeenLastCalledWith('owner', {
    action: 'check',
    version: 3,
    id: 'test',
    findings: ['Needs clarification'],
    evidence: 'Photo',
  });
  expect(page.queryByText('Accept and close')).toBeNull();
});

it('blocks local-only, mismatched account and insecure hosting before content dispatch', async () => {
  const fetcher = jest.fn();
  const bridge = {
    getStatus: jest.fn(async () => ({currentUser: {uid: 'other'}})),
  } as unknown as FirebaseNativeBridgeClient;
  const client = new FirebaseCloudClient({projectId: 'demo'}, fetcher, bridge);
  applyContentPolicy({hydrated: true, localOnly: true});
  await expect(client.agreement('owner', {action: 'list'})).rejects.toThrow();
  expect(bridge.getStatus).not.toHaveBeenCalled();
  applyContentPolicy({hydrated: true, localOnly: false});
  await expect(client.agreement('owner', {action: 'list'})).rejects.toThrow(
    /Sign in/,
  );
  await expect(
    new FirebaseCloudClient(
      {hostingOrigin: 'http://test.invalid', projectId: 'demo'},
      fetcher,
      bridge,
    ).agreement('owner', {action: 'list'}),
  ).rejects.toThrow(/secure/);
  expect(fetcher).not.toHaveBeenCalled();
});

it('requires both credentials before posting an agreement as the owner', async () => {
  applyContentPolicy({hydrated: true, localOnly: false});
  const fetcher = jest.fn(async () => ({
    ok: true,
    status: 200,
    text: async () => '{"items":[]}',
  }));
  let projectId = '';
  const bridge = {
    getDiscoveredProjectId: () => projectId,
    getStatus: async () => {
      projectId = 'demo';
      return {projectId, currentUser: {uid: 'owner', provider: 'google'}};
    },
    getIdToken: jest.fn().mockResolvedValueOnce(null).mockResolvedValue('id'),
    getAppCheckToken: jest.fn().mockResolvedValue(null),
  };
  const client = new FirebaseCloudClient(
    undefined,
    fetcher,
    bridge as unknown as FirebaseNativeBridgeClient,
  );
  for (let attempt = 0; attempt < 2; attempt++) {
    await expect(client.agreement('owner', {action: 'list'})).rejects.toThrow(
      /verify/,
    );
  }
  expect(fetcher).not.toHaveBeenCalled();
  bridge.getAppCheckToken.mockResolvedValue('attestation');
  const wrongProject = new FirebaseCloudClient(
    {projectId: 'wrong'},
    fetcher,
    bridge as unknown as FirebaseNativeBridgeClient,
  );
  await expect(
    wrongProject.agreement('owner', {action: 'list'}),
  ).rejects.toThrow(/project/);
  expect(fetcher).not.toHaveBeenCalled();
  await expect(client.agreement('owner', {action: 'list'})).resolves.toEqual({
    items: [],
  });
  expect(fetcher).toHaveBeenCalledWith(
    'https://demo.web.app/v1/agreements',
    expect.objectContaining({
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer id',
        'X-Firebase-AppCheck': 'attestation',
      },
    }),
  );
});

it('resumes sync on foreground, requires review of remote wording and pauses during edits', async () => {
  let change: ((state: AppStateStatus) => void) | undefined;
  jest
    .spyOn(AppState, 'addEventListener')
    .mockImplementation((event, handler) => {
      if (event === 'change') change = handler;
      return {
        remove: () => {
          if (handler === change) change = undefined;
        },
      };
    });
  const next = {
    ...example,
    version: 2,
    history: [
      ...example.history,
      {terms: 'Keep cabinets', proposedAt: 2, author: 'reviewer' as const},
    ],
  };
  const service = jest
    .spyOn(firebaseCloudClient, 'agreement')
    .mockResolvedValueOnce({items: [example]})
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({agreement: next});
  const page = editor();
  fireEvent.press(page.getByText('Open shared agreements'));
  fireEvent.press(await page.findByText('David'));
  await act(async () => {
    change?.('background');
  });
  expect(service).toHaveBeenCalledTimes(1);
  await act(async () => {
    change?.('active');
  });
  expect(page.getByText(/Updates paused/)).toBeTruthy();
  await act(async () => {
    change?.('background');
    change?.('active');
  });
  expect(service).toHaveBeenLastCalledWith(
    'owner',
    {action: 'get', id: 'test', version: 1, accessUntil: 100},
    expect.anything(),
  );
  expect(page.queryByText('Confirm this version')).toBeNull();
  fireEvent.press(page.getByText('Review version 2'));
  expect(page.getByText('Keep cabinets')).toBeTruthy();
  fireEvent.press(page.getByText('Propose changes'));
  fireEvent.changeText(page.getByLabelText('Terms'), 'My unsaved change');
  await act(async () => {
    change?.('active');
  });
  expect(page.getByDisplayValue('My unsaved change')).toBeTruthy();
  expect(service).toHaveBeenCalledTimes(3);
});

const unresolved = {
  ...example,
  reviewerConnected: true as const,
  accessUntil: Date.now() + 360000,
  version: 3,
  history: [
    {
      ...example.history[0],
      confirmedAt: 2,
      terms: 'Use teal moon\nKeep North Pier\nChange Coffee to Decaf',
    },
  ],
  deliveries: [
    {
      revision: 1,
      checkedAt: 3,
      evidence: 'Proof shows a sun',
      findings: [
        'Discrepancy' as const,
        'Matched' as const,
        'Needs clarification' as const,
      ],
    },
  ],
};
const inspectOpenItems = async () => {
  const service = jest
    .spyOn(firebaseCloudClient, 'agreement')
    .mockResolvedValueOnce({items: [unresolved]});
  const page = editor();
  fireEvent.press(page.getByText('Open shared agreements'));
  fireEvent.press(await page.findByText('David'));
  await page.findByText('Draft correction');
  return {service, page};
};
it('drafts only the open items, requires a preview and posts exactly the edited correction to this check', async () => {
  const {service, page} = await inspectOpenItems();
  const share = jest.spyOn(Share, 'share');
  fireEvent.press(page.getByText('Draft correction'));
  const field = page.getByLabelText('Message to reviewer');
  expect(field.props.value).toContain('Use teal moon');
  expect(field.props.value).toContain('Change Coffee to Decaf');
  expect(field.props.value).not.toContain('Keep North Pier');
  fireEvent.changeText(field, 'Please use the teal moon.');
  fireEvent.press(page.getByText('Preview message'));
  expect(page.getByText('Please use the teal moon.')).toBeTruthy();
  expect(service).toHaveBeenCalledTimes(1);
  fireEvent.press(page.getByText('Edit wording'));
  const corrected = 'Please use the teal moon and confirm Decaf.';
  fireEvent.changeText(page.getByLabelText('Message to reviewer'), corrected);
  fireEvent.press(page.getByText('Preview message'));
  service.mockResolvedValueOnce({
    agreement: {
      ...unresolved,
      version: 4,
      deliveries: [
        {...unresolved.deliveries[0], correction: {at: 4, message: corrected}},
      ],
    },
  });
  fireEvent.press(page.getByText('Post to David'));
  await page.findByText('Correction requested');
  expect(service).toHaveBeenLastCalledWith('owner', {
    action: 'requestCorrection',
    id: 'test',
    version: 3,
    check: 1,
    message: corrected,
  });
  expect(share).not.toHaveBeenCalled();
  expect(page.queryByText('Accept and close')).toBeNull();
  fireEvent.press(page.getByText('Check a new delivery'));
  expect(page.getByLabelText('Delivery and evidence').props.value).toBe('');
  fireEvent.press(page.getByText('Save shared check'));
  expect(service).toHaveBeenCalledTimes(2);
});

it('keeps the original findings visible and closing separate after reviewing an exception', async () => {
  const {page, service} = await inspectOpenItems();
  fireEvent.press(page.getByText('Review an exception'));
  fireEvent.press(page.getByText('Preview exception'));
  expect(page.queryByText('Record exception')).toBeNull();
  fireEvent.changeText(
    page.getByLabelText('Reason for exception'),
    'Inspected at the printer',
  );
  fireEvent.press(page.getByText('Preview exception'));
  expect(service).toHaveBeenCalledTimes(1);
  service.mockResolvedValueOnce({
    agreement: {
      ...unresolved,
      version: 4,
      deliveries: [
        {
          ...unresolved.deliveries[0],
          exception: {message: 'Inspected at the printer', at: 4},
        },
      ],
    },
  });
  fireEvent.press(page.getByText('Record exception'));
  await page.findByText('Ready with exception');
  expect(page.getByText('Discrepancy · Use teal moon')).toBeTruthy();
  expect(page.getByText('Accept and close')).toBeTruthy();
  expect(service).toHaveBeenCalledTimes(2);
  expect(service).toHaveBeenLastCalledWith('owner', {
    action: 'except',
    version: 3,
    id: 'test',
    check: 1,
    message: 'Inspected at the printer',
  });
});

it('saves a private checklist, allows corrections and keeps old findings separate after edits', async () => {
  const service = jest.spyOn(firebaseCloudClient, 'agreement');
  const evidence = jest.spyOn(firebaseCloudClient, 'evidence');
  const put = jest.spyOn(Keychain, 'setGenericPassword').mockResolvedValue({
    service: 'test',
    storage: 'test' as Keychain.STORAGE_TYPE,
  });
  jest.spyOn(Keychain, 'getGenericPassword').mockResolvedValue(false);
  const page = editor(false, 'Use a moon\nKeep the name\nUse Decaf');
  const press = (label: string) => fireEvent.press(page.getByText(label));
  press('Check privately');
  expect(page.getByText('0 of 3 reviewed')).toBeTruthy();
  expect(page.queryByText('Save shared check')).toBeNull();
  fireEvent.changeText(
    page.getByLabelText('Delivery and evidence'),
    'I inspected the proof.',
  );
  press('Matched');
  expect(page.getByText('1 of 3 reviewed')).toBeTruthy();
  press('Save private check');
  expect(put).not.toHaveBeenCalled();
  press('Needs clarification');
  press('Discrepancy');
  expect(page.getByText('3 of 3 reviewed')).toBeTruthy();
  fireEvent.press(page.getByLabelText('Review term 1, Use a moon'));
  fireEvent.press(page.getAllByText('Discrepancy')[0]);
  press('Save private check');
  await page.findByText('Private draft · Check saved');
  expect(JSON.parse(put.mock.calls[0][1])[0].check).toEqual({
    terms: 'Use a moon\nKeep the name\nUse Decaf',
    note: 'I inspected the proof.',
    findings: ['Discrepancy', 'Needs clarification', 'Discrepancy'],
  });
  press('Private draft · Check saved');
  expect(page.getByText('Discrepancy · Use a moon')).toBeTruthy();
  press('Edit private check');
  expect(page.getByLabelText('Delivery and evidence').props.value).toBe(
    'I inspected the proof.',
  );
  press('Cancel private check');
  fireEvent.changeText(page.getByLabelText('Terms'), 'Use a sun');
  expect(page.getByText('Earlier private check · Terms changed')).toBeTruthy();
  press('Check privately');
  expect(page.getByText('0 of 1 reviewed')).toBeTruthy();
  expect(page.getByLabelText('Delivery and evidence').props.value).toBe('');
  expect(service).not.toHaveBeenCalled();
  expect(evidence).not.toHaveBeenCalled();
});

it('publishes only chosen terms, preserves a device check, and still displays the invitation code', async () => {
  const service = jest
    .spyOn(firebaseCloudClient, 'agreement')
    .mockResolvedValue({
      agreement: example,
      invite: {code: '23456789', key: 'secret'},
    });
  const check = {
    terms: 'Replace cabinets',
    note: 'A private observation',
    findings: ['Discrepancy'],
  };
  jest.spyOn(Keychain, 'getGenericPassword').mockResolvedValue({
    username: 'drafts',
    password: JSON.stringify([
      {id: 'test', terms: check.terms, reviewer: 'David', check},
    ]),
    service: 'test',
    storage: 'test' as Keychain.STORAGE_TYPE,
  });
  const put = jest.spyOn(Keychain, 'setGenericPassword').mockResolvedValue({
    service: 'test',
    storage: 'test' as Keychain.STORAGE_TYPE,
  });
  const page = editor();
  fireEvent.press(page.getByText('Open device drafts'));
  fireEvent.press(await page.findByText('Private draft · Check saved'));
  fireEvent.press(page.getByText('Invite a reviewer'));
  fireEvent.press(page.getByText('Preview for review'));
  expect(page.queryByText(check.note)).toBeNull();
  fireEvent.press(page.getByText('Confirm and create invitation'));
  await page.findByText('Code · 23456789');
  expect(service).toHaveBeenCalledWith('owner', {
    id: 'test',
    terms: check.terms,
    reviewer: 'David',
    action: 'publish',
  });
  const kept = JSON.parse(put.mock.calls[0][1])[0];
  expect(kept.id).not.toBe('test');
  expect(kept.check).toEqual(check);
});

it('splits a brief with undo and shows a price difference without deciding', () => {
  const page = editor(false, 'Keep the sign. Pay $420 by January 15.');
  const press = (label: string) => fireEvent.press(page.getByText(label));
  expect(page.getByText(/Which dollar currency/)).toBeTruthy();
  press('Split into 2 checks');
  expect(page.getByLabelText('Terms').props.value).toContain('sign.\nPay');
  press('Undo split');
  expect(page.getByLabelText('Terms').props.value).toBe(
    'Keep the sign. Pay $420 by January 15.',
  );
  press('Split into 2 checks');
  press('Check privately');
  fireEvent.changeText(
    page.getByLabelText('Delivery and evidence'),
    'Invoice $480',
  );
  press('Matched');
  expect(page.getByText(/Delivery mentions \$480/)).toBeTruthy();
  expect(page.getByText('1 of 2 reviewed')).toBeTruthy();
});

it('shares only the reviewed draft and preserves old checks on reinspection', async () => {
  const share = jest
    .spyOn(Share, 'share')
    .mockResolvedValue({action: Share.sharedAction});
  const prior = {
    terms: 'Keep this private\nUse the moon',
    note: 'Private inspector phone number',
    findings: ['Matched', 'Discrepancy'],
  };
  jest.spyOn(Keychain, 'getGenericPassword').mockResolvedValue({
    username: 'drafts',
    password: JSON.stringify([
      {id: 'd', terms: prior.terms, reviewer: '', check: prior},
    ]),
    service: 'test',
    storage: 'test' as Keychain.STORAGE_TYPE,
  });
  const put = jest.spyOn(Keychain, 'setGenericPassword').mockResolvedValue({
    service: 'test',
    storage: 'test' as Keychain.STORAGE_TYPE,
  });
  const page = editor(false);
  const press = (label: string) => fireEvent.press(page.getByText(label));
  press('Open device drafts');
  fireEvent.press(await page.findByText('Private draft · Check saved'));
  press('Draft follow-up');
  const note = page.getByLabelText('Your reply');
  expect(note.props.value).toContain('Use the moon');
  expect(note.props.value).not.toContain('private');
  expect(note.props.value).not.toContain('inspector');
  expect(share).not.toHaveBeenCalled();
  fireEvent.changeText(note, 'Please update the label');
  press('Open share sheet');
  expect(share).toHaveBeenCalledWith({message: 'Please update the label'});
  press('Edit private check');
  fireEvent.changeText(
    page.getByLabelText('Delivery and evidence'),
    'Second proof',
  );
  press('Save private check');
  await page.findByText('Private draft · Check saved');
  const saved = JSON.parse(put.mock.calls[0][1])[0];
  expect(saved.earlier).toEqual([prior]);
  expect(saved.check.note).toBe('Second proof');
});

it('reopens the next unresolved private check only in the owning profile', async () => {
  const stored = (checks: string[]) => ({
    username: 'drafts',
    password: JSON.stringify(
      checks.map((result, i) => ({
        id: String(i),
        terms: 'Label',
        check: {terms: 'Label', findings: [result], note: 'Proof'},
      })),
    ),
    service: 'test',
    storage: 'test' as Keychain.STORAGE_TYPE,
  });
  jest
    .spyOn(Keychain, 'getGenericPassword')
    .mockImplementation(async options =>
      options?.service?.endsWith('.owner')
        ? stored(['Matched', 'Discrepancy'])
        : false,
    );
  const original = AppState.currentState;
  AppState.currentState = 'active';
  try {
    const hook = renderHook((uid: string) => useNextReview(uid), {
      initialProps: 'owner',
      wrapper: ({children}) => (
        <NavigationContainer>{children}</NavigationContainer>
      ),
    });
    await waitFor(() => expect(hook.result.current?.id).toBe('1'));
    hook.rerender('other');
    expect(hook.result.current).toBeUndefined();
    hook.unmount();
  } finally {
    AppState.currentState = original;
  }
});
