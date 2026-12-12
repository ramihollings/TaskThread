import {AppState} from 'react-native';
import {
  isContentNetworkAllowed,
  subscribeContentPolicy,
} from '../../services/privacy/contentPolicy';
import {useEffect, useState} from 'react';
import {
  meetingRepository,
  type MeetingRecord,
} from '../../services/meetings/meetingFiles';
import {meetingStore} from '../../store/MeetingStore';
import {workspaceStore} from '../../store/WorkspaceStore';
import {threadHubStore} from '../../store/ThreadHubStore';
import {chatSessionStore} from '../../store';

// Read only the local index. Capture owns recording recovery and draft selection.
export function useThreadActivity(home = false) {
  const [, setClock] = useState(0);
  const [index, setIndex] = useState<MeetingRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    const failed = () => {
      if (active)
        setError(
          'Some activity could not be loaded. Open History, Projects or Capture to retry.',
        );
    };
    void chatSessionStore.loadSessionList().catch(failed);
    const refresh = () => {
      if (!active) return;
      setClock(Date.now());
      if (
        home &&
        isContentNetworkAllowed() &&
        threadHubStore.user?.provider !== 'anonymous'
      ) {
        void threadHubStore.syncWakes?.().catch(failed);
      }
    };
    void threadHubStore.load().then(refresh).catch(failed);
    const foreground = AppState.addEventListener('change', state => {
      if (state === 'active') refresh();
    });
    const dispose = subscribeContentPolicy(refresh);
    const timer = setInterval(
      () => {
        if (AppState.currentState !== 'active') return;
        if (
          home &&
          threadHubStore.wakes?.some(
            w => w.enabled && w.nextRunAt <= Date.now(),
          )
        )
          refresh();
        else setClock(Date.now());
      },
      5 * 60 * 1000,
    );
    void workspaceStore.load().catch(failed);
    if (!meetingStore.loaded)
      void meetingRepository.list().then(items => {
        if (active) setIndex(items);
      }, failed);
    return () => {
      active = false;
      clearInterval(timer);
      foreground?.remove();
      dispose();
    };
  }, [home]);
  const meetings = [
    ...(meetingStore.loaded ? meetingStore.meetings : index),
  ].sort((a, b) => b.updatedAt - a.updatedAt);
  const tasks = workspaceStore.tasks
    .filter(t => t.status !== 'done')
    .sort(
      (a, b) =>
        (a.dueAt ?? Infinity) - (b.dueAt ?? Infinity) ||
        b.updatedAt - a.updatedAt,
    );
  return {meetings, tasks, error};
}
