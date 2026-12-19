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
import {Sheet} from '../../components/Sheet';
import {SuprButton, useSuprTheme} from '../../components/SuprSurface';
import {useScreenVisible} from '../../hooks/useScreenVisible';
import {interests} from '../../services/interests/store';
import {knowledgeThreads} from '../../services/notebook/threads';
import {ROUTES} from '../../utils/navigationConstants';
import {fibers, ThreadSky} from './ThreadSky';
import {ThreadQuestion} from './ThreadQuestion';

const count = (n: number, s: string) => n + ' ' + s + (n === 1 ? '' : 's');
export const KnowledgeMap = observer(
  ({children}: {children: React.ReactNode}) => {
    const {colors} = useSuprTheme();
    const {width, fontScale} = useWindowDimensions();
    const nav = useNavigation<any>();
    const visible = useScreenVisible();
    const [active, select] = useState<string>();
    const [limit, more] = useState(8);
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
    const {knots, groups} = useMemo(
      () => (book ? knowledgeThreads(book) : {knots: [], groups: []}),
      [book],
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
      more(8);
      select(label);
    };
    const items = current?.items ?? knots;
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
        <View style={[styles.pill, {borderColor: fibers[i % 4] + '65'}]}>
          <View style={[styles.dot, {backgroundColor: fibers[i % 4]}]} />
          <Text numberOfLines={floating ? 1 : undefined} style={styles.label}>
            {label}
          </Text>
          <Text style={{color: fibers[i % 4], fontWeight: '600', fontSize: 12}}>
            {size}
          </Text>
        </View>
      </Pressable>
    );
    return (
      <View style={styles.root}>
        <View
          style={styles.panel}
          onLayout={e => resize(e.nativeEvent.layout.width)}>
          <ThreadSky />
          {children}
          {!stacked &&
            groups
              .slice(0, 4)
              .map((group, i) =>
                topic(group.label, group.items.length, i, true),
              )}
        </View>
        {stacked && groups.length > 0 && (
          <View style={styles.wrap}>
            {groups
              .slice(0, 4)
              .map((g, i) => topic(g.label, g.items.length, i, false))}
          </View>
        )}
        {knots.length > 0 ? (
          <Pressable
            testID="knowledge-map-all"
            accessibilityRole="button"
            accessibilityLabel={'Explore all saved knowledge. ' + summary}
            onPress={() => open('')}
            style={styles.row}>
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
                  items={items}
                  onCancel={() => ask(false)}
                  onClose={() => {
                    select(undefined);
                    ask(false);
                  }}
                />
              ) : (
                <>
                  <Text style={{color: colors.textMuted}}>
                    A thread is a topic. A knot is a note or saved story. One
                    knot can tie several threads together.
                  </Text>
                  {current ? (
                    <SuprButton
                      size="sm"
                      variant="ghost"
                      onPress={() => open('')}>
                      All threads
                    </SuprButton>
                  ) : (
                    <View style={styles.wrap}>
                      {groups.map((g, i) =>
                        topic(g.label, g.items.length, i, false),
                      )}
                    </View>
                  )}
                  {items.length > 0 && (
                    <SuprButton
                      variant="secondary"
                      size="sm"
                      onPress={() => ask(true)}>
                      Ask about these knots
                    </SuprButton>
                  )}
                  <Text style={[styles.title, {color: colors.text}]}>
                    {count(items.length, 'knot')}
                  </Text>
                  {items.slice(0, limit).map(item => {
                    const ties = groups.filter(
                      g => g !== current && g.items.includes(item),
                    );
                    return (
                      <View
                        key={item.key}
                        style={[styles.source, {borderColor: colors.border}]}>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityHint="Open in Notebook"
                          style={styles.entry}
                          onPress={() => {
                            select(undefined);
                            nav.navigate(ROUTES.WORKSPACE, {
                              section: 'notebook',
                              reviewId: item.id,
                              reviewKind: item.kind,
                            });
                          }}>
                          <Icon
                            name={
                              item.kind === 'Note'
                                ? 'note-text-outline'
                                : 'bookmark-outline'
                            }
                            color={colors.brand}
                            size={20}
                          />
                          <View style={styles.copy}>
                            <Text
                              numberOfLines={4}
                              style={[styles.excerpt, {color: colors.text}]}>
                              {item.title}
                            </Text>
                            <Text
                              style={{color: colors.textMuted, fontSize: 13}}>
                              {item.kind}
                              {item.updated > 0
                                ? '  ·  ' +
                                  new Date(item.updated).toLocaleDateString()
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
                                  style={{color: colors.brand, flexShrink: 1}}>
                                  {tie.label}
                                </Text>
                              </Pressable>
                            ))}
                          </View>
                        )}
                      </View>
                    );
                  })}
                  {items.length > limit && (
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
  root: {width: '100%', gap: 4},
  panel: {
    borderRadius: 27,
    overflow: 'hidden',
    minHeight: 174,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#10172B',
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    minHeight: 48,
    gap: 6,
    paddingHorizontal: 3,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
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
    backgroundColor: '#111C30',
  },
  label: {color: '#F4FAFF', fontWeight: '600', fontSize: 13, flexShrink: 1},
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
  source: {borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 13},
  entry: {minHeight: 48, flexDirection: 'row', gap: 10, alignItems: 'center'},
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
