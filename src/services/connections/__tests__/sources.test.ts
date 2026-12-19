import {ComposioClient} from '../../composio/client';
import {applyContentPolicy} from '../../privacy/contentPolicy';
import {composioSources} from '../composio';
import {mcpSource} from '../mcp';
import {noteText} from '../source';

const allow = (localOnly = false) =>
  applyContentPolicy({hydrated: true, localOnly});
beforeEach(() => allow());
afterEach(() => allow());

function projectFor(toolkitSlug: string, data: unknown) {
  const fetchFn = jest.fn(async (_url: string, _init: any) => ({
    ok: true,
    status: 200,
    statusText: 'OK',
    text: async () => '',
    json: async () => ({successful: true, data}),
  }));
  const account = {
    connectedAccountId: 'ca_owner',
    toolkitSlug,
    status: 'ACTIVE',
  };
  const project = {
    userId: 'my-install',
    hasApiKey: true,
    connections: [account],
    getClient: jest.fn(async () => new ComposioClient('personal-key', fetchFn)),
  };
  return {project, fetchFn, account};
}

it('pins a single read to the personal project and explicit account, without a chat session', async () => {
  const {project, fetchFn} = projectFor('github', {
    data: JSON.stringify([
      {
        repo: {
          full_name: 'orchard/trees',
          description: 'Pruning\nnotes',
          html_url: 'https://github.com/orchard/trees?key=secret#ref',
          token: 'private',
        },
      },
    ]),
  });
  const [source] = composioSources(project);
  expect(project.getClient).not.toHaveBeenCalled();
  const signal = new AbortController().signal;
  const [item] = await source.list(signal);
  expect(await item.preview(signal)).toBe(
    'orchard/trees\nGitHub stars\nhttps://github.com/orchard/trees\nPruning notes',
  );
  expect(fetchFn).toHaveBeenCalledTimes(1);
  const [[url, init]] = fetchFn.mock.calls;
  expect(url).toBe(
    'https://backend.composio.dev/api/v3.1/tools/execute/GITHUB_LIST_REPOSITORIES_STARRED_BY_THE_AUTHENTICATED_USER',
  );
  expect(init.headers['x-api-key']).toBe('personal-key');
  expect(JSON.parse(init.body)).toEqual({
    arguments: {page: 1, per_page: 8, sort: 'created', direction: 'desc'},
    connected_account_id: 'ca_owner',
    user_id: 'my-install',
  });
});

it('keeps only page titles and file metadata and bounds the batch', async () => {
  const notion = projectFor('notion', {
    results: [
      {
        properties: {Name: {title: [{plain_text: 'Ocean'}]}},
        url: 'https://www.notion.so/ocean',
        workspace: 'private',
      },
    ],
  });
  const drive = projectFor('googledrive', {
    files: Array(30).fill({
      name: 'Map',
      webViewLink: 'https://google.com.bad.example/file',
    }),
  });
  const signal = new AbortController().signal;
  const [page] = await composioSources(notion.project)[0].list(signal);
  expect(await page.preview(signal)).toBe(
    'Ocean\nNotion pages\nhttps://www.notion.so/ocean',
  );
  const files = await composioSources(drive.project)[0].list(signal);
  expect(files).toHaveLength(8);
  expect(await files[0].preview(signal)).toBe('Map\nRecent Drive files');
});

it('rejects shared, unknown, missing, revoked, replaced or inactive accounts', async () => {
  const {project, account, fetchFn} = projectFor('github', []);
  const [source] = composioSources(project);
  for (const patch of [
    {status: 'INACTIVE'},
    {toolkitSlug: 'gmail'},
    {connectedAccountId: 'instant_account'},
    {connectedAccountId: ''},
  ]) {
    expect(
      composioSources({...project, connections: [{...account, ...patch}]}),
    ).toEqual([]);
  }
  expect(composioSources({...project, hasApiKey: false})).toEqual([]);
  project.connections = [{...account}];
  await expect(source.list(new AbortController().signal)).rejects.toThrow();
  expect(fetchFn).not.toHaveBeenCalled();
});

function server(contents: unknown, resources = true) {
  return jest.fn(async (_url: string, init: any) => {
    const {id, method} = JSON.parse(init.body);
    const result =
      method === 'initialize'
        ? {
            capabilities: resources ? {resources: {}} : {tools: {}},
            protocolVersion: '2025-06-18',
          }
        : method === 'resources/list'
          ? {
              nextCursor: 'stop',
              resources: [
                {name: 'Binary', uri: 'file:///large', mimeType: 'image/png'},
                {name: 'Birds', uri: 'file:///field', mimeType: 'text/plain'},
              ],
            }
          : {contents};
    return {
      ok: true,
      status: 200,
      statusText: 'OK',
      headers: {
        get: (name: string) =>
          name === 'Mcp-Session-Id' ? 'session' : 'text/event-stream',
      },
      text: async () =>
        'data: ' + JSON.stringify({id, jsonrpc: '2.0', result}) + '\n\n',
    };
  });
}

it('reads a selected opaque URI over MCP with no discovery of tools or external fetches', async () => {
  const fetchFn = server([
    {uri: 'file:///field', text: 'Wetlands\u202e\n Swifts'},
  ]);
  const endpoint = 'https://reader.example/mcp';
  const source = mcpSource(endpoint, 'mine', fetchFn)!;
  const signal = new AbortController().signal;
  expect(fetchFn).not.toHaveBeenCalled();
  const results = await source.list(signal);
  expect(results).toHaveLength(1);
  expect(fetchFn).toHaveBeenCalledTimes(3);
  const preview = await results[0].preview(signal);
  expect(noteText(preview, '#nature')).toBe(
    'Birds\nMCP · reader.example\nWetlands Swifts\n#nature',
  );
  expect(noteText(preview, 'bad tag')).toBe('');
  expect(
    fetchFn.mock.calls.map(([url, init]) => {
      expect(url).toBe(endpoint);
      expect(init.headers.Authorization).toBe('Bearer mine');
      return JSON.parse(init.body).method;
    }),
  ).toEqual([
    'initialize',
    'notifications/initialized',
    'resources/list',
    'resources/read',
  ]);
  expect(fetchFn.mock.calls[3][1].headers).toMatchObject({
    'Mcp-Session-Id': 'session',
    'MCP-Protocol-Version': '2025-06-18',
  });
});

it('refuses credentials in URLs, non-HTTPS, tool-only servers, binary or unrelated text', async () => {
  for (const url of [
    'http://host',
    'https://token@host',
    'https://host?key=secret',
    'https://host/#a',
    'https://host:8123',
  ]) {
    expect(mcpSource(url, '')).toBeNull();
  }
  const signal = new AbortController().signal;
  const source = (contents: unknown, support = true) =>
    mcpSource('https://reader.example', '', server(contents, support))!;
  await expect(source([], false).list(signal)).rejects.toThrow(
    /resource support/,
  );
  for (const contents of [
    [{uri: 'x', text: 'wrong'}],
    [{uri: 'file:///field', blob: 'data'}],
  ]) {
    const [item] = await source(contents).list(signal);
    await expect(item.preview(signal)).rejects.toThrow();
  }
});

it('enforces local-only for both providers and drops a closed session', async () => {
  const {project, fetchFn} = projectFor('github', []);
  const transport = server([]);
  const source = mcpSource('https://reader.example/mcp', '', transport)!;
  const cancel = new AbortController();
  allow(true);
  for (const reader of [source, ...composioSources(project)]) {
    await expect(reader.list(cancel.signal)).rejects.toThrow(
      /Stay on this device/,
    );
  }
  expect(transport).not.toHaveBeenCalled();
  expect(fetchFn).not.toHaveBeenCalled();
  allow();
  const [item] = await source.list(cancel.signal);
  cancel.abort();
  await expect(item.preview(cancel.signal)).rejects.toThrow();
  expect(transport).toHaveBeenCalledTimes(3);
});
