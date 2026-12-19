import AsyncStorage from '@react-native-async-storage/async-storage';
import {observer} from 'mobx-react-lite';
import React, {useEffect, useId, useMemo, useRef, useState} from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  type TextInput,
  View,
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';

import {
  SuprButton,
  SuprInput,
  useSuprTheme,
} from '../../components/SuprSurface';
import {ThreadReveal} from '../../components/ThreadReveal';
import {readingMinutes} from '../../services/reader/article';
import {ttsStore} from '../../store';

type Props = {title: string; text: string; onClip: (text: string) => void};
const sizeKey = 'thread.reader.size.v1';
const batch = 24;

// Keep long pasted text selectable in usable pieces, below the Notebook limit.
// Split at a space where possible and never separate a surrogate pair.
function passages(text: string) {
  const result: string[] = [];
  for (const line of text.split(/[\r\n]+/)) {
    let start = 0;
    while (start < line.length) {
      let end = start + 1000;
      if (end < line.length) {
        const space = line.slice(start, end + 1).lastIndexOf(' ');
        if (space > 650) end = start + space;
        if (/[\ud800-\udbff]/.test(line[end - 1])) end--;
      }
      const passage = line.slice(start, end).trim();
      if (passage) result.push(passage);
      start = end;
    }
  }
  return result;
}

const Listen = observer(({passage}: {passage: string}) => {
  const id = 'reader-' + useId();
  const ownsAudio = () =>
    ttsStore.playbackState.mode !== 'idle' &&
    ttsStore.playbackState.messageId === id;
  useEffect(
    () => () => {
      if (
        ttsStore.playbackState.mode !== 'idle' &&
        ttsStore.playbackState.messageId === id
      )
        ttsStore.stop().catch(() => {});
    },
    [id],
  );
  // Android system voices may use the network. Only allow local neural packs.
  if (
    !ttsStore.isTTSAvailable ||
    !ttsStore.currentVoice ||
    !['kitten', 'kokoro', 'supertonic'].includes(ttsStore.currentVoice.engine)
  )
    return null;
  return (
    <SuprButton
      size="sm"
      variant="secondary"
      onPress={() => {
        const task = ownsAudio() ? ttsStore.stop() : ttsStore.play(id, passage);
        task.catch(() => {});
      }}>
      {ownsAudio() ? 'Stop' : 'Listen'}
    </SuprButton>
  );
});

export const ArticleReader = observer(({title, text, onClip}: Props) => {
  const {colors} = useSuprTheme();
  const [fontSize, setSize] = useState(18);
  const [find, setFind] = useState(false);
  const [query, setQuery] = useState('');
  const [selected, select] = useState<number>();
  const [limit, setLimit] = useState(batch);
  const changed = useRef(false);
  const searchInput = useRef<TextInput>(null);
  useEffect(() => {
    if (find) searchInput.current?.focus();
  }, [find]);
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(sizeKey)
      .then(size => {
        const n = Number(size);
        if (active && !changed.current && n % 2 === 0 && n >= 16 && n <= 26)
          setSize(n);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  function resize(size: number) {
    changed.current = true;
    setSize(size);
    AsyncStorage.setItem(sizeKey, String(size)).catch(() => {});
  }
  function search(value: string) {
    select(undefined);
    setLimit(batch);
    setQuery(value);
  }
  useEffect(() => {
    setFind(false);
    search('');
  }, [title, text]);
  const minutes = useMemo(() => readingMinutes(text), [text]);
  const all = useMemo(() => passages(text), [text]);
  const needle = query.trim().toLowerCase();
  const visible = useMemo(
    () => (needle ? all.filter(p => p.toLowerCase().includes(needle)) : all),
    [all, needle],
  );

  return (
    <View style={styles.reader}>
      <View style={styles.row}>
        <View style={styles.time}>
          <Icon name="book-open-page-variant" size={17} color={colors.brand} />
          <Text style={{color: colors.textMuted}}>{minutes + ' min read'}</Text>
        </View>
        <View
          style={[styles.controls, {backgroundColor: colors.surfaceRaised}]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Smaller text"
            disabled={fontSize <= 16}
            style={styles.control}
            onPress={() => resize(fontSize - 2)}>
            <Text
              style={{color: fontSize <= 16 ? colors.textMuted : colors.text}}>
              A−
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Larger text"
            disabled={fontSize >= 26}
            style={styles.control}
            onPress={() => resize(fontSize + 2)}>
            <Text
              style={[
                styles.large,
                {color: fontSize >= 26 ? colors.textMuted : colors.text},
              ]}>
              A+
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={find ? 'Close find' : 'Find in text'}
            style={styles.control}
            onPress={() => {
              search('');
              setFind(!find);
            }}>
            <Icon
              name={find ? 'close' : 'magnify'}
              size={21}
              color={colors.brand}
            />
          </Pressable>
        </View>
      </View>
      {find && (
        <ThreadReveal>
          <SuprInput
            inputRef={searchInput}
            accessibilityLabel="Search passages"
            value={query}
            onChangeText={search}
            maxLength={120}
            placeholder="Find in text"
            autoCapitalize="none"
          />
        </ThreadReveal>
      )}
      <Text
        accessibilityLiveRegion="polite"
        style={[styles.hint, {color: colors.textMuted}]}>
        {!needle
          ? 'Tap a passage to clip it to a knot.'
          : !visible.length
            ? 'No matching passages'
            : visible.length +
              (visible.length === 1
                ? ' matching passage'
                : ' matching passages')}
      </Text>
      {visible.slice(0, limit).map((p, index) => {
        const active = index === selected;
        const at = needle ? p.toLowerCase().indexOf(needle) : -1;
        return (
          <View
            key={index}
            style={[
              styles.passage,
              active && {
                backgroundColor: colors.surfaceRaised,
                borderLeftColor: colors.brand,
              },
            ]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={p}
              accessibilityHint="Show clipping options"
              accessibilityState={{selected: active}}
              onPress={() => select(active ? undefined : index)}>
              <Text
                style={[
                  styles.copy,
                  {
                    fontSize,
                    lineHeight: Math.round(fontSize * 1.58),
                    color: colors.text,
                  },
                ]}>
                {at < 0 ? (
                  p
                ) : (
                  <>
                    {p.slice(0, at)}
                    <Text
                      style={{
                        backgroundColor: colors.brand,
                        color: colors.brandForeground,
                      }}>
                      {p.slice(at, at + needle.length)}
                    </Text>
                    {p.slice(at + needle.length)}
                  </>
                )}
              </Text>
            </Pressable>
            {active && (
              <ThreadReveal style={styles.row}>
                <SuprButton
                  size="sm"
                  onPress={() => {
                    select(undefined);
                    onClip(p);
                  }}>
                  Clip to knot
                </SuprButton>
                <Listen passage={p} />
                <SuprButton
                  size="sm"
                  variant="ghost"
                  onPress={() => select(undefined)}>
                  Cancel
                </SuprButton>
              </ThreadReveal>
            )}
          </View>
        );
      })}
      {visible.length > limit && (
        <SuprButton
          variant="secondary"
          onPress={() => setLimit(n => n + batch)}>
          Read more
        </SuprButton>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  reader: {gap: 10, paddingVertical: 4},
  row: {flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6},
  time: {flexDirection: 'row', alignItems: 'center', gap: 8, flexGrow: 1},
  controls: {flexDirection: 'row', alignItems: 'center', borderRadius: 22},
  control: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  large: {fontSize: 18},
  hint: {fontSize: 13, lineHeight: 19},
  passage: {
    paddingHorizontal: 9,
    paddingVertical: 6,
    gap: 10,
    borderLeftWidth: 3,
    borderLeftColor: 'transparent',
    borderRadius: 8,
  },
  copy: {fontFamily: Platform.select({ios: 'Georgia', android: 'serif'})},
});
