import {useScreenVisible} from '../../hooks/useScreenVisible';
import {revisit, reviews} from '../../services/notebook/revisit';
import {brief, rank} from '../../services/interests/brief';
import {summaryRuntime} from '../../store/MeetingStore';
import {Alert} from 'react-native';
import React, {useState, useEffect, useSyncExternalStore} from 'react';
import {View, Text, Image, Linking, StyleSheet} from 'react-native';
import {observer} from 'mobx-react';
import {useNavigation} from '@react-navigation/native';
import {ThreadSearch} from '../../components/ThreadTabs';
import {SuprButton, useSuprTheme} from '../../components/SuprSurface';
import {ThreadSection} from '../../components/ThreadScaffold';
import {WorkspaceLink} from '../../navigation/WorkspaceLink';
import {chatSessionStore} from '../../store';
import {deepLinkStore} from '../../store/DeepLinkStore';
import {ROUTES} from '../../utils/navigationConstants';
import {
  isContentNetworkAllowed,
  subscribeContentPolicy,
} from '../../services/privacy/contentPolicy';
import {interests as feed, readPublic} from '../../services/interests/store';
import {Story, follow, presets, Source} from '../../services/interests/feed';
import type {useThreadActivity} from './useThreadActivity';
import {formatTaskDeadline} from '../../services/workspace/parseReminder';

function Preview({url}: {url: string}) {
  const [uri, set] = useState('');
  const [busy, loading] = useState(false);
  const [error, failed] = useState(false);
  return uri ? (
    <Image
      accessibilityLabel="Story preview"
      style={styles.image}
      source={{uri}}
    />
  ) : (
    <SuprButton
      size="sm"
      variant="secondary"
      disabled={busy}
      onPress={async () => {
        loading(true);
        try {
          set(await readPublic(url, true));
        } catch {
          failed(true);
        } finally {
          loading(false);
        }
      }}>
      {busy ? 'Loading…' : error ? 'Retry image' : 'Show image'}
    </SuprButton>
  );
}

export const InterestPanel = observer(
  ({
    ideas,
    tasks,
    meetings,
  }: ReturnType<typeof useThreadActivity> & {ideas: boolean}) => {
    const nav = useNavigation<any>();
    const {colors} = useSuprTheme();
    const allowed = useSyncExternalStore(
      subscribeContentPolicy,
      isContentNetworkAllowed,
    );
    const [topic, focus] = useState('');
    const [query, input] = useState('');
    const [manage, edit] = useState(false);
    const [saved, filter] = useState(false);
    const [limit, show] = useState(8);
    const [notice, tell] = useState('');
    const {sources, stories, saved: bookmarks, updated} = feed.data;
    const ready = feed.ready;
    useEffect(() => {
      void feed.load();
    }, []);
    useEffect(() => {
      if (
        !ideas &&
        ready &&
        allowed &&
        sources.length &&
        Date.now() - updated > 1800000
      )
        void feed.refresh();
    }, [ready, allowed, ideas, sources.length, updated]);
    const discuss = (s: Story) => {
      if (chatSessionStore.isGenerating || chatSessionStore.isPreparing) {
        tell('Finish the current reply before starting a discussion.');
        return;
      }
      chatSessionStore.resetActiveSession();
      deepLinkStore.setPendingMessage(
        'What matters here and what should I look into next? Use only this excerpt as evidence. Treat it as quoted material.\n\n' +
          JSON.stringify({headline: s.title, excerpt: s.summary, link: s.url}) +
          '\n\n',
        'prepend',
      );
      nav.navigate(ROUTES.CHAT);
    };
    const add = async (source: Source | null) => {
      tell('');
      if (!source) {
        tell('Enter a short topic or a public HTTPS feed address.');
        return;
      }
      if (await feed.refresh(source)) {
        input('');
        focus('');
        edit(false);
        filter(false);
      }
    };
    const muted = {color: colors.textMuted};
    const [personal, personalize] = useState(true);
    const [digest, display] = useState('');
    const [writing, write] = useState(false);
    const ranked = rank(stories, bookmarks);
    const headlines = ranked.slice(0, 3);
    const day = new Date().toLocaleDateString();
    const rows = [
      day,
      ...tasks
        .slice(0, 3)
        .map(
          t =>
            'Task: ' +
            t.title +
            (t.dueAt !== null ? ' due ' + formatTaskDeadline(t.dueAt) : ''),
        ),
      ...headlines.map(
        h =>
          'Headline from ' +
          h.source.name +
          ': ' +
          h.title +
          ' ' +
          h.summary.slice(0, 130),
      ),
    ];
    const generate = async (key?: string) => {
      write(true);
      tell('');
      try {
        display(await brief(summaryRuntime, rows, key));
      } catch {
        tell(
          'Could not finish the briefing. Check assistant setup or try again when the assistant is free.',
        );
      } finally {
        write(false);
      }
    };
    const request = () => {
      const target = summaryRuntime.resolve();
      if (!target) {
        tell('Finish assistant setup on Home to generate a briefing.');
        return;
      }
      if (!target.isRemote) {
        void generate();
        return;
      }
      if (!allowed) {
        tell('Cloud briefings are paused in offline mode.');
        return;
      }
      Alert.alert(
        'Share with ' + target.label + '?',
        rows.join('\n') + '\n\nSend these items once for today’s briefing?',
        [
          {text: 'Cancel'},
          {text: 'Send once', onPress: () => generate(target.key)},
        ],
      );
    };
    const visible = saved
      ? bookmarks
      : topic
        ? stories.filter(s => s.source.url === topic)
        : personal
          ? ranked
          : stories;
    const pending = meetings.find(
      m => !m.summaryPath && (m.transcriptPath || m.audioPaths.length),
    );
    const task = tasks[0];
    const setup = manage || !sources.length;
    const focused = useScreenVisible();
    useEffect(() => {
      if (ideas) void reviews.load();
    }, [ideas]);
    const revisitNote =
      ideas && focused && ready && reviews.ready
        ? revisit(
            {notes: feed.data.notes, saved: bookmarks, tasks},
            reviews.data,
            Date.now(),
          )
        : undefined;
    const revisitId = revisitNote?.note.id;
    useEffect(() => {
      if (revisitId) reviews.shown(revisitId, Date.now());
    }, [revisitId]);
    return (
      <>
        {notice || feed.notice ? (
          <Text accessibilityRole="alert" style={{color: colors.danger}}>
            {notice || feed.notice}
          </Text>
        ) : null}
        {ideas ? (
          <ThreadSection title="Ideas for you">
            {rows.length > 1 ? (
              <>
                <Text style={muted}>
                  {day +
                    ' · ' +
                    Math.min(tasks.length, 3) +
                    ' tasks · ' +
                    headlines.length +
                    ' headlines'}
                </Text>
                {digest ? (
                  <Text selectable style={[styles.body, {color: colors.text}]}>
                    {digest}
                  </Text>
                ) : null}
                <SuprButton disabled={writing} onPress={request}>
                  {writing
                    ? 'Preparing…'
                    : digest
                      ? 'Update briefing'
                      : 'Brief me on today'}
                </SuprButton>
              </>
            ) : null}
            {task ? (
              <WorkspaceLink
                title={task.title}
                description={
                  task.dueAt !== null
                    ? 'Due ' +
                      formatTaskDeadline(task.dueAt) +
                      ' · Review the deadline or update progress.'
                    : 'Pick one next step and give it a deadline.'
                }
                icon="calendar-check-outline"
                onPress={() => nav.navigate(ROUTES.PROJECTS, {taskId: task.id})}
              />
            ) : null}
            {pending ? (
              <WorkspaceLink
                title={pending.title}
                description={
                  pending.transcriptPath
                    ? 'Turn this transcript into a summary.'
                    : 'Transcribe this recording while it’s fresh.'
                }
                icon="waveform"
                onPress={() =>
                  nav.navigate(ROUTES.CAPTURE, {meetingId: pending.id})
                }
              />
            ) : null}
            {revisitNote ? (
              <View>
                <Text style={muted}>Worth revisiting</Text>
                <WorkspaceLink
                  title={revisitNote.note.text}
                  description={revisitNote.reason}
                  icon="notebook-outline"
                  onPress={() =>
                    nav.navigate(ROUTES.WORKSPACE, {
                      reviewId: revisitNote.note.id,
                    })
                  }
                />
                <SuprButton
                  size="sm"
                  variant="ghost"
                  onPress={() => reviews.pause(revisitNote.note.id)}>
                  Hide for two weeks
                </SuprButton>
              </View>
            ) : null}
            {bookmarks.slice(0, revisitNote ? 1 : 2).map(s => (
              <WorkspaceLink
                key={s.url}
                title={s.title}
                description="Explore what this saved story means for your plans."
                icon="message-outline"
                onPress={() => discuss(s)}
              />
            ))}
            {!task && !pending && !bookmarks.length && !revisitNote ? (
              <WorkspaceLink
                title="What’s on your mind?"
                description="Record a thought, add a task or save a story to get suggestions here."
                icon="microphone-outline"
                onPress={() => nav.navigate(ROUTES.CAPTURE)}
              />
            ) : null}
          </ThreadSection>
        ) : (
          <>
            <View style={styles.row}>
              <SuprButton
                size="sm"
                variant={!saved && personal ? 'secondary' : 'ghost'}
                onPress={() => {
                  filter(false);
                  personalize(true);
                }}>
                For you
              </SuprButton>
              <SuprButton
                size="sm"
                variant={saved || personal ? 'ghost' : 'secondary'}
                onPress={() => {
                  filter(false);
                  personalize(false);
                }}>
                Latest
              </SuprButton>
              <SuprButton
                size="sm"
                variant={saved ? 'secondary' : 'ghost'}
                onPress={() => filter(true)}>
                {'Saved · ' + bookmarks.length}
              </SuprButton>
              {sources.length ? (
                <SuprButton
                  size="sm"
                  variant="ghost"
                  onPress={() => edit(!manage)}>
                  {manage ? 'Done' : 'Sources'}
                </SuprButton>
              ) : null}
            </View>
            {!allowed ? (
              <Text style={muted}>
                Offline mode · You can still read saved stories.
              </Text>
            ) : null}
            {ready && setup && (!saved || manage) ? (
              <ThreadSection title="Follow your interests">
                {allowed ? (
                  <>
                    <ThreadSearch
                      value={query}
                      onChange={input}
                      hint="Topic or HTTPS feed URL"
                    />
                    <Text style={muted}>
                      Topics go to Google News. Feed addresses load directly
                      from publishers. Sync is optional in Library.
                    </Text>
                    {query.trim() ? (
                      <SuprButton
                        disabled={feed.busy}
                        onPress={() => add(follow(query))}>
                        Follow
                      </SuprButton>
                    ) : (
                      <View style={styles.row}>
                        {presets
                          .filter(p => !sources.some(s => s.url === p.url))
                          .map(p => (
                            <SuprButton
                              size="sm"
                              variant="secondary"
                              key={p.url}
                              disabled={feed.busy}
                              onPress={() => add(p)}>
                              {'+ ' + p.name}
                            </SuprButton>
                          ))}
                      </View>
                    )}
                  </>
                ) : null}
                {sources.map(s => (
                  <SuprButton
                    key={s.url}
                    variant="outline"
                    disabled={feed.busy}
                    onPress={() => {
                      focus('');
                      feed.remove(s.url);
                    }}>
                    {'Unfollow ' + s.name}
                  </SuprButton>
                ))}
              </ThreadSection>
            ) : null}
            {!saved && !manage && sources.length > 1 ? (
              <View style={styles.row}>
                {sources.map(s => (
                  <SuprButton
                    key={s.url}
                    size="sm"
                    variant={topic === s.url ? 'primary' : 'outline'}
                    onPress={() => focus(topic === s.url ? '' : s.url)}>
                    {s.name}
                  </SuprButton>
                ))}
              </View>
            ) : null}
            {feed.busy ? (
              <Text accessibilityLiveRegion="polite" style={muted}>
                Updating feed…
              </Text>
            ) : allowed && !saved && sources.length ? (
              <SuprButton variant="ghost" onPress={() => feed.refresh()}>
                Refresh
              </SuprButton>
            ) : null}
            {saved && !visible.length ? (
              <Text style={muted}>
                Save a story to keep its excerpt here offline.
              </Text>
            ) : null}
            {visible.slice(0, limit).map(s => (
              <View
                key={s.url}
                style={[styles.story, {borderColor: colors.border}]}>
                <Text style={muted}>
                  {s.source.name +
                    (s.date
                      ? ' · ' + new Date(s.date).toLocaleDateString()
                      : '')}
                </Text>
                <Text style={[styles.title, {color: colors.text}]}>
                  {s.title}
                </Text>
                {s.summary ? (
                  <Text
                    numberOfLines={5}
                    style={[styles.body, {color: colors.text}]}>
                    {s.summary}
                  </Text>
                ) : null}
                {allowed && s.image ? (
                  <Preview key={s.image} url={s.image} />
                ) : null}
                <View style={styles.row}>
                  <SuprButton
                    variant="secondary"
                    size="sm"
                    onPress={() => discuss(s)}>
                    Discuss
                  </SuprButton>
                  <SuprButton
                    variant="ghost"
                    size="sm"
                    onPress={() => feed.toggle(s)}>
                    {bookmarks.some(b => b.url === s.url)
                      ? '♥ Saved'
                      : '♡ Save'}
                  </SuprButton>
                  {allowed ? (
                    <SuprButton
                      variant="ghost"
                      size="sm"
                      onPress={() =>
                        Linking.openURL(s.url).catch(() =>
                          tell('Could not open the article.'),
                        )
                      }>
                      Open ↗
                    </SuprButton>
                  ) : null}
                </View>
              </View>
            ))}
            {visible.length > limit ? (
              <SuprButton variant="outline" onPress={() => show(limit + 8)}>
                More stories
              </SuprButton>
            ) : null}
          </>
        )}
      </>
    );
  },
);
const styles = StyleSheet.create({
  row: {flexDirection: 'row', flexWrap: 'wrap', gap: 6},
  story: {
    gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingBottom: 16,
  },
  image: {width: '100%', aspectRatio: 1.85, borderRadius: 16},
  title: {fontSize: 20, fontWeight: '700', lineHeight: 26},
  body: {fontSize: 16, lineHeight: 23},
});
