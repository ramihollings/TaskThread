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

/** Only the time signal crosses devices. Task details stay in the workspace. */
export function morningBrief(
  wake: {enabled: boolean; lastRunAt: number | null} | undefined,
  tasks: readonly {id: string; title: string; dueAt: number | null}[],
  now = new Date(),
) {
  if (
    !wake?.enabled ||
    !wake.lastRunAt ||
    wake.lastRunAt > now.getTime() ||
    new Date(wake.lastRunAt).toDateString() !== now.toDateString()
  )
    return null;
  const due = tasks.filter(
    item => item.dueAt !== null && taskTiming(item.dueAt, now) === 'Due today',
  );
  const overdue = tasks.filter(
    item => item.dueAt !== null && taskTiming(item.dueAt, now) === 'Overdue',
  );
  const first = overdue[0] ?? due[0] ?? tasks[0];
  return {
    key: 'morning-' + wake.lastRunAt,
    title: tasks.length
      ? 'Today · ' + due.length + ' due · ' + overdue.length + ' overdue'
      : 'Your task list is clear',
    description: first
      ? 'Start with ' + first.title
      : 'Open Projects to plan your day.',
    taskId: first?.id,
  };
}
