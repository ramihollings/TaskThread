import React from 'react';
import {act, fireEvent, render} from '@testing-library/react-native';
import {AgentReview} from '../AgentReview';
import {noteEntry} from '../../../services/notebook/recall';
import {exportForAgent} from '../../../services/notebook/export';

jest.mock('../../../services/notebook/export', () => ({
  ...jest.requireActual('../../../services/notebook/export'),
  exportForAgent: jest.fn(),
}));
const sources = ['Cabin deposit', 'My private phone number'].map(
  (excerpt, i) => ({
    item: noteEntry({id: String(i), updated: 4, text: excerpt}),
    excerpt,
    reason: '',
  }),
);
beforeEach(() => jest.clearAllMocks());
it('defaults to none, lets me confirm only one excerpt and resets after cancellation', async () => {
  const page = render(<AgentReview sources={sources} />);
  const open = () =>
    fireEvent.press(page.getByText('Choose excerpts for an agent'));
  open();
  expect(page.getByText('Save selected (0)')).toBeDisabled();
  fireEvent.press(page.getAllByRole('checkbox')[1]);
  fireEvent.press(page.getByText('Cancel'));
  expect(exportForAgent).not.toHaveBeenCalled();
  open();
  fireEvent.press(page.getAllByRole('checkbox')[0]);
  jest.mocked(exportForAgent).mockResolvedValueOnce(true);
  await act(async () => fireEvent.press(page.getByText('Save selected (1)')));
  expect(exportForAgent).toHaveBeenCalledWith([sources[0]]);
  expect(page.getByText(/Copy saved/)).toBeTruthy();
});
it('drops approvals when results change even for the same note id', () => {
  const page = render(<AgentReview sources={sources} />);
  fireEvent.press(page.getByText('Choose excerpts for an agent'));
  fireEvent.press(page.getAllByRole('checkbox')[0]);
  page.rerender(
    <AgentReview sources={[{...sources[0], excerpt: 'Changed'}]} />,
  );
  expect(page.queryByText('Save selected (1)')).toBeNull();
  expect(exportForAgent).not.toHaveBeenCalled();
});
it('flags only unresolved excerpts the person marks for verification', async () => {
  const page = render(<AgentReview sources={sources} />);
  fireEvent.press(page.getByText('Choose excerpts for an agent'));
  expect(page.queryByRole('switch')).toBeNull();
  fireEvent.press(page.getAllByRole('checkbox')[0]);
  fireEvent.press(page.getByRole('switch'));
  fireEvent.press(page.getAllByRole('checkbox')[1]);
  jest.mocked(exportForAgent).mockResolvedValueOnce(true);
  await act(async () => fireEvent.press(page.getByText('Save selected (2)')));
  expect(exportForAgent).toHaveBeenCalledWith([
    {...sources[0], needsReview: true},
    sources[1],
  ]);
});
