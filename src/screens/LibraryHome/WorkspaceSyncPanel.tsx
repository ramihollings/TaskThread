import React from 'react';
import {Alert, Platform, Text} from 'react-native';
import {observer} from 'mobx-react';
import {SuprCard, SuprButton, useSuprTheme} from '../../components/SuprSurface';
import {workspaceSyncStore as sync} from '../../store/WorkspaceSyncStore';
import {threadHubStore} from '../../store/ThreadHubStore';

export const WorkspaceSyncPanel = observer(() => {
  const {colors} = useSuprTheme();
  const {uid, provider} = threadHubStore.user;
  if (Platform.OS !== 'android' || provider === 'anonymous') return null;
  const other = sync.owner && sync.owner !== uid;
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
            ? 'Updates every two minutes while Task Thread is open.'
            : description}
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
          {sync.enabled ? (
            <SuprButton
              variant="outline"
              disabled={sync.busy}
              onPress={() =>
                sync.includeInterests
                  ? sync.setInterests(false)
                  : Alert.alert(
                      'Sync your notebook and feed?',
                      'This copies notes, links, feed addresses, topics and saved excerpts to Firebase. Other linked devices with this option enabled can refresh these sources. Avoid private URLs. Pausing keeps existing copies.',
                      [
                        {text: 'Cancel'},
                        {
                          text: 'Enable',
                          onPress: () => sync.setInterests(true),
                        },
                      ],
                    )
              }>
              {sync.includeInterests
                ? 'Pause notebook and feed sync'
                : 'Sync notebook and feed'}
            </SuprButton>
          ) : null}
          <SuprButton
            disabled={!sync.ready || sync.busy}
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
                  {text: 'Enable sync', onPress: () => sync.toggle(uid, true)},
                ],
              );
            }}>
            {sync.enabled ? 'Pause sync' : 'Enable workspace sync'}
          </SuprButton>
        </>
      )}
    </SuprCard>
  );
});
