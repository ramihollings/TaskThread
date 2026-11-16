import React from 'react';
import {Platform} from 'react-native';
import {fireEvent, render, waitFor} from '../../../../jest/test-utils';
import {ShareIntakeReview} from '../ShareIntakeReview';
import {
  dismissSharedItem,
  importSharedItem,
  readPendingShares,
} from '../../../services/share/inbox';
jest.mock('../../ThreadAvatar', () => ({ThreadAvatar: () => null}));
jest.mock('../../../services/share/inbox', () => ({
  dismissSharedItem: jest.fn().mockResolvedValue(undefined),
  importSharedItem: jest.fn().mockResolvedValue(undefined),
  readPendingShares: jest.fn(),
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
