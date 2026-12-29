import {personalCloud} from '../../store/PersonalCloudStore';
import React, {useEffect, useRef, useState, useSyncExternalStore} from 'react';
import {
  Keyboard,
  StyleSheet,
  Text,
  View,
  Pressable,
  useWindowDimensions,
} from 'react-native';
import {threadGlass} from '../../theme/threadGlass';
import {useReducedMotion} from 'react-native-reanimated';
import {observer} from 'mobx-react-lite';
import {Sheet} from '../../components/Sheet';
import {
  SuprButton,
  SuprCard,
  SuprInput,
  useSuprTheme,
} from '../../components/SuprSurface';
import {ThreadReveal} from '../../components/ThreadReveal';
import {GlassIcon, type Illustration} from '../../navigation/GlassArt';
import {LocalKnotReview} from '../KnotReview';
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
import {FeedOptions} from './FeedOptions';
import {threadHubStore} from '../../store/ThreadHubStore';
import {workspaceSyncStore as sync} from '../../store/WorkspaceSyncStore';

type Props = {
  close: () => void;
  voice: () => void;
  saved: (id: string) => void;
  email: () => void;
  connections: () => void;
  added: (notice: string) => void;
};
export const AddSource = observer((props: Props) => {
  const uid = threadHubStore.user?.uid;
  const syncs =
    !!uid && sync.enabled && sync.owner === uid && sync.includeInterests;
  return (
    <AddPanel key={JSON.stringify([uid, syncs])} {...props} syncs={syncs} />
  );
});
const AddPanel = observer(
  ({
    close,
    email,
    connections,
    added,
    voice,
    saved,
    syncs,
  }: Props & {syncs: boolean}) => {
    const {colors, mode: themeMode} = useSuprTheme();
    const dark = themeMode === 'dark';
    const glass = threadGlass[themeMode];
    const reduced = useReducedMotion();
    const {width, fontScale, height} = useWindowDimensions();
    const narrow = width < 360 || fontScale > 1.18;
    const [knot, reviewKnot] = useState(false);
    useEffect(() => {
      void inbox.load();
      void interests.load();
    }, []);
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
    const muted = {color: colors.textMuted};
    const back = () => {
      reviewKnot(false);
      edit('');
      tell('');
      show(undefined);
      choose('choose');
    };
    async function run(
      action: 'file' | 'text' | 'save' | 'feed' | 'knot',
      note?: string,
    ) {
      if (request.current) return;
      Keyboard.dismiss();
      const controller = new AbortController();
      request.current = controller;
      wait(true);
      tell('');
      try {
        if (action === 'knot' && review && note) {
          const id = await interests.capture(note);
          if (!controller.signal.aborted) saved(id);
        } else if (action === 'feed' && candidate && allowed) {
          if (await interests.refresh(candidate)) {
            if (!controller.signal.aborted)
              added('Following ' + candidate.name);
          } else
            tell(interests.notice || 'Couldn’t follow this feed. Try again.');
        } else if (action === 'save' && review) {
          if (await inbox.add(fromIntake(review))) {
            if (!controller.signal.aborted)
              added('Added to your reading inbox');
          } else tell(inbox.notice || 'Couldn’t add this item.');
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
    const choosing = !review && mode === 'choose';
    const actions: [Illustration, string, string, () => void][] = [
      [
        'link',
        'Link or text',
        'Preview a link or pasted text',
        () => choose('text'),
      ],
      [
        'file',
        busy ? 'Opening…' : 'File',
        'From your phone or cloud storage',
        () => run('file'),
      ],
      ['voice', 'Voice', 'Record or import audio', voice],
      ['feed', 'Feeds', 'Follow a topic or publisher', () => choose('feed')],
      ['mail', 'Mail', 'Read newsletters or manage email', email],
      ['connect', 'Connections', 'Read from other apps', connections],
    ];
    return (
      <Sheet
        isVisible
        title={
          knot
            ? 'Review your knot'
            : review
              ? 'Review before adding'
              : mode === 'feed'
                ? 'Follow a source'
                : mode === 'text'
                  ? 'Link or text'
                  : 'Add to Task Thread'
        }
        onClose={close}
        backgroundStyle={[
          styles.glass,
          {
            backgroundColor: glass.sheet,
            borderColor: glass.edge,
            borderTopColor: glass.shine,
          },
        ]}
        snapPoints={
          choosing
            ? [
                Math.min(
                  height * 0.9,
                  (narrow ? 456 : 354) + Math.max(0, fontScale - 1) * 100,
                ),
              ]
            : ['78%', '96%']
        }>
        <Sheet.ScrollView
          key={review ? 'preview' : mode}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.body}>
          <ThreadReveal
            key={knot ? 'knot' : review ? 'review' : mode}
            style={styles.stack}>
            {knot && review ? (
              <LocalKnotReview
                review={review}
                syncs={syncs}
                pending={busy}
                save={note => run('knot', note)}
              />
            ) : review ? (
              <>
                <Text style={[styles.heading, {color: colors.text}]}>
                  {review.source}
                </Text>
                <Text style={muted}>{review.notice || review.detail}</Text>
                <Text style={muted}>
                  Read it later in Inbox or review a knot for your Notebook.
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
                <SuprButton
                  variant="secondary"
                  disabled={busy || !interests.ready}
                  onPress={() => reviewKnot(true)}>
                  Review knot
                </SuprButton>
              </>
            ) : mode === 'choose' ? (
              <View style={styles.grid}>
                {actions.map(([icon, label, hint, runAction], i) => (
                  <ThreadReveal
                    key={icon}
                    index={i}
                    style={narrow ? styles.half : styles.third}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={label}
                      accessibilityHint={hint}
                      testID={'add-' + icon}
                      disabled={busy}
                      onPress={runAction}
                      style={({pressed}) => [
                        styles.tile,
                        {
                          backgroundColor: pressed
                            ? glass.selection
                            : glass.fill,
                          borderColor: glass.edge,
                          borderTopColor: glass.shine,
                        },
                        pressed && !reduced && styles.pressed,
                      ]}>
                      <GlassIcon name={icon} size={38} dark={dark} />
                      <Text
                        style={[styles.label, {color: colors.text}]}
                        numberOfLines={2}
                        adjustsFontSizeToFit
                        minimumFontScale={0.75}>
                        {label}
                      </Text>
                    </Pressable>
                  </ThreadReveal>
                ))}
              </View>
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
                  {personalCloud.enabled
                    ? ' Your subscriptions are included in encrypted cloud sync.'
                    : syncs
                      ? ' Your followed sources sync with Firebase.'
                      : ''}
                </Text>
                {draft.trim() ? (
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
                ) : (
                  <FeedOptions allowed={allowed} tell={tell} added={added} />
                )}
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
                  knot
                    ? () => reviewKnot(false)
                    : review && mode === 'text'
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
  },
);
const styles = StyleSheet.create({
  body: {padding: 14, paddingBottom: 38},
  glass: {borderTopLeftRadius: 30, borderTopRightRadius: 30, borderWidth: 1},
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    maxWidth: 520,
    alignSelf: 'center',
    width: '100%',
  },
  third: {width: '33.333%', padding: 4},
  half: {width: '50%', padding: 4},
  tile: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 92,
    gap: 7,
    paddingHorizontal: 4,
    paddingVertical: 11,
    borderWidth: 1,
    borderRadius: 22,
  },
  label: {fontSize: 14, fontWeight: '500', textAlign: 'center'},
  pressed: {opacity: 0.8, transform: [{scale: 0.97}]},
  stack: {gap: 14},
  heading: {fontSize: 21, fontWeight: '600'},
});
