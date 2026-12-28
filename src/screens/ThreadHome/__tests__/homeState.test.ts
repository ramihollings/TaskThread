import {
  dailyBrief,
  homeGreeting,
  followUpTask,
  describeReadiness,
  recentConversations,
  taskTiming,
} from '../homeState';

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

it('shows an actionable local brief only for an enabled run today', () => {
  const now = new Date(2026, 3, 3, 9);
  const wake = {
    id: 'wake_morning_brief',
    enabled: true,
    lastRunAt: new Date(2026, 3, 3, 8).getTime(),
  };
  const tasks = [
    {id: 'a', title: 'Call Sam', dueAt: new Date(2026, 3, 2).getTime()},
    {id: 'b', title: 'Return books', dueAt: new Date(2026, 3, 3).getTime()},
  ];
  expect(dailyBrief([wake], tasks, [], false, now)).toMatchObject({
    title: 'Today · 1 due · 1 overdue',
    taskId: 'a',
    description: 'Start with Call Sam',
  });
  expect(
    dailyBrief([{...wake, enabled: false}], tasks, [], false, now),
  ).toBeNull();
  expect(dailyBrief([wake], tasks, [], false, new Date(2026, 3, 4))).toBeNull();
});

it('uses one local recap at 6pm, with completed work and the next date', () => {
  const now = new Date(2026, 11, 31, 18);
  const tasks = [
    {id: 'next', title: 'Buy coffee', dueAt: new Date(2027, 0, 1).getTime()},
  ];
  const history = [
    {status: 'done', completedAt: now.getTime() - 1000},
    {status: 'done', completedAt: new Date(2026, 11, 30).getTime()},
  ];
  const brief = dailyBrief([], tasks, history, true, now);
  expect(brief).toMatchObject({
    title: 'Today · 1 completed · 1 due tomorrow',
    taskId: 'next',
  });
  expect(
    dailyBrief(
      [{id: 'wake_evening_brief', lastRunAt: now.getTime(), enabled: true}],
      tasks,
      history,
      false,
      now,
    ),
  ).toEqual(brief);
  expect(dailyBrief([], tasks, history, false, now)).toBeNull();
  expect(
    dailyBrief([], tasks, history, true, new Date(2026, 11, 31, 7)),
  ).toBeNull();
});
it('prioritizes due tasks, then stalled work, and respects dismissals', () => {
  const now = new Date(2026, 4, 5, 14);
  const dated = {id: 'a', title: 'Call', dueAt: now.getTime()};
  const stale = {
    id: 'b',
    title: 'Finish',
    status: 'doing',
    updatedAt: new Date(2026, 4, 1).getTime(),
    dueAt: null,
  };
  const tasks = [
    dated,
    {...dated, dueAt: new Date(2026, 5, 5).getTime(), id: 'future'},
    stale,
  ];
  const first = followUpTask(tasks, [], now)!;
  expect(first.id).toBe('a');
  const second = followUpTask(tasks, [first.key], now)!;
  expect(second.id).toBe('b');
  expect(followUpTask(tasks, [first.key, second.key], now)?.id).toBe('future');
  expect(
    followUpTask(
      [
        {...stale, updatedAt: now.getTime()},
        {...stale, status: 'done'},
      ],
      [],
      now,
    ),
  ).toBeUndefined();
});

it('greets by local time without exposing account addresses or default names', () => {
  expect(homeGreeting(9, 'Alex Smith')).toBe('Good morning, Alex');
  expect(homeGreeting(13, 'Élodie')).toBe('Good afternoon, Élodie');
  expect(homeGreeting(20, 'editor@example.org')).toBe('Good evening');
  expect(homeGreeting(15, 'Task Thread User')).toBe('Good afternoon');
  expect(homeGreeting(9, 'Local Creator')).toBe('Good morning');
});
