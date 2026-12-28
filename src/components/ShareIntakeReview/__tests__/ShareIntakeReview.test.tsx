import React from 'react';
import {Platform} from 'react-native';
import {fireEvent, render, waitFor} from '../../../../jest/test-utils';
import {ShareIntakeReview} from '../ShareIntakeReview';
import {
  dismissSharedItem,
  importSharedItem,
  readPendingShares,
  readSharedImage,
} from '../../../services/share/inbox';
import {workspaceStore} from '../../../store/WorkspaceStore';
import {inbox} from '../../../services/inbox/store';
jest.mock('../../../services/inbox/store', () => ({
  inbox: {
    load: jest.fn().mockResolvedValue(undefined),
    add: jest.fn().mockResolvedValue(true),
    notice: 'Inbox full. Remove a copy to retry.',
  },
}));
jest.mock('../../../store/WorkspaceStore', () => ({
  workspaceStore: {
    projects: [],
    load: jest.fn().mockResolvedValue(undefined),
    addTask: jest.fn().mockResolvedValue({id: 'task1'}),
  },
}));
jest.mock('../../ThreadAvatar', () => ({ThreadAvatar: () => null}));
jest.mock('../../../services/share/inbox', () => ({
  dismissSharedItem: jest.fn().mockResolvedValue(undefined),
  importSharedItem: jest.fn().mockResolvedValue(undefined),
  readPendingShares: jest.fn(),
  readSharedImage: jest.fn(),
}));
const item = {
  id: '12345678-1234-1234-1234-123456789abc',
  kind: 'text',
  name: 'Shared text',
  text: 'Original words',
  uri: '',
  type: 'text/plain',
  size: 14,
  error: '',
};
beforeEach(() => {
  jest.clearAllMocks();
  jest.replaceProperty(Platform, 'OS', 'android');
  (readPendingShares as jest.Mock).mockResolvedValue([item]);
});
afterEach(() => {
  jest.restoreAllMocks();
});
it('requires an explicit reviewed action before opening any draft', async () => {
  const navigate = jest.fn();
  const screen = render(<ShareIntakeReview navigate={navigate} />);
  await screen.findByText('Open editable draft', {}, {timeout: 10_000});
  expect(importSharedItem).not.toHaveBeenCalled();
  fireEvent.changeText(screen.getByLabelText('Shared text'), 'Reviewed words');
  (readPendingShares as jest.Mock).mockResolvedValue([]);
  fireEvent.press(screen.getByText('Open editable draft'));
  await waitFor(() =>
    expect(importSharedItem).toHaveBeenCalledWith(
      item,
      'Reviewed words',
      navigate,
    ),
  );
  await waitFor(() => expect(dismissSharedItem).toHaveBeenCalledWith(item.id));
}, 15_000);
it('keeps a failed import available for retry and does not discard the source', async () => {
  (importSharedItem as jest.Mock).mockRejectedValueOnce(
    new Error('Finish your current conversation first.'),
  );
  const screen = render(<ShareIntakeReview navigate={jest.fn()} />);
  await waitFor(() =>
    expect(screen.getByText('Open editable draft')).toBeTruthy(),
  );
  fireEvent.press(screen.getByText('Open editable draft'));
  await waitFor(() =>
    expect(
      screen.getByText('Finish your current conversation first.'),
    ).toBeTruthy(),
  );
  expect(dismissSharedItem).not.toHaveBeenCalled();
});
it('dismisses the temporary copy without importing its contents', async () => {
  const screen = render(<ShareIntakeReview navigate={jest.fn()} />);
  await waitFor(() => expect(screen.getByText('Dismiss')).toBeTruthy());
  (readPendingShares as jest.Mock).mockResolvedValue([]);
  fireEvent.press(screen.getByText('Dismiss'));
  await waitFor(() => expect(dismissSharedItem).toHaveBeenCalledWith(item.id));
  expect(importSharedItem).not.toHaveBeenCalled();
});

it('reviews an image, reads text on demand and saves only the edited words', async () => {
  const image = {
    ...item,
    kind: 'image',
    name: 'Notes.png',
    type: 'image/png',
    uri: '/local/foo.png',
    text: '',
  };
  (readPendingShares as jest.Mock).mockResolvedValue([image]);
  (readSharedImage as jest.Mock).mockResolvedValue('Read this');
  const navigate = jest.fn();
  const screen = render(<ShareIntakeReview navigate={navigate} />);
  await waitFor(() =>
    expect(screen.getByText('Read text on device')).toBeTruthy(),
  );
  expect(readSharedImage).not.toHaveBeenCalled();
  fireEvent.press(screen.getByText('Read text on device'));
  await waitFor(() =>
    expect(screen.getByDisplayValue('Read this')).toBeTruthy(),
  );
  expect(importSharedItem).not.toHaveBeenCalled();
  fireEvent.changeText(screen.getByLabelText('Text from image'), 'Corrected');
  (readPendingShares as jest.Mock).mockResolvedValue([]);
  fireEvent.press(screen.getByText('Save text to Documents'));
  await waitFor(() =>
    expect(importSharedItem).toHaveBeenCalledWith(
      image,
      'Corrected',
      navigate,
      'document',
    ),
  );
  await waitFor(() => expect(dismissSharedItem).toHaveBeenCalledWith(item.id));
});
it('preserves the edited share when task creation is canceled and clears it after save', async () => {
  const navigate = jest.fn();
  const screen = render(<ShareIntakeReview navigate={navigate} />);
  await waitFor(() => expect(screen.getByText('Create task')).toBeTruthy());
  fireEvent.changeText(
    screen.getByLabelText('Shared text'),
    'Call Sam tomorrow at 3 pm',
  );
  fireEvent.press(screen.getByText('Create task'));
  fireEvent.press(screen.getByText('Cancel'));
  expect(screen.getByDisplayValue('Call Sam tomorrow at 3 pm')).toBeTruthy();
  expect(dismissSharedItem).not.toHaveBeenCalled();
  fireEvent.press(screen.getByText('Create task'));
  (readPendingShares as jest.Mock).mockResolvedValue([]);
  fireEvent.press(screen.getByText('Save task'));
  await waitFor(() =>
    expect(navigate).toHaveBeenCalledWith('Projects', {all: true}),
  );
  expect(workspaceStore.addTask).toHaveBeenCalledWith(
    expect.objectContaining({title: 'Call Sam', dueAt: expect.any(Number)}),
  );
  expect(dismissSharedItem).toHaveBeenCalledWith(item.id);
});

it('keeps a shared link in review until the reader approves its destination', async () => {
  const navigate = jest.fn();
  const url = 'https://example.org/trails';
  const link = {...item, text: url};
  (readPendingShares as jest.Mock).mockResolvedValue([link]);
  const view = render(<ShareIntakeReview navigate={navigate} />);
  fireEvent.press(await view.findByText('Review knot'));
  expect(await view.findByText('Link · example.org')).toBeTruthy();
  fireEvent.press(view.getByText('Back to share'));
  expect(dismissSharedItem).not.toHaveBeenCalled();
  expect(importSharedItem).not.toHaveBeenCalled();
  fireEvent.press(view.getByText('Review knot'));
  fireEvent.changeText(await view.findByLabelText('Thread'), 'trails');
  expect(view.getByText(url + '\n#trails')).toBeTruthy();
  expect(importSharedItem).not.toHaveBeenCalled();
  (readPendingShares as jest.Mock).mockResolvedValue([]);
  fireEvent.press(view.getByText('Save to #trails'));
  await waitFor(() => expect(dismissSharedItem).toHaveBeenCalledWith(link.id));
  expect(importSharedItem).toHaveBeenCalledWith(
    link,
    url + '\n#trails',
    navigate,
    'note',
  );
  expect(navigate).not.toHaveBeenCalled();
});

it('adds an edited bookmark only after approval and opens the reading inbox', async () => {
  const navigate = jest.fn();
  const page = render(<ShareIntakeReview navigate={navigate} />);
  const action = await page.findByText('Add to reading inbox');
  const url = 'https://example.org/wildlife#seasons';
  fireEvent.changeText(page.getByLabelText('Shared text'), url);
  expect(inbox.load).not.toHaveBeenCalled();
  expect(inbox.add).not.toHaveBeenCalled();
  (readPendingShares as jest.Mock).mockResolvedValue([]);
  fireEvent.press(action);
  await waitFor(() => expect(dismissSharedItem).toHaveBeenCalledWith(item.id));
  expect(inbox.load).toHaveBeenCalledTimes(1);
  expect(inbox.add).toHaveBeenCalledWith(
    expect.objectContaining({
      title: 'example.org',
      kind: 'Article',
      url,
      text: '',
    }),
  );
  expect(importSharedItem).not.toHaveBeenCalled();
  expect(navigate).toHaveBeenCalledWith('Activity', {section: 'inbox'});
});

it('keeps the share for correction or retry when credentials, length or storage block an inbox save', async () => {
  const navigate = jest.fn();
  const page = render(<ShareIntakeReview navigate={navigate} />);
  const action = await page.findByText('Add to reading inbox');
  const editor = page.getByLabelText('Shared text');
  fireEvent.changeText(editor, 'a'.repeat(4001));
  expect(action).toBeDisabled();
  fireEvent.changeText(editor, 'https://person:secret@example.org');
  fireEvent.press(action);
  expect(await page.findByText(/Remove sign-in details/)).toBeTruthy();
  expect(inbox.load).not.toHaveBeenCalled();
  expect(inbox.add).not.toHaveBeenCalled();
  fireEvent.changeText(editor, 'Keep this');
  (inbox.add as jest.Mock).mockResolvedValueOnce(false);
  fireEvent.press(action);
  expect(await page.findByText(inbox.notice)).toBeTruthy();
  expect(page.getByDisplayValue('Keep this')).toBeTruthy();
  expect(navigate).not.toHaveBeenCalled();
  expect(dismissSharedItem).not.toHaveBeenCalled();
  (readPendingShares as jest.Mock).mockResolvedValue([]);
  fireEvent.press(action);
  await waitFor(() => expect(dismissSharedItem).toHaveBeenCalledWith(item.id));
  expect(navigate).toHaveBeenCalledTimes(1);
});

it('offers the inbox only after image text is available and keeps only the corrected text', async () => {
  const image = {
    ...item,
    kind: 'image',
    name: 'Notes.png',
    type: 'image/png',
    uri: '/local/secret.png',
    text: '',
  };
  (readPendingShares as jest.Mock).mockResolvedValue([image]);
  (readSharedImage as jest.Mock).mockResolvedValue('Read this');
  const page = render(<ShareIntakeReview navigate={jest.fn()} />);
  const read = await page.findByText('Read text on device');
  expect(page.queryByText('Add to reading inbox')).toBeNull();
  fireEvent.press(read);
  const add = await page.findByText('Add to reading inbox');
  fireEvent.changeText(page.getByLabelText('Text from image'), 'Corrected');
  (readPendingShares as jest.Mock).mockResolvedValue([]);
  fireEvent.press(add);
  await waitFor(() => expect(dismissSharedItem).toHaveBeenCalledWith(item.id));
  expect(inbox.add).toHaveBeenCalledWith(
    expect.objectContaining({kind: 'Text', text: 'Corrected'}),
  );
  expect(JSON.stringify((inbox.add as jest.Mock).mock.calls)).not.toMatch(
    /secret|Read this|Notes\.png/,
  );
  expect(importSharedItem).not.toHaveBeenCalled();
});

it('requires opt-in on the final knot review and clears consent on Back', async () => {
  const image = {
    ...item,
    kind: 'image',
    name: 'Bird.png',
    type: 'image/png',
    uri: '/local/Bird.png',
    text: 'Blue bird',
  };
  (readPendingShares as jest.Mock).mockResolvedValue([image]);
  const navigate = jest.fn();
  const view = render(<ShareIntakeReview navigate={navigate} />);
  fireEvent.press(await view.findByText('Review knot'));
  const first = await view.findByLabelText('Keep image preview');
  expect(first.props.on).toBe(false);
  fireEvent(first, 'change', {nativeEvent: {value: true}});
  fireEvent.press(view.getByText('Back to share'));
  expect(importSharedItem).not.toHaveBeenCalled();
  fireEvent.press(view.getByText('Review knot'));
  const next = await view.findByLabelText('Keep image preview');
  expect(next.props.on).toBe(false);
  fireEvent(next, 'change', {nativeEvent: {value: true}});
  (readPendingShares as jest.Mock).mockResolvedValue([]);
  let authorized = false;
  (importSharedItem as jest.Mock).mockImplementationOnce(
    async (_image, _text, _navigate, _destination, consent: AbortSignal) => {
      authorized = consent.aborted === false;
    },
  );
  fireEvent.press(view.getByText('Save to #inbox'));
  await waitFor(() => expect(dismissSharedItem).toHaveBeenCalledWith(item.id));
  expect(importSharedItem).toHaveBeenCalledWith(
    image,
    'Blue bird\n#inbox',
    navigate,
    'note',
    expect.any(AbortSignal),
  );
  expect(authorized).toBe(true);
});
