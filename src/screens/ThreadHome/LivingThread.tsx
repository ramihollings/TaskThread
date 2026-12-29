import {personalCloud} from '../../store/PersonalCloudStore';
import React, {useMemo, useRef, useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {observer} from 'mobx-react';
import {Sheet} from '../../components/Sheet';
import {SuprButton, useSuprTheme} from '../../components/SuprSurface';
import {homeLimit} from '../../services/notebook/homeMap';
import {threadGlass} from '../../theme/threadGlass';
import {indexed} from '../../services/vault/rows';
import {interests} from '../../services/interests/store';
import {
  currentSource,
  followQuestion,
  record,
  reference,
  statusOf,
  undo,
  undoable,
  type Decision,
} from '../../services/living';
import {digest} from '../../services/living/digest';
import {
  canFollow,
  questionSource,
  review,
  type Update,
} from '../../services/living/questions';
import type {Entry} from '../../services/notebook/recall';
import {threadHubStore} from '../../store/ThreadHubStore';
import {workspaceSyncStore as sync} from '../../store/WorkspaceSyncStore';

const labels: Record<Decision['action'], string> = {
  replace: 'Replaced earlier evidence',
  context: 'Added context',
  uncertain: 'Saved for review',
  dismiss: 'Dismissed a feed match',
  flag: 'Marked for review',
  verify: 'Verified',
};
const date = (at: number) =>
  at > 0 ? new Date(at).toLocaleDateString() : 'Undated';

type Mode = 'overview' | 'edit' | 'review' | 'history' | 'compare';

export const LivingThread = observer(
  ({
    label,
    items,
    match,
    onOpen,
  }: {
    label: string;
    items: Entry[];
    match?: Update;
    onOpen: (item: Entry) => void;
  }) => {
    const {colors: c, mode: themeMode} = useSuprTheme();
    const glass = threadGlass[themeMode];
    const [mode, show] = useState<Mode>('overview');
    const [expanded, expand] = useState(false);
    const [prompt, type] = useState('');
    const [selection, select] = useState<Entry>();
    const [substitute, setSubstitute] = useState<Entry>();
    const [snapshot, compare] = useState<Update>();
    const [limit, more] = useState(5);
    const [message, tell] = useState('');
    const [busy, pending] = useState(false);
    const lock = useRef(false);
    const book = interests.data;
    const living = book.living;
    const pins = book.homePins ?? [];
    const pinned = pins.includes(label);
    const [choosing, choose] = useState(false);
    const pin = (replace?: string) => {
      if (!pinned && pins.length >= homeLimit && !replace) {
        choose(!choosing);
        return;
      }
      const next = pinned
        ? pins.filter(t => t !== label)
        : replace
          ? pins.map(t => (t === replace ? label : t))
          : [...pins, label];
      choose(false);
      void save(
        () => ({homePins: next}),
        pinned ? 'Unpinned from Home.' : 'Pinned to Home on this device.',
      );
    };
    const summary = useMemo(
      () => (expanded ? digest(label, items, living) : undefined),
      [expanded, label, items, living],
    );
    const q = living?.questions.find(item => item.label === label);
    const timeline = living?.history.filter(d => d.label === label) ?? [];
    const recent = timeline[0];
    const eligible = items.filter(item => currentSource(living, item.key));
    const needs = items.filter(
      item => statusOf(living, item.key) === 'Needs review',
    );
    const current =
      eligible.find(item => statusOf(living, item.key) === 'Verified') ??
      eligible[0];
    const sourceKey = useMemo(
      () => (q && living ? questionSource(living)(q) : undefined),
      [living, q],
    );
    const original = eligible.find(item => item.key === sourceKey);
    const anchor = original ?? current;
    const feeds = new Set(
      book.sources
        .filter(s => !book.mutedFeeds?.includes(s.url))
        .map(s => s.url),
    );
    const downloaded = book.stories.filter(s => feeds.has(s.source.url)).length;
    const picked = items.find(item => item.owner === selection?.owner);
    const replacing = eligible.find(i => i.owner === substitute?.owner);
    const uid = threadHubStore.user?.uid;
    const syncs =
      sync.enabled && sync.includeInterests && !!uid && sync.owner === uid;
    const hint = {color: c.textMuted, fontSize: 13, lineHeight: 19};
    const body = {color: c.text, fontSize: 15, lineHeight: 22};
    const heading = {color: c.text, fontWeight: '600' as const, fontSize: 16};
    const go = (next: Mode) => {
      show(next);
      choose(false);
      select(undefined);
      setSubstitute(undefined);
      more(5);
      tell('');
    };
    async function save(
      patch: () => Parameters<typeof interests.update>[0],
      notice: string,
    ) {
      if (lock.current) return;
      if (interests.data !== book || !interests.ready) {
        tell('This thread changed. Please check it again.');
        return;
      }
      lock.current = true;
      pending(true);
      try {
        const change = patch();
        if (change.notes && !indexed && change.notes.length > 150) {
          tell('Notebook full. Remove a knot before saving another.');
          return;
        }
        await interests.update(change);
        go('overview');
        tell(notice);
      } catch {
        tell('Couldn’t save this change. Check device storage and try again.');
      } finally {
        lock.current = false;
        pending(false);
      }
    }
    const action = (
      title: string,
      run: () => void,
      primary = false,
      disabled = false,
    ) => (
      <SuprButton
        size="sm"
        shape="pill"
        disabled={disabled || busy}
        variant={primary ? 'primary' : 'secondary'}
        onPress={run}>
        {title}
      </SuprButton>
    );
    const link = (text: string, run: () => void) => (
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={run}
        style={styles.link}>
        <Text style={[styles.actionText, {color: c.brand}]}>{text}</Text>
      </Pressable>
    );
    const reviewRows = (entries: Entry[], pick: (item: Entry) => void) => (
      <>
        {entries.slice(0, limit).map(item => (
          <Pressable
            key={item.key}
            accessibilityRole="button"
            disabled={busy}
            style={[styles.quote, {borderLeftColor: c.brand}]}
            onPress={() => pick(item)}>
            <Text style={hint}>
              {statusOf(living, item.key)} · {date(item.updated)}
            </Text>
            <Text style={body} numberOfLines={3}>
              {item.title}
            </Text>
          </Pressable>
        ))}
        {entries.length > limit &&
          link('Show more sources', () => more(limit + 8))}
      </>
    );
    const valid =
      match &&
      match.question === snapshot?.question &&
      match.story === snapshot.story &&
      match.source.owner === snapshot.source.owner &&
      match.preview === snapshot.preview
        ? match
        : undefined;

    return (
      <View
        style={[
          styles.card,
          {
            backgroundColor: glass.fill,
            borderColor: glass.edge,
            borderTopColor: glass.shine,
          },
        ]}>
        <View style={styles.row}>
          <Icon
            name={mode === 'history' ? 'history' : 'source-branch'}
            size={19}
            color={c.brand}
          />
          <Text style={[heading, styles.heading]}>
            {mode === 'overview'
              ? q
                ? 'Following'
                : 'Thread overview'
              : mode === 'edit'
                ? 'Follow a question'
                : mode === 'history'
                  ? 'Timeline'
                  : mode === 'compare'
                    ? 'Compare sources'
                    : 'Review evidence'}
          </Text>
          {mode === 'overview' && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                pinned
                  ? 'Unpin from Home'
                  : choosing
                    ? 'Cancel replacement'
                    : 'Pin to Home'
              }
              accessibilityState={{disabled: busy, selected: pinned}}
              disabled={busy}
              onPress={() => pin()}
              style={({pressed}) => [
                styles.pin,
                {
                  backgroundColor:
                    pinned || pressed || choosing
                      ? glass.selection
                      : glass.lens,
                },
              ]}>
              <Icon
                name={pinned ? 'pin' : 'pin-outline'}
                size={17}
                color={c.brand}
              />
              <Text style={{color: c.brand}}>
                {pinned ? 'Pinned' : choosing ? 'Cancel' : 'Pin'}
              </Text>
            </Pressable>
          )}
        </View>
        {mode === 'overview' && (
          <>
            {choosing && (
              <View>
                <Text style={body}>
                  All four spots are pinned. Choose one to replace.
                </Text>
                {pins.map(name => (
                  <Pressable
                    key={name}
                    accessibilityRole="button"
                    accessibilityLabel={'Replace ' + name}
                    style={styles.link}
                    onPress={() => pin(name)}>
                    <Text style={{color: c.brand}}>{name}</Text>
                  </Pressable>
                ))}
              </View>
            )}
            {q ? (
              <Text style={body}>{q.prompt}</Text>
            ) : (
              <Text style={hint}>
                {eligible.length} current · {needs.length} to review ·{' '}
                {items.length - eligible.length - needs.length} earlier
              </Text>
            )}
            {match && (
              <>
                <Text style={hint}>
                  {match.story.source.name} · {date(match.story.date)}
                </Text>
                <Text style={heading} numberOfLines={3}>
                  {match.story.title}
                </Text>
                {action(
                  'Compare sources',
                  () => {
                    compare(match);
                    go('compare');
                  },
                  true,
                )}
              </>
            )}
            {q && !match && (
              <Text style={hint}>
                {!eligible.length
                  ? 'Review your sources to resume matching.'
                  : !original || !canFollow(q.prompt, original)
                    ? 'Matching paused. Edit the question to choose a current source with a shared word.'
                    : !book.sources.length
                      ? 'Add a feed in + to look for related reading.'
                      : !feeds.size
                        ? 'All feeds are muted. Unmute one in Feeds to resume matching.'
                        : !downloaded
                          ? 'Refresh your feeds to check for related stories.'
                          : 'No new match in ' +
                            downloaded +
                            (downloaded === 1
                              ? ' downloaded story.'
                              : ' downloaded stories.') +
                            ' Your question stays on this device.'}
              </Text>
            )}
            {eligible.length > 1 && (
              <>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{expanded}}
                  style={styles.summary}
                  onPress={() => expand(!expanded)}>
                  <Text style={[styles.actionText, {color: c.brand}]}>
                    What I’ve saved
                  </Text>
                  <Icon
                    name={expanded ? 'chevron-up' : 'chevron-down'}
                    size={18}
                    color={c.brand}
                  />
                </Pressable>
                {summary && (
                  <>
                    {!!summary.concepts.length && (
                      <Text style={hint}>
                        Across sources ·{' '}
                        {summary.concepts
                          .map(([term, count]) => term + ' (' + count + ')')
                          .join('  ·  ')}
                      </Text>
                    )}
                    {summary.quotes.map(({item, quote}) => (
                      <Pressable
                        key={item.key}
                        accessibilityRole="button"
                        accessibilityHint="Open source in Notebook"
                        style={[styles.quote, {borderLeftColor: c.brand}]}
                        onPress={() => onOpen(item)}>
                        <Text style={body}>“{quote}”</Text>
                        <Text style={hint}>
                          {item.kind} · {date(item.updated)} ·{' '}
                          {statusOf(living, item.key)} ↗
                        </Text>
                      </Pressable>
                    ))}
                    {!summary.quotes.length && (
                      <Text style={hint}>
                        Save a passage to see its words here.
                      </Text>
                    )}
                  </>
                )}
              </>
            )}
            <View style={styles.row}>
              {(q || anchor) &&
                link(q ? 'Edit question' : 'Follow a question', () => {
                  type(q?.prompt ?? '');
                  go('edit');
                })}
              {link('Review evidence', () => go('review'))}
              {!!recent && link('Timeline', () => go('history'))}
            </View>
          </>
        )}
        {mode === 'edit' && (
          <>
            <Text style={hint}>
              I’ll compare downloaded feed stories with a knot in this thread.
              Only you can change the evidence.
            </Text>
            <Sheet.TextInput
              accessibilityLabel="Question to follow"
              placeholder="What do you want to learn?"
              value={prompt}
              onChangeText={type}
              autoCapitalize="sentences"
              editable={!busy}
              multiline
              maxLength={220}
              placeholderTextColor={c.textMuted}
              style={[
                styles.input,
                body,
                {backgroundColor: c.surface, borderColor: c.borderStrong},
              ]}
            />
            {anchor && (
              <>
                <Text style={hint}>
                  Use two specific words and include one from your source.
                </Text>
                <Text style={body} numberOfLines={3}>
                  {(picked ?? anchor).title}
                </Text>
                {action(
                  q ? 'Update question' : 'Follow on this device',
                  () =>
                    save(
                      () => ({
                        living: followQuestion(
                          book,
                          label,
                          prompt,
                          picked ?? anchor,
                        ),
                      }),
                      'Following this question.',
                    ),
                  true,
                  !canFollow(prompt, picked ?? anchor) ||
                    (!q && (living?.questions.length ?? 0) >= 100),
                )}
                {!q && (living?.questions.length ?? 0) >= 100 && (
                  <Text style={hint}>
                    You’re following 100 questions. Stop following one to add
                    another.
                  </Text>
                )}
                {eligible.length > 1 && (
                  <>
                    <Text style={hint}>Or choose another source</Text>
                    {reviewRows(
                      eligible.filter(i => i !== (picked ?? anchor)),
                      select,
                    )}
                  </>
                )}
              </>
            )}
            {q &&
              action('Stop following', () =>
                save(
                  () => ({
                    living: {
                      questions: living!.questions.filter(item => item !== q),
                      history: living!.history,
                    },
                  }),
                  'Stopped following. Saved knots stay in Notebook.',
                ),
              )}
          </>
        )}
        {mode === 'compare' &&
          (valid ? (
            <>
              <Text style={hint}>
                Shared words · {valid.shared.slice(0, 4).join(' · ')}
              </Text>
              <Text style={heading}>Saved · {date(valid.source.updated)}</Text>
              <Text style={body}>
                {[valid.source.title, valid.source.body]
                  .filter(Boolean)
                  .join('\n')}
              </Text>
              <Text style={heading}>
                From your feed · {date(valid.story.date)}
              </Text>
              <Text selectable style={body}>
                {valid.preview}
              </Text>
              <Text style={hint}>
                A match can be wrong. Replacing moves the entire saved knot to
                Earlier across all threads.{' '}
                {syncs || personalCloud.enabled
                  ? 'Notebook sync is on. Your review labels stay here, so another phone can still use earlier or uncertain knots.'
                  : 'Your review stays on this device.'}
              </Text>
              {action(
                'Save as context',
                () =>
                  save(
                    () => review(book, valid, 'context'),
                    'Added a new knot.',
                  ),
                true,
              )}
              {action('Save and replace earlier knot', () =>
                save(
                  () => review(book, valid, 'replace'),
                  'Previous evidence is in Earlier. Undo in Timeline.',
                ),
              )}
              {action('Save as uncertain', () =>
                save(
                  () => review(book, valid, 'uncertain'),
                  'Held for review. Excluded from answers.',
                ),
              )}
              {link('Dismiss this match', () =>
                save(
                  () => review(book, valid, 'dismiss'),
                  'Dismissed. Undo in Timeline.',
                ),
              )}
            </>
          ) : (
            <Text style={hint}>
              This match changed. Return to the thread and review the latest
              evidence.
            </Text>
          ))}
        {mode === 'review' &&
          (!picked ? (
            <>
              <Text style={hint}>
                Select a knot to verify or flag. Earlier evidence and knots
                marked for review stay out of private answers.
              </Text>
              {reviewRows([...needs, ...eligible], select)}
            </>
          ) : (
            <>
              <Text style={hint}>
                {picked.kind} · {date(picked.updated)}
              </Text>
              <Text style={body}>{picked.title}</Text>
              {!!picked.body && <Text style={body}>{picked.body}</Text>}
              {statusOf(living, picked.key) !== 'Verified' &&
                action(
                  'Mark verified',
                  () =>
                    save(
                      () => ({
                        living: record(book, {
                          label,
                          from: reference(picked),
                          at: Date.now(),
                          action: 'verify',
                        }),
                      }),
                      'Marked verified.',
                    ),
                  true,
                )}
              {statusOf(living, picked.key) !== 'Needs review' &&
                action('Mark uncertain', () =>
                  save(
                    () => ({
                      living: record(book, {
                        label,
                        from: reference(picked),
                        at: Date.now(),
                        action: 'flag',
                      }),
                    }),
                    'Held for review. Excluded from answers.',
                  ),
                )}
              {replacing ? (
                <>
                  <Text style={hint}>
                    This replaces the whole knot across every thread. The
                    original stays in Earlier.
                  </Text>
                  <Text style={body}>{replacing.title}</Text>
                  {!!replacing.body && (
                    <Text style={body}>{replacing.body}</Text>
                  )}
                  {action('Confirm replacement', () =>
                    save(
                      () => ({
                        living: record(book, {
                          label,
                          from: reference(picked),
                          to: reference(replacing),
                          at: Date.now(),
                          action: 'replace',
                        }),
                      }),
                      'Moved the original to Earlier.',
                    ),
                  )}
                  {link('Choose another source', () =>
                    setSubstitute(undefined),
                  )}
                </>
              ) : (
                eligible.some(i => i !== picked) && (
                  <>
                    <Text style={hint}>Or select a replacement to compare</Text>
                    {reviewRows(
                      eligible.filter(i => i !== picked),
                      setSubstitute,
                    )}
                  </>
                )
              )}
            </>
          ))}
        {mode === 'history' && living && (
          <>
            {timeline.slice(0, limit).map((change, i) => {
              const from = items.find(item => item.key === change.from.key);
              const to = items.find(item => item.key === change.to?.key);
              return (
                <View
                  key={i}
                  style={[styles.quote, {borderLeftColor: c.brand}]}>
                  <Text style={hint}>
                    {date(change.at)} · {labels[change.action]}
                  </Text>
                  {from && (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => onOpen(from)}>
                      <Text style={body} numberOfLines={2}>
                        {from.title}
                      </Text>
                    </Pressable>
                  )}
                  {to && (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => onOpen(to)}>
                      <Text style={body} numberOfLines={2}>
                        → {to.title}
                      </Text>
                    </Pressable>
                  )}
                  {i === 0 && undoable(living, change) && (
                    <>
                      {change.to && change.revision && (
                        <Text style={hint}>
                          {change.action === 'replace'
                            ? 'The new knot will stay in Notebook for review.'
                            : 'Undo keeps the new knot as current in Notebook.'}
                        </Text>
                      )}
                      {link('Undo last review', () =>
                        save(
                          () => ({living: undo(living, change)}),
                          'Review undone.',
                        ),
                      )}
                    </>
                  )}
                </View>
              );
            })}
            {timeline.length > limit &&
              link('Show earlier reviews', () => more(limit + 8))}
          </>
        )}
        {mode !== 'overview' && link('Back to thread', () => go('overview'))}
        {(!!message || busy) && (
          <Text accessibilityLiveRegion="polite" style={hint}>
            {busy ? 'Saving…' : message}
          </Text>
        )}
      </View>
    );
  },
);

const styles = StyleSheet.create({
  heading: {flexGrow: 1, flexShrink: 1},
  pin: {
    minHeight: 48,
    alignItems: 'center',
    flexDirection: 'row',
    gap: 5,
    paddingHorizontal: 12,
    borderRadius: 24,
  },
  summary: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 44,
  },
  actionText: {fontWeight: '600'},
  card: {
    padding: 16,
    gap: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 22,
  },
  row: {flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12},
  input: {
    borderRadius: 14,
    minHeight: 64,
    padding: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  quote: {paddingLeft: 12, borderLeftWidth: 2, gap: 4, minHeight: 48},
  link: {minHeight: 44, justifyContent: 'center'},
});
