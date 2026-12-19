import {LocalCompletionEngine} from '../../../api/completionEngines';
import {answerPrivately} from '../answer';
import {findSources, personalScope, searchWords} from '../privateRecall';
import type {WorkspaceLink, WorkspaceTask} from '../../workspace/types';
import type {DocumentRecord} from '../../documents/types';

const text = 'The cabin deposit is $320. Pay on January 12.';
const book = {notes: [{id: 'n', text, updated: 5}], saved: []};
const task = {
  id: 't',
  projectId: null,
  status: 'todo',
  title: 'Call cabin owner',
  updatedAt: 4,
} as WorkspaceTask;
const workspace = {
  loaded: true,
  error: null,
  tasks: [task],
  resources: [] as WorkspaceLink[],
};
const files = ['personal', 'secret'].map(
  id =>
    ({id, title: 'Booking', createdAt: 1, status: 'ready'}) as DocumentRecord,
);
const scope = personalScope(book, workspace, files);
const question = 'What did we decide about the cabin deposit?';
const sources = findSources(scope, searchWords(question), []);

it('finds the passage containing a fact deep in a long note and suppresses copies', () => {
  const long = {
    id: 'long',
    text: 'Background. '.repeat(240) + text,
    updated: 8,
  };
  const items = personalScope(
    {notes: [long, {...long, id: 'copy'}], saved: []},
    workspace,
    [],
  );
  expect(searchWords(question)).toBe('cabin deposit');
  const result = findSources(items, searchWords(question), []);
  expect(result).toHaveLength(1);
  expect(result[0].excerpt).toContain(text);
  expect(result[0].excerpt.length).toBeLessThanOrEqual(360);
  expect(findSources(scope, searchWords('what did I say?'), [])).toEqual([]);
  expect(findSources(scope, 'basil', [])).toEqual([]);
  expect(findSources(scope, '#cabin', [])).toEqual([]);
});
it('keeps personal tasks and allowed pages, rejecting project data even after asynchronous reads', () => {
  const other = {
    ...workspace,
    resources: [{kind: 'document', id: 'secret'} as WorkspaceLink],
    tasks: [
      task,
      {...task, projectId: 'p'},
      {...task, source: {kind: 'meeting', id: 's', title: 'restricted'}},
      {...task, status: 'done'},
    ] as WorkspaceTask[],
  };
  const allowed = personalScope(book, other, files);
  expect(allowed.items.map(i => i.key)).toEqual(['Note:n', 'Task:t']);
  expect(allowed.documents.map(d => d.id)).toEqual(['personal']);
  const pages = files.map(d => ({
    documentId: d.id,
    chunkId: 'part',
    title: d.title,
    page: 8,
    text: d.id + ' cabin deposit $320',
  }));
  const hits = findSources(allowed, 'cabin deposit', pages);
  expect(hits.map(h => h.item.id)).toEqual(['n', 'personal']);
  expect(hits[1].page).toBe(8);
  for (const condition of [{loaded: false}, {error: 'failed'}]) {
    const restricted = personalScope(book, {...other, ...condition}, files);
    expect(restricted.documents).toEqual([]);
    expect(restricted.items.map(i => i.key)).toEqual(['Note:n']);
  }
});
it('can recover an offline semantic match without mixing in broad subject suggestions', () => {
  const items = personalScope(
    {notes: [{id: 'x', text: 'Book flights to Tokyo', updated: 2}], saved: []},
    workspace,
    [],
  );
  expect(findSources(items, 'vacation', [])).toHaveLength(0);
  expect(
    findSources(items, 'vacation', [], new Map([['Note:x', 0.72]]))[0].excerpt,
  ).toMatch(/Tokyo/);
});

const answer = {answer: 'It is $320.', quote: 'deposit is $320', source: 1};
function local(response: unknown = answer) {
  const completion = jest
    .fn()
    .mockResolvedValue({text: JSON.stringify(response)});
  const stopCompletion = jest.fn().mockResolvedValue(undefined);
  const engine = new LocalCompletionEngine({completion, stopCompletion} as any);
  const target = {
    engine,
    key: 'phone',
    label: 'private',
    isRemote: false,
    inputBytes: 1000,
  };
  const release = jest.fn();
  const runtime = {
    acquire: jest.fn(() => release),
    resolve: () => target,
    isCurrent: jest.fn(() => true),
  };
  return {runtime, completion, target, release, stopCompletion};
}
const ask = (r: ReturnType<typeof local>) =>
  answerPrivately(r.runtime, question, sources, new AbortController().signal);
it('only sends the question and selected text to the local engine with no tools', async () => {
  const r = local();
  expect(await ask(r)).toEqual(answer);
  const {messages, tools} = r.completion.mock.calls[0][0];
  expect(tools).toBeUndefined();
  expect(JSON.parse(messages[1].content)).toEqual({
    question,
    excerpts: [{source: 1, text}],
  });
  expect(r.release).toHaveBeenCalledTimes(1);
});
it('never runs a connected, mismatched, retired, or over-budget engine', async () => {
  for (const patch of [
    {isRemote: true},
    {engine: {completion: jest.fn()}},
    {inputBytes: 5},
  ]) {
    const r = local();
    Object.assign(r.target, patch);
    expect(await ask(r)).toBeUndefined();
    expect(r.runtime.acquire).not.toHaveBeenCalled();
    expect(r.completion).not.toHaveBeenCalled();
  }
  const r = local();
  r.target.engine.retire();
  expect(await ask(r)).toBeUndefined();
  expect(r.completion).not.toHaveBeenCalled();
});
it.each([
  {source: 0},
  {source: 2},
  {quote: 'a made up fact'},
  {answer: 'Pay $32.'},
  {answer: 'Pay $32.', quote: 'deposit is $32'},
  {answer: ''},
])('rejects an unsupported result %j', async patch => {
  const r = local({...answer, ...patch});
  expect(await ask(r)).toBeUndefined();
  expect(r.release).toHaveBeenCalledTimes(1);
});
it('cancels work on dismissal and drops late results from a changed model', async () => {
  const r = local();
  const controller = new AbortController();
  const pending = answerPrivately(
    r.runtime,
    question,
    sources,
    controller.signal,
  );
  controller.abort();
  expect(await pending).toBeUndefined();
  expect(r.stopCompletion).toHaveBeenCalledTimes(1);
  expect(r.release).toHaveBeenCalledTimes(1);
  const other = local();
  other.runtime.isCurrent.mockReturnValueOnce(true).mockReturnValue(false);
  expect(await ask(other)).toBeUndefined();
});

it('answers everyday questions with the actual deadline and the original quote', () => {
  expect(
    findSources(scope, searchWords('How much was the deposit?'), [])[0].excerpt,
  ).toBe(text);
  const appointment = {
    ...task,
    title: 'Dentist',
    dueAt: new Date(2027, 0, 12, 9, 30).getTime(),
  };
  const withDates = personalScope(
    book,
    {...workspace, tasks: [appointment]},
    [],
  );
  const matches = findSources(
    withDates,
    searchWords('When is my dentist?'),
    [],
  );
  expect(matches[0].excerpt).toBe('Due 2027-01-12 09:30 · Dentist');
});
