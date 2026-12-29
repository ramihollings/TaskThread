import React, {useState} from 'react';
import {Alert, Platform, Text} from 'react-native';
import {observer} from 'mobx-react';
import {SuprCard, SuprButton, useSuprTheme} from '../../components/SuprSurface';
import {workspaceSyncStore as sync} from '../../store/WorkspaceSyncStore';
import {threadHubStore} from '../../store/ThreadHubStore';

export const WorkspaceSyncPanel = observer(() => {
  const {colors} = useSuprTheme();
  const {uid, provider} = threadHubStore.user;
  const [showWorkspace, expand] = useState(false);
  if (Platform.OS !== 'android' || provider === 'anonymous') return null;
  const other = sync.owner && sync.owner !== uid;
  const notebook =
    'Sync your notes, links, saved story excerpts and feed subscriptions with Firebase. Other devices can refresh those feeds. Avoid private URLs. Edits and deletions travel both ways. Pausing leaves copies on both sides. Data is not end-to-end encrypted.';
  const description =
    'Sync projects, tasks, links, activity, chat text, saved memories, Dots, skills, Spaces, searchable document pages and saved meeting transcripts and summaries with your private Firebase account. Edits and deletions travel both ways. Original files, recordings, credentials and tool history stay on this phone.';
  const conflict = sync.conflict;
  return (
    <SuprCard raised>
      <Text accessibilityRole="header" style={{color: colors.text}}>
        Workspace sync
      </Text>
      <Text style={{color: colors.textMuted}}>
        {other
          ? 'This workspace is linked to another account. Sign back in to that account to sync.'
          : sync.enabled
            ? sync.notebookOnly
              ? 'Only Notebook and feed sync when you return to the app or tap Sync now. Pause to switch.'
              : 'Workspace sync updates every two minutes while Task Thread is open.'
            : 'Start with notes, saved stories and subscriptions. Sync uses Firebase and is optional.'}
      </Text>
      {!other && (
        <>
          {!!sync.notice && (
            <Text accessibilityLiveRegion="polite" style={{color: colors.text}}>
              {sync.notice}
            </Text>
          )}
          {conflict
            ? (['local', 'remote'] as const).map(choice => (
                <SuprButton
                  key={choice}
                  onPress={() => sync.sync({conflict, choice})}>
                  {choice === 'local'
                    ? 'Keep this phone’s changes'
                    : 'Keep Firebase changes'}
                </SuprButton>
              ))
            : sync.enabled && (
                <SuprButton disabled={sync.busy} onPress={() => sync.sync()}>
                  {sync.busy ? 'Syncing…' : 'Sync now'}
                </SuprButton>
              )}
          {!sync.enabled ? (
            <SuprButton
              disabled={!sync.ready || sync.busy}
              onPress={() =>
                Alert.alert(
                  'Sync only Notebook and feed?',
                  notebook +
                    ' Workspace sync stays off, including chats, documents, tasks and meeting transcripts.',
                  [
                    {text: 'Cancel', style: 'cancel'},
                    {
                      text: 'Enable',
                      onPress: () => sync.toggle(uid, true, 'notebook'),
                    },
                  ],
                )
              }>
              Sync only Notebook and feed
            </SuprButton>
          ) : !sync.notebookOnly ? (
            <SuprButton
              variant="outline"
              disabled={sync.busy}
              onPress={() =>
                sync.includeInterests
                  ? sync.setInterests(false)
                  : Alert.alert('Sync your notebook and feed?', notebook, [
                      {text: 'Cancel'},
                      {
                        text: 'Enable',
                        onPress: () => sync.setInterests(true),
                      },
                    ])
              }>
              {sync.includeInterests
                ? 'Pause notebook and feed sync'
                : 'Sync notebook and feed'}
            </SuprButton>
          ) : null}
          {!sync.enabled && (
            <SuprButton
              size="sm"
              variant="ghost"
              onPress={() => expand(!showWorkspace)}>
              {showWorkspace ? 'Hide other sync options' : 'Other sync options'}
            </SuprButton>
          )}
          {(showWorkspace || sync.enabled) && (
            <SuprButton
              disabled={!sync.ready || (sync.busy && !sync.enabled)}
              variant="outline"
              onPress={() => {
                if (sync.enabled) {
                  void sync.toggle(uid, false);
                  return;
                }
                Alert.alert(
                  'Link this workspace?',
                  description +
                    '\n\nThis includes existing content on this phone. Data is not end-to-end encrypted. Pausing leaves copies on both sides. Only enable on your own device.',
                  [
                    {text: 'Cancel', style: 'cancel'},
                    {
                      text: 'Enable sync',
                      onPress: () => sync.toggle(uid, true),
                    },
                  ],
                );
              }}>
              {sync.enabled ? 'Pause sync' : 'Enable workspace sync'}
            </SuprButton>
          )}
        </>
      )}
    </SuprCard>
  );
});
