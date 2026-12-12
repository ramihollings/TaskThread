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
export function useMuseActivity() {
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
    void threadHubStore.load().catch(failed);
    void workspaceStore.load().catch(failed);
    if (!meetingStore.loaded)
      void meetingRepository.list().then(items => {
        if (active) setIndex(items);
      }, failed);
    return () => {
      active = false;
    };
  }, []);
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
