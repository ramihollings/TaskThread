import React from 'react';
import {AppState, Platform} from 'react-native';
import {writeFile} from '@dr.pogodin/react-native-fs';
import {saveDocuments} from '@react-native-documents/picker';
import {act, fireEvent, render, waitFor} from '@testing-library/react-native';
import {LocalCompletionEngine} from '../../../api/completionEngines';
import {interests} from '../../../services/interests/store';
import {semanticScores} from '../../../services/memory/semanticPack';
import {documentStore} from '../../../store/DocumentStore';
import {summaryRuntime} from '../../../store/MeetingStore';
import {chatSessionStore} from '../../../store';
import {deepLinkStore} from '../../../store/DeepLinkStore';
import {ThreadHomeScreen} from '../ThreadHomeScreen';

const mockNavigate = jest.fn();
jest.mock('@react-native-documents/picker', () => ({
  ...jest.requireActual('@react-native-documents/picker'),
  saveDocuments: jest.fn(),
}));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({navigate: mockNavigate}),
}));
jest.mock('../../../components/ThreadAvatar', () => ({
  ThreadAvatar: () => null,
  ThreadCustomizationSheet: () => null,
  useThreadAvatarState: () => ({aiState: 'IDLE'}),
  useThreadAvatarConfig: () => ({config: {}, updateConfig: jest.fn()}),
}));
jest.mock('../useThreadActivity', () => ({
  useThreadActivity: () => ({tasks: [], meetings: []}),
}));
jest.mock('../../../services/memory/semanticPack', () => ({
  semanticScores: jest.fn(),
}));
jest.mock('../../../store/WorkspaceStore', () => ({
  workspaceStore: {
    loaded: true,
    error: null,
    projects: [],
    tasks: [
      {
        id: 'task',
        title: 'Check cabin payment',
        projectId: null,
        status: 'todo',
        updatedAt: 6,
      },
      {
        id: 'private',
        title: 'Cabin plan for a client',
        projectId: 'client',
        status: 'todo',
        updatedAt: 6,
      },
    ],
    resources: [{kind: 'document', id: 'private-doc', projectId: 'client'}],
  },
}));
jest.mock('../../../store/DocumentStore', () => ({
  documentStore: {
    loaded: true,
    documents: [
      {
        id: 'personal-doc',
        status: 'ready',
        title: 'Cabin invoice',
        createdAt: 3,
      },
      {
        id: 'private-doc',
        title: 'Cabin proposal',
        status: 'ready',
        createdAt: 4,
      },
    ],
    repository: {search: jest.fn()},
  },
}));
const original = AppState.currentState;
const note = 'The cabin deposit is $320.';
const question = 'What was the cabin deposit?';
const books = [{id: 'a', text: note, updated: 3}];

beforeEach(async () => {
  jest.clearAllMocks();
  AppState.currentState = 'active';
  await interests.load();
  await interests.update({notes: books, saved: []});
  jest.mocked(documentStore.repository.search).mockResolvedValue([
    {
      documentId: 'personal-doc',
      title: 'Cabin invoice',
      page: 7,
      text: 'Cabin deposit due in January.',
      chunkId: 'p7',
    },
    {
      documentId: 'private-doc',
      title: 'Cabin proposal',
      page: 1,
      text: 'Cabin deposit confidential',
      chunkId: 'p1',
    },
  ]);
});
afterEach(() => {
  AppState.currentState = original;
  jest.restoreAllMocks();
});
async function saveUntagged(page: ReturnType<typeof render>) {
  await act(async () => fireEvent.press(page.getByText('Review knot')));
  fireEvent.changeText(page.getByLabelText('Thread'), '');
  await act(async () => fireEvent.press(page.getByText('Save to Notebook')));
}

it('saves from Home, resurfaces one related note and opens it by ID', async () => {
  const page = render(<ThreadHomeScreen />);
  fireEvent.changeText(
    page.getByTestId('home-draft'),
    'Bring blankets to the cabin',
  );
  await saveUntagged(page);
  expect(interests.data.notes[0].text).toBe('Bring blankets to the cabin');
  expect(page.getByText('Related note · cabin')).toBeTruthy();
  fireEvent.press(page.getByText(note));
  expect(mockNavigate).toHaveBeenCalledWith('Workspace', {
    section: 'notebook',
    reviewId: 'a',
  });
  expect(semanticScores).not.toHaveBeenCalled();
});
it('finds passages only after Ask, without using connected AI or putting the question into chat', async () => {
  const completion = jest.fn();
  jest.spyOn(summaryRuntime, 'resolve').mockReturnValue({
    isRemote: true,
    engine: {completion, stopCompletion: jest.fn()},
    key: 'cloud',
    label: 'connected',
    inputBytes: 5000,
  });
  const page = render(<ThreadHomeScreen />);
  const field = page.getByTestId('home-draft');
  fireEvent.changeText(field, question);
  expect(documentStore.repository.search).not.toHaveBeenCalled();
  expect(page.queryByText(note)).toBeNull();
  fireEvent.press(page.getByText('Ask privately'));
  expect(page.getByText(note)).toBeTruthy();
  await waitFor(() => expect(page.getByText('Open page 7')).toBeTruthy());
  expect(documentStore.repository.search).toHaveBeenCalledWith(
    'cabin deposit',
    {limit: 4, documentIds: ['personal-doc']},
  );
  expect(page.queryByText(/confidential/)).toBeNull();
  expect(JSON.stringify(jest.mocked(semanticScores).mock.calls)).not.toContain(
    'client',
  );
  expect(page.queryByText('Answer on device')).toBeNull();
  expect(completion).not.toHaveBeenCalled();
  expect(chatSessionStore.resetActiveSession).not.toHaveBeenCalled();
  expect(deepLinkStore.pendingMessage).toBeFalsy();
  fireEvent.press(page.getByText('Open page 7'));
  expect(mockNavigate).toHaveBeenCalledWith('Documents', {
    documentId: 'personal-doc',
    page: 7,
  });
  fireEvent.press(page.getAllByText('Draft task')[0]);
  expect(mockNavigate).toHaveBeenCalledWith('Projects', {
    createTask: true,
    projectId: null,
    taskTitle: note,
  });
  fireEvent.changeText(field, 'Where did I park?');
  expect(page.queryByText(note)).toBeNull();
  expect(page.queryByText('Open page 7')).toBeNull();
});
it('answers on explicit request, shows the quoted evidence and drops the answer after deletion', async () => {
  const completion = jest.fn().mockResolvedValue({
    text: JSON.stringify({
      answer: 'The deposit is $320.',
      source: 1,
      quote: 'deposit is $320',
    }),
  });
  const engine = new LocalCompletionEngine({completion} as any);
  jest.spyOn(summaryRuntime, 'resolve').mockReturnValue({
    isRemote: false,
    engine,
    key: 'phone',
    label: 'Local',
    inputBytes: 5000,
  });
  jest.spyOn(summaryRuntime, 'acquire').mockReturnValue(jest.fn());
  const page = render(<ThreadHomeScreen />);
  fireEvent.changeText(page.getByTestId('home-draft'), question);
  fireEvent.press(page.getByText('Ask privately'));
  const button = await page.findByText('Answer on device');
  expect(completion).not.toHaveBeenCalled();
  await act(async () => fireEvent.press(button));
  expect(page.getByText('The deposit is $320.')).toBeTruthy();
  expect(page.getByText(/Check source 1/)).toBeTruthy();
  expect(completion).toHaveBeenCalledTimes(1);
  await act(async () => interests.update({notes: []}));
  expect(page.queryByText('The deposit is $320.')).toBeNull();
  expect(page.queryByText(note)).toBeNull();
  fireEvent.press(page.getByText('Done'));
  expect(page.getByTestId('home-draft').props.value).toBe('');
});
it('turns the first save into a private lookup without needing model setup', async () => {
  await interests.update({notes: []});
  const page = render(<ThreadHomeScreen />);
  fireEvent.changeText(
    page.getByTestId('home-draft'),
    'Lisbon street food tour.',
  );
  await saveUntagged(page);
  fireEvent.press(page.getByText('Find more about “lisbon”'));
  expect(page.getByText('From your own sources')).toBeTruthy();
  expect(page.getByText('Lisbon street food tour.')).toBeTruthy();
  expect(mockNavigate).not.toHaveBeenCalled();
});
it('uses the real notes for a comparison and waits for a tap before drafting a task', async () => {
  await interests.update({
    notes: [{id: 'a', updated: 10, text: 'Florence check-in ends at 4 pm.'}],
  });
  const page = render(<ThreadHomeScreen />);
  fireEvent.changeText(
    page.getByTestId('home-draft'),
    'Florence arrival 4:35 pm.',
  );
  await saveUntagged(page);
  expect(page.getByText(/35 min after/)).toBeTruthy();
  expect(page.getByText('Earlier note')).toBeTruthy();
  expect(mockNavigate).not.toHaveBeenCalled();
  fireEvent.press(page.getByText('Draft task'));
  expect(mockNavigate).toHaveBeenCalledWith(
    'Projects',
    expect.objectContaining({
      createTask: true,
      taskTitle: expect.stringContaining('late check-in'),
    }),
  );
});
it('asks me to review competing quotes instead of guessing which one applies', async () => {
  await interests.update({
    notes: [
      {id: 'a', updated: 10, text: 'Studio quote is $100.'},
      {id: 'b', updated: 20, text: 'Studio quote is $150.'},
    ],
  });
  const page = render(<ThreadHomeScreen />);
  fireEvent.changeText(
    page.getByTestId('home-draft'),
    'Studio budget is $125.',
  );
  await saveUntagged(page);
  expect(page.queryByText(/over budget|under budget/)).toBeNull();
  fireEvent.press(page.getByText('Which “studio” note is current?'));
  expect(page.getByText('Studio quote is $100.')).toBeTruthy();
  expect(page.getByText('Studio quote is $150.')).toBeTruthy();
});
it('invites the missing detail, prefills a second note and waits for confirmation', async () => {
  await interests.update({notes: []});
  const page = render(<ThreadHomeScreen />);
  const field = page.getByTestId('home-draft');
  fireEvent.changeText(field, 'Studio budget is $1,200.');
  await saveUntagged(page);
  fireEvent.press(page.getByText('Do you have a quote to compare?'));
  expect(field.props.value).toBe('Studio quote is $');
  expect(interests.data.notes).toHaveLength(1);
  fireEvent.changeText(field, field.props.value + '1,450.');
  await saveUntagged(page);
  expect(interests.data.notes).toHaveLength(2);
  expect(page.getByText('The quote is $250 over budget.')).toBeTruthy();
});

it('takes one approved Android search result to the file picker without the other matches or private question', async () => {
  const platform = Platform.OS;
  Platform.OS = 'android';
  try {
    jest
      .mocked(saveDocuments)
      .mockResolvedValueOnce([
        {uri: 'content://test-copy', name: 'sample.json', error: null},
      ]);
    const page = render(<ThreadHomeScreen />);
    fireEvent.changeText(page.getByTestId('home-draft'), question);
    fireEvent.press(page.getByText('Ask privately'));
    fireEvent.press(await page.findByText('Choose excerpts for an agent'));
    expect(page.queryByText(/confidential/)).toBeNull();
    expect(page.getByText('Save selected (0)')).toBeDisabled();
    fireEvent.press(page.getByRole('checkbox', {name: /Page 7/}));
    fireEvent.press(page.getByRole('switch', {name: /Needs verification/}));
    expect(saveDocuments).not.toHaveBeenCalled();
    await act(async () => fireEvent.press(page.getByText('Save selected (1)')));
    const file = jest
      .mocked(writeFile)
      .mock.calls.find(([path]) => path.endsWith('.json'));
    expect(file).toBeDefined();
    const data = JSON.parse(file![1]);
    expect(data.entries).toEqual([
      {
        kind: 'Document',
        page: 7,
        date: expect.any(String),
        excerpt: 'Cabin deposit due in January.',
        needsReview: true,
      },
    ]);
    expect(Object.keys(data).sort()).toEqual(['entries', 'format']);
    expect(saveDocuments).toHaveBeenCalledTimes(1);
  } finally {
    Platform.OS = platform;
  }
});
