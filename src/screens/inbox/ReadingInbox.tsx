import React, {useEffect, useMemo, useState, useSyncExternalStore} from 'react';
import {Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import {computed} from 'mobx';
import {usePassages} from '../WorkspaceHome/useNotebookSearch';
import {observer} from 'mobx-react-lite';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {threadGlass} from '../../theme/threadGlass';
import {ThreadSearch} from '../../components/ThreadTabs';
import {ThreadReveal} from '../../components/ThreadReveal';
import {
  SuprButton,
  SuprChip,
  SuprSwitch,
  useSuprTheme,
} from '../../components/SuprSurface';
import {Sheet} from '../../components/Sheet';
import {useScreenVisible} from '../../hooks/useScreenVisible';
import {rank} from '../../services/interests/brief';
import {documentStore} from '../../store/DocumentStore';
import {workspaceStore} from '../../store/WorkspaceStore';
import {threadHubStore} from '../../store/ThreadHubStore';
import {workspaceSyncStore as sync} from '../../store/WorkspaceSyncStore';
import {personalDocuments} from '../../services/notebook/privateRecall';
import {interests} from '../../services/interests/store';
import {mail} from '../../services/mail';
import {
  address,
  collect,
  select,
  filters,
  type Filter,
  type Item,
  type Flags,
} from '../../services/inbox/items';
import {briefing, folders} from '../../services/inbox/briefing';
import {inbox} from '../../services/inbox/store';
import {
  isContentNetworkAllowed,
  subscribeContentPolicy,
} from '../../services/privacy/contentPolicy';
import {StoryArt} from './StoryArt';
import {InboxDetail} from './InboxDetail';

function Tool({
  label,
  icon,
  onPress,
  active,
  disabled,
}: {
  label: string;
  icon: string;
  onPress: () => void;
  active?: boolean;
  disabled?: boolean;
}) {
  const {colors, mode} = useSuprTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{selected: active, disabled}}
      disabled={disabled}
      onPress={onPress}
      style={({pressed}) => [
        styles.tool,
        active && {backgroundColor: threadGlass[mode].selection},
        pressed && {backgroundColor: colors.surfaceRaised},
        disabled && styles.dim,
      ]}>
      <Icon
        name={icon}
        size={21}
        color={active ? colors.brand : colors.textMuted}
      />
    </Pressable>
  );
}

function Card({
  item,
  flags,
  tag,
  compact,
  auto,
  open,
  archive,
}: {
  item: Item;
  flags: Flags;
  tag?: string;
  compact: boolean;
  auto: boolean;
  open: () => void;
  archive: () => void;
}) {
  const {colors} = useSuprTheme();
  const date = item.date
    ? new Date(item.date).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
      })
    : '';
  return (
    <View style={[styles.story, {borderColor: colors.border}]}>
      <View style={compact ? styles.row : styles.stack}>
        <Pressable
          accessible={false}
          onPress={open}
          style={({pressed}) => pressed && styles.dim}>
          <StoryArt
            compact={compact}
            kind={item.kind}
            title={item.title}
            url={item.image}
            automatic={auto}
          />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={'Read ' + item.title}
          onPress={open}
          style={({pressed}) => [
            styles.copy,
            compact && styles.grow,
            pressed && styles.dim,
          ]}>
          <View style={styles.row}>
            {!flags.read && (
              <View style={[styles.dot, {backgroundColor: colors.brand}]} />
            )}
            <Text
              numberOfLines={1}
              style={[styles.source, styles.grow, {color: colors.brand}]}>
              {item.kind +
                '  ·  ' +
                (item.matchPage
                  ? 'Page ' + item.matchPage
                  : flags.page
                    ? 'Resume p. ' + flags.page
                    : item.source)}
            </Text>
          </View>
          <Text
            numberOfLines={3}
            style={[
              compact ? styles.medium : styles.headline,
              {color: flags.read ? colors.textMuted : colors.text},
            ]}>
            {item.title}
          </Text>
          {!compact && !!(item.text || item.detail) && (
            <Text
              numberOfLines={2}
              style={[styles.subtitle, {color: colors.textMuted}]}>
              {(item.text || item.detail)?.slice(0, 260).replace(/\s+/g, ' ')}
            </Text>
          )}
          {tag && (
            <Text
              style={[styles.source, {color: colors.brand}]}
              numberOfLines={1}>
              {'Related to ' + tag}
            </Text>
          )}
        </Pressable>
      </View>
      <View style={styles.actions}>
        <Text
          numberOfLines={1}
          style={[styles.date, styles.grow, {color: colors.textMuted}]}>
          {[date, item.offline ? 'Offline' : ''].filter(Boolean).join('  ·  ')}
        </Text>
        <Tool
          label={(flags.star ? 'Unstar ' : 'Star ') + item.title}
          active={!!flags.star}
          icon={flags.star ? 'star' : 'star-outline'}
          onPress={() => inbox.pin(item, {star: !flags.star})}
        />
        <Tool
          label={
            (flags.later ? 'Remove from later, ' : 'Read later, ') + item.title
          }
          active={!!flags.later}
          icon={flags.later ? 'bookmark' : 'bookmark-outline'}
          onPress={() => inbox.pin(item, {later: !flags.later})}
        />
        <Tool
          label={(flags.archive ? 'Restore ' : 'Archive ') + item.title}
          icon={flags.archive ? 'archive-arrow-up-outline' : 'archive-outline'}
          onPress={archive}
        />
      </View>
    </View>
  );
}

export const ReadingInbox = observer(
  ({
    initialFeed = false,
    initialNotice = '',
  }: {
    initialFeed?: boolean;
    initialNotice?: string;
  }) => {
    const visible = useScreenVisible();
    const allowed = useSyncExternalStore(
      subscribeContentPolicy,
      isContentNetworkAllowed,
    );
    const {colors, mode} = useSuprTheme();
    const glass = threadGlass[mode];
    const [filter, choose] = useState<Filter>(initialFeed ? 'RSS' : 'All');
    const [order, sort] = useState<'Latest' | 'For you' | 'Saved'>('Latest');
    const [publisher, focusFeed] = useState('');
    const [browsing, browse] = useState(false);
    const [folder, setFolder] = useState('');
    const [focus, setFocus] = useState(false);
    const [query, search] = useState('');
    const [limit, expand] = useState(7);
    const [selected, read] = useState<string>();
    const [settings, showSettings] = useState(false);
    const [notice, tell] = useState(initialNotice);
    const [undo, offer] = useState<{id: string; archive: boolean}>();
    const uid = threadHubStore.user?.uid;
    const syncs =
      !!uid && sync.enabled && sync.owner === uid && sync.includeInterests;
    useEffect(() => {
      if (!visible) return;
      void inbox.load();
      void interests.load();
      void mail.load();
      if (!workspaceStore.loaded) void workspaceStore.load().catch(() => {});
      if (!documentStore.loaded) void documentStore.load().catch(() => {});
    }, [visible]);
    const feedReady = interests.ready;
    useEffect(() => {
      if (feedReady && visible && allowed) void interests.loadScheduled();
    }, [feedReady, visible, allowed]);
    const account = mail.account;
    useEffect(() => {
      if (!account) inbox.clearMail();
    }, [account]);
    const {stories, saved, notes, autoImages, sources: feeds} = interests.data;
    const {copies, compact} = inbox.data;
    const letters = mail.items;
    const scope = useMemo(
      () =>
        computed(() =>
          personalDocuments(
            workspaceStore,
            documentStore.error ? [] : documentStore.documents,
          ),
        ),
      [],
    );
    const docs = scope.get();
    const passages = usePassages(
      query,
      docs,
      visible &&
        [
          'All',
          'Files',
          'PDFs',
          'Later',
          'Starred',
          'Unread',
          'Archive',
        ].includes(filter),
    );
    const documents = collect([], [], [], [], docs, []).map(row => {
      const result = passages.items.find(
        hit => hit.documentId === row.documentId,
      );
      return result ? {...row, text: result.text, matchPage: result.page} : row;
    });
    const articles = useMemo(
      () => collect(copies, stories, saved, notes, [], letters),
      [copies, stories, saved, notes, letters],
    );
    const all = [...articles, ...documents].sort((a, b) => b.date - a.date);
    const related = new Map(
      interests.discoveries.map(d => ['web:' + d.id, d.match.tag]),
    );
    const marks = inbox.marks;
    const names = folders(marks);
    const picks = briefing(all, marks, related);
    const linked = picks.filter(i => related.has(i.id)).length;
    const chosen = filter === 'RSS';
    const feedOrder = useMemo(() => {
      if (!chosen) return null;
      const list =
        order === 'Saved'
          ? saved
          : order === 'For you'
            ? rank(stories, saved)
            : [...stories, ...saved];
      const rows = list.filter(s => !publisher || s.source.url === publisher);
      return new Map(rows.map((s, i) => [address(s.url), i]));
    }, [stories, saved, publisher, order, chosen]);
    useEffect(() => {
      if (
        chosen &&
        visible &&
        feedReady &&
        allowed &&
        feeds.length &&
        Date.now() - interests.data.updated > 1800000
      )
        void interests.refresh();
    }, [visible, allowed, chosen, feedReady, feeds.length]);
    const selectedRows = select(
      focus
        ? picks
        : folder
          ? all.filter(i => marks[i.id]?.folder === folder)
          : all,
      marks,
      filter,
      query,
    );
    const items = feedOrder
      ? selectedRows
          .filter(
            row => (!publisher && order !== 'Saved') || feedOrder.has(row.id),
          )
          .sort((a, b) =>
            order === 'Latest'
              ? b.date - a.date
              : (feedOrder.get(a.id) ?? Infinity) -
                (feedOrder.get(b.id) ?? Infinity),
          )
      : selectedRows;
    const current = selected ? all.find(i => i.id === selected) : undefined;
    const unread = select(all, marks, 'Unread', '').length;
    const muted = {color: colors.textMuted};
    const busy = interests.busy || mail.busy;
    const ready = interests.ready && inbox.ready;
    const connected = mail.connected || !!feeds.length;
    function reset(next: Filter = 'All') {
      choose(next);
      sort('Latest');
      focusFeed('');
      setFolder('');
      browse(false);
      setFocus(false);
      expand(7);
      tell('');
      offer(undefined);
    }
    function finish(message = '') {
      read(undefined);
      showSettings(false);
      tell(message);
      offer(undefined);
    }
    async function refresh() {
      if (!allowed || busy) return;
      const jobs: Promise<boolean>[] = [];
      if (feeds.length) jobs.push(interests.refresh());
      if (mail.connected) jobs.push(mail.refresh());
      try {
        const completed = await Promise.all(jobs);
        tell(
          completed.every(Boolean)
            ? 'Inbox updated'
            : mail.error ||
                interests.notice ||
                'Some sources couldn’t refresh.',
        );
      } catch {
        tell('Couldn’t refresh. Saved items are still here.');
      }
    }
    async function archive(item: Item) {
      const before = !!marks[item.id]?.archive;
      if (await inbox.set(item.id, {archive: !before})) {
        tell(before ? 'Restored to inbox' : 'Archived on this device');
        offer({id: item.id, archive: before});
      }
    }
    const empty = ready && !all.length && !connected;
    return (
      <View testID="reading-inbox" style={styles.stack}>
        {!empty && (
          <View style={styles.actions}>
            <View style={styles.grow}>
              <ThreadSearch
                testID="inbox-search"
                hint="Search your inbox"
                value={query}
                onChange={v => {
                  search(v);
                  expand(7);
                }}
              />
            </View>
            {connected && (
              <Tool
                label="Refresh feeds and email"
                icon="refresh"
                disabled={!allowed || busy}
                onPress={refresh}
              />
            )}
            <Tool
              label="Inbox settings"
              icon="tune-variant"
              onPress={() => showSettings(true)}
            />
          </View>
        )}
        {!!(notice || inbox.notice || interests.notice) && (
          <View style={styles.actions}>
            <Text style={[styles.grow, muted]} accessibilityLiveRegion="polite">
              {inbox.notice || notice || interests.notice}
            </Text>
            {undo && (
              <SuprButton
                variant="ghost"
                size="sm"
                onPress={async () => {
                  if (await inbox.set(undo.id, {archive: undo.archive}))
                    finish();
                }}>
                Undo
              </SuprButton>
            )}
          </View>
        )}
        {empty ? (
          <ThreadReveal style={styles.stack}>
            <StoryArt kind="Reading" title="Ocean at night" automatic={false} />
            <Text style={[styles.headline, {color: colors.text}]}>
              A place for everything you read
            </Text>
            <Text style={[styles.subtitle, muted]}>
              Tap + to add a link, file, feed or mailbox. Keep the passages you
              want to remember as knots.
            </Text>
          </ThreadReveal>
        ) : (
          ready && (
            <>
              <ScrollView
                horizontal
                keyboardShouldPersistTaps="handled"
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.filters}>
                {(busy || !unread) && (
                  <Text
                    accessibilityLiveRegion="polite"
                    style={[styles.unread, {color: colors.textMuted}]}>
                    {busy
                      ? 'Checking…'
                      : all.length
                        ? 'All read'
                        : 'Reading inbox'}
                  </Text>
                )}
                {(!!names.length || !!folder) && (
                  <SuprChip
                    selected={browsing || !!folder}
                    onPress={() => browse(!browsing)}>
                    {folder ? 'Folder · ' + folder : 'Folders'}
                  </SuprChip>
                )}
                {filters
                  .filter(
                    f =>
                      f === 'All' ||
                      f === filter ||
                      f === 'Archive' ||
                      (f === 'RSS' && feeds.length > 0) ||
                      select(all, marks, f, '').length > 0,
                  )
                  .map(f => (
                    <SuprChip
                      key={f}
                      selected={!focus && !folder && f === filter}
                      onPress={() => reset(f)}>
                      {f === 'Unread' ? unread + ' unread' : f}
                    </SuprChip>
                  ))}
              </ScrollView>
              {chosen && (
                <ScrollView
                  horizontal
                  keyboardShouldPersistTaps="handled"
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.filters}>
                  {(['Latest', 'For you', 'Saved'] as const).map(v => (
                    <SuprButton
                      key={v}
                      size="sm"
                      variant={v === order ? 'secondary' : 'ghost'}
                      onPress={() => {
                        sort(v);
                        expand(7);
                      }}>
                      {v}
                    </SuprButton>
                  ))}
                  {feeds.length > 1 &&
                    feeds.map(source => (
                      <SuprChip
                        key={source.url}
                        selected={source.url === publisher}
                        onPress={() => {
                          focusFeed(publisher === source.url ? '' : source.url);
                          expand(7);
                        }}>
                        {source.name}
                      </SuprChip>
                    ))}
                </ScrollView>
              )}
              {browsing && (
                <ThreadReveal style={styles.actions}>
                  {names.map(name => (
                    <SuprChip
                      key={name}
                      selected={name === folder}
                      onPress={() => {
                        reset();
                        if (folder !== name) setFolder(name);
                      }}>
                      {name}
                    </SuprChip>
                  ))}
                </ThreadReveal>
              )}
              {(focus ||
                (!query &&
                  !folder &&
                  filter === 'All' &&
                  picks.length >= 3)) && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{selected: focus}}
                  onPress={() => {
                    reset();
                    setFocus(!focus);
                  }}
                  style={({pressed}) => [
                    styles.brief,
                    {
                      backgroundColor: glass.selection,
                      borderColor: glass.edge,
                      borderTopColor: glass.shine,
                    },
                    pressed && styles.dim,
                  ]}>
                  <Icon name="creation" size={24} color={colors.brand} />
                  <View style={styles.grow}>
                    <Text style={[styles.medium, {color: colors.text}]}>
                      {focus ? 'Back to all reading' : 'Your reading brief'}
                    </Text>
                    <Text style={[styles.date, muted]}>
                      {picks.length
                        ? picks.length +
                          ' unread' +
                          (linked
                            ? '  ·  ' + linked + ' tied to your threads'
                            : '  ·  From your sources')
                        : 'You’re caught up.'}
                    </Text>
                  </View>
                  <Icon
                    name={focus ? 'close' : 'arrow-right'}
                    size={20}
                    color={colors.brand}
                  />
                </Pressable>
              )}
              {mail.connected &&
                (!mail.checkedAt ||
                  filter === 'Email' ||
                  filter === 'Newsletters') && (
                  <Text style={muted}>
                    {!mail.checkedAt
                      ? 'Refresh to read recent mail.'
                      : 'Mail previews and their flags last for this session.'}
                  </Text>
                )}
              {passages.error && (
                <Text style={muted}>Document text couldn’t be searched.</Text>
              )}
              <ThreadReveal
                key={focus ? 'brief' : folder ? 'folder:' + folder : filter}
                style={styles.rows}>
                {items.slice(0, limit).map((item, i) => (
                  <Card
                    key={item.id}
                    item={item}
                    compact={compact}
                    auto={!!autoImages && i < 3}
                    flags={marks[item.id] || {}}
                    tag={item.kind === 'RSS' ? related.get(item.id) : undefined}
                    open={() => {
                      finish();
                      read(item.id);
                      if (!marks[item.id]?.read || item.matchPage)
                        void inbox.set(item.id, {
                          read: true,
                          ...(item.matchPage ? {page: item.matchPage} : {}),
                        });
                    }}
                    archive={() => archive(item)}
                  />
                ))}
                {!items.length && (
                  <>
                    <Text style={muted}>
                      {passages.pending
                        ? 'Checking document pages…'
                        : query
                          ? 'No matches in this view.'
                          : focus || filter === 'Unread'
                            ? 'You’re caught up.'
                            : !folder && filter === 'All'
                              ? 'Nothing here yet. Add a source or refresh.'
                              : 'Nothing in this view yet.'}
                    </Text>
                    {(!!query || !!folder || focus || filter !== 'All') && (
                      <SuprButton
                        variant="ghost"
                        onPress={() => {
                          reset();
                          search('');
                        }}>
                        Show all
                      </SuprButton>
                    )}
                  </>
                )}
                {items.length > limit && (
                  <SuprButton
                    variant="secondary"
                    onPress={() => expand(limit + 7)}>
                    Show more
                  </SuprButton>
                )}
              </ThreadReveal>
            </>
          )
        )}
        {(documentStore.error || workspaceStore.error) && (
          <Text accessibilityRole="alert" style={muted}>
            Personal documents are unavailable.
          </Text>
        )}
        {current && visible && (
          <InboxDetail
            key={JSON.stringify([uid, syncs, current.id, mail.account])}
            item={current}
            syncs={syncs}
            close={finish}
          />
        )}
        {settings && (
          <Sheet
            isVisible
            title="Reading inbox"
            onClose={() => showSettings(false)}
            snapPoints={['74%', '94%']}>
            <Sheet.ScrollView contentContainerStyle={styles.settings}>
              <SuprSwitch
                label="Compact list"
                checked={compact}
                onCheckedChange={v => inbox.layout(v)}
              />
              <SuprSwitch
                label="Load story images"
                checked={!!autoImages}
                disabled={!allowed && !autoImages}
                onCheckedChange={v => {
                  void interests
                    .update({autoImages: v})
                    .catch(() => tell('Couldn’t save the image setting.'));
                }}
              />
              <Text style={muted}>
                The first three previews in Reading and Ideas can contact
                publishers’ image hosts. Remote email images stay blocked.
              </Text>
              <Text style={muted}>
                Stars, reading progress and archives stay here. Mail and its
                flags stay in memory. Only the passages you choose go to
                Notebook.
              </Text>
            </Sheet.ScrollView>
          </Sheet>
        )}
      </View>
    );
  },
);
const styles = StyleSheet.create({
  unread: {
    fontWeight: '600',
    alignSelf: 'center',
    paddingHorizontal: 6,
    fontSize: 13,
  },
  brief: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 20,
    padding: 13,
    borderWidth: StyleSheet.hairlineWidth,
  },
  stack: {gap: 12},
  rows: {gap: 18},
  story: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingBottom: 8,
    gap: 4,
  },
  row: {flexDirection: 'row', alignItems: 'center', gap: 8},
  actions: {flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap'},
  source: {fontSize: 13, letterSpacing: 0.15, fontWeight: '700'},
  headline: {
    fontSize: 24,
    fontWeight: '800',
    lineHeight: 30,
    letterSpacing: -0.7,
  },
  medium: {fontSize: 17, fontWeight: '700', lineHeight: 22},
  subtitle: {fontSize: 15, lineHeight: 22},
  date: {fontSize: 13},
  dot: {width: 7, height: 7, borderRadius: 4},
  filters: {gap: 7, alignItems: 'center'},
  copy: {gap: 6, paddingVertical: 3},
  tool: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dim: {opacity: 0.55},
  grow: {flex: 1},
  settings: {gap: 14, paddingHorizontal: 18, paddingBottom: 52},
});
