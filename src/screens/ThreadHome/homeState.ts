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
