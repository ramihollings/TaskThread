import {renderHook, waitFor} from '@testing-library/react-native';
import {useThreadActivity} from '../useThreadActivity';
import {meetingRepository} from '../../../services/meetings/meetingFiles';
import {meetingStore} from '../../../store/MeetingStore';
import {workspaceStore} from '../../../store/WorkspaceStore';

jest.mock('../../../store', () => ({
  chatSessionStore: {loadSessionList: async () => {}},
}));
jest.mock('../../../store/ThreadHubStore', () => ({
  threadHubStore: {load: async () => {}},
}));
jest.mock('../../../store/WorkspaceStore', () => ({
  workspaceStore: {
    load: async () => {},
    tasks: [
      {id: 'later', status: 'doing', dueAt: 100},
      {id: 'done', status: 'done', dueAt: 1},
      {id: 'undated', status: 'todo', dueAt: null},
      {id: 'first', status: 'todo', dueAt: 30},
    ],
  },
}));
jest.mock('../../../store/MeetingStore', () => ({
  meetingStore: {loaded: false, load: jest.fn(), select: jest.fn()},
}));
jest.mock('../../../services/meetings/meetingFiles', () => ({
  meetingRepository: {
    list: jest.fn(async () => [
      {id: 'old', updatedAt: 2},
      {id: 'new', updatedAt: 7},
    ]),
  },
}));

it('orders open tasks and recent recordings without selecting, recovering or rewriting records', async () => {
  const {result} = renderHook(useThreadActivity);
  await waitFor(() =>
    expect(result.current.meetings.map(item => item.id)).toEqual([
      'new',
      'old',
    ]),
  );
  expect(result.current.tasks.map(item => item.id)).toEqual([
    'first',
    'later',
    'undated',
  ]);
  expect(workspaceStore.tasks.map(item => item.id)).toEqual([
    'later',
    'done',
    'undated',
    'first',
  ]);
  expect(meetingStore.load).not.toHaveBeenCalled();
  expect(meetingStore.select).not.toHaveBeenCalled();
});
it('keeps tasks available when the recording index cannot be read', async () => {
  jest
    .mocked(meetingRepository.list)
    .mockRejectedValueOnce(new Error('Unavailable'));
  const {result} = renderHook(useThreadActivity);
  await waitFor(() =>
    expect(result.current.error).toMatch(/could not be loaded/),
  );
  expect(result.current.tasks[0].id).toBe('first');
  expect(result.current.meetings).toEqual([]);
});
