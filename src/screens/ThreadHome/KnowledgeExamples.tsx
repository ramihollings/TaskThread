import React, {useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {observer} from 'mobx-react';
import {SuprButton, useSuprTheme} from '../../components/SuprSurface';
import {compareNotes} from '../../services/notebook/curate';
import {noteEntry} from '../../services/notebook/recall';

const examples = [
  {
    name: 'Plan a trip',
    icon: 'train',
    first: 'Lisbon check-in closes at 6 pm.',
    second: 'My Lisbon train arrives at 7:15 pm.',
    change: 'Try an earlier train',
    alternate: 'My Lisbon train arrives at 4:30 pm.',
  },
  {
    name: 'Check a quote',
    icon: 'receipt',
    first: 'Studio budget is $1,200.',
    second: 'Studio quote is $1,450.',
    change: 'Try a lower quote',
    alternate: 'Studio quote is $1,050.',
  },
];

// The examples use only these two in-memory notes and the same comparison as Home.
export const KnowledgeExamples = observer(
  ({onChange}: {onChange?: (open: boolean) => void}) => {
    const {colors} = useSuprTheme();
    const [index, select] = useState(-1);
    const [changed, change] = useState(false);
    const selected = examples[index];
    const first = selected?.first;
    const second = changed ? selected?.alternate : selected?.second;
    const result =
      selected &&
      compareNotes(
        noteEntry({text: first, id: 'first', updated: 0}),
        noteEntry({text: second, id: 'second', updated: 0}),
      );
    const ink = {color: colors.text},
      muted = {color: colors.textMuted};
    return (
      <View style={styles.root}>
        <View style={styles.choices}>
          {examples.map(({icon, name}, i) => {
            const active = i === index;
            const color = active ? colors.brandForeground : colors.text;
            return (
              <Pressable
                key={name}
                accessibilityRole="button"
                accessibilityState={{selected: active}}
                accessibilityLabel={name}
                onPress={() => {
                  select(active ? -1 : i);
                  change(false);
                  onChange?.(!active);
                }}
                style={({pressed}) => [
                  styles.choice,
                  {
                    borderColor: active ? colors.brand : colors.borderStrong,
                    backgroundColor: active
                      ? colors.brand
                      : pressed
                        ? colors.surfaceRaised
                        : colors.surface,
                  },
                ]}>
                <Icon name={icon} size={19} color={color} />
                <Text style={[styles.name, {color}]}>{name}</Text>
              </Pressable>
            );
          })}
        </View>
        {result ? (
          <View
            style={[
              styles.card,
              {backgroundColor: colors.surface, borderColor: colors.border},
            ]}>
            <Text style={[styles.label, {color: colors.brand}]}>
              EXAMPLE · TWO NOTES
            </Text>
            {[first, second].map((text, i) => (
              <View key={i} style={styles.line}>
                <Icon
                  name={
                    i ? 'numeric-2-circle-outline' : 'numeric-1-circle-outline'
                  }
                  color={colors.textMuted}
                  size={19}
                />
                <Text style={[styles.lineText, ink]}>{text}</Text>
              </View>
            ))}
            <View
              accessibilityLiveRegion="polite"
              style={[styles.result, {borderColor: colors.border}]}>
              <Text style={[styles.headline, ink]}>{result.headline}</Text>
              <Text style={ink}>{result.suggestion}</Text>
              <Text style={muted}>{result.assumption}</Text>
            </View>
            <SuprButton
              size="sm"
              variant="secondary"
              onPress={() => change(!changed)}>
              {changed ? 'Use the original note' : selected.change}
            </SuprButton>
          </View>
        ) : null}
        <Text style={[styles.caption, muted]}>
          {selected
            ? 'Examples stay out of your Notebook.'
            : 'Try either example offline. No account or download.'}
        </Text>
      </View>
    );
  },
);
const styles = StyleSheet.create({
  root: {width: '100%', gap: 12},
  choices: {flexDirection: 'row', flexWrap: 'wrap', gap: 10},
  choice: {
    flexDirection: 'row',
    flexGrow: 1,
    flexBasis: 134,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
    gap: 8,
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderWidth: 1,
  },
  name: {fontWeight: '600', fontSize: 15, flexShrink: 1},
  card: {
    gap: 10,
    borderRadius: 22,
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  label: {fontWeight: '700', fontSize: 12, letterSpacing: 1},
  line: {flexDirection: 'row', gap: 8},
  lineText: {fontSize: 15, lineHeight: 20, flex: 1},
  result: {gap: 6, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12},
  headline: {fontSize: 19, fontWeight: '700', lineHeight: 25},
  caption: {textAlign: 'center', fontSize: 13, lineHeight: 18},
});
