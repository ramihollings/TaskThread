import {personalCloud} from '../../store/PersonalCloudStore';
import React, {useEffect, useRef, useState, useSyncExternalStore} from 'react';
import {Linking, StyleSheet, Text, View} from 'react-native';
import {observer} from 'mobx-react-lite';
import {useNavigation} from '@react-navigation/native';
import {Sheet} from '../../components/Sheet';
import {MoreOptions} from '../../components/ThreadScaffold';
import {prepareDiscussion} from '../../services/interests/discuss';
import {folders} from '../../services/inbox/briefing';
import {
  SuprInput,
  SuprChip,
  SuprButton,
  useSuprTheme,
} from '../../components/SuprSurface';
import {ThreadReveal} from '../../components/ThreadReveal';
import {follow} from '../../services/interests/feed';
import {reason} from '../../services/notebook/discovery';
import {interests} from '../../services/interests/store';
import {
  address,
  articleURL,
  clipping,
  type Item,
} from '../../services/inbox/items';
import {inbox} from '../../services/inbox/store';
import {mail} from '../../services/mail';
import {readArticle, type Article} from '../../services/reader';
import {
  isContentNetworkAllowed,
  subscribeContentPolicy,
} from '../../services/privacy/contentPolicy';
import {documentStore} from '../../store/DocumentStore';
import type {DocumentPage} from '../../services/documents/types';
import {ROUTES} from '../../utils/navigationConstants';
import {LocalKnotReview} from '../KnotReview';
import {ArticleReader} from './ArticleReader';
import {StoryArt} from './StoryArt';

type Props = {item: Item; syncs: boolean; close: (notice?: string) => void};

export const InboxDetail = observer(({item, syncs, close}: Props) => {
  const {colors} = useSuprTheme();
  const nav = useNavigation<any>();
  const allowed = useSyncExternalStore(
    subscribeContentPolicy,
    isContentNetworkAllowed,
  );
  const [pages, setPages] = useState<DocumentPage[]>([]);
  const [index, setPage] = useState(0);
  const [article, display] = useState<Article>();
  // Ephemeral per opened item, so backing out of a clip returns to the same passage.
  const [focus, focusAt] = useState<number>();
  const focused = focus !== undefined;
  const [review, show] = useState<ReturnType<typeof clipping>>();
  const [busy, wait] = useState(false);
  const folder = inbox.marks[item.id]?.folder;
  const [filing, toggleFiling] = useState(false);
  const [name, setName] = useState('');
  const names = folders(inbox.marks);
  function file(value?: string) {
    const chosen =
      names.find(n => n.toLowerCase() === value?.trim().toLowerCase()) ||
      value?.trim();
    run(async () => {
      if (await inbox.pin(item, {folder: chosen})) {
        toggleFiling(false);
        tell(chosen ? 'Filed in ' + chosen : 'Removed from folder');
      } else tell(inbox.notice);
    });
  }
  const [remove, confirm] = useState(false);
  const [message, tell] = useState('');
  const request = useRef<AbortController | null>(null);
  const doc = item.documentId;
  const [initialPage] = useState(
    () => item.matchPage ?? inbox.marks[item.id]?.page,
  );
  function turn(next: number) {
    if (pages[next]) {
      setPage(next);
      void inbox.set(item.id, {page: pages[next].page});
    }
  }
  useEffect(() => {
    let active = true;
    if (doc)
      documentStore.repository.read(doc).then(
        result => {
          if (active) {
            setPage(
              Math.max(
                0,
                result.pages.findIndex(p => p.page === initialPage),
              ),
            );
            setPages(result.pages);
          }
        },
        () => {
          if (active) tell('Couldn’t open this document. Try Documents.');
        },
      );
    return () => {
      active = false;
      request.current?.abort();
    };
  }, [doc, initialPage]);
  const current = pages[index];
  const title = article?.title || item.title;
  const text = doc ? (current?.text ?? '') : (article?.text ?? item.text);
  useEffect(() => focusAt(undefined), [title, text]);
  const source = current ? 'Documents · page ' + current.page : item.source;
  const url = articleURL(item.url);
  const possibleFeed = articleURL(article?.feed || item.feed);
  const feed =
    possibleFeed &&
    url &&
    new URL(possibleFeed).origin === new URL(url).origin &&
    !possibleFeed.includes('?')
      ? follow(possibleFeed)
      : null;
  const kept = interests.data.saved.find(s => address(s.url) === item.id);
  const story =
    kept || interests.data.stories.find(s => address(s.url) === item.id);
  const related =
    item.kind === 'RSS'
      ? interests.discoveries.find(d => 'web:' + d.id === item.id)
      : undefined;
  const muted = {color: colors.textMuted};
  function clip(quote?: string) {
    tell('');
    show(clipping({...item, title, text, source}, quote));
  }
  async function run(task: (signal: AbortSignal) => Promise<void>) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    tell('');
    wait(true);
    try {
      await task(controller.signal);
    } catch {
      if (!controller.signal.aborted)
        tell(
          review
            ? 'Couldn’t save this knot. Check Notebook space and try again.'
            : 'Couldn’t open this item. Try the original or a text copy.',
        );
    } finally {
      request.current = null;
      wait(false);
    }
  }
  const save = (approved: string) =>
    run(async () => {
      await interests.capture(approved);
      close('Saved to Notebook');
    });
  const load = () =>
    run(async signal => {
      const page = await readArticle(url, signal);
      if (!signal.aborted && isContentNetworkAllowed()) display(page);
    });
  const keep = () =>
    run(async () => {
      if (!article || !url || item.sender || item.documentId || item.noteId)
        return;
      const ok = await inbox.add({
        id: item.id,
        source: item.source,
        title,
        kind: item.kind === 'RSS' ? 'RSS' : 'Article',
        text,
        date: item.date,
        image: article.image || item.image,
        url: item.url,
        offline: true,
        feed: article.feed,
        detail: article.author,
      });
      if (ok) {
        tell('Article text saved offline');
        display(undefined);
      } else tell(inbox.notice);
    });
  const open = (route: string, params: object) => {
    close();
    nav.navigate(route, params);
  };
  const pager =
    pages.length > 1 ? (
      <View style={styles.wrap}>
        <SuprButton
          size="sm"
          variant="ghost"
          disabled={!index}
          onPress={() => turn(index - 1)}>
          Previous
        </SuprButton>
        <Text style={muted}>
          {index + 1} / {pages.length}
        </Text>
        <SuprButton
          size="sm"
          variant="ghost"
          disabled={index + 1 >= pages.length}
          onPress={() => turn(index + 1)}>
          Next
        </SuprButton>
      </View>
    ) : null;
  return (
    <Sheet
      isVisible
      title={review ? 'Save to a thread' : focused ? 'Focus' : item.kind}
      onClose={() => close()}
      snapPoints={['91%', '97%']}>
      <Sheet.ScrollView
        key={
          review ? 'review' : focused ? 'focus' : article ? 'article' : index
        }
        contentContainerStyle={styles.sheet}
        keyboardShouldPersistTaps="handled">
        <ThreadReveal style={styles.stack}>
          {review ? (
            <>
              <LocalKnotReview
                review={review}
                syncs={syncs}
                pending={busy || !interests.ready}
                save={save}
              />
              <SuprButton
                variant="ghost"
                disabled={busy}
                onPress={() => {
                  show(undefined);
                  tell('');
                }}>
                Back to reading
              </SuprButton>
            </>
          ) : focused ? null : (
            <>
              <Text style={[styles.byline, {color: colors.brand}]} selectable>
                {[source, article?.author, item.offline ? 'Offline copy' : '']
                  .filter(Boolean)
                  .join('  ·  ')}
              </Text>
              <Text
                accessibilityRole="header"
                selectable
                style={[styles.title, {color: colors.text}]}>
                {title}
              </Text>
              {!!(article?.image || item.image) && !item.sender && (
                <StoryArt
                  kind={item.kind}
                  title={title}
                  url={article?.image || item.image}
                  reuse
                  automatic={false}
                />
              )}
              {!!related && (
                <Text style={{color: colors.brand}}>
                  {'Related to ' + reason(related.match)}
                </Text>
              )}
              {!!item.url && (
                <Text selectable numberOfLines={3} style={muted}>
                  {item.url}
                </Text>
              )}
              {!!item.detail && !article && (
                <Text style={muted}>{item.detail}</Text>
              )}
              {item.id.startsWith('mail:') && (
                <Text style={muted}>
                  {text
                    ? 'Mail preview · Reading here leaves your mailbox unchanged.'
                    : 'No readable preview. Open this message in your email app.'}
                </Text>
              )}
              {!!url &&
                !article &&
                !item.offline &&
                (allowed ? (
                  <SuprButton disabled={busy} onPress={load}>
                    {busy ? 'Opening…' : 'Read article'}
                  </SuprButton>
                ) : (
                  <Text style={muted}>
                    Network access is off. Your saved text is available below.
                  </Text>
                ))}
              <View style={styles.wrap}>
                {(!!text || !!item.url) && (
                  <SuprButton
                    size="sm"
                    disabled={busy}
                    variant="secondary"
                    onPress={() => clip()}>
                    {item.url && !text ? 'Save bookmark' : 'Save to thread'}
                  </SuprButton>
                )}
                {story && (
                  <SuprButton
                    size="sm"
                    variant="ghost"
                    onPress={() => {
                      const error = prepareDiscussion(story);
                      if (error) tell(error);
                      else {
                        close();
                        nav.navigate(ROUTES.CHAT);
                      }
                    }}>
                    Discuss
                  </SuprButton>
                )}
                {!!article && !item.offline && !item.noteId && (
                  <SuprButton size="sm" disabled={busy} onPress={keep}>
                    Keep offline
                  </SuprButton>
                )}
                {!!item.sender && (
                  <SuprButton
                    size="sm"
                    variant="outline"
                    onPress={() =>
                      run(async () => {
                        if (!(await mail.reply({sender: item.sender!, title})))
                          tell('No mail app available for this address.');
                      })
                    }>
                    Reply in mail app
                  </SuprButton>
                )}
                {item.noteId && (
                  <SuprButton
                    size="sm"
                    variant="outline"
                    onPress={() =>
                      open(ROUTES.WORKSPACE, {
                        section: 'notebook',
                        reviewId: item.noteId,
                      })
                    }>
                    View knot
                  </SuprButton>
                )}
                {doc && (
                  <SuprButton
                    size="sm"
                    variant="outline"
                    onPress={() =>
                      open(ROUTES.DOCUMENTS, {
                        documentId: doc,
                        page: current?.page || 1,
                      })
                    }>
                    Open document
                  </SuprButton>
                )}
              </View>
              <MoreOptions title="Reading options">
                <View style={styles.wrap}>
                  {!!url && allowed && (
                    <SuprButton
                      size="sm"
                      variant="ghost"
                      onPress={() =>
                        run(async () => {
                          if (isContentNetworkAllowed())
                            await Linking.openURL(url);
                        })
                      }>
                      Open original
                    </SuprButton>
                  )}
                  <SuprButton
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onPress={() =>
                      run(async () => {
                        if (await inbox.set(item.id, {read: false}))
                          close('Marked unread');
                        else tell(inbox.notice);
                      })
                    }>
                    Mark unread
                  </SuprButton>
                  <SuprButton
                    variant="ghost"
                    size="sm"
                    onPress={() => {
                      setName(folder || '');
                      toggleFiling(!filing);
                    }}>
                    {folder ? 'Folder · ' + folder : 'Add to folder'}
                  </SuprButton>
                </View>
                {story && (
                  <SuprButton
                    size="sm"
                    disabled={busy}
                    variant="ghost"
                    onPress={() => {
                      interests.toggle(story);
                      tell(
                        interests.notice ||
                          (kept
                            ? 'Removed from saved stories'
                            : 'Saved in Notebook'),
                      );
                    }}>
                    {kept ? 'Remove saved story' : 'Keep story in Notebook'}
                  </SuprButton>
                )}
                {filing && (
                  <ThreadReveal style={styles.stack}>
                    <SuprInput
                      label="Folder name"
                      maxLength={36}
                      value={name}
                      onChangeText={setName}
                    />
                    {item.id.startsWith('mail:') && (
                      <Text style={{color: colors.textMuted}}>
                        Mail folders last for this session.
                      </Text>
                    )}
                    <View style={styles.wrap}>
                      {names
                        .filter(n =>
                          n.toLowerCase().includes(name.trim().toLowerCase()),
                        )
                        .slice(0, 8)
                        .map(n => (
                          <SuprChip
                            key={n}
                            selected={n === folder}
                            onPress={() => setName(n)}>
                            {n}
                          </SuprChip>
                        ))}
                    </View>
                    <View style={styles.wrap}>
                      <SuprButton
                        disabled={!name.trim() || busy}
                        onPress={() => file(name)}>
                        Save folder
                      </SuprButton>
                      {!!folder && (
                        <SuprButton
                          disabled={busy}
                          variant="ghost"
                          onPress={() => file()}>
                          Remove from folder
                        </SuprButton>
                      )}
                    </View>
                  </ThreadReveal>
                )}
              </MoreOptions>
            </>
          )}
          {!!message && (
            <Text accessibilityLiveRegion="polite" style={{color: colors.text}}>
              {message}
            </Text>
          )}
          {!review && (
            <>
              {!focused &&
                allowed &&
                feed &&
                !interests.data.sources.some(s => s.url === feed.url) && (
                  <View style={styles.stack}>
                    <Text selectable style={muted}>
                      {'This publication offers a feed at ' +
                        feed.url +
                        (personalCloud.enabled
                          ? '. Your subscriptions are included in encrypted cloud sync.'
                          : syncs
                            ? '. Followed sources sync with Firebase.'
                            : '')}
                    </Text>
                    <SuprButton
                      variant="outline"
                      size="sm"
                      disabled={busy || interests.busy}
                      onPress={() =>
                        run(async () => {
                          const success = await interests.refresh(feed);
                          tell(
                            success
                              ? 'Following ' + feed.name
                              : interests.notice || 'Couldn’t read this feed.',
                          );
                        })
                      }>
                      Follow publication
                    </SuprButton>
                  </View>
                )}
              {!focused && pager}
              {!!text && (
                <ArticleReader
                  key={index}
                  title={title}
                  text={text}
                  onClip={clip}
                  focus={focus}
                  onFocus={focusAt}
                />
              )}
              {!!current && !text && (
                <Text style={muted}>No selectable text on this page.</Text>
              )}
              {!focused && pager}
              {!focused &&
                item.local &&
                (remove ? (
                  <>
                    <Text style={muted}>
                      Remove this local copy? This leaves the original and saved
                      knots alone.
                    </Text>
                    <View style={styles.wrap}>
                      <SuprButton
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onPress={() =>
                          run(async () => {
                            if (await inbox.remove(item.id))
                              close('Local copy removed');
                            else tell(inbox.notice);
                          })
                        }>
                        Remove
                      </SuprButton>
                      <SuprButton
                        size="sm"
                        variant="ghost"
                        onPress={() => confirm(false)}>
                        Cancel
                      </SuprButton>
                    </View>
                  </>
                ) : (
                  <SuprButton
                    variant="ghost"
                    size="sm"
                    onPress={() => confirm(true)}>
                    Remove local copy
                  </SuprButton>
                ))}
            </>
          )}
        </ThreadReveal>
      </Sheet.ScrollView>
    </Sheet>
  );
});
const styles = StyleSheet.create({
  sheet: {paddingHorizontal: 18, paddingTop: 8, paddingBottom: 56},
  stack: {gap: 14},
  title: {fontSize: 26, fontWeight: '600', letterSpacing: -0.5, lineHeight: 34},
  wrap: {flexDirection: 'row', gap: 6, flexWrap: 'wrap', alignItems: 'center'},
  byline: {fontSize: 14, fontWeight: '600'},
});
