import React, {useEffect, useState} from 'react';
import {Text, Image, Pressable, StyleSheet} from 'react-native';
import {observer} from 'mobx-react';
import {useNavigation} from '@react-navigation/native';
import {Q} from '@nozbe/watermelondb';
import {database} from '../../database';
import type Message from '../../database/models/Message';
import {ThreadSearch} from '../../components/ThreadTabs';
import {SuprButton, useSuprTheme} from '../../components/SuprSurface';
import {WorkspaceLink} from '../../navigation/WorkspaceLink';
import {documentStore} from '../../store/DocumentStore';
import {spaceStore} from '../../services/spaces/store';
import {chatSessionStore} from '../../store';
import {ROUTES} from '../../utils/navigationConstants';
import {useThreadActivity} from '../ThreadHome/useThreadActivity';

export const ProjectLibrary = observer(({media}: {media: boolean}) => {
  const nav = useNavigation<any>();
  const {colors} = useSuprTheme();
  const [query, search] = useState('');
  const [failed, fail] = useState(false);
  const [photos, set] = useState<Message[]>([]);
  const {meetings, error} = useThreadActivity();
  useEffect(() => {
    search('');
    fail(false);
    if (!media) {
      Promise.all([
        documentStore.loaded ? null : documentStore.load(),
        spaceStore.loaded ? null : spaceStore.load(),
      ]).catch(() => fail(true));
      return;
    }
    let active = true;
    void database.collections
      .get<Message>('messages')
      .query(
        Q.where('type', 'text'),
        Q.where('metadata', Q.like('%"imageUris"%')),
        Q.sortBy('created_at', Q.desc),
        Q.take(100),
      )
      .fetch()
      .then(
        rows => {
          if (active) set(rows);
        },
        () => {
          if (active) fail(true);
        },
      );
    return () => {
      active = false;
    };
  }, [media]);
  const match = (s: string) =>
    s.toLowerCase().includes(query.trim().toLowerCase());
  const docs = documentStore.documents.filter(d => match(d.title));
  const spaces = spaceStore.spaces.filter(s => match(s.name));
  const audio = meetings.filter(m => m.audioPaths.length && match(m.title));
  const pictures = photos.flatMap(m => {
    if (!match(m.text || 'Chat image')) return [];
    try {
      const uris: unknown = JSON.parse(m.metadata).imageUris;
      return Array.isArray(uris)
        ? uris
            .filter(
              u => typeof u === 'string' && /^(file|content):\/\//.test(u),
            )
            .map(uri => ({uri, m}))
        : [];
    } catch {
      return [];
    }
  });
  const [limit, more] = useState(8);
  return (
    <>
      <ThreadSearch
        value={query}
        onChange={search}
        hint={
          media ? 'Find recordings or chat images' : 'Find documents or spaces'
        }
      />
      {failed || (media ? error : spaceStore.error) ? (
        <Text accessibilityRole="alert" style={{color: colors.danger}}>
          Some items couldn’t be loaded.
        </Text>
      ) : null}
      {(
        media
          ? !audio.length && !pictures.length
          : !docs.length && !spaces.length
      ) ? (
        <Text style={{color: colors.textMuted}}>
          {query
            ? 'No matches.'
            : media
              ? 'Recordings and recent chat images appear here.'
              : 'Imported documents and spaces appear here.'}
        </Text>
      ) : null}
      {media ? (
        <>
          {audio.map(m => (
            <WorkspaceLink
              key={m.id}
              icon="waveform"
              title={m.title}
              description={
                'Recording · ' + new Date(m.createdAt).toLocaleDateString()
              }
              onPress={() => nav.navigate(ROUTES.CAPTURE, {meetingId: m.id})}
            />
          ))}
          {pictures.slice(0, limit).map(({uri, m}, i) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open image conversation"
              key={m.id + i}
              onPress={async () => {
                if (
                  chatSessionStore.isPreparing ||
                  chatSessionStore.isGenerating
                ) {
                  fail(true);
                  return;
                }
                try {
                  await chatSessionStore.setActiveSession(m.sessionId);
                  nav.navigate(ROUTES.CHAT);
                } catch {
                  fail(true);
                }
              }}>
              <Image
                style={[styles.photo, {backgroundColor: colors.surfaceRaised}]}
                resizeMode="contain"
                source={{uri}}
              />
              <Text numberOfLines={1} style={{color: colors.text}}>
                {m.text || 'Chat image'}
              </Text>
            </Pressable>
          ))}
          {pictures.length > limit ? (
            <SuprButton variant="ghost" onPress={() => more(limit + 8)}>
              More images
            </SuprButton>
          ) : null}
          <SuprButton
            variant="secondary"
            onPress={() => nav.navigate(ROUTES.CAPTURE)}>
            Record or import audio
          </SuprButton>
        </>
      ) : (
        <>
          {docs.map(d => (
            <WorkspaceLink
              key={d.id}
              icon={d.kind === 'pdf' ? 'file-pdf-box' : 'file-document-outline'}
              title={d.title}
              description={d.kind.toUpperCase()}
              onPress={() => nav.navigate(ROUTES.DOCUMENTS, {documentId: d.id})}
            />
          ))}
          {spaces.map(s => (
            <WorkspaceLink
              key={s.id}
              icon="folder-outline"
              title={s.name}
              description="Space"
              onPress={() => nav.navigate(ROUTES.SPACES, {spaceId: s.id})}
            />
          ))}
          <SuprButton
            variant="secondary"
            onPress={() => nav.navigate(ROUTES.DOCUMENTS)}>
            Manage documents
          </SuprButton>
          <SuprButton
            variant="ghost"
            onPress={() => nav.navigate(ROUTES.SPACES)}>
            Manage spaces
          </SuprButton>
        </>
      )}
    </>
  );
});
const styles = StyleSheet.create({
  photo: {height: 160, borderRadius: 16, marginBottom: 6},
});
