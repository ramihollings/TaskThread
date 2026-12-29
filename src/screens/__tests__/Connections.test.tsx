import React from 'react';
import {AppState, Linking, Platform} from 'react-native';
import * as Keychain from 'react-native-keychain';
import {runInAction} from 'mobx';
import {act, fireEvent, render, waitFor} from '../../../jest/test-utils';
import {personalCloud} from '../../store/PersonalCloudStore';
import {interests} from '../../services/interests/store';
import {applyContentPolicy} from '../../services/privacy/contentPolicy';
import {knowledgeThreads} from '../../services/notebook/threads';
import {composioStore} from '../../store/ComposioStore';
import {ComposioClient} from '../../services/composio/client';
import native from '../../specs/NativeInterestFeed';
import {Connections} from '../Connections';
import {AppNavigationShell} from '../../navigation/AppNavigationShell';
import {ActivityScreen} from '../ThreadHome/ActivityScreen';

const mockNavigation = {navigate: jest.fn(), setParams: jest.fn()};

jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => mockNavigation,
}));
jest.mock('../../specs/NativeInterestFeed', () => ({
  __esModule: true,
  default: {
    readMcp: jest.fn(),
    requestConnectLink: jest.fn(),
    requestComposio: jest.fn(),
    cancel: jest.fn(),
  },
}));
const previous = AppState.currentState;
const initial = {text: 'Ravens remember faces #birds', id: 'raven', updated: 6};

beforeEach(async () => {
  AppState.currentState = 'active';
  applyContentPolicy({hydrated: true, localOnly: false});
  await interests.load();
  await interests.update({notes: [initial], saved: []});
  runInAction(() => {
    composioStore.userId = 'install';
    composioStore.hasApiKey = false;
    composioStore.connections = [];
  });
  (native!.readMcp as jest.Mock).mockImplementation(async (_id, _url, body) => {
    const {id, method} = JSON.parse(body);
    const result =
      method === 'initialize'
        ? {capabilities: {resources: {}}, protocolVersion: '2025-06-18'}
        : method === 'resources/list'
          ? {resources: [{uri: 'urn:birds', name: 'Ravens at play'}]}
          : {contents: [{uri: 'urn:birds', text: 'New observations'}]};
    return {
      status: 200,
      type: 'application/json',
      session: 'private-session',
      text: JSON.stringify({jsonrpc: '2.0', id, result}),
    };
  });
});
afterEach(() => {
  runInAction(() => {
    personalCloud.enabled = false;
  });
  jest.restoreAllMocks();
  jest.clearAllMocks();
  applyContentPolicy({hydrated: true, localOnly: false});
  AppState.currentState = previous;
});

it('collects from the dock without Composio and suggests a real local thread before approval', async () => {
  const screen = (section?: string) => (
    <AppNavigationShell
      routeName="Activity"
      onNavigate={mockNavigation.navigate}>
      <ActivityScreen route={{params: {section}}} />
    </AppNavigationShell>
  );
  const view = render(screen(), {withSafeArea: true});
  fireEvent.press(view.getByTestId('add-to-thread'));
  fireEvent.press(view.getByTestId('add-connect'));
  expect(mockNavigation.navigate).toHaveBeenCalledWith('Activity', {
    section: 'connections',
  });
  view.rerender(screen(mockNavigation.navigate.mock.calls[0][1].section));
  fireEvent.press(await view.findByText('MCP server'));
  fireEvent.changeText(
    view.getByLabelText('Server URL'),
    'https://research.example/mcp',
  );
  fireEvent.changeText(
    view.getByLabelText('Bearer token (optional)'),
    'my-token',
  );
  expect(native!.readMcp).not.toHaveBeenCalled();
  fireEvent.press(view.getByText('List text resources'));
  fireEvent.press(await view.findByText('Ravens at play'));
  fireEvent.press(await view.findByText('Connect to #birds'));
  const note =
    'Ravens at play\nMCP · research.example\nNew observations\n#birds';
  expect(view.getByText(note)).toBeTruthy();
  expect(interests.data.notes).toEqual([initial]);
  fireEvent.press(view.getByText('Save knot'));
  await waitFor(() => expect(interests.data.notes[0].text).toBe(note));
  expect(
    knowledgeThreads(interests.data).groups.find(
      group => group.label === '#birds',
    )?.items,
  ).toHaveLength(2);
  fireEvent.press(await view.findByText('Ravens at play'));
  fireEvent.changeText(
    await view.findByLabelText('Thread (optional)'),
    'birds',
  );
  expect(view.getByText('Already in Notebook')).toBeTruthy();
  act(() => applyContentPolicy({hydrated: true, localOnly: true}));
  expect(view.queryByText(note)).toBeNull();
  expect(view.getByText(/Connections are paused/)).toBeTruthy();
  expect(interests.data.notes).toHaveLength(2);
});

it('drops transient previews when Composio disconnects and never starts a chat session', async () => {
  runInAction(() => {
    composioStore.hasApiKey = true;
    composioStore.connections = [
      {toolkitSlug: 'github', status: 'ACTIVE', connectedAccountId: 'ca_12345'},
    ];
  });
  const client = new ComposioClient('fixture');
  const read = jest
    .spyOn(client, 'executeTool')
    .mockResolvedValue({successful: true, data: [{full_name: 'only/preview'}]});
  jest.spyOn(composioStore, 'getClient').mockResolvedValue(client);
  const view = render(<Connections onClose={jest.fn()} />);
  expect(read).not.toHaveBeenCalled();
  fireEvent.press(view.getByText(/GitHub stars ·/));
  fireEvent.press(await view.findByText('only/preview'));
  expect(await view.findByText('Save knot')).toBeTruthy();
  expect(read).toHaveBeenCalledTimes(1);
  expect(composioStore.sessionId).toBeNull();
  act(() =>
    runInAction(() => {
      composioStore.connections = [];
    }),
  );
  expect(view.queryByText('Save knot')).toBeNull();
  expect(interests.data.notes).toEqual([initial]);
});

it('cancels the native request on close and never fetches an item in the background', async () => {
  let resolve!: (result: unknown) => void;
  (native!.readMcp as jest.Mock).mockImplementationOnce(
    () =>
      new Promise(done => {
        resolve = done;
      }),
  );
  const view = render(<Connections onClose={jest.fn()} />);
  fireEvent.press(view.getByText('MCP server'));
  fireEvent.changeText(
    view.getByLabelText('Server URL'),
    'https://research.example/mcp',
  );
  fireEvent.press(view.getByText('List text resources'));
  await waitFor(() => expect(native!.readMcp).toHaveBeenCalledTimes(1));
  view.unmount();
  expect(native!.cancel).toHaveBeenCalled();
  await act(async () => resolve({status: 200, text: ''}));
  expect(native!.readMcp).toHaveBeenCalledTimes(1);
  expect(interests.data.notes).toEqual([initial]);
});

it('uses the typed key for one account lookup and one selected read on Android', async () => {
  const platform = Platform.OS;
  Platform.OS = 'android';
  const request = native!.requestComposio as jest.Mock;
  request
    .mockResolvedValueOnce({
      status: 200,
      text: JSON.stringify({
        items: [
          {
            id: 'ca_personal',
            user_id: 'install',
            toolkit: {slug: 'github'},
            status: 'ACTIVE',
          },
        ],
      }),
    })
    .mockResolvedValueOnce({
      status: 200,
      text: JSON.stringify({
        successful: true,
        data: [{full_name: 'knowledge/graph'}],
      }),
    });
  try {
    const view = render(<Connections onClose={jest.fn()} />);
    fireEvent.press(view.getByText('GitHub, Drive or Notion'));
    fireEvent.press(view.getByText('My project'));
    fireEvent.changeText(
      view.getByTestId('composio-api-key-input'),
      'test-only',
    );
    fireEvent.press(view.getByTestId('composio-save-key'));
    expect(await view.findByText('github — ACTIVE')).toBeTruthy();
    expect(view.queryByText('Enable chat tools')).toBeNull();
    fireEvent.press(view.getByText('All sources'));
    fireEvent.press(await view.findByText(/GitHub stars ·/));
    expect(await view.findByText('knowledge/graph')).toBeTruthy();
    expect(request).toHaveBeenCalledTimes(2);
    for (const [, url, , , key] of request.mock.calls) {
      expect(url.startsWith('https://backend.composio.dev/api/v3.1/')).toBe(
        true,
      );
      expect(key).toBe('test-only');
    }
    expect(JSON.parse(request.mock.calls[1][3]).connected_account_id).toBe(
      'ca_personal',
    );
    expect(interests.data.notes).toEqual([initial]);
    view.unmount();
    await composioStore.clearApiKey();
  } finally {
    Platform.OS = platform;
  }
});

it('ranks listed MCP descriptions locally before requesting any resource text', async () => {
  const read = native!.readMcp as jest.Mock;
  const original = read.getMockImplementation()!;
  read.mockImplementation(async (...args) => {
    const reply = await original(...args);
    if (JSON.parse(args[2]).method === 'resources/list') {
      const response = JSON.parse(reply.text);
      response.result.resources = [
        {uri: 'urn:a', name: 'Field report'},
        {
          uri: 'urn:b',
          name: 'Spring sightings',
          description: 'Ravens remember faces',
        },
      ];
      reply.text = JSON.stringify(response);
    }
    return reply;
  });
  const view = render(<Connections onClose={jest.fn()} />);
  fireEvent.press(view.getByText('MCP server'));
  fireEvent.changeText(
    view.getByLabelText('Server URL'),
    'https://research.example/mcp',
  );
  fireEvent.press(view.getByText('List text resources'));
  expect(await view.findByText(/Matched .*#birds/)).toBeTruthy();
  expect(
    view
      .getAllByText(/Field report|Spring sightings/)
      .map(n => n.props.children),
  ).toEqual(['Spring sightings', 'Field report']);
  expect(read.mock.calls.map(call => JSON.parse(call[2]).method)).toEqual([
    'initialize',
    'notifications/initialized',
    'resources/list',
  ]);
  expect(interests.data.notes).toEqual([initial]);
});

it('opens an invited browser link, verifies the directory on return and keeps read results private until saved', async () => {
  const changes = jest.spyOn(AppState, 'addEventListener');
  runInAction(() => {
    personalCloud.enabled = true;
  });
  const code = 'Z'.repeat(32);
  const origin = 'https://owner.example';
  const browser = 'https://connect.composio.dev/link/ln_01';
  const saved = jest
    .spyOn(Keychain, 'getGenericPassword')
    .mockResolvedValue(false);
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  const request = native!.requestConnectLink as jest.Mock;
  const respond = (payload: unknown) =>
    request.mockResolvedValueOnce({status: 200, text: JSON.stringify(payload)});
  respond({accounts: []});
  respond({url: browser});
  const account = {
    toolkitSlug: 'github',
    connectedAccountId: 'ca_001',
    status: 'ACTIVE',
  };
  respond({accounts: [account]});
  respond({
    successful: true,
    data: [
      {
        full_name: 'birds/research',
        html_url: 'https://github.com/birds/research',
      },
    ],
  });
  const view = render(<Connections onClose={jest.fn()} />);
  fireEvent.press(view.getByText('GitHub, Drive or Notion'));
  fireEvent.changeText(await view.findByLabelText('Service URL'), origin);
  fireEvent.changeText(view.getByLabelText('Personal access code'), code);
  fireEvent.changeText(view.getByLabelText('Service URL'), origin + '/');
  expect(view.getByLabelText('Personal access code').props.value).toBe('');
  fireEvent.changeText(view.getByLabelText('Personal access code'), code);
  expect(request).not.toHaveBeenCalled();
  fireEvent.press(view.getByText('Use invitation'));
  fireEvent.press(await view.findByText('Connect GitHub'));
  expect(Keychain.setGenericPassword).toHaveBeenCalledWith(
    origin,
    code,
    expect.objectContaining({
      service: expect.stringMatching(/^taskthread-connect-v1-/),
    }),
  );
  await waitFor(() => expect(open).toHaveBeenCalledWith(browser));
  expect(view.queryByText(/GitHub stars/)).toBeNull();
  expect(request).toHaveBeenCalledTimes(2);
  saved.mockResolvedValue({
    username: origin,
    password: code,
    service: 'test',
    storage: Keychain.STORAGE_TYPE?.AES_GCM_NO_AUTH,
  } as any);
  const change = changes.mock.calls.find(([kind]) => kind === 'change')![1] as (
    state: string,
  ) => void;
  act(() => change('background'));
  expect(view.queryByText('Connect GitHub')).toBeNull();
  expect(request).toHaveBeenCalledTimes(2);
  act(() => change('active'));
  const source = await view.findByText(/GitHub stars/);
  expect(request).toHaveBeenCalledTimes(3);
  fireEvent.press(source);
  fireEvent.press(await view.findByText('birds/research'));
  expect(await view.findByText('Save knot')).toBeTruthy();
  expect(view.getByText(/included in your encrypted cloud sync/)).toBeTruthy();
  expect(request).toHaveBeenCalledTimes(4);
  expect(request.mock.calls.map(([, url]) => url)).toEqual(
    ['accounts', 'link', 'accounts', 'read'].map(
      path => origin + '/v1/' + path,
    ),
  );
  expect(JSON.parse(request.mock.calls[3][2])).toEqual({
    toolkitSlug: 'github',
    connectedAccountId: 'ca_001',
  });
  expect(native!.requestComposio).not.toHaveBeenCalled();
  expect(composioStore.hasApiKey).toBe(false);
  expect(interests.data.notes).toEqual([initial]);
  act(() => applyContentPolicy({hydrated: true, localOnly: true}));
  expect(view.queryByText('Save knot')).toBeNull();
  expect(view.getByText(/Connections are paused/)).toBeTruthy();
});
