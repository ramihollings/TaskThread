import React from 'react';
import {fireEvent, render, waitFor} from '../../../../jest/test-utils';
import {MeetingTaskPanel} from '../components/MeetingTaskPanel';
import {workspaceStore} from '../../../store/WorkspaceStore';
import type {MeetingStore} from '../../../store/MeetingStore';
jest.mock('../../../store/WorkspaceStore', () => ({
  workspaceStore: {
    loaded: true,
    projects: [{id: 'work', name: 'Work'}],
    activeProjectId: 'work',
    projectForResource: () => undefined,
    load: jest.fn(async () => {}),
    addTask: jest.fn(async () => ({id: 'task'})),
    linkResource: jest.fn(async () => {}),
  },
}));
it('requires review and explicit creation, preserving source and entered deadline', async () => {
  const store = {
    selected: {id: 'meeting', title: 'Planning'},
    summaryDraft: '## Action items\n- Send the approved draft',
    isBusy: false,
  } as MeetingStore;
  const screen = render(<MeetingTaskPanel store={store} />);
  expect(workspaceStore.addTask).not.toHaveBeenCalled();
  fireEvent.press(screen.getByText('Review: Send the approved draft'));
  expect(workspaceStore.addTask).not.toHaveBeenCalled();
  fireEvent.changeText(
    screen.getByTestId('meeting-task-title'),
    'Send reviewed draft',
  );
  fireEvent.changeText(screen.getByTestId('meeting-task-due'), '2026-11-30');
  fireEvent.press(screen.getByText('Create reviewed task'));
  await waitFor(() =>
    expect(workspaceStore.addTask).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Send reviewed draft',
        projectId: 'work',
        source: {kind: 'meeting', id: 'meeting', title: 'Planning'},
        sourceActionId: 'action:Send the approved draft',
        dueAt: new Date(2026, 10, 30, 23, 59, 59, 999).getTime(),
      }),
    ),
  );
});
it('does not turn an impossible calendar date into a task', async () => {
  const before = (workspaceStore.addTask as jest.Mock).mock.calls.length;
  const store = {
    selected: {id: 'meeting', title: 'Planning'},
    summaryDraft: '',
    isBusy: false,
  } as MeetingStore;
  const screen = render(<MeetingTaskPanel store={store} />);
  fireEvent.changeText(screen.getByTestId('meeting-task-title'), 'Do the work');
  fireEvent.changeText(screen.getByTestId('meeting-task-due'), '2026-02-31');
  fireEvent.press(screen.getByText('Create reviewed task'));
  await waitFor(() =>
    expect(
      screen.getByText('Enter a real date as YYYY-MM-DD, or leave it empty.'),
    ).toBeTruthy(),
  );
  expect(workspaceStore.addTask).toHaveBeenCalledTimes(before);
});
