import {DiscoverySheet, matchSummary} from './DiscoverySheet';
import {useScreenVisible} from '../../hooks/useScreenVisible';
import {revisit, reviews} from '../../services/notebook/revisit';
import {brief, rank} from '../../services/interests/brief';
import {summaryRuntime} from '../../store/MeetingStore';
import {Alert} from 'react-native';
import React, {useState, useEffect, useSyncExternalStore} from 'react';
import {View, Text, StyleSheet} from 'react-native';
import {observer} from 'mobx-react';
import {useNavigation} from '@react-navigation/native';
import {SuprButton, useSuprTheme} from '../../components/SuprSurface';
import {ThreadSection} from '../../components/ThreadScaffold';
import {WorkspaceLink} from '../../navigation/WorkspaceLink';
import {prepareDiscussion} from '../../services/interests/discuss';
import {ROUTES} from '../../utils/navigationConstants';
import {
  isContentNetworkAllowed,
  subscribeContentPolicy,
} from '../../services/privacy/contentPolicy';
import {interests as feed} from '../../services/interests/store';
import {StoryArt} from '../inbox/StoryArt';
import {Story} from '../../services/interests/feed';
import type {useThreadActivity} from './useThreadActivity';
import {formatTaskDeadline} from '../../services/workspace/parseReminder';

export const InterestPanel = observer(
  ({tasks}: ReturnType<typeof useThreadActivity>) => {
    const nav = useNavigation<any>();
    const {colors} = useSuprTheme();
    const allowed = useSyncExternalStore(
      subscribeContentPolicy,
      isContentNetworkAllowed,
    );
    const focused = useScreenVisible();
    const [discovery, showDiscovery] = useState(false);
    const [notice, tell] = useState('');
    const {stories, saved: bookmarks} = feed.data;
    const ready = feed.ready;
    useEffect(() => {
      void feed.load();
    }, []);
    const muted = {color: colors.textMuted};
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
    const preview = (s: Story, index: number) => (
      <StoryArt
        title={s.title}
        kind={s.source.name}
        url={s.image}
        automatic={feed.data.autoImages === true && index < 3}
      />
    );
    useEffect(() => {
      void reviews.load();
    }, []);
    const revisitNote =
      focused && ready && reviews.ready
        ? revisit(
            {notes: feed.data.notes, saved: bookmarks, tasks},
            reviews.data,
            Date.now(),
          )
        : undefined;
    const suggestions = (bookmarks.length ? bookmarks : headlines).slice(
      0,
      revisitNote ? 1 : 2,
    );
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
        {discovery && <DiscoverySheet onClose={() => showDiscovery(false)} />}
        {!!feed.discoveries.length && (
          <WorkspaceLink
            title={matchSummary(feed.discoveries.length)}
            description="Review stories related to your saved knowledge."
            icon="source-branch"
            onPress={() => showDiscovery(true)}
          />
        )}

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
          {suggestions.map((s, index) => (
            <View key={s.url}>
              {preview(s, index)}
              <WorkspaceLink
                title={s.title}
                description={
                  s.source.name + ' · Discuss how this affects your plans.'
                }
                icon="message-outline"
                onPress={() => {
                  const error = prepareDiscussion(s);
                  if (error) tell(error);
                  else nav.navigate(ROUTES.CHAT);
                }}
              />
            </View>
          ))}
          {!suggestions.length && !revisitNote ? (
            <Text style={muted}>
              Clip a story or save a knot. I’ll look for links to your other
              reading here.
            </Text>
          ) : null}
        </ThreadSection>
      </>
    );
  },
);
const styles = StyleSheet.create({body: {fontSize: 16, lineHeight: 23}});
