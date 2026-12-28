import {AppState} from 'react-native';
import React from 'react';
import {act, fireEvent, render, waitFor} from '@testing-library/react-native';
import {Notebook} from '../Notebook';
import {
  keepKnotPreview,
  knotPreviewUri,
} from '../../../services/share/previews';
import native from '../../../specs/NativeShareInbox';
import {interests} from '../../../services/interests/store';
import {semanticScores} from '../../../services/memory/semanticPack';
import {deepLinkStore} from '../../../store/DeepLinkStore';

const initialState = AppState.currentState;
beforeEach(() => {
  AppState.currentState = 'active';
});
afterEach(() => {
  AppState.currentState = initialState;
});
jest.mock('../../../specs/NativeShareInbox', () => ({
  __esModule: true,
  default: {
    listKnotPreviews: jest.fn().mockResolvedValue([]),
    saveKnotPreview: jest.fn((_share: string, id: string) =>
      Promise.resolve('file:///private/knot-previews/' + id + '/preview.jpg'),
    ),
    knotPreviewLayout: jest.fn().mockResolvedValue(
      JSON.stringify({
        width: 130,
        height: 220,
        boxes: [['warbler', 30, 75, 43, 20]],
      }),
    ),
    removeKnotPreview: jest.fn().mockResolvedValue(undefined),
  },
}));
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({navigate: mockNavigate}),
}));
jest.mock('../../../services/memory/semanticPack', () => ({
  semanticScores: jest.fn(),
}));
jest.mock('../../ThreadHome/useThreadActivity', () => ({
  useThreadActivity: () => ({
    tasks: [{id: 'p', title: 'Renew passport', updatedAt: 100}],
    meetings: [],
  }),
}));
jest.mock('../../../store/WorkspaceStore', () => ({
  workspaceStore: {resources: [], projects: [], loaded: true},
}));
jest.mock('../../../store/MemoryStore', () => ({
  memoryStore: {
    memories: [
      {
        id: 'm',
        title: 'Basil likes sun',
        content: 'Memory only',
        scope: 'global',
        updatedAt: 40,
      },
      {
        id: 'restricted',
        title: 'Basil project',
        content: 'Confidential',
        scope: 'project:p',
        updatedAt: 40,
      },
    ],
  },
}));
const notes = [
  {id: '1', text: 'Water the basil #garden', updated: 6},
  {id: '2', text: 'Sow tomatoes #garden', updated: 5},
  {id: '3', text: 'Cheap flights to Tokyo', updated: 4},
];
beforeEach(async () => {
  jest.clearAllMocks();
  await interests.load();
  await interests.update({notes, saved: []});
});
afterEach(() => {
  deepLinkStore.clearPendingMessage();
});
it('filters an automatic collection, follows a connection, and edits in place', async () => {
  const view = render(<Notebook />);
  expect(view.queryByText('Edit')).toBeNull();
  fireEvent.press(view.getByText('#garden · 2'));
  expect(view.queryByText(notes[2].text)).toBeNull();
  fireEvent.press(view.getByText(notes[0].text));
  expect(view.getByText('Related')).toBeTruthy();
  expect(view.getByText('Basil likes sun')).toBeTruthy();
  expect(view.queryByText('Basil project')).toBeNull();
  fireEvent.press(view.getAllByText(notes[1].text)[1]);
  fireEvent.press(view.getByText('Edit'));
  fireEvent.changeText(view.getByLabelText('Edit note'), 'Updated #garden');
  await act(async () => {
    fireEvent.press(view.getByText('Update note'));
  });
  expect(interests.data.notes[0].text).toBe('Updated #garden');
  expect(view.queryAllByLabelText('Edit note').length).toBe(0);
  expect(interests.data.notes[0]).toMatchObject({
    id: '2',
    text: 'Updated #garden',
  });
});
it('keeps memory records out of the editable chat handoff', () => {
  const view = render(<Notebook />);
  fireEvent.changeText(
    view.getByPlaceholderText('Search notes, #tags, stories and titles'),
    'basil',
  );
  expect(view.getByText('Basil likes sun')).toBeTruthy();
  fireEvent.press(view.getByText('Ask about top 1'));
  expect(mockNavigate).toHaveBeenCalledWith('Chat');
  expect(deepLinkStore.pendingMessage).toContain(notes[0].text);
  expect(deepLinkStore.pendingMessage).not.toContain('Basil likes sun');
  expect(deepLinkStore.pendingMessage).not.toContain('Memory only');
});
it('opens the resurfaced note directly and offers the related task', async () => {
  const clear = jest.fn();
  const view = render(<Notebook reviewId="3" onReviewed={clear} />);
  expect(clear).toHaveBeenCalled();
  expect(view.getByText('Edit')).toBeTruthy();
  fireEvent.press(view.getAllByText('Renew passport')[1]);
  expect(mockNavigate).toHaveBeenCalledWith('Projects', {taskId: 'p'});
});
it('ignores stale similarity results and excludes restricted records before embedding', async () => {
  let finish!: (value: Map<string, number>) => void;
  jest
    .mocked(semanticScores)
    .mockImplementationOnce(
      () =>
        new Promise(resolve => {
          finish = resolve;
        }),
    )
    .mockResolvedValueOnce(new Map([['Note:3', 0.62]]));
  const view = render(<Notebook />);
  const search = view.getByPlaceholderText(
    'Search notes, #tags, stories and titles',
  );
  fireEvent.changeText(search, 'potting');
  await waitFor(() => expect(semanticScores).toHaveBeenCalled());
  const [, candidates, active] = jest.mocked(semanticScores).mock.calls[0];
  expect(candidates.some(c => c.text.includes('Confidential'))).toBe(false);
  fireEvent.changeText(search, 'journey');
  expect(active?.()).toBe(false);
  await act(async () => finish(new Map([['Note:1', 0.9]])));
  expect(view.queryByText(notes[0].text)).toBeNull();
  expect(await view.findByText(notes[2].text)).toBeTruthy();
  expect(view.getByText(/Similar meaning/)).toBeTruthy();
});
it('does not start an embedding job from a background screen', async () => {
  AppState.currentState = 'background';
  jest.useFakeTimers();
  try {
    const view = render(<Notebook />);
    fireEvent.changeText(
      view.getByPlaceholderText('Search notes, #tags, stories and titles'),
      'Tokyo',
    );
    act(() => jest.advanceTimersByTime(600));
    expect(semanticScores).not.toHaveBeenCalled();
    expect(view.getByText(notes[2].text)).toBeTruthy();
    view.unmount();
  } finally {
    jest.useRealTimers();
  }
});

it('opens a reviewed screenshot, highlights local words, and discards the image when the note goes', async () => {
  const id = '12345678-1234-1234-1234-123456789abc';
  const text = 'A yellow warbler';
  await keepKnotPreview('12345678-1234-1234-1234-123456789abd', id, text, () =>
    interests.capture(text, id),
  );
  expect(interests.data.notes[0]).toEqual({
    id,
    text,
    updated: expect.any(Number),
  });
  const view = render(<Notebook />);
  fireEvent.press(view.getByText('Saved images · 1'));
  expect(view.queryByText(notes[0].text)).toBeNull();
  expect(view.getByText(text)).toBeTruthy();
  fireEvent.changeText(
    view.getByPlaceholderText('Search notes, #tags, stories and titles'),
    'warbler',
  );
  fireEvent.press(view.getByText(text));
  expect(await view.findByText('Text match · on this phone')).toBeTruthy();
  fireEvent.press(view.getByLabelText('Enlarge image preview'));
  expect(view.getByLabelText('Shrink image preview')).toBeTruthy();
  fireEvent.press(view.getByText('Discuss'));
  expect(deepLinkStore.pendingMessage).toContain(text);
  expect(deepLinkStore.pendingMessage).not.toContain('preview.jpg');
  view.unmount();
  await interests.update({notes});
  expect(native!.removeKnotPreview).toHaveBeenCalledWith(id);
  expect(knotPreviewUri(id)).toBeUndefined();
});

it('keeps historical notes browsable but excludes them from a current chat handoff', async () => {
  await interests.update({
    living: {
      questions: [],
      history: [
        {
          label: '#garden',
          at: 8,
          from: {key: 'Note:1', updated: 6},
          action: 'replace',
          to: {key: 'Note:2', updated: 5},
        },
      ],
    },
  });
  const view = render(<Notebook />);
  fireEvent.changeText(
    view.getByPlaceholderText('Search notes, #tags, stories and titles'),
    '#garden',
  );
  expect(view.getByText(notes[0].text)).toBeTruthy();
  expect(view.getByText(/Earlier/)).toBeTruthy();
  fireEvent.press(view.getByText('Ask about top 1'));
  expect(deepLinkStore.pendingMessage).toContain(notes[1].text);
  expect(deepLinkStore.pendingMessage).not.toContain(notes[0].text);
});
