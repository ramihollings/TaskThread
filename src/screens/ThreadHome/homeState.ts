export function describeReadiness({
  loading,
  ready,
  remote,
  name,
}: {
  loading: boolean;
  ready: boolean;
  remote?: boolean;
  name?: string;
}): {title: string; detail: string} {
  if (loading) {
    return {
      title: 'Getting ready',
      detail: 'Your model is loading. You can keep exploring.',
    };
  }
  if (!ready) {
    return {
      title: 'Choose how to chat',
      detail:
        'Use a model on your phone or connect a provider from your library.',
    };
  }
  if (remote) {
    return {
      title: 'Cloud model ready',
      detail: `${name ?? 'Connected model'} · Replies use your connected provider.`,
    };
  }
  return {
    title: 'Ready on your phone',
    detail: `${name ?? 'Local model'} · Your conversation runs on this device.`,
  };
}

export function recentConversations<T extends {id: string; date: string}>(
  sessions: readonly T[],
  limit = 3,
): T[] {
  const timestamp = (date: string) =>
    Number.isFinite(Date.parse(date)) ? Date.parse(date) : 0;
  return [...sessions]
    .sort((a, b) => timestamp(b.date) - timestamp(a.date))
    .slice(0, limit);
}

export function taskTiming(dueAt: number, now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);
  const afterTomorrow = new Date(tomorrow);
  afterTomorrow.setDate(tomorrow.getDate() + 1);
  if (dueAt < today.getTime()) return 'Overdue';
  if (dueAt < tomorrow.getTime()) return 'Due today';
  if (dueAt < afterTomorrow.getTime()) return 'Due tomorrow';
  return 'Upcoming';
}

type OpenTask = {
  id: string;
  title: string;
  dueAt: number | null;
  status?: string;
  updatedAt?: number;
};

// Tasks arrive ordered by deadline. Show neglected work ahead of distant dates.
// Dismissing a suggestion never changes the task or its deadline.
export function followUpTask(
  tasks: readonly OpenTask[],
  dismissed: string[],
  now = new Date(),
) {
  type Candidate = (OpenTask & {key: string}) | undefined;
  let stalled: Candidate, upcoming: Candidate;
  const cutoff = new Date(now);
  cutoff.setDate(now.getDate() - 3);
  for (const t of tasks) {
    if (t.status === 'done') continue;
    const key = 'task-' + t.id + '-' + (t.dueAt ?? t.updatedAt);
    if (dismissed.includes(key)) continue;
    if (t.dueAt !== null) {
      if (taskTiming(t.dueAt, now) !== 'Upcoming') return {...t, key};
      upcoming ??= {...t, key};
    } else if (
      t.updatedAt !== undefined &&
      t.updatedAt <= cutoff.getTime() &&
      (!stalled || (t.status === 'doing' && stalled.status !== 'doing'))
    ) {
      stalled = {...t, key};
    }
  }
  return stalled ?? upcoming;
}

export function dailyBrief(
  wakes: readonly {id: string; enabled: boolean; lastRunAt: number | null}[],
  tasks: readonly OpenTask[],
  history: readonly {completedAt: number | null; status: string}[],
  offline: boolean,
  now = new Date(),
) {
  const day = now.toDateString();
  const active = (id: string, hour: number) =>
    (offline && now.getHours() >= hour) ||
    wakes.some(
      w =>
        w.id === id &&
        w.enabled &&
        w.lastRunAt &&
        w.lastRunAt <= now.getTime() &&
        new Date(w.lastRunAt).toDateString() === day,
    );
  if (active('wake_evening_brief', 18)) {
    const completed = history.filter(
      t =>
        t.status === 'done' &&
        t.completedAt &&
        new Date(t.completedAt).toDateString() === day,
    ).length;
    const remaining = tasks.filter(
      t =>
        t.dueAt !== null &&
        ['Overdue', 'Due today'].includes(taskTiming(t.dueAt, now)),
    );
    const tomorrow = tasks.filter(
      t => t.dueAt !== null && taskTiming(t.dueAt, now) === 'Due tomorrow',
    );
    const next = remaining[0] ?? tomorrow[0];
    return {
      key: 'evening-' + day,
      evening: true,
      taskId: next?.id,
      title:
        'Today · ' +
        completed +
        ' completed · ' +
        tomorrow.length +
        ' due tomorrow',
      description: remaining.length
        ? 'Still open · ' + next!.title
        : next
          ? 'Tomorrow · ' + next.title
          : 'No deadlines through tomorrow. Review your tasks.',
    };
  }
  if (!active('wake_morning_brief', 8)) return null;
  const due = tasks.filter(
    t => t.dueAt !== null && taskTiming(t.dueAt, now) === 'Due today',
  );
  const overdue = tasks.filter(
    t => t.dueAt !== null && taskTiming(t.dueAt, now) === 'Overdue',
  );
  const first = overdue[0] ?? due[0] ?? tasks[0];
  return {
    key: 'morning-' + day,
    evening: false,
    title: tasks.length
      ? 'Today · ' + due.length + ' due · ' + overdue.length + ' overdue'
      : 'Your task list is clear',
    description: first
      ? 'Start with ' + first.title
      : 'Open Projects to plan your day.',
    taskId: first?.id,
  };
}

// A display name is optional. Never turn an account address into a greeting.
export function homeGreeting(hour: number, name?: string | null) {
  const greeting =
    hour < 5 || hour >= 18
      ? 'Good evening'
      : hour < 12
        ? 'Good morning'
        : 'Good afternoon';
  const first = name?.trim().split(/\s+/)[0];
  return first &&
    ![
      'Local Creator',
      'Google Workspace Creator',
      'GitHub Builder',
      'Task Thread User',
    ].includes(name ?? '') &&
    !name?.includes('@') &&
    /^[\p{L}][\p{L}\p{M}’'-]{0,15}$/u.test(first)
    ? greeting + ', ' + first
    : greeting;
}
