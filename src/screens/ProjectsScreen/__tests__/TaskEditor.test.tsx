import React from 'react';
import {Alert} from 'react-native';
import {act, fireEvent, render, waitFor} from '../../../../jest/test-utils';
import {WorkspaceStore} from '../../../store/WorkspaceStore';
import NativeShareInbox from '../../../specs/NativeShareInbox';
import {ProjectsScreen} from '../ProjectsScreen';

jest.mock('../../../specs/NativeShareInbox', () => ({
  draftCalendarEvent: jest.fn(),
}));
jest.mock('../../../services/workspace/openWorkspaceChat', () => ({
  openWorkspaceChat: jest.fn(),
}));

const draft = NativeShareInbox!.draftCalendarEvent as jest.Mock;
const options = {withNavigation: true, withSafeArea: true};
async function start(taskTitle = '') {
  const store = new WorkspaceStore({
    read: async () => null,
    write: async () => {},
  });
  await store.load();
  const route = {params: {createTask: true, projectId: null, taskTitle}};
  const screen = render(
    <ProjectsScreen route={route} store={store} />,
    options,
  );
  return {screen, store, route};
}

beforeEach(() => {
  draft.mockReset();
});
it('reviews a prefilled title and saves before the optional Calendar handoff', async () => {
  const {screen, store} = await start('Call Sam tomorrow at 3 pm');
  const due = new Date();
  due.setDate(due.getDate() + 1);
  due.setHours(15, 0, 0, 0);
  expect(screen.getByText(/Call Sam · .*15:00/)).toBeTruthy();
  expect(store.tasks).toHaveLength(0);
  expect(draft).not.toHaveBeenCalled();
  let savedBeforeDraft = false;
  draft.mockImplementation(async () => {
    savedBeforeDraft = store.tasks.length === 1;
  });
  await act(async () => {
    fireEvent.press(screen.getByText('Save and open Calendar'));
  });
  expect(savedBeforeDraft).toBe(true);
  expect(store.tasks[0]).toMatchObject({
    projectId: null,
    title: 'Call Sam',
    dueAt: due.getTime(),
  });
  expect(draft).toHaveBeenCalledWith('Call Sam', due.getTime());
});
it('keeps a literal title, preserves edits on repeated widget taps and never launches on ordinary save', async () => {
  const {screen, store, route} = await start();
  fireEvent.changeText(screen.getByLabelText('Task title'), 'Film Tomorrow');
  screen.rerender(
    <ProjectsScreen store={store} route={{params: {...route.params}}} />,
  );
  fireEvent.press(screen.getByText('Keep original text'));
  fireEvent.press(screen.getByText('Save task'));
  await waitFor(() => expect(store.tasks).toHaveLength(1));
  expect(store.tasks[0]).toMatchObject({title: 'Film Tomorrow', dueAt: null});
  expect(draft).not.toHaveBeenCalled();
});
it('keeps the local task and reports when Calendar is unavailable', async () => {
  draft.mockRejectedValue(new Error('No Calendar'));
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  try {
    const {screen, store} = await start('Review in 20 minutes');
    await act(async () => {
      fireEvent.press(screen.getByText('Save and open Calendar'));
    });
    expect(store.tasks).toHaveLength(1);
    expect(alert).toHaveBeenCalledWith(
      'Task saved',
      expect.stringContaining('No alert was set'),
    );
  } finally {
    alert.mockRestore();
  }
});
