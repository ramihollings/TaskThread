import React, {useContext, useEffect, useRef, useState} from 'react';
import {Alert, FlatList, Pressable, StyleSheet, View} from 'react-native';
import {Button, Text, TextInput} from 'react-native-paper';
import {observer} from 'mobx-react';
import {useNavigation, useRoute} from '@react-navigation/native';
import {pick, types} from '@react-native-documents/picker';
import {ThreadPage, ThreadSection} from '../../components/ThreadScaffold';
import {ThreadAvatar} from '../../components/ThreadAvatar';
import {ProjectPicker} from '../../components/ProjectPicker';
import {AccessibleActivityIndicator} from '../../components/AccessibleActivityIndicator';
import {useTheme} from '../../hooks/useTheme';
import {L10nContext} from '../../utils';
import {documentStore, type DocumentStore} from '../../store/DocumentStore';
import {workspaceStore} from '../../store/WorkspaceStore';
import {openWorkspaceChat} from '../../services/workspace/openWorkspaceChat';
import type {
  DocumentContent,
  DocumentRecord,
  DocumentSource,
} from '../../services/documents/types';

export const DocumentsScreen = observer(
  ({store = documentStore}: {store?: DocumentStore}) => {
    const theme = useTheme();
    const l10n = useContext(L10nContext);
    const navigation = useNavigation<any>();
    const route = useRoute<any>();
    const [selectedId, setSelectedId] = useState<string | null>(
      route.params?.documentId ?? null,
    );
    const [page, setPage] = useState(
      Math.max(1, Number(route.params?.page) || 1),
    );
    const [content, setContent] = useState<DocumentContent | null>(null);
    const [textOffset, setTextOffset] = useState(0);
    const [query, setQuery] = useState('');
    const [results, setResults] = useState<DocumentSource[]>([]);
    const [searched, setSearched] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const readVersion = useRef(0);
    const searchVersion = useRef(0);
    const selected = store.documents.find(record => record.id === selectedId);
    const linkedProject = selected
      ? workspaceStore.projectForResource('document', selected.id)
      : undefined;
    const report = (failure: unknown) =>
      setError(failure instanceof Error ? failure.message : String(failure));

    useEffect(() => {
      void store.load().catch(report);
      void workspaceStore.load().catch(report);
      return () => {
        readVersion.current += 1;
        searchVersion.current += 1;
        store.cancelImport();
      };
    }, [store]);
    useEffect(() => {
      if (route.params?.documentId) {
        setSelectedId(route.params.documentId);
        setPage(Math.max(1, Number(route.params.page) || 1));
      }
    }, [route.params?.documentId, route.params?.page]);
    useEffect(() => {
      const version = ++readVersion.current;
      setContent(null);
      if (selectedId) {
        void store
          .read(selectedId)
          .then(result => {
            if (version === readVersion.current) {
              setContent(result);
              setPage(previous => Math.min(previous, result.pages.length || 1));
            }
          })
          .catch(failure => {
            if (version === readVersion.current) {
              report(failure);
            }
          });
      }
    }, [selectedId, store]);
    useEffect(() => {
      setTextOffset(0);
    }, [selectedId, page]);
    useEffect(() => {
      searchVersion.current += 1;
      setSearched(false);
      setResults([]);
    }, [query]);

    const importFile = async () => {
      setError(null);
      try {
        const files = await pick({
          type: [types.pdf, types.plainText, types.docx],
          allowMultiSelection: false,
        });
        const file = Array.isArray(files) ? files[0] : files;
        if (!file) {
          return;
        }
        const record = await store.importDocument(file);
        setSelectedId(record.id);
        setPage(1);
        setQuery('');
      } catch (failure) {
        const code = (failure as {code?: string})?.code;
        if (
          code !== 'OPERATION_CANCELED' &&
          code !== 'DOCUMENT_PICKER_CANCELED'
        ) {
          report(failure);
        }
      }
    };
    const search = async () => {
      const version = ++searchVersion.current;
      setBusy(true);
      setError(null);
      try {
        const matches = await store.search(query);
        if (version === searchVersion.current) {
          setResults(matches);
          setSearched(true);
        }
      } catch (failure) {
        if (version === searchVersion.current) {
          report(failure);
        }
      } finally {
        setBusy(false);
      }
    };
    const ask = async (record: DocumentRecord) => {
      setError(null);
      setBusy(true);
      try {
        await openWorkspaceChat(
          {
            documentIds: [record.id],
            projectId:
              workspaceStore.projectForResource('document', record.id)?.id ??
              null,
            prompt:
              query.trim() ||
              'Give me an overview of the selected document’s excerpts.',
          },
          (name, params) => navigation.navigate(name, params),
        );
      } catch (failure) {
        report(failure);
      } finally {
        setBusy(false);
      }
    };
    const remove = (record: DocumentRecord) =>
      Alert.alert(
        'Remove this document?',
        'This removes its imported file and searchable text from this device. Existing chat excerpts remain in their conversations.',
        [
          {text: 'Cancel', style: 'cancel'},
          {
            text: 'Remove',
            style: 'destructive',
            onPress: () => {
              void (async () => {
                try {
                  await store.remove(record.id);
                } catch (failure) {
                  report(failure);
                } finally {
                  if (
                    !store.documents.some(document => document.id === record.id)
                  ) {
                    await workspaceStore
                      .unlinkResource('document', record.id)
                      .catch(report);
                    setSelectedId(null);
                    setQuery('');
                  }
                }
              })();
            },
          },
        ],
      );
    const textPage = content?.pages.find(item => item.page === page);
    const pageText = textPage?.text.trim() ?? '';
    const color = {color: theme.colors.textSecondary};
    return (
      <ThreadPage
        title="Your knowledge, woven in"
        eyebrow="DOCUMENTS"
        description="Keep useful files close. Search their words, ask Thread a question, and return to the source."
        scroll={false}
        action={
          <Button
            mode="contained"
            disabled={store.isImporting}
            onPress={() => {
              void importFile();
            }}>
            Import document
          </Button>
        }>
        <FlatList<DocumentRecord | DocumentSource>
          data={selected ? [] : searched ? results : store.documents}
          keyExtractor={item =>
            'chunkId' in item ? `${item.documentId}-${item.chunkId}` : item.id
          }
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            <View style={styles.sections}>
              {store.isImporting ? (
                <ThreadSection
                  title="Weaving in your document"
                  description="Extracting and indexing text on this device.">
                  <AccessibleActivityIndicator
                    accessibilityLabel={l10n.accessibility.loadingDocuments}
                    announceOnMount
                  />
                  <Button onPress={store.cancelImport}>Cancel import</Button>
                </ThreadSection>
              ) : null}
              {error || store.error ? (
                <ThreadSection title="Document needs attention">
                  <Text accessibilityRole="alert">{error ?? store.error}</Text>
                  <Button
                    onPress={() => {
                      setError(null);
                      void store.load().catch(report);
                    }}>
                    Retry library
                  </Button>
                </ThreadSection>
              ) : null}
              {store.warning ? (
                <Text accessibilityRole="alert">{store.warning}</Text>
              ) : null}
              {selected ? (
                <>
                  <Button
                    onPress={() => {
                      setSelectedId(null);
                      setContent(null);
                    }}>
                    All documents
                  </Button>
                  <ThreadSection
                    title={selected.title}
                    description={`${selected.kind.toUpperCase()} · ${selected.kind === 'pdf' ? `${selected.pageCount} pages` : 'Text section'} · ${(selected.size / 1024 / 1024).toFixed(1)} MiB`}>
                    <ProjectPicker
                      value={linkedProject?.id ?? null}
                      disabled={busy}
                      onChange={async projectId => {
                        if (projectId) {
                          await workspaceStore.linkResource(projectId, {
                            kind: 'document',
                            id: selected.id,
                            title: selected.title,
                          });
                        } else {
                          await workspaceStore.unlinkResource(
                            'document',
                            selected.id,
                          );
                        }
                      }}
                    />
                    <View style={styles.actions}>
                      <Button
                        mode="contained"
                        disabled={busy || selected.status !== 'ready'}
                        onPress={() => {
                          void ask(selected);
                        }}>
                        Ask Thread
                      </Button>
                      <Button
                        textColor={theme.colors.error}
                        onPress={() => remove(selected)}>
                        Remove
                      </Button>
                    </View>
                    <Text style={color}>
                      Relevant excerpts become context only when you send a
                      question. Your selected model and privacy setting
                      determine whether that chat runs locally.
                    </Text>
                  </ThreadSection>
                  <ThreadSection
                    title={
                      selected.kind === 'pdf'
                        ? `Source text · page ${page}`
                        : 'Source text · section 1'
                    }
                    description={
                      selected.kind === 'pdf'
                        ? 'Extracted text preserves page references. Complex columns and tables can read out of order.'
                        : 'TXT and DOCX have one text section here; printed pagination is not inferred.'
                    }>
                    {selected.status === 'no-text' ? (
                      <Text>
                        This file has no extractable text. For a scanned PDF,
                        import a version with selectable text. OCR is not
                        included yet.
                      </Text>
                    ) : !content ? (
                      <AccessibleActivityIndicator
                        accessibilityLabel={l10n.accessibility.loadingDocuments}
                        announceOnMount
                      />
                    ) : (
                      <Text
                        selectable
                        style={[
                          theme.typography.bodyM,
                          {color: theme.colors.onSurface},
                        ]}>
                        {pageText.slice(textOffset, textOffset + 12000) ||
                          'This page has no extractable text.'}
                      </Text>
                    )}
                    {pageText.length > 12000 ? (
                      <>
                        <Text style={color}>
                          Characters {textOffset + 1}–
                          {Math.min(textOffset + 12000, pageText.length)} of{' '}
                          {pageText.length} on this{' '}
                          {selected.kind === 'pdf' ? 'page' : 'section'}.
                        </Text>
                        <View style={styles.actions}>
                          <Button
                            disabled={textOffset === 0}
                            onPress={() =>
                              setTextOffset(value => Math.max(0, value - 12000))
                            }>
                            Earlier text
                          </Button>
                          <Button
                            disabled={textOffset + 12000 >= pageText.length}
                            onPress={() =>
                              setTextOffset(value => value + 12000)
                            }>
                            More text
                          </Button>
                        </View>
                      </>
                    ) : null}
                    {selected.kind === 'pdf' ? (
                      <View style={styles.actions}>
                        <Button
                          disabled={page <= 1}
                          onPress={() => setPage(value => value - 1)}>
                          Previous page
                        </Button>
                        <Button
                          disabled={page >= selected.pageCount}
                          onPress={() => setPage(value => value + 1)}>
                          Next page
                        </Button>
                      </View>
                    ) : null}
                  </ThreadSection>
                </>
              ) : (
                <ThreadSection>
                  <View style={styles.intro}>
                    <ThreadAvatar size={72} paused />
                    <View style={styles.introText}>
                      <Text variant="titleMedium">
                        A private shelf for your ideas
                      </Text>
                      <Text style={color}>
                        PDF, TXT and DOCX · up to 20 MiB each · 500 PDF pages.
                        Text stays in app storage and is excluded from device
                        backups.
                      </Text>
                    </View>
                  </View>
                  <TextInput
                    mode="outlined"
                    label="Search words in your documents"
                    accessibilityLabel="Search words in your documents"
                    value={query}
                    onChangeText={setQuery}
                    onSubmitEditing={() => {
                      void search();
                    }}
                  />
                  <View style={styles.actions}>
                    <Button
                      mode="outlined"
                      loading={busy}
                      disabled={!query.trim() || busy}
                      onPress={() => {
                        void search();
                      }}>
                      Search text
                    </Button>
                    {searched ? (
                      <Button
                        onPress={() => {
                          setQuery('');
                          setSearched(false);
                        }}>
                        Clear search
                      </Button>
                    ) : null}
                  </View>
                </ThreadSection>
              )}
            </View>
          }
          ListEmptyComponent={
            !selected && !store.isImporting ? (
              <ThreadSection
                title={
                  searched
                    ? 'No matching excerpts'
                    : 'Start with something meaningful'
                }
                description={
                  searched
                    ? 'Try specific words from the file. This is local full-text search, so it does not infer related concepts.'
                    : 'Import a guide, notes or a document you return to often. Thread can use selected excerpts as sources for your questions.'
                }>
                <ThreadAvatar size={100} paused />
              </ThreadSection>
            ) : null
          }
          renderItem={({item}) => {
            const isSource = 'chunkId' in item;
            const record = isSource
              ? store.documents.find(doc => doc.id === item.documentId)
              : item;
            if (!record) {
              return null;
            }
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Read ${record.title}${isSource ? `, page ${item.page}` : ''}`}
                onPress={() => {
                  setSelectedId(record.id);
                  setPage(isSource ? item.page : 1);
                }}>
                <ThreadSection
                  title={record.title}
                  description={
                    isSource
                      ? `${record.kind === 'pdf' ? 'Page' : 'Section'} ${item.page}`
                      : `${record.kind.toUpperCase()} · ${record.chunkCount} searchable excerpts`
                  }>
                  <Text numberOfLines={4} style={color}>
                    {isSource
                      ? item.text
                      : record.status === 'ready'
                        ? 'Read, connect to a project, or ask Thread.'
                        : 'No extractable text · selectable-text copy needed'}
                  </Text>
                </ThreadSection>
              </Pressable>
            );
          }}
        />
      </ThreadPage>
    );
  },
);
const styles = StyleSheet.create({
  list: {paddingHorizontal: 20, paddingBottom: 32, gap: 14},
  sections: {gap: 16, marginBottom: 8},
  actions: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  intro: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 14,
  },
  introText: {flex: 1, minWidth: 180, gap: 6},
});
