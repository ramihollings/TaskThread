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
  await waitFor(() =>
    expect(screen.getByText('Open editable draft')).toBeTruthy(),
  );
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
});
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
