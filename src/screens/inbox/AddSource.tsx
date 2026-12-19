import React, {useEffect, useRef, useState, useSyncExternalStore} from 'react';
import {Keyboard, StyleSheet, Text} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import {ROUTES} from '../../utils/navigationConstants';
import {observer} from 'mobx-react-lite';
import {Sheet} from '../../components/Sheet';
import {
  SuprButton,
  SuprCard,
  SuprInput,
  useSuprTheme,
} from '../../components/SuprSurface';
import {ThreadReveal} from '../../components/ThreadReveal';
import {WorkspaceLink} from '../../navigation/WorkspaceLink';
import {interests} from '../../services/interests/store';
import {follow} from '../../services/interests/feed';
import {
  isContentNetworkAllowed,
  subscribeContentPolicy,
} from '../../services/privacy/contentPolicy';
import {type Intake, previewInput} from '../../services/notebook/intake';
import {pickIntakeFile} from '../../services/notebook/pickIntakeFile';
import {articleURL, fromIntake} from '../../services/inbox/items';
import {inbox} from '../../services/inbox/store';
import {mail} from '../../services/mail';
import {threadHubStore} from '../../store/ThreadHubStore';
import {workspaceSyncStore as sync} from '../../store/WorkspaceSyncStore';

type Props = {
  close: () => void;
  email: () => void;
  added: (notice: string) => void;
};
export const AddSource = observer(({close, email, added}: Props) => {
  const {colors} = useSuprTheme();
  const nav = useNavigation<any>();
  const allowed = useSyncExternalStore(
    subscribeContentPolicy,
    isContentNetworkAllowed,
  );
  const [mode, choose] = useState<'choose' | 'feed' | 'text'>('choose');
  const [draft, edit] = useState('');
  const [review, show] = useState<Intake>();
  const [error, tell] = useState('');
  const [busy, wait] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  const candidate = mode === 'feed' ? follow(draft) : null;
  const topic = candidate && !/^https:\/\//i.test(draft.trim());
  const profile = threadHubStore.user?.uid;
  const syncs =
    !!profile &&
    sync.enabled &&
    sync.owner === profile &&
    sync.includeInterests;
  const muted = {color: colors.textMuted};
  const back = () => {
    edit('');
    tell('');
    show(undefined);
    choose('choose');
  };
  async function run(action: 'file' | 'text' | 'save' | 'feed') {
    if (request.current) return;
    Keyboard.dismiss();
    const controller = new AbortController();
    request.current = controller;
    wait(true);
    tell('');
    try {
      if (action === 'feed' && candidate && allowed) {
        if (await interests.refresh(candidate))
          added('Following ' + candidate.name);
        else tell(interests.notice || 'Couldn’t follow this feed. Try again.');
      } else if (action === 'save' && review) {
        if (await inbox.add(fromIntake(review)))
          added('Added to your reading inbox');
        else tell(inbox.notice || 'Couldn’t add this item.');
      } else if (action === 'file') {
        const result = await pickIntakeFile(controller.signal);
        if (!controller.signal.aborted) show(result);
      } else if (action === 'text') show(previewInput(draft));
    } catch (e) {
      if (!controller.signal.aborted)
        tell(
          action === 'feed'
            ? 'Couldn’t read this feed.'
            : e instanceof Error
              ? e.message
              : 'Try another source.',
        );
    } finally {
      request.current = null;
      wait(false);
    }
  }
  return (
    <Sheet
      isVisible
      title={
        review
          ? 'Review before adding'
          : mode === 'feed'
            ? 'Follow a source'
            : mode === 'text'
              ? 'Link or text'
              : 'Add to inbox'
      }
      onClose={close}
      snapPoints={['78%', '96%']}>
      <Sheet.ScrollView
        key={review ? 'preview' : mode}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.body}>
        <ThreadReveal style={styles.stack}>
          {review ? (
            <>
              <Text style={[styles.heading, {color: colors.text}]}>
                {review.source}
              </Text>
              <Text style={muted}>{review.notice || review.detail}</Text>
              <Text style={muted}>
                The preview below stays on this device. You can clip a passage
                into a thread later.
              </Text>
              <SuprCard>
                <Text style={{color: colors.text}} selectable>
                  {review.excerpts.join('\n\n')}
                </Text>
              </SuprCard>
              <SuprButton
                disabled={busy || !inbox.ready}
                onPress={() => run('save')}>
                Add to inbox
              </SuprButton>
            </>
          ) : mode === 'choose' ? (
            <>
              <WorkspaceLink
                icon="link-variant"
                title="Link or text"
                description="Keep a URL or a passage for later."
                disabled={busy}
                onPress={() => choose('text')}
              />
              <WorkspaceLink
                icon="file-document-outline"
                title={busy ? 'Reading file…' : 'Choose a file'}
                description="PDF, newsletter, document or file reference"
                disabled={busy}
                onPress={() => run('file')}
              />
              <WorkspaceLink
                icon="book-open-page-variant-outline"
                title="Import a full document"
                description="Use Documents for page search and reading progress."
                disabled={busy}
                onPress={() => {
                  close();
                  nav.navigate(ROUTES.DOCUMENTS);
                }}
              />
              <WorkspaceLink
                icon="rss"
                title="RSS or topic"
                description="Follow a publication or an interest."
                disabled={busy}
                onPress={() => choose('feed')}
              />
              <WorkspaceLink
                icon="email-outline"
                title={mail.connected ? 'Manage email' : 'Connect email'}
                description="Read mail and newsletters from your inbox."
                disabled={busy}
                onPress={email}
              />
            </>
          ) : mode === 'feed' ? (
            <>
              <SuprInput
                label="Public RSS or Atom URL, or topic"
                placeholder="https://… or ocean life"
                autoCapitalize="none"
                value={draft}
                onChangeText={edit}
                maxLength={2048}
                editable={!busy}
              />
              <Text style={muted}>
                {!allowed
                  ? 'Network access is off in Settings.'
                  : topic
                    ? 'Following sends this topic to Google News.'
                    : 'Task Thread contacts this public feed directly. Avoid private links and feed keys.'}
                {syncs ? ' Your followed sources sync with Firebase.' : ''}
              </Text>
              <SuprButton
                disabled={
                  busy ||
                  !candidate ||
                  !articleURL(candidate.url) ||
                  !allowed ||
                  interests.busy ||
                  !interests.ready
                }
                onPress={() => run('feed')}>
                {busy ? 'Checking feed…' : 'Follow'}
              </SuprButton>
            </>
          ) : (
            <>
              <SuprInput
                label="Paste a link or text"
                placeholder="https://…"
                autoCapitalize="none"
                multiline
                value={draft}
                onChangeText={edit}
                maxLength={4000}
              />
              <Text style={muted}>
                Links stay unopened until you choose to read them.
              </Text>
              <SuprButton
                disabled={busy || !draft.trim()}
                onPress={() => run('text')}>
                Preview
              </SuprButton>
            </>
          )}
          {!!error && (
            <Text accessibilityRole="alert" style={{color: colors.danger}}>
              {error}
            </Text>
          )}
          {(!!review || mode !== 'choose') && (
            <SuprButton
              variant="ghost"
              disabled={busy}
              onPress={
                review && mode === 'text'
                  ? () => {
                      show(undefined);
                      tell('');
                    }
                  : back
              }>
              Back
            </SuprButton>
          )}
        </ThreadReveal>
      </Sheet.ScrollView>
    </Sheet>
  );
});
const styles = StyleSheet.create({
  body: {padding: 18, paddingBottom: 48},
  stack: {gap: 14},
  heading: {fontSize: 21, fontWeight: '700'},
});
