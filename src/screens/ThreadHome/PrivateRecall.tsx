import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Linking, Platform, StyleSheet, Text, View} from 'react-native';
import {observer} from 'mobx-react';
import {useNavigation} from '@react-navigation/native';
import {SuprButton, SuprCard, useSuprTheme} from '../../components/SuprSurface';
import {indexed, indexedKeys} from '../../services/vault/rows';
import {KnotPreview} from '../../components/KnotPreview';
import {AgentReview} from './AgentReview';
import {useScreenVisible} from '../../hooks/useScreenVisible';
import {interests as book} from '../../services/interests/store';
import {safe} from '../../services/interests/feed';
import {isContentNetworkAllowed} from '../../services/privacy/contentPolicy';
import {
  answerPrivately,
  localTarget,
  type Answer,
} from '../../services/notebook/answer';
import {
  personalScope,
  searchWords,
  findSources,
  type Source,
} from '../../services/notebook/privateRecall';
import {documentStore} from '../../store/DocumentStore';
import {summaryRuntime} from '../../store/MeetingStore';
import {workspaceStore} from '../../store/WorkspaceStore';
import {ROUTES} from '../../utils/navigationConstants';
import {
  useLocalSimilarity,
  usePassages,
} from '../WorkspaceHome/useNotebookSearch';

// Only mount after an explicit ask. The question stays in component state.
export const PrivateRecall = observer(({question}: {question: string}) => {
  const visible = useScreenVisible();
  useEffect(() => {
    if (!visible) return;
    void book.load();
    if (!documentStore.loaded) void documentStore.load().catch(() => {});
  }, [visible]);
  const data = book.data;
  const query = searchWords(question);
  const {notes, saved} = data;
  const large =
    indexed && !!query && data.notes.length + data.saved.length > 250;
  const [matches, setMatches] = useState<{
    notes: typeof notes;
    saved: typeof saved;
    query: string;
    keys?: Set<string>;
  }>();
  useEffect(() => {
    if (!large || !visible) return;
    let active = true;
    void indexedKeys(query).then(keys => {
      if (active) setMatches({notes, saved, query, keys});
    });
    return () => {
      active = false;
    };
  }, [notes, saved, query, large, visible]);
  if (!visible) return null;
  const lookup =
    large &&
    (matches?.notes !== notes ||
      matches.saved !== saved ||
      matches.query !== query);
  const keys = large && !lookup ? matches?.keys : undefined;
  // Include a bounded recent set for local semantic search and uncommitted
  // captures. On an index error, retain the full offline scan.
  const scope = personalScope(
    lookup
      ? {notes: [], saved: []}
      : keys?.size
        ? {
            living: data.living,
            notes: data.notes.filter(
              (n, i) => i < 192 || keys.has('Note:' + n.id),
            ),
            saved: data.saved.filter(
              (s, i) => i < 64 || keys.has('Story:' + s.url),
            ),
          }
        : data,
    workspaceStore,
    documentStore.documents,
  );
  const error = !!(
    documentStore.error ||
    workspaceStore.error ||
    (!book.ready && book.notice)
  );
  return (
    <Results
      question={question}
      scope={scope}
      error={error}
      loading={
        lookup ||
        (!book.ready && !book.notice) ||
        (!documentStore.loaded && !documentStore.error) ||
        (!workspaceStore.loaded && !workspaceStore.error)
      }
    />
  );
});

function Results({
  question,
  scope,
  error,
  loading,
}: {
  question: string;
  scope: ReturnType<typeof personalScope>;
  error: boolean;
  loading: boolean;
}) {
  const {colors} = useSuprTheme();
  const words = searchWords(question);
  const semantic = useLocalSimilarity(scope.items, question, !!words);
  const passages = usePassages(words, scope.documents, true);
  const sources = useMemo(
    () => findSources(scope, words, passages.items, semantic.scores),
    [scope, words, passages.items, semantic.scores],
  );
  const pending = loading || passages.pending || semantic.pending;
  const muted = {color: colors.textMuted};
  return (
    <SuprCard style={styles.stack}>
      <Text
        accessibilityRole="header"
        style={[styles.heading, {color: colors.text}]}>
        From your own sources
      </Text>
      <Text accessibilityLiveRegion="polite" style={muted}>
        {!words
          ? 'Try a name, topic or #tag from something you saved.'
          : pending
            ? 'Looking on this device…'
            : !sources.length
              ? 'No close matches. Try a name or phrase from a note, saved story, inbox task or personal document.'
              : 'Private search · Notes, saved stories, inbox tasks and personal documents'}
      </Text>
      {error || passages.error ? (
        <Text accessibilityRole="alert" style={{color: colors.danger}}>
          Some sources could not be searched.
        </Text>
      ) : null}
      {!pending && sources.length > 0 ? (
        <LocalAnswer sources={sources} question={question} />
      ) : null}
      {Platform.OS === 'android' && !pending && (
        <AgentReview sources={sources} scope={scope} />
      )}
      {sources.map((source, i) => (
        <Evidence
          key={source.item.key + '-' + i}
          source={source}
          question={question}
          index={i + 1}
        />
      ))}
    </SuprCard>
  );
}

const LocalAnswer = observer(
  ({sources, question}: {sources: Source[]; question: string}) => {
    const {colors} = useSuprTheme();
    const controller = useRef<AbortController | null>(null);
    const [running, setRunning] = useState(false);
    const [result, setResult] = useState<{sources: Source[]; value?: Answer}>();
    const target = localTarget(summaryRuntime);
    useEffect(() => {
      setRunning(false);
      setResult(undefined);
      return () => {
        controller.current?.abort();
        controller.current = null;
      };
    }, [sources, question, target?.engine]);
    if (!target)
      return (
        <Text style={{color: colors.textMuted}}>
          These are original passages. A loaded on-device model can summarize
          them.
        </Text>
      );
    const ask = async () => {
      if (controller.current) return;
      const job = new AbortController();
      controller.current = job;
      setRunning(true);
      const value = await answerPrivately(
        summaryRuntime,
        question,
        sources,
        job.signal,
      ).catch(() => undefined);
      if (controller.current === job) {
        controller.current = null;
        setRunning(false);
        if (!job.signal.aborted) setResult({sources, value});
      }
    };
    if (result?.sources === sources && result.value) {
      const {answer, quote, source} = result.value;
      return (
        <View accessibilityLiveRegion="polite" style={styles.stack}>
          <Text style={[styles.heading, {color: colors.text}]}>{answer}</Text>
          <Text selectable style={{color: colors.textMuted}}>
            {'On-device AI · Check source ' + source + '\n“' + quote + '”'}
          </Text>
        </View>
      );
    }
    return (
      <>
        {result?.sources === sources && !running ? (
          <Text accessibilityRole="alert" style={{color: colors.textMuted}}>
            I couldn’t verify an answer. Check the passages below.
          </Text>
        ) : null}
        <SuprButton
          variant="secondary"
          onPress={running ? () => controller.current?.abort() : ask}>
          {running ? 'Stop answering' : 'Answer on device'}
        </SuprButton>
      </>
    );
  },
);

function Evidence({
  source,
  index,
  question,
}: {
  source: Source;
  index: number;
  question: string;
}) {
  const {colors} = useSuprTheme();
  const nav = useNavigation<any>();
  const {item, excerpt, page, reason} = source;
  const [notice, tell] = useState('');
  const story =
    item.kind === 'Story'
      ? book.data.saved.find(s => s.url === item.id)
      : undefined;
  const open = () => {
    switch (item.kind) {
      case 'Note':
        return nav.navigate(ROUTES.WORKSPACE, {
          section: 'notebook',
          reviewId: item.id,
        });
      case 'Document':
        return nav.navigate(ROUTES.DOCUMENTS, {documentId: item.id, page});
      case 'Task':
        return nav.navigate(ROUTES.PROJECTS, {taskId: item.id});
      case 'Story': {
        const url = safe(story?.url);
        if (!url || !isContentNetworkAllowed())
          return tell('Links are paused or unavailable.');
        return Linking.openURL(url).catch(() =>
          tell('Could not open the article.'),
        );
      }
    }
  };
  const title = page
    ? item.title + ' · p. ' + page
    : story?.source.name || item.kind;
  const date =
    item.updated > 0
      ? (page ? 'Imported ' : story ? 'Published ' : 'Edited ') +
        new Date(item.updated).toLocaleDateString()
      : null;
  return (
    <View style={[styles.source, {borderColor: colors.border}]}>
      <Text style={{color: colors.textMuted}}>
        {[index + '. ' + title, date, reason].filter(Boolean).join(' · ')}
      </Text>
      {item.kind === 'Note' ? (
        <KnotPreview noteId={item.id} query={question} />
      ) : null}
      <Text selectable style={[styles.quote, {color: colors.text}]}>
        {excerpt}
      </Text>
      <View style={styles.row}>
        <SuprButton size="sm" variant="ghost" onPress={open}>
          {page
            ? 'Open page ' + page
            : story
              ? 'Open article ↗'
              : item.kind === 'Task'
                ? 'Review task'
                : 'Open note'}
        </SuprButton>
        {item.kind === 'Note' || page ? (
          <SuprButton
            size="sm"
            variant="ghost"
            onPress={() =>
              nav.navigate(ROUTES.PROJECTS, {
                createTask: true,
                projectId: null,
                taskTitle: excerpt,
              })
            }>
            Draft task
          </SuprButton>
        ) : null}
      </View>
      {notice ? (
        <Text accessibilityRole="alert" style={{color: colors.danger}}>
          {notice}
        </Text>
      ) : null}
    </View>
  );
}
const styles = StyleSheet.create({
  stack: {gap: 8},
  heading: {fontSize: 17, fontWeight: '600'},
  quote: {fontSize: 16, lineHeight: 23},
  source: {gap: 6, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth},
  row: {flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center'},
});
