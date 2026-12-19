import React, {useRef, useState} from 'react';
import {StyleSheet, Text} from 'react-native';
import {observer} from 'mobx-react-lite';
import {Sheet} from '../../components/Sheet';
import {SuprButton, useSuprTheme} from '../../components/SuprSurface';
import {useScreenVisible} from '../../hooks/useScreenVisible';
import {WorkspaceLink} from '../../navigation/WorkspaceLink';
import {interests} from '../../services/interests/store';
import {reason, type Discovery} from '../../services/notebook/discovery';
import {threadHubStore} from '../../store/ThreadHubStore';
import {workspaceSyncStore as sync} from '../../store/WorkspaceSyncStore';
import {KnotReview} from '../KnotReview';

export const DiscoverySheet = observer(({onClose}: {onClose: () => void}) => {
  const visible = useScreenVisible();
  const profile = threadHubStore.user?.uid;
  const syncs =
    sync.enabled &&
    sync.includeInterests &&
    !!profile &&
    sync.owner === profile;
  return (
    <Sheet
      isVisible
      title="Thread matches"
      snapPoints={['85%', '96%']}
      onClose={onClose}>
      {visible && (
        <Queue key={JSON.stringify([profile, syncs])} syncs={syncs} />
      )}
    </Sheet>
  );
});

const Queue = observer(({syncs}: {syncs: boolean}) => {
  const {colors} = useSuprTheme();
  const [selected, select] = useState<Discovery>();
  const [undo, setUndo] = useState<string>();
  const [notice, tell] = useState('');
  const [limit, expand] = useState(6);
  const [pending, setPending] = useState(false);
  const lock = useRef(false);
  const items = interests.discoveries;
  // Never silently substitute a different story or a changed piece of evidence.
  const current = () =>
    selected &&
    interests.discoveries.find(
      item =>
        item.id === selected.id &&
        item.preview === selected.preview &&
        item.match.evidence.owner === selected.match.evidence.owner,
    );
  const item = pending ? selected : current();

  async function decide(action: 'undo' | 'skip' | 'save', note?: string) {
    if (lock.current) return;
    const id = action === 'undo' ? undo : current()?.id;
    if (
      !id ||
      (action === 'save' &&
        (!note || interests.data.notes.some(n => n.text === note)))
    )
      return;
    lock.current = true;
    setPending(true);
    tell('');
    try {
      if (action === 'save' && note) await interests.capture(note);
      else await interests.skipStory(id, action === 'skip');
      select(undefined);
      setUndo(action === 'skip' ? id : undefined);
      tell(
        action === 'save'
          ? 'Saved to Notebook.'
          : action === 'skip'
            ? 'Skipped. The story stays in Feed.'
            : 'Restored.',
      );
    } catch {
      tell(
        'Couldn’t save your change. Check device storage or Notebook space and try again.',
      );
    } finally {
      lock.current = false;
      setPending(false);
    }
  }

  return (
    <Sheet.ScrollView
      key={selected ? 'review' : 'queue'}
      contentContainerStyle={styles.panel}>
      {!!notice && (
        <Text accessibilityLiveRegion="polite" style={{color: colors.text}}>
          {notice}
        </Text>
      )}
      {pending && (
        <Text
          accessibilityLiveRegion="polite"
          style={{color: colors.textMuted}}>
          Saving…
        </Text>
      )}
      {selected ? (
        <>
          <SuprButton
            size="sm"
            variant="ghost"
            disabled={pending}
            onPress={() => {
              select(undefined);
              tell('');
            }}>
            All matches
          </SuprButton>
          {item ? (
            <>
              <KnotReview
                preview={item.preview}
                match={item.match}
                syncs={syncs}
                pending={pending}
                save={text => decide('save', text)}
              />
              <SuprButton
                variant="ghost"
                disabled={pending}
                onPress={() => decide('skip')}>
                Skip this story
              </SuprButton>
            </>
          ) : (
            <Text style={{color: colors.text}}>
              This match changed. Review the latest matches before saving.
            </Text>
          )}
        </>
      ) : (
        <>
          {undo && (
            <SuprButton
              size="sm"
              variant="ghost"
              disabled={pending}
              onPress={() => decide('undo')}>
              Undo skip
            </SuprButton>
          )}
          <Text style={{color: colors.textMuted}}>
            {items.length
              ? 'I found these connections in your downloaded feed. Only the knots you approve go into Notebook.'
              : 'You’re caught up. I’ll check for matches when your feed or saved knowledge changes.'}
          </Text>
          {items.slice(0, limit).map(suggestion => (
            <WorkspaceLink
              key={suggestion.id}
              disabled={pending}
              title={suggestion.story.title}
              icon="source-branch"
              description={
                suggestion.story.source.name + ' · ' + reason(suggestion.match)
              }
              onPress={() => {
                select(suggestion);
                tell('');
                setUndo(undefined);
              }}
            />
          ))}
          {items.length > limit && (
            <SuprButton variant="ghost" onPress={() => expand(limit + 6)}>
              Show more matches
            </SuprButton>
          )}
        </>
      )}
    </Sheet.ScrollView>
  );
});

export function matchSummary(count: number) {
  return count === 1 ? '1 thread match' : count + ' thread matches';
}
const styles = StyleSheet.create({
  panel: {padding: 20, paddingBottom: 56, gap: 14},
});
