import {getRecentLogs, resolveSourceMemoryScope} from '../runtimeDeps';

const mockWorkspace = {
  loaded: false,
  load: jest.fn(async () => {
    mockWorkspace.loaded = true;
  }),
  projectForResource: jest.fn(),
};
const mockChats = {sessions: [] as any[]};
jest.mock('../../../store/WorkspaceStore', () => ({
  workspaceStore: mockWorkspace,
}));
jest.mock('../../../store/ChatSessionStore', () => ({
  chatSessionStore: mockChats,
}));

const session = (id: string, metadata?: object) => ({
  id,
  messagesLoaded: true,
  messages: [
    {
      id: `message-${id}`,
      type: 'text',
      text: `Text from ${id}`,
      createdAt: 123,
      metadata,
    },
  ],
});

describe('global consolidation source boundaries', () => {
  beforeEach(() => {
    mockWorkspace.loaded = true;
    mockWorkspace.projectForResource.mockReset();
    mockWorkspace.load.mockClear();
    mockChats.sessions = [];
  });
  it('excludes linked projects and durable project markers even after project deletion', () => {
    mockChats.sessions = [
      session('public'),
      session('linked'),
      session('deleted', {memoryScope: 'project:old'}),
      session('context', {workspaceContext: {project: {id: 'old'}}}),
      session('invalid', {memoryScope: 'bad scope'}),
    ];
    mockWorkspace.projectForResource.mockImplementation((_kind, id) =>
      id === 'linked' ? {id: 'active'} : undefined,
    );
    expect(getRecentLogs().map(entry => entry.text)).toEqual([
      'Text from public',
    ]);
  });
  it('fails closed until workspace metadata is loaded', () => {
    mockWorkspace.loaded = false;
    mockChats.sessions = [session('public')];
    expect(getRecentLogs()).toEqual([]);
  });
  it('freezes source scope from a loaded project or historical message marker', async () => {
    mockWorkspace.projectForResource.mockReturnValue({id: 'alpha'});
    expect(await resolveSourceMemoryScope('linked')).toBe('project:alpha');
    expect(mockWorkspace.load).toHaveBeenCalled();
    mockWorkspace.projectForResource.mockReturnValue(undefined);
    mockChats.sessions = [session('deleted', {memoryScope: 'project:alpha'})];
    expect(await resolveSourceMemoryScope('deleted')).toBe('project:alpha');
  });
});
