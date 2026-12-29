import AsyncStorage from '@react-native-async-storage/async-storage';
import {observer} from 'mobx-react-lite';
import React, {useEffect, useId, useMemo, useRef, useState} from 'react';
import {
  I18nManager,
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
import {threadGlass} from '../../theme/threadGlass';
import {ttsStore} from '../../store';

type Props = {
  title: string;
  text: string;
  onClip: (text: string) => void;
  focus?: number;
  onFocus?: (position?: number) => void;
};
const sizeKey = 'thread.reader.size.v1';
const spacingKey = 'thread.reader.spacing.v1';
const batch = 24;

// Keep long pasted text selectable in usable pieces, below the Notebook limit.
// Split at a space where possible and never separate a surrogate pair.
function passages(text: string) {
  const result: {value: string; position: number}[] = [];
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
      if (passage) result.push({value: passage, position: result.length});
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

function Control({
  label,
  icon,
  selected,
  disabled,
  hint,
  press,
}: {
  label: string;
  icon: string;
  selected?: boolean;
  disabled?: boolean;
  hint?: string;
  press: () => void;
}) {
  const {colors, mode} = useSuprTheme();
  const glass = threadGlass[mode];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{selected, disabled}}
      disabled={disabled}
      style={({pressed}) => [
        styles.control,
        (pressed || selected) && {backgroundColor: glass.selection},
      ]}
      onPress={press}>
      <Icon
        name={icon}
        size={21}
        color={
          disabled
            ? colors.textMuted
            : selected
              ? glass.selectedText
              : colors.brand
        }
      />
    </Pressable>
  );
}

export const ArticleReader = observer((props: Props) => {
  const {title, text, onClip, focus, onFocus} = props;
  const {colors, mode} = useSuprTheme();
  const glass = threadGlass[mode];
  const [spacious, setSpacious] = useState(false);
  const spacingChanged = useRef(false);
  const focused = focus !== undefined;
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
    AsyncStorage.getItem(spacingKey)
      .then(value => {
        if (active && !spacingChanged.current) setSpacious(value === 'wide');
      })
      .catch(() => {});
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
  function toggleSpacing() {
    spacingChanged.current = true;
    setSpacious(!spacious);
    AsyncStorage.setItem(spacingKey, spacious ? 'normal' : 'wide').catch(
      () => {},
    );
  }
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
    () =>
      needle ? all.filter(p => p.value.toLowerCase().includes(needle)) : all,
    [all, needle],
  );

  const current = focused ? all[focus] : undefined;
  const start = visible[selected ?? 0];
  const showFocus = !!onFocus && all.length > 1;
  const move = (position?: number) => {
    select(undefined);
    onFocus?.(position);
  };
  const card = {
    backgroundColor: glass.fill,
    borderColor: glass.edge,
    borderTopColor: glass.shine,
  };
  return (
    <View style={styles.reader}>
      {current && (
        <Text
          numberOfLines={2}
          style={[styles.focusTitle, {color: colors.text}]}>
          {title}
        </Text>
      )}
      <View style={styles.row}>
        <View style={styles.time}>
          <Icon name="book-open-page-variant" size={17} color={colors.brand} />
          <Text style={{color: colors.textMuted}}>{minutes + ' min read'}</Text>
        </View>
        <View style={[styles.controls, card]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Smaller text"
            disabled={fontSize <= 16}
            style={styles.control}
            onPress={() => resize(fontSize - 2)}>
            <Text
              style={{
                color: fontSize <= 16 ? colors.textMuted : colors.text,
              }}>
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
          <Control
            label="Wide line spacing"
            icon="format-line-spacing"
            selected={spacious}
            press={toggleSpacing}
          />
          {!focused && (
            <Control
              label={find ? 'Close find' : 'Find in text'}
              icon={find ? 'close' : 'magnify'}
              selected={find}
              press={() => {
                search('');
                setFind(!find);
              }}
            />
          )}
          {showFocus && (
            <Control
              label={focused ? 'Exit focus' : 'Focus reading'}
              hint={
                focused ? 'Show all passages' : 'Read one passage at a time'
              }
              disabled={!focused && !start}
              selected={focused}
              press={() => move(focused ? undefined : start.position)}
              icon={focused ? 'format-list-bulleted' : 'focus-field-horizontal'}
            />
          )}
        </View>
      </View>
      {current && (
        <View style={styles.progress}>
          <View style={styles.row}>
            <Control
              label="Previous passage"
              disabled={current.position === 0}
              press={() => move(current.position - 1)}
              icon={I18nManager.isRTL ? 'arrow-right' : 'arrow-left'}
            />
            <Text
              accessibilityLiveRegion="polite"
              style={[styles.counter, {color: colors.text}]}>
              {'Passage ' + (current.position + 1) + ' of ' + all.length}
            </Text>
            <Control
              label="Next passage"
              disabled={current.position === all.length - 1}
              press={() => move(current.position + 1)}
              icon={I18nManager.isRTL ? 'arrow-left' : 'arrow-right'}
            />
          </View>
          <View style={[styles.track, {backgroundColor: glass.edge}]}>
            <View
              style={[
                styles.track,
                {
                  backgroundColor: colors.brand,
                  width: `${(100 * (current.position + 1)) / all.length}%`,
                },
              ]}
            />
          </View>
        </View>
      )}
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
      {(current ? [current] : visible.slice(0, limit)).map(
        ({value: p, position}, index) => {
          const active = index === selected;
          const at = needle ? p.toLowerCase().indexOf(needle) : -1;
          return (
            <View
              key={position}
              style={[
                styles.passage,
                active && {
                  backgroundColor: glass.selection,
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
                      lineHeight: Math.round(
                        fontSize * (spacious ? 1.95 : 1.58),
                      ),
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
                  {showFocus && !focused && (
                    <SuprButton
                      size="sm"
                      variant="secondary"
                      onPress={() => move(position)}>
                      Focus here
                    </SuprButton>
                  )}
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
        },
      )}
      {!focused && visible.length > limit && (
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
  controls: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    borderRadius: 26,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 2,
    maxWidth: '100%',
  },
  focusTitle: {
    fontSize: 21,
    lineHeight: 28,
    fontWeight: '500',
    letterSpacing: -0.4,
  },
  progress: {gap: 4},
  track: {height: 3, borderRadius: 3},
  counter: {
    flex: 1,
    textAlign: 'center',
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
  },
  control: {
    minWidth: 48,
    minHeight: 48,
    borderRadius: 24,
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
