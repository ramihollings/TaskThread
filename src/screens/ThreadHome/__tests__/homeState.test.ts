import {describeReadiness, recentConversations, taskTiming} from '../homeState';

describe('personal Thread home state', () => {
  it('distinguishes loading, cloud, local and model setup honestly', () => {
    expect(describeReadiness({loading: true, ready: false})).toEqual({
      title: 'Getting ready',
      detail: 'Your model is loading. You can keep exploring.',
    });
    expect(
      describeReadiness({
        loading: false,
        ready: true,
        remote: true,
        name: 'Connected model',
      }),
    ).toEqual({
      title: 'Cloud model ready',
      detail: 'Connected model · Replies use your connected provider.',
    });
    expect(
      describeReadiness({loading: false, ready: true, name: 'Local model'})
        .title,
    ).toBe('Ready on your phone');
    expect(describeReadiness({loading: false, ready: false}).title).toBe(
      'Choose how to chat',
    );
  });

  it('shows the latest conversations without mutating their store order', () => {
    const sessions = [
      {id: 'old', date: '2025-01-01'},
      {id: 'latest', date: '2026-11-14'},
      {id: 'middle', date: '2026-05-01'},
      {id: 'invalid', date: 'unavailable'},
    ];
    expect(recentConversations(sessions, 2).map(item => item.id)).toEqual([
      'latest',
      'middle',
    ]);
    expect(sessions.map(item => item.id)).toEqual([
      'old',
      'latest',
      'middle',
      'invalid',
    ]);
  });
});
it('labels due dates by local calendar day across a year boundary', () => {
  const now = new Date(2026, 11, 31, 16);
  expect(taskTiming(new Date(2026, 11, 30, 23).getTime(), now)).toBe('Overdue');
  expect(taskTiming(new Date(2026, 11, 31).getTime(), now)).toBe('Due today');
  expect(taskTiming(new Date(2027, 0, 1, 23).getTime(), now)).toBe(
    'Due tomorrow',
  );
  expect(taskTiming(new Date(2027, 0, 2).getTime(), now)).toBe('Upcoming');
});
