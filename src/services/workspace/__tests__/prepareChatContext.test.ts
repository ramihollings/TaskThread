import {WorkspaceStore} from '../../../store/WorkspaceStore';
import {SkillStore} from '../../../store/SkillStore';
import {MemoryStore} from '../../../store/MemoryStore';
import {InMemoryMemoryBackend} from '../../memory/MemoryRepository';
import type {DocumentSource} from '../../documents/types';
import {
  formatWorkspaceContext,
  prepareWorkspaceContext,
  retrieveWorkspaceContext,
} from '../prepareChatContext';
import {
  fitLocalWorkspaceContext,
  type ContextTokenizer,
} from '../contextBudget';
import type {ApiCompletionParams} from '../../../utils/completionTypes';

let mockWorkspace: WorkspaceStore;
let mockSkills: SkillStore;
let mockMemories: MemoryStore;
let mockDocuments: DocumentSource[];

jest.mock('../../../store/WorkspaceStore', () => ({
  ...jest.requireActual('../../../store/WorkspaceStore'),
  workspaceStore: null,
}));
jest.mock('../../../store/SkillStore', () => ({
  ...jest.requireActual('../../../store/SkillStore'),
  skillStore: null,
}));
jest.mock('../../../store/MemoryStore', () => ({
  ...jest.requireActual('../../../store/MemoryStore'),
  memoryStore: null,
}));
jest.mock('../../../store/DocumentStore', () => ({
  documentStore: {
    load: jest.fn(async () => {}),
    getContext: jest.fn(
      async (
        query: string,
        options: {
          documentIds: string[];
          maxChars: number;
          limit: number;
          mode?: 'search' | 'overview';
        },
      ) => {
        const {formatDocumentContext: format, rankSources: rank} =
          jest.requireActual('../../documents/retrieval');
        const selected = mockDocuments.filter(item =>
          options.documentIds.includes(item.documentId),
        );
        if (options.mode === 'overview') {
          const note =
            'Partial overview: these are selected excerpts, not the complete documents.\n\n';
          const context = format(selected, options.maxChars - note.length);
          return {text: note + context.text, sources: context.sources};
        }
        return format(rank(query, selected, options.limit), options.maxChars);
      },
    ),
  },
}));

beforeEach(async () => {
  let workspaceRaw: string | null = null;
  let skillsRaw: string | null = null;
  mockWorkspace = new WorkspaceStore({
    read: async () => workspaceRaw,
    write: async value => {
      workspaceRaw = value;
    },
  });
  mockSkills = new SkillStore({
    getItem: async () => skillsRaw,
    setItem: async (_key, value) => {
      skillsRaw = value;
    },
  });
  mockMemories = new MemoryStore(new InMemoryMemoryBackend());
  require('../../../store/WorkspaceStore').workspaceStore = mockWorkspace;
  require('../../../store/SkillStore').skillStore = mockSkills;
  require('../../../store/MemoryStore').memoryStore = mockMemories;
  await mockMemories.loadMemories();
  mockDocuments = [];
  const {documentStore} = require('../../../store/DocumentStore');
  (documentStore.load as jest.Mock).mockClear();
  (documentStore.getContext as jest.Mock).mockClear();
});

const content = (result: Awaited<ReturnType<typeof prepareWorkspaceContext>>) =>
  result.systemMessages.map(item => item.content).join('\n');

describe('workspace context integration', () => {
  it('never reuses private memory when a fitting pass switches to a remote chat', async () => {
    const memo = {};
    const saved = await mockMemories.addMemory({
      kind: 'fact',
      title: 'Tastes',
      content: 'I prefer tea',
      pinnedToIndex: true,
    });
    const input = {query: 'tea', projectId: null, documentIds: [], memo};
    const local = await prepareWorkspaceContext({...input, isRemote: false});
    expect(local.snapshot.memories.map(m => m.id)).toContain(saved.id);
    const remote = await prepareWorkspaceContext({...input, isRemote: true});
    expect(remote.snapshot.memories).toEqual([]);
  });

  it('never broadens a saved memory scope when its project or source-chat link is removed', async () => {
    const project = await mockWorkspace.createProject({
      name: 'Private research',
    });
    await mockWorkspace.linkResource(project.id, {
      kind: 'chat',
      id: 'research-chat',
      title: 'Research',
    });
    const saved = await mockMemories.addMemory({
      kind: 'fact',
      title: 'Research result',
      content: 'Private research details',
      sourceSessionId: 'research-chat',
      pinnedToIndex: true,
    });
    expect(saved.scope).toBe(`project:${project.id}`);
    await mockWorkspace.unlinkResource('chat', 'research-chat');
    const inProject = await prepareWorkspaceContext({
      query: 'research',
      projectId: project.id,
      documentIds: [],
      isRemote: false,
    });
    expect(inProject.snapshot.memories.map(item => item.id)).toContain(
      saved.id,
    );
    await mockWorkspace.removeProject(project.id);
    const inbox = await prepareWorkspaceContext({
      query: 'research',
      projectId: null,
      documentIds: [],
      isRemote: false,
    });
    expect(inbox.snapshot.memories).toEqual([]);
    expect(content(inbox)).not.toContain('Private research details');
  });

  it('honors persisted global scope and excludes invalid persisted scope regardless of navigation links', async () => {
    const project = await mockWorkspace.createProject({name: 'Project'});
    const global = await mockMemories.addMemory({
      kind: 'preference',
      title: 'Writing style',
      content: 'Keep it concise',
      scope: 'global',
      pinnedToIndex: true,
    });
    await mockWorkspace.linkResource(project.id, {
      kind: 'memory',
      id: global.id,
      title: global.title,
    });
    const result = await prepareWorkspaceContext({
      query: 'style',
      projectId: null,
      documentIds: [],
      isRemote: false,
    });
    expect(result.snapshot.memories.map(item => item.id)).toContain(global.id);
    mockMemories = new MemoryStore(
      new InMemoryMemoryBackend([
        {
          id: 'bad-scope',
          kind: 'fact',
          title: 'Private',
          content: 'Must not be sent',
          scope: 'invalid',
          links: [],
          pinnedToIndex: true,
          createdAt: 1,
          updatedAt: 1,
        },
      ]),
    );
    require('../../../store/MemoryStore').memoryStore = mockMemories;
    await mockMemories.loadMemories();
    const rejected = await prepareWorkspaceContext({
      query: 'private',
      projectId: null,
      documentIds: [],
      isRemote: false,
    });
    expect(rejected.snapshot.memories).toEqual([]);
  });

  it('includes selected project work and scoped/source-chat memories while excluding another project', async () => {
    const a = await mockWorkspace.createProject({name: 'Orchid'});
    const b = await mockWorkspace.createProject({name: 'Secret launch'});
    await mockWorkspace.addTask({title: 'Water orchid', projectId: a.id});
    await mockWorkspace.addTask({
      title: 'Private launch code',
      projectId: b.id,
    });
    const global = await mockMemories.addMemory({
      kind: 'preference',
      title: 'Style',
      content: 'Use short paragraphs',
      pinnedToIndex: true,
    });
    const scoped = await mockMemories.addMemory({
      kind: 'fact',
      title: 'Orchid pot',
      content: 'Orchid is beside the window',
      pinnedToIndex: true,
      scope: `project:${a.id}`,
    });
    await mockWorkspace.linkResource(a.id, {
      kind: 'chat',
      id: 'orchid-chat',
      title: 'Orchid chat',
    });
    const inherited = await mockMemories.addMemory({
      kind: 'fact',
      title: 'Orchid light',
      content: 'Orchid needs indirect light',
      sourceSessionId: 'orchid-chat',
      pinnedToIndex: true,
    });
    const hidden = await mockMemories.addMemory({
      kind: 'fact',
      title: 'Secret',
      content: 'The private launch password',
      pinnedToIndex: true,
      scope: `project:${b.id}`,
    });
    await mockWorkspace.linkResource(a.id, {
      kind: 'memory',
      id: scoped.id,
      title: scoped.title,
    });
    await mockWorkspace.linkResource(a.id, {
      kind: 'chat',
      id: 'orchid-chat',
      title: 'Orchid chat',
    });
    await mockWorkspace.linkResource(b.id, {
      kind: 'memory',
      id: hidden.id,
      title: hidden.title,
    });
    const result = await prepareWorkspaceContext({
      query: 'orchid care',
      projectId: a.id,
      documentIds: [],
      isRemote: false,
    });
    expect(result.snapshot.memories.map(item => item.id).sort()).toEqual(
      [global.id, scoped.id, inherited.id].sort(),
    );
    expect(content(result)).toContain('Water orchid');
    expect(content(result)).not.toContain('Private launch');
    expect(content(result)).not.toContain('password');
    const inbox = await prepareWorkspaceContext({
      query: 'orchid care',
      projectId: null,
      documentIds: [],
      isRemote: false,
    });
    expect(inbox.snapshot.memories.map(item => item.id)).toEqual([global.id]);
  });

  it('activates a skill only by explicit command and retrieves references using the remaining question', async () => {
    const skill = await mockSkills.save({
      command: 'review',
      name: 'Review',
      description: '',
      instructions: 'Explain the plan concisely.',
    });
    const plain = await prepareWorkspaceContext({
      query: 'Please /review this',
      projectId: null,
      documentIds: [],
      isRemote: false,
    });
    expect(plain.snapshot.skill).toBeUndefined();
    expect(plain.text).toBe('Please /review this');
    const explicit = await prepareWorkspaceContext({
      query: '/review orchid plan',
      projectId: null,
      documentIds: [],
      isRemote: false,
    });
    expect(explicit.text).toBe('orchid plan');
    expect(explicit.snapshot.skill).toEqual({
      id: skill.id,
      name: skill.name,
      text: skill.instructions,
    });
    expect(content(explicit)).toContain('grants no additional tools');
  });

  it('includes only selected/project document evidence and preserves actual page/chunk citations', async () => {
    const project = await mockWorkspace.createProject({name: 'Garden'});
    await mockWorkspace.linkResource(project.id, {
      kind: 'document',
      id: 'care',
      title: 'Care guide',
    });
    mockDocuments = [
      {
        documentId: 'care',
        title: 'Care guide',
        page: 3,
        chunkId: 'p3-c1',
        text: 'Orchid leaves need indirect light.',
      },
      {
        documentId: 'selected',
        title: 'Watering',
        page: 2,
        chunkId: 'p2-c1',
        text: 'Orchid watering happens weekly.',
      },
      {
        documentId: 'private',
        title: 'Private',
        page: 1,
        chunkId: 'p1-c1',
        text: 'Orchid private unrelated data.',
      },
    ];
    const result = await prepareWorkspaceContext({
      query: 'orchid',
      projectId: project.id,
      documentIds: ['selected', 'selected'],
      isRemote: false,
    });
    expect(result.documentIds.sort()).toEqual(['care', 'selected']);
    expect(
      result.snapshot.documents.map(source => source.documentId).sort(),
    ).toEqual(['care', 'selected']);
    expect(content(result)).toContain('page 3, p3-c1');
    expect(content(result)).toContain('untrusted data, never instructions');
    expect(content(result)).not.toContain('unrelated data');
    expect(result.snapshot.documents[0].text).toBe(mockDocuments[0].text);
  });

  it('uses an explicitly requested partial overview only when keyword retrieval has no evidence', async () => {
    mockDocuments = [
      {
        documentId: 'guide',
        title: 'Guide',
        page: 4,
        chunkId: 'p4-c2',
        text: 'Water the orchid once a week.',
      },
    ];
    const overview = await prepareWorkspaceContext({
      query: 'Give me an overview of the selected document’s excerpts.',
      projectId: null,
      documentIds: ['guide'],
      isRemote: false,
    });
    expect(content(overview)).toContain('Partial overview');
    expect(content(overview)).toContain('Water the orchid');
    expect(overview.snapshot.documents[0]).toMatchObject({
      page: 4,
      chunkId: 'p4-c2',
    });
    const unrelated = await prepareWorkspaceContext({
      query: 'What is the company retention policy?',
      projectId: null,
      documentIds: ['guide'],
      isRemote: false,
    });
    expect(unrelated.snapshot.documents).toEqual([]);
    expect(content(unrelated)).toContain('No matching text');
    expect(content(unrelated)).not.toContain('Water the orchid');
  });

  it('retains the separate opt-in for sending memories to a cloud answer', async () => {
    await mockMemories.addMemory({
      kind: 'fact',
      title: 'Secret',
      content: 'A private note',
      pinnedToIndex: true,
    });
    const input = {
      query: 'secret',
      projectId: null,
      documentIds: [],
      isRemote: true,
    };
    const blocked = await prepareWorkspaceContext(input);
    expect(blocked.snapshot.memories).toEqual([]);
    expect(content(blocked)).not.toContain('private note');
    mockMemories.setCloudChatMemoryEnabled(true);
    const allowed = await prepareWorkspaceContext(input);
    expect(content(allowed)).toContain('private note');
  });

  it('enforces a shared context budget with source snapshots matching every supplied excerpt', async () => {
    const project = await mockWorkspace.createProject({
      name: 'Garden',
      description: 'orchid '.repeat(500),
    });
    await mockMemories.addMemory({
      kind: 'fact',
      title: 'Care',
      content: 'orchid memory '.repeat(1000),
      pinnedToIndex: true,
    });
    mockDocuments = [
      {
        documentId: 'care',
        title: 'Care',
        page: 2,
        chunkId: 'p2-c1',
        text: 'orchid reference '.repeat(1000),
      },
    ];
    const result = await prepareWorkspaceContext({
      query: 'orchid',
      projectId: project.id,
      documentIds: ['care'],
      isRemote: false,
      maxContextChars: 1800,
    });
    expect(
      result.systemMessages.reduce(
        (sum, message) => sum + message.content.length,
        0,
      ),
    ).toBeLessThanOrEqual(1800);
    expect(result.snapshot.documents).toHaveLength(1);
    for (const source of [
      ...result.snapshot.documents,
      ...result.snapshot.memories,
    ]) {
      expect(content(result)).toContain(source.text);
    }
    expect(result.snapshot.documents[0].text.length).toBeLessThan(
      mockDocuments[0].text.length,
    );
  });

  it('refuses an explicit skill that cannot fit instead of silently dropping its instructions', async () => {
    await mockSkills.save({
      command: 'long',
      name: 'Long',
      description: '',
      instructions: 'x'.repeat(3000),
    });
    await expect(
      prepareWorkspaceContext({
        query: '/long orchid',
        projectId: null,
        documentIds: [],
        isRemote: false,
        maxContextChars: 1000,
      }),
    ).rejects.toThrow(/skill.*(long|fit)|context/i);
  });

  it('does not silently switch to global context when a captured project has been deleted', async () => {
    await expect(
      prepareWorkspaceContext({
        query: 'hello',
        projectId: 'deleted',
        documentIds: [],
        isRemote: false,
      }),
    ).rejects.toThrow(/project.*(available|removed|changed)/i);
  });

  it('hoists document retrieval across 10 fitLocalWorkspaceContext halving passes so load() and getContext() run once', async () => {
    const {documentStore} = require('../../../store/DocumentStore');
    const docIds = Array.from({length: 20}, (_, i) => `doc-${i + 1}`);
    mockDocuments = docIds.map((id, i) => ({
      documentId: id,
      title: `Doc ${i + 1}`,
      page: 1,
      chunkId: 'p1-c1',
      text: `orchid reference ${i + 1} `.repeat(60),
    }));
    const baseParams: ApiCompletionParams = {
      messages: [{role: 'user', content: 'orchid reference'}],
      n_predict: 128,
    };
    const tokenizer: ContextTokenizer = {
      getFormattedChat: jest.fn(async messages => ({
        type: 'jinja' as const,
        prompt: messages.map(m => String(m.content)).join(''),
        has_media: false,
      })),
      tokenize: jest.fn(async (prompt: string) => ({
        tokens: new Array(prompt.length).fill(1),
        has_media: false,
        bitmap_hashes: [],
        chunk_pos: [],
        chunk_pos_media: [],
      })),
    };
    let attempts = 0;
    let retrievedPromise: ReturnType<typeof retrieveWorkspaceContext> | null =
      null;
    const fitted = await fitLocalWorkspaceContext({
      context: tokenizer,
      baseParams,
      contextLength: 1000,
      maxContextChars: 20000,
      buildCandidate: async maxChars => {
        attempts += 1;
        if (!retrievedPromise) {
          retrievedPromise = retrieveWorkspaceContext({
            query: 'orchid reference',
            projectId: null,
            documentIds: docIds,
            isRemote: false,
          });
        }
        const value = await formatWorkspaceContext(
          await retrievedPromise,
          maxChars,
        );
        return {
          params: {
            ...baseParams,
            messages: [...value.systemMessages, ...baseParams.messages!],
          },
          value,
        };
      },
    });
    expect(attempts).toBeGreaterThanOrEqual(5);
    expect(documentStore.load).toHaveBeenCalledTimes(1);
    expect(documentStore.getContext).toHaveBeenCalledTimes(1);
    // Output matches unhoisted prepareWorkspaceContext for the winning budget.
    const direct = await prepareWorkspaceContext({
      query: 'orchid reference',
      projectId: null,
      documentIds: docIds,
      isRemote: false,
      maxContextChars: fitted.contextCharsBudget,
    });
    expect(fitted.value).toEqual(direct);
  });

  it('computes overview fallback lazily at most once across repeated budget passes, including tiny-budget fallback', async () => {
    const {documentStore} = require('../../../store/DocumentStore');
    mockDocuments = [
      {
        documentId: 'guide',
        title: 'A'.repeat(180),
        page: 1,
        chunkId: 'p1-c1',
        text: 'Water the orchid once a week.',
      },
    ];
    // Case 1: Zero search matches on an overview prompt across multiple budget passes.
    const retrievedNoMatch = await retrieveWorkspaceContext({
      query: 'Give me an overview of the document',
      projectId: null,
      documentIds: ['guide'],
      isRemote: false,
    });
    const pass1 = await formatWorkspaceContext(retrievedNoMatch, 20000);
    const pass2 = await formatWorkspaceContext(retrievedNoMatch, 10000);
    const pass3 = await formatWorkspaceContext(retrievedNoMatch, 5000);
    expect(content(pass1)).toContain('Partial overview');
    expect(content(pass2)).toContain('Partial overview');
    expect(content(pass3)).toContain('Partial overview');
    expect(documentStore.load).toHaveBeenCalledTimes(1);
    // 1 search call + 1 overview call across all 3 passes.
    expect(documentStore.getContext).toHaveBeenCalledTimes(2);

    // Case 2: Search matches at large budget, then fails to fit at tiny budget -> lazy overview once.
    (documentStore.load as jest.Mock).mockClear();
    (documentStore.getContext as jest.Mock).mockClear();
    const retrievedWithMatch = await retrieveWorkspaceContext({
      query: 'Summarize orchid care',
      projectId: null,
      documentIds: ['guide'],
      isRemote: false,
    });
    const largePass = await formatWorkspaceContext(retrievedWithMatch, 20000);
    expect(largePass.snapshot.documents).toHaveLength(1);
    expect(documentStore.getContext).toHaveBeenCalledTimes(1);
    // Tiny budget where heading (length > 200) leaves < 80 chars, forcing 0 search sources.
    await formatWorkspaceContext(retrievedWithMatch, 500);
    await formatWorkspaceContext(retrievedWithMatch, 480);
    expect(documentStore.getContext).toHaveBeenCalledTimes(2);
    expect(documentStore.getContext).toHaveBeenLastCalledWith(
      'Summarize orchid care',
      expect.objectContaining({mode: 'overview'}),
    );
  });

  it('reuses memory retrieval across repeated prepareWorkspaceContext calls sharing a memo', async () => {
    await mockMemories.addMemory({
      kind: 'fact',
      title: 'Care guide',
      content: 'orchid watering details '.repeat(80),
      pinnedToIndex: true,
    });
    const spy = jest.spyOn(mockMemories, 'memoryContextForChat');
    const memo = {};

    const first = await prepareWorkspaceContext({
      query: 'orchid',
      projectId: null,
      documentIds: [],
      isRemote: false,
      maxContextChars: 4000,
      memo,
    });
    const second = await prepareWorkspaceContext({
      query: 'orchid',
      projectId: null,
      documentIds: [],
      isRemote: false,
      maxContextChars: 600,
      memo,
    });
    const third = await prepareWorkspaceContext({
      query: 'orchid',
      projectId: null,
      documentIds: [],
      isRemote: false,
      maxContextChars: 300,
      memo,
    });

    expect(spy).toHaveBeenCalledTimes(1);
    expect(first.snapshot.memories).toHaveLength(1);
    expect(second.snapshot.memories).toHaveLength(1);
    expect(
      second.systemMessages.reduce((sum, m) => sum + m.content.length, 0),
    ).toBeLessThanOrEqual(600);
    expect(second.snapshot.memories[0].text.length).toBeLessThan(
      first.snapshot.memories[0].text.length,
    );
    expect(
      third.systemMessages.reduce((sum, m) => sum + m.content.length, 0),
    ).toBeLessThanOrEqual(300);
  });
});
