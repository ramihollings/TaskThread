import React, {useEffect, useMemo, useState} from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {observer} from 'mobx-react';
import {useNavigation} from '@react-navigation/native';
import {KnotMark} from '../../components/KnotMark';
import {Sheet} from '../../components/Sheet';
import {SuprButton, SuprChip, useSuprTheme} from '../../components/SuprSurface';
import {useScreenVisible} from '../../hooks/useScreenVisible';
import {interests} from '../../services/interests/store';
import {homeMap, homeLimit} from '../../services/notebook/homeMap';
import {ROUTES} from '../../utils/navigationConstants';
import {threadGlass} from '../../theme/threadGlass';
import {ThreadSky} from './ThreadSky';
import {ThreadQuestion} from './ThreadQuestion';
import {LivingThread} from './LivingThread';
import {statusOf} from '../../services/living';
import {questionMatches} from '../../services/living/questions';
import type {Entry} from '../../services/notebook/recall';
import {avatarPresence} from '../../services/avatarPresence';
import {threadHubStore} from '../../store/ThreadHubStore';

const count = (n: number, s: string) => n + ' ' + s + (n === 1 ? '' : 's');
export const KnowledgeMap = observer(
  ({
    children,
    newKnot,
    motion = true,
  }: {
    children: React.ReactNode;
    newKnot?: string;
    motion?: boolean;
  }) => {
    const {colors, mode} = useSuprTheme();
    const glass = threadGlass[mode];
    const fibers = glass.fibers;
    const {width, fontScale} = useWindowDimensions();
    const nav = useNavigation<any>();
    const visible = useScreenVisible();
    const [filter, chooseFilter] = useState<
      'Current' | 'Needs review' | 'Earlier'
    >('Current');
    const [active, select] = useState<string>();
    const [limit, more] = useState(8);
    const [groupLimit, expandGroups] = useState(16);
    const [query, search] = useState('');
    const [view, setView] = useState<'all' | 'following' | 'linked'>('all');
    const [asking, ask] = useState(false);
    const [panelWidth, resize] = useState(width - 32);
    const stacked = panelWidth < 322 || fontScale > 1.27;
    useEffect(() => {
      if (visible) void interests.load();
      else {
        select(undefined);
        ask(false);
      }
    }, [visible]);
    const book = visible && interests.ready ? interests.data : null;
    const {knots, groups, pins} = useMemo(
      () =>
        book ? homeMap(book) : {knots: [], groups: [], pins: [] as string[]},
      [book],
    );
    // Only a confirmed local capture may light a strand. Refreshes, edits and
    // background sync also reorder groups, so never infer a save from position.
    const lit = groups
      .slice(0, homeLimit)
      .map(
        g =>
          !!newKnot && g.items.some(k => k.kind === 'Note' && k.id === newKnot),
      );
    const matches = useMemo(
      () => (book ? questionMatches(book, knots) : undefined),
      [book, knots],
    );
    const next = matches?.values().next().value;
    const incoming = next?.story;
    useEffect(() => {
      if (incoming) avatarPresence.signal('FOCUS');
    }, [incoming]);
    const questions = book?.living?.questions;
    const showQuestions = view === 'following' && !!questions?.length;
    const linked = useMemo(() => knots.filter(k => k.tags.length > 1), [knots]);
    const showLinked = view === 'linked' && !active;
    const switchView = (section: typeof view) => {
      setView(section);
      search('');
      expandGroups(16);
      more(8);
      chooseFilter('Current');
    };
    const term = query.trim().toLowerCase();
    const topics = useMemo(() => {
      if (active !== '' || !term) return groups;
      return groups.filter(g => g.label.toLowerCase().includes(term));
    }, [groups, term, active]);
    const followed = useMemo(
      () =>
        (questions ?? [])
          .filter(
            q =>
              !term || (q.label + ' ' + q.prompt).toLowerCase().includes(term),
          )
          .sort(
            (a, b) =>
              Number(matches?.has(b.label)) - Number(matches?.has(a.label)),
          ),
      [questions, term, matches],
    );
    const current = groups.find(g => g.label === active);
    useEffect(() => {
      if (active && !current) {
        select(undefined);
        ask(false);
      }
    }, [active, current]);
    const open = (label: string) => {
      ask(false);
      switchView('all');
      select(label);
    };
    const browsingTopics = !current && (showQuestions || !!term);
    const items = current?.items ?? (showLinked ? linked : knots);
    const buckets = useMemo(() => {
      const result: Record<typeof filter, Entry[]> = {
        Current: [],
        'Needs review': [],
        Earlier: [],
      };
      for (const item of items) {
        const status = statusOf(book?.living, item.key);
        result[status === 'Verified' ? 'Current' : status].push(item);
      }
      return result;
    }, [items, book?.living]);
    const tabs = (Object.keys(buckets) as (keyof typeof buckets)[]).filter(
      k => buckets[k].length,
    );
    const shown = buckets[filter].length ? filter : tabs[0];
    const shownItems = buckets[shown] ?? [];
    const forChat = buckets.Current;
    const openSource = (item: Entry) => {
      select(undefined);
      nav.navigate(ROUTES.WORKSPACE, {
        section: 'notebook',
        reviewId: item.id,
        reviewKind: item.kind,
      });
    };
    const summary = [
      count(knots.length, 'knot'),
      count(groups.length, 'thread'),
    ].join('  ·  ');
    const topic = (
      label: string,
      size: number,
      i: number,
      floating: boolean,
    ) => (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label + ', ' + count(size, 'knot')}
        accessibilityHint={
          active === undefined && lit[i]
            ? 'Includes your new knot'
            : pins.includes(label)
              ? 'Pinned to Home'
              : undefined
        }
        accessibilityState={{selected: active === label}}
        key={label}
        onPress={() => open(label)}
        style={({pressed}) => [
          styles.tag,
          floating
            ? {
                position: 'absolute',
                maxWidth: '34%',
                ...(i % 2 ? {right: 8} : {left: 8}),
                ...(i === 0 || i === 3 ? {top: 8} : {bottom: 8}),
              }
            : {maxWidth: '100%'},
          pressed && {opacity: 0.65},
        ]}>
        <View
          style={[
            styles.pill,
            {
              backgroundColor:
                active === undefined && lit[i] ? glass.selection : glass.lens,
              borderColor:
                active === undefined && lit[i]
                  ? fibers[i % 4]
                  : fibers[i % 4] + '55',
              borderTopColor: glass.shine,
            },
          ]}>
          {pins.includes(label) ? (
            <Icon name="pin" size={13} color={fibers[i % 4]} />
          ) : (
            <View style={[styles.dot, {backgroundColor: fibers[i % 4]}]} />
          )}
          <Text
            numberOfLines={floating ? 1 : undefined}
            style={[styles.label, {color: colors.text}]}>
            {label}
          </Text>
          <Text style={[styles.count, {color: fibers[i % 4]}]}>{size}</Text>
        </View>
      </Pressable>
    );
    return (
      <View style={styles.root}>
        <View
          style={[
            styles.panel,
            {borderColor: glass.edge, backgroundColor: glass.sky[1]},
          ]}
          onLayout={e => resize(e.nativeEvent.layout.width)}>
          <ThreadSky
            mode={mode}
            count={stacked ? 0 : groups.length}
            pulse={motion ? newKnot : undefined}
            lit={lit}
          />
          {children}
          {!stacked &&
            groups
              .slice(0, homeLimit)
              .map((group, i) =>
                topic(group.label, group.items.length, i, true),
              )}
        </View>
        {stacked && groups.length > 0 && (
          <View style={styles.wrap}>
            {groups
              .slice(0, homeLimit)
              .map((g, i) => topic(g.label, g.items.length, i, false))}
          </View>
        )}
        {knots.length > 0 ? (
          <Pressable
            testID="knowledge-map-all"
            accessibilityRole="button"
            accessibilityLabel={'Explore all saved knowledge. ' + summary}
            onPress={() => open('')}
            style={({pressed}) => [
              styles.row,
              styles.knowledge,
              pressed && {backgroundColor: glass.selection},
            ]}>
            <KnotMark mode={mode} size={22} />
            <Text style={[styles.title, {color: colors.text}]}>
              Your knowledge
            </Text>
            <Text
              accessibilityLiveRegion="polite"
              style={{color: colors.textMuted}}>
              {summary}
            </Text>
            <Icon name="chevron-right" size={19} color={colors.textMuted} />
          </Pressable>
        ) : (
          <Text style={[styles.intro, {color: colors.text}]}>
            {visible && interests.notice && !book
              ? 'I couldn’t open your Notebook.'
              : 'What are you curious about?'}
          </Text>
        )}
        {next && (
          <Pressable
            accessibilityRole="button"
            onPress={() => open(next.question.label)}
            style={({pressed}) => [
              styles.update,
              {
                backgroundColor: pressed ? glass.selection : glass.fill,
                borderColor: glass.edge,
                borderTopColor: glass.shine,
              },
            ]}>
            <Icon name="source-branch" size={19} color={colors.brand} />
            <View style={styles.copy}>
              <Text style={[styles.matchText, {color: colors.brand}]}>
                New reading · {next.question.label}
              </Text>
              <Text style={{color: colors.text}} numberOfLines={2}>
                {next.story.title}
              </Text>
            </View>
            <Icon name="chevron-right" size={18} color={colors.textMuted} />
          </Pressable>
        )}
        {active !== undefined && visible && (current || active === '') && (
          <Sheet
            isVisible
            title={
              asking
                ? 'Ask about these knots'
                : (current?.label ?? 'Your knowledge')
            }
            snapPoints={['80%', '95%']}
            onClose={() => select(undefined)}>
            <Sheet.ScrollView
              key={asking ? 'ask' : active}
              contentContainerStyle={styles.sheet}>
              {asking ? (
                <ThreadQuestion
                  items={forChat}
                  onCancel={() => ask(false)}
                  onClose={() => {
                    select(undefined);
                    ask(false);
                  }}
                />
              ) : (
                <>
                  {!current && (
                    <>
                      <Text style={{color: colors.textMuted}}>
                        A thread is a topic. A knot is a note or saved story.
                        One knot can tie several threads together.
                      </Text>
                      {(!!questions?.length ||
                        linked.length > 0 ||
                        showLinked) && (
                        <View style={styles.wrap}>
                          <SuprChip
                            selected={!showQuestions && !showLinked}
                            onPress={() => switchView('all')}>
                            All threads
                          </SuprChip>
                          {(!!linked.length || showLinked) && (
                            <SuprChip
                              selected={showLinked}
                              onPress={() => switchView('linked')}>
                              {'Linked · ' + linked.length}
                            </SuprChip>
                          )}
                          {!!questions?.length && (
                            <SuprChip
                              selected={showQuestions}
                              onPress={() => switchView('following')}>
                              {'Following · ' + questions.length}
                            </SuprChip>
                          )}
                        </View>
                      )}
                      {!showLinked &&
                        (groups.length > 8 || showQuestions || !!query) && (
                          <Sheet.TextInput
                            accessibilityLabel={
                              showQuestions
                                ? 'Find a question'
                                : 'Find a thread'
                            }
                            placeholder={
                              showQuestions
                                ? 'Find a question'
                                : 'Find a thread'
                            }
                            placeholderTextColor={colors.textMuted}
                            style={[
                              styles.search,
                              {
                                color: colors.text,
                                backgroundColor: colors.surfaceRaised,
                              },
                            ]}
                            value={query}
                            autoCorrect={false}
                            autoCapitalize="none"
                            onChangeText={value => {
                              search(value);
                              expandGroups(16);
                            }}
                          />
                        )}
                    </>
                  )}
                  {current ? (
                    <>
                      <LivingThread
                        key={JSON.stringify([
                          current.label,
                          threadHubStore.user?.uid,
                        ])}
                        label={current.label}
                        items={items}
                        match={matches?.get(current.label)}
                        onOpen={openSource}
                      />
                      <SuprButton
                        size="sm"
                        variant="ghost"
                        onPress={() => open('')}>
                        All threads
                      </SuprButton>
                    </>
                  ) : showLinked ? (
                    <Text style={{color: colors.textMuted}}>
                      Knots with two or more #topics. Tap a thread below a knot
                      to follow it.
                    </Text>
                  ) : showQuestions ? (
                    followed.slice(0, groupLimit).map(q => (
                      <Pressable
                        key={q.label}
                        accessibilityRole="button"
                        onPress={() => open(q.label)}
                        style={[
                          styles.update,
                          {
                            backgroundColor: colors.surfaceRaised,
                            borderColor: colors.border,
                          },
                        ]}>
                        <Icon
                          name={
                            matches?.has(q.label)
                              ? 'source-branch'
                              : 'bookmark-outline'
                          }
                          size={20}
                          color={colors.brand}
                        />
                        <View style={styles.copy}>
                          <Text
                            style={[styles.matchText, {color: colors.brand}]}>
                            {q.label}
                            {matches?.has(q.label) ? '  ·  New reading' : ''}
                          </Text>
                          <Text style={{color: colors.text}} numberOfLines={3}>
                            {q.prompt}
                          </Text>
                        </View>
                        <Icon
                          name="chevron-right"
                          size={18}
                          color={colors.textMuted}
                        />
                      </Pressable>
                    ))
                  ) : (
                    <View style={styles.wrap}>
                      {topics
                        .slice(0, groupLimit)
                        .map((g, i) =>
                          topic(g.label, g.items.length, i, false),
                        )}
                    </View>
                  )}
                  {browsingTopics &&
                    !(showQuestions ? followed : topics).length && (
                      <Text
                        accessibilityLiveRegion="polite"
                        style={{color: colors.textMuted}}>
                        {showQuestions
                          ? 'No matching questions.'
                          : 'No matching threads.'}
                      </Text>
                    )}
                  {!current &&
                    !showLinked &&
                    (showQuestions ? followed : topics).length > groupLimit && (
                      <SuprButton
                        variant="ghost"
                        onPress={() => expandGroups(groupLimit + 16)}>
                        {showQuestions ? 'More questions' : 'More threads'}
                      </SuprButton>
                    )}
                  {showLinked && !linked.length && (
                    <Text
                      accessibilityLiveRegion="polite"
                      style={{color: colors.textMuted}}>
                      No linked knots remain.
                    </Text>
                  )}
                  {!browsingTopics && tabs.length > 1 && (
                    <View style={styles.wrap}>
                      {tabs.map(tab => (
                        <SuprChip
                          key={tab}
                          selected={shown === tab}
                          onPress={() => {
                            chooseFilter(tab);
                            more(8);
                          }}>
                          {tab + ' · ' + buckets[tab].length}
                        </SuprChip>
                      ))}
                    </View>
                  )}
                  {!browsingTopics &&
                    forChat.length > 0 &&
                    shown === 'Current' && (
                      <SuprButton
                        variant="secondary"
                        size="sm"
                        onPress={() => ask(true)}>
                        Ask about these knots
                      </SuprButton>
                    )}
                  {!browsingTopics && (
                    <Text style={[styles.title, {color: colors.text}]}>
                      {count(shownItems.length, 'knot')}
                    </Text>
                  )}
                  {!browsingTopics &&
                    shownItems.slice(0, limit).map(item => {
                      const ties = groups.filter(
                        g => g !== current && g.items.includes(item),
                      );
                      return (
                        <View key={item.key} style={styles.source}>
                          <View pointerEvents="none" style={styles.rail}>
                            {item !== shownItems[0] && (
                              <View
                                style={[
                                  styles.before,
                                  {backgroundColor: glass.edge},
                                ]}
                              />
                            )}
                            <KnotMark mode={mode} size={23} />
                            {item !==
                              shownItems[
                                Math.min(limit, shownItems.length) - 1
                              ] && (
                              <View
                                style={[
                                  styles.after,
                                  {backgroundColor: glass.edge},
                                ]}
                              />
                            )}
                          </View>
                          <View style={styles.body}>
                            <Pressable
                              accessibilityRole="button"
                              accessibilityHint="Open in Notebook"
                              style={({pressed}) => [
                                styles.entry,
                                pressed && {backgroundColor: glass.selection},
                              ]}
                              onPress={() => openSource(item)}>
                              <View style={styles.copy}>
                                <Text
                                  numberOfLines={4}
                                  style={[
                                    styles.excerpt,
                                    {color: colors.text},
                                  ]}>
                                  {item.title}
                                </Text>
                                <Text
                                  style={[
                                    styles.status,
                                    {color: colors.textMuted},
                                  ]}>
                                  {statusOf(book?.living, item.key)} ·{' '}
                                  {item.kind}
                                  {item.updated > 0
                                    ? '  ·  ' +
                                      new Date(
                                        item.updated,
                                      ).toLocaleDateString()
                                    : ''}
                                </Text>
                              </View>
                              <Icon
                                name="chevron-right"
                                size={18}
                                color={colors.textMuted}
                              />
                            </Pressable>
                            {ties.length > 0 && (
                              <View style={styles.wrap}>
                                {ties.map(tie => (
                                  <Pressable
                                    accessibilityRole="button"
                                    key={tie.label}
                                    accessibilityLabel={'Follow ' + tie.label}
                                    onPress={() => open(tie.label)}
                                    style={styles.tie}>
                                    <Icon
                                      name="link-variant"
                                      size={16}
                                      color={colors.brand}
                                    />
                                    <Text
                                      style={[
                                        styles.tieLabel,
                                        {color: colors.brand},
                                      ]}>
                                      {tie.label}
                                    </Text>
                                  </Pressable>
                                ))}
                              </View>
                            )}
                          </View>
                        </View>
                      );
                    })}
                  {!browsingTopics && shownItems.length > limit && (
                    <SuprButton
                      variant="secondary"
                      onPress={() => more(limit + 8)}>
                      Show more
                    </SuprButton>
                  )}
                </>
              )}
            </Sheet.ScrollView>
          </Sheet>
        )}
      </View>
    );
  },
);
const styles = StyleSheet.create({
  count: {fontWeight: '600', fontSize: 12},
  search: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 16,
    fontSize: 16,
  },
  status: {fontSize: 13},
  tieLabel: {flexShrink: 1},
  root: {width: '100%', gap: 4},
  panel: {
    borderRadius: 27,
    overflow: 'hidden',
    minHeight: 174,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
  },
  matchText: {fontWeight: '500', fontSize: 13, lineHeight: 19},
  update: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    minHeight: 48,
    gap: 6,
    paddingHorizontal: 3,
  },
  knowledge: {borderRadius: 16, paddingHorizontal: 6, gap: 8},
  title: {
    fontSize: 17,
    fontWeight: '600',
    letterSpacing: -0.5,
    marginRight: 'auto',
  },
  tag: {minHeight: 48, justifyContent: 'center'},
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 6,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 24,
    maxWidth: '100%',
  },
  label: {fontWeight: '500', fontSize: 13, flexShrink: 1},
  dot: {width: 6, height: 6, borderRadius: 3},
  wrap: {flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center'},
  intro: {
    fontWeight: '600',
    fontSize: 19,
    letterSpacing: -0.4,
    textAlign: 'center',
    marginTop: 12,
  },
  sheet: {paddingHorizontal: 20, paddingTop: 12, paddingBottom: 54, gap: 12},
  source: {flexDirection: 'row', gap: 8},
  body: {flex: 1},
  rail: {width: 24, alignItems: 'center', paddingTop: 6},
  before: {position: 'absolute', top: -12, height: 18, width: 1.5},
  after: {position: 'absolute', top: 29, bottom: 0, width: 1.5},
  entry: {
    minHeight: 48,
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
    padding: 6,
    borderRadius: 12,
  },
  copy: {flex: 1, gap: 3},
  excerpt: {fontSize: 16, lineHeight: 23},
  tie: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 48,
    paddingHorizontal: 8,
    maxWidth: '100%',
  },
});
