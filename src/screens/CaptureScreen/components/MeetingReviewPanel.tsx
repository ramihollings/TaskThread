import React, {useEffect, useRef, useState} from 'react';
import {AppState, Share, StyleSheet, View} from 'react-native';
import {Button, Text, TextInput} from 'react-native-paper';
import {observer} from 'mobx-react';
import {useIsFocused} from '@react-navigation/native';
import {ThreadSection} from '../../../components/ThreadScaffold';
import {MeetingPlayback} from '../../../services/meetings/playback';
import {formatTimestamp} from '../../../services/meetings/review';
import type {MeetingStore} from '../../../store/MeetingStore';
import {ttsStore} from '../../../store';
import {useTheme} from '../../../hooks/useTheme';
export const MeetingReviewPanel = observer(({store}: {store: MeetingStore}) => {
  const theme = useTheme();
  const [player] = useState(() => new MeetingPlayback());
  const [bookmark, setBookmark] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [visibleSegments, setVisibleSegments] = useState(30);
  const selected = store.selected;
  const isFocused = useIsFocused();
  const focused = useRef(isFocused);
  focused.current = isFocused;
  const playGeneration = useRef(0);
  useEffect(() => {
    setVisibleSegments(30);
    player.positionMs = 0;
    return () => {
      // A generation counter intentionally invalidates pending async playback.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      playGeneration.current++;
      void player.stop();
    };
  }, [player, selected?.id]);
  useEffect(() => {
    if (!isFocused) {
      playGeneration.current++;
      void player.stop();
    }
  }, [isFocused, player]);
  useEffect(() => {
    if (store.isBusy) {
      playGeneration.current++;
      void player.stop();
    }
  }, [player, store.isBusy]);
  useEffect(() => {
    const listener = AppState.addEventListener('change', state => {
      if (state !== 'active') {
        playGeneration.current++;
        void player.stop();
      }
    });
    return () => {
      listener.remove();
      void player.stop();
    };
  }, [player]);
  if (!selected) {
    return null;
  }
  const play = async (position?: number) => {
    const id = selected.id;
    const generation = ++playGeneration.current;
    try {
      await ttsStore.stop();
      if (
        focused.current &&
        generation === playGeneration.current &&
        store.selectedId === id &&
        !store.isBusy &&
        AppState.currentState === 'active'
      ) {
        await player.play(selected.audioPaths, selected.durationMs, position);
      }
    } catch (e) {
      setError(String(e));
    }
  };
  return (
    <ThreadSection
      title="Return to the moment"
      description="Play retained audio, follow original timestamps, and bookmark useful moments.">
      <Text style={{color: theme.colors.textSecondary}}>
        {formatTimestamp(player.positionMs)} /{' '}
        {formatTimestamp(selected.durationMs)}
      </Text>
      <View style={styles.actions}>
        <Button
          disabled={store.isBusy || !selected.audioPaths.length}
          mode="outlined"
          icon={player.playing ? 'pause' : 'play'}
          onPress={() => {
            if (player.playing) {
              void player.stop();
            } else {
              void play(
                player.positionMs >= selected.durationMs ? 0 : undefined,
              );
            }
          }}>
          {player.playing ? 'Pause audio' : 'Play audio'}
        </Button>
        <Button
          disabled={store.isBusy || !selected.audioPaths.length}
          onPress={() => {
            void play(Math.max(0, player.positionMs - 15000));
          }}>
          Back 15s
        </Button>
        <Button
          disabled={store.isBusy || !selected.audioPaths.length}
          onPress={() => {
            void play(
              Math.min(selected.durationMs - 1, player.positionMs + 15000),
            );
          }}>
          Forward 15s
        </Button>
        <Button
          disabled={store.isBusy || !store.transcriptDraft}
          onPress={() => {
            void Share.share({
              title: selected.title,
              message: store.exportText,
            }).catch(e => setError(String(e)));
          }}>
          Export reviewed text
        </Button>
      </View>
      <TextInput
        label="Bookmark label"
        value={bookmark}
        onChangeText={setBookmark}
        maxLength={160}
        disabled={store.isBusy}
        mode="outlined"
      />
      <Button
        disabled={store.isBusy || !selected.durationMs}
        onPress={() => {
          store.addBookmark(player.positionMs, bookmark);
          setBookmark('');
        }}>
        Bookmark {formatTimestamp(player.positionMs)}
      </Button>
      {store.review.bookmarks.map(item => (
        <View key={item.id} style={styles.reviewItem}>
          <Button
            disabled={store.isBusy}
            onPress={() => {
              void play(item.positionMs);
            }}>
            {formatTimestamp(item.positionMs)} · {item.label}
          </Button>
          <Button
            disabled={store.isBusy}
            onPress={() => store.removeBookmark(item.id)}>
            Remove bookmark
          </Button>
        </View>
      ))}
      <Text style={{color: theme.colors.textSecondary}}>
        {store.review.edited
          ? 'These timestamps belong to the original transcription. Your edited transcript is kept separately above.'
          : store.review.segments.length
            ? 'Tap a timestamp to hear its original audio. Whisper timings are approximate.'
            : 'Transcribe again to add timestamps to an older capture.'}{' '}
        Bookmarks are saved with Save edits.
      </Text>
      {store.review.segments.slice(0, visibleSegments).map((segment, index) => (
        <View key={`${index}-${segment.startMs}`} style={styles.reviewItem}>
          <Button
            disabled={store.isBusy}
            compact
            onPress={() => {
              void play(segment.startMs);
            }}>
            Listen at {formatTimestamp(segment.startMs)}
          </Button>
          <Text selectable style={{color: theme.colors.onSurface}}>
            {segment.text}
          </Text>
        </View>
      ))}
      {store.review.segments.length > visibleSegments ? (
        <Button onPress={() => setVisibleSegments(n => n + 30)}>
          Show more timestamps
        </Button>
      ) : null}
      {error || player.error ? (
        <Text accessibilityRole="alert" style={{color: theme.colors.error}}>
          {error ?? player.error}
        </Text>
      ) : null}
    </ThreadSection>
  );
});

const styles = StyleSheet.create({
  actions: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  reviewItem: {gap: 4},
});
