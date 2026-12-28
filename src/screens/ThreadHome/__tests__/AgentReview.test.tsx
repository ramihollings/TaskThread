import React from 'react';
import {act, fireEvent, render} from '@testing-library/react-native';
import {AgentReview} from '../AgentReview';
import {interests} from '../../../services/interests/store';

jest.mock('../../../services/interests/store', () => ({
  interests: {data: {notes: [], saved: []}, ready: true, update: jest.fn()},
}));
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
it('keeps named local references and requires a fresh selection for changed passages', async () => {
  const scope = {items: sources.map(s => s.item), documents: []};
  const page = render(<AgentReview sources={sources} scope={scope} />);
  fireEvent.press(page.getByText('Choose excerpts for an agent'));
  fireEvent.press(page.getAllByRole('checkbox')[0]);
  fireEvent.press(page.getByText('Remember as a collection'));
  fireEvent.changeText(page.getByLabelText('Collection name'), 'Birds');
  await act(async () => fireEvent.press(page.getByText('Save collection')));
  expect(exportForAgent).not.toHaveBeenCalled();
  const [{collections}] = jest.mocked(interests.update).mock.calls[0];
  expect(collections?.[0].name).toEqual('Birds');
  expect(JSON.stringify(collections)).not.toMatch(/deposit|phone number/);
  interests.data.collections = collections;
  interests.data.notes = [
    {id: '0', updated: 55, text: 'Ravens recognize faces'},
  ];
  page.rerender(
    <AgentReview sources={[]} scope={{items: [], documents: []}} />,
  );
  fireEvent.press(page.getByText('Review agent collections'));
  await act(async () => fireEvent.press(page.getByText('Birds · 1')));
  expect(page.getByText(/Updated · Note/)).toBeTruthy();
  expect(page.getByText('Ravens recognize faces')).toBeTruthy();
  expect(page.getByText('Save selected (0)')).toBeDisabled();
  fireEvent.press(page.getByRole('checkbox'));
  expect(page.getByRole('switch', {checked: true})).toBeTruthy();
  fireEvent.press(page.getByText('Markdown'));
  jest.mocked(exportForAgent).mockResolvedValueOnce(true);
  await act(async () => fireEvent.press(page.getByText('Save selected (1)')));
  expect(exportForAgent).toHaveBeenCalledWith(
    [
      expect.objectContaining({
        excerpt: 'Ravens recognize faces',
        needsReview: true,
      }),
    ],
    'markdown',
  );
  fireEvent.press(page.getByText('Review agent collections'));
  await act(async () => fireEvent.press(page.getByText('Birds · 1')));
  fireEvent.press(page.getByText('Remove collection'));
  await act(async () => fireEvent.press(page.getByText('Confirm removal')));
  expect(interests.update).toHaveBeenLastCalledWith({collections: []});
  expect(exportForAgent).toHaveBeenCalledTimes(1);
});
