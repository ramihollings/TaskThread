import {
  feedbackIntent,
  reference,
} from '../../../firebase/hosting/public/recap';
import React, {useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import type {Finding} from '../../../firebase/functions/src/agreements';
import {SuprInput, useSuprTheme} from '../../components/SuprSurface';

const outcomes: Finding[] = ['Matched', 'Discrepancy', 'Needs clarification'];
const styles = StyleSheet.create({
  stack: {gap: 8},
  heading: {fontSize: 16, fontWeight: '600'},
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 48,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  grow: {flex: 1, gap: 3},
  options: {flexDirection: 'row', flexWrap: 'wrap', gap: 6},
  option: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 14,
  },
});

type Props = {
  terms: string[];
  findings: Finding[];
  note: string;
  disabled: boolean;
  onNote: (note: string) => void;
  onDecide: (values: Finding[]) => void;
};

// Reveal one decision at a time. A model suggestion is never a recorded answer.
export function DeliveryChecklist({
  terms,
  findings,
  note,
  disabled,
  onNote,
  onDecide,
}: Props) {
  const {colors} = useSuprTheme();
  const [editing, setEditing] = useState<number>();
  const current = editing ?? terms.findIndex((_, i) => !findings[i]);
  const reviewed = terms.filter((_, i) => !!findings[i]).length;
  const ink = {color: colors.text},
    muted = {color: colors.textMuted};
  return (
    <View style={styles.stack}>
      <SuprInput
        label="Delivery and evidence"
        accessibilityLabel="Delivery and evidence"
        multiline
        maxLength={800}
        value={note}
        onChangeText={onNote}
        editable={!disabled}
        placeholder="Paste a delivery note or describe what you see…"
      />
      <Text style={[styles.heading, ink]} accessibilityLiveRegion="polite">
        {reviewed} of {terms.length} reviewed
      </Text>
      <Text style={muted}>
        {reviewed === terms.length
          ? 'Tap a term to change your decision.'
          : 'Choose a finding for each term. If the evidence is missing, ask for clarification.'}
      </Text>
      {terms.map((term, i) => (
        <View key={i}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={'Review term ' + (i + 1) + ', ' + term}
            accessibilityState={{expanded: current === i}}
            accessibilityValue={{text: findings[i] ?? 'Not reviewed'}}
            disabled={disabled}
            onPress={() => setEditing(i)}
            style={[styles.row, {borderColor: colors.border}]}>
            <Text style={muted}>{i + 1}</Text>
            <View style={styles.grow}>
              <Text style={muted}>{feedbackIntent(term)}</Text>
              <Text style={ink}>{term}</Text>
              {findings[i] && current !== i && (
                <Text style={muted}>{findings[i]}</Text>
              )}
            </View>
            <Icon
              name={current === i ? 'chevron-down' : 'pencil-outline'}
              size={18}
              color={colors.textMuted}
            />
          </Pressable>
          {current === i && (
            <View style={styles.stack}>
              {feedbackIntent(term) !== 'Requested' && (
                <Text style={muted}>
                  Check the client’s wording before treating this as a request.
                </Text>
              )}
              {note.trim() ? (
                <Text style={muted} accessibilityLiveRegion="polite">
                  {reference(term, note)}
                </Text>
              ) : null}
              <View style={styles.options}>
                {outcomes.map(f => {
                  const selected = findings[i] === f;
                  return (
                    <Pressable
                      key={f}
                      accessibilityRole="button"
                      accessibilityState={{selected}}
                      style={[
                        styles.option,
                        {
                          backgroundColor: selected
                            ? colors.brand
                            : colors.surfaceRaised,
                        },
                      ]}
                      disabled={disabled}
                      onPress={() => {
                        onDecide(
                          terms.map((_, k) => (k === i ? f : findings[k])),
                        );
                        setEditing(undefined);
                      }}>
                      <Text
                        style={
                          selected ? {color: colors.brandForeground} : ink
                        }>
                        {f}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}
        </View>
      ))}
    </View>
  );
}
