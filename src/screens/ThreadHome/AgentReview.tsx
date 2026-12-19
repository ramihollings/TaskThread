import React, {useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {Sheet} from '../../components/Sheet';
import {SuprButton, useSuprTheme} from '../../components/SuprSurface';
import {agentExcerpt, exportForAgent} from '../../services/notebook/export';
import type {Source} from '../../services/notebook/privateRecall';

// Identity matters. A refreshed search (including a remote edit or deletion)
// invalidates the entire selection, even if the item IDs have not changed.
export function AgentReview({sources}: {sources: Source[]}) {
  const {colors} = useSuprTheme();
  const [review, setReview] = useState<{
    sources: Source[];
    chosen: Map<Source, boolean>;
  }>();
  const [busy, setBusy] = useState(false);
  const [message, tell] = useState('');
  const [error, fail] = useState(false);
  const current = review?.sources === sources ? review : undefined;
  const save = async () => {
    if (!current?.chosen.size || busy) return;
    setBusy(true);
    fail(false);
    try {
      if (
        await exportForAgent(
          Array.from(current.chosen, ([s, needsReview]) =>
            needsReview ? {...s, needsReview: true as const} : s,
          ),
        )
      ) {
        setReview(undefined);
        tell('Copy saved. Open the JSON file with an agent you trust.');
      }
    } catch {
      fail(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <SuprButton
        size="sm"
        variant="ghost"
        disabled={busy}
        onPress={() => {
          tell('');
          fail(false);
          setReview({sources, chosen: new Map()});
        }}>
        Choose excerpts for an agent
      </SuprButton>
      {message ? (
        <Text
          accessibilityLiveRegion="polite"
          style={{color: colors.textMuted}}>
          {message}
        </Text>
      ) : null}
      {current && (
        <Sheet
          title="Share with an agent"
          isVisible
          onClose={() => setReview(undefined)}
          snapPoints={['84%', '95%']}>
          <Sheet.ScrollView contentContainerStyle={styles.sheet}>
            <Text style={{color: colors.text}}>
              Choose exactly what the agent can read. Your question and AI
              answer stay out.
            </Text>
            <ExcerptPicker
              sources={sources}
              selected={current.chosen}
              busy={busy}
              onChange={chosen => setReview({sources, chosen})}
            />
            <Text style={{color: colors.textMuted}}>
              This saves an unencrypted JSON file. A cloud folder or agent may
              upload or keep a copy. Edits and deletions in Task Thread won’t
              change that copy.
            </Text>
            {error && (
              <Text accessibilityRole="alert" style={{color: colors.danger}}>
                Couldn’t save the file. Please try again.
              </Text>
            )}
            <SuprButton disabled={busy || !current.chosen.size} onPress={save}>
              {busy ? 'Saving…' : 'Save selected (' + current.chosen.size + ')'}
            </SuprButton>
            <SuprButton
              variant="ghost"
              disabled={busy}
              onPress={() => setReview(undefined)}>
              Cancel
            </SuprButton>
          </Sheet.ScrollView>
        </Sheet>
      )}
    </>
  );
}
export function ExcerptPicker({
  sources,
  selected,
  busy = false,
  onChange,
}: {
  sources: Source[];
  selected: Map<Source, boolean>;
  busy?: boolean;
  onChange: (next: Map<Source, boolean>) => void;
}) {
  const {colors} = useSuprTheme();
  return (
    <>
      {' '}
      {sources.map((source, i) => {
        const {kind, excerpt, date, page} = agentExcerpt(source);
        const checked = selected.has(source);
        const disabled = busy || (!checked && selected.size >= 5);
        const flagged = selected.get(source) === true;
        const choose = (value?: boolean) => {
          const chosen = new Map(selected);
          if (value === undefined) chosen.delete(source);
          else chosen.set(source, value);
          onChange(chosen);
        };
        const label = [kind, date, page ? 'Page ' + page : null]
          .filter(Boolean)
          .join(' · ');
        return (
          <View key={i}>
            <Pressable
              accessibilityRole="checkbox"
              accessibilityLabel={label + '. ' + excerpt}
              accessibilityState={{checked, disabled}}
              disabled={disabled}
              onPress={() => choose(checked ? undefined : false)}
              style={[
                styles.option,
                {
                  backgroundColor: colors.surface,
                  borderColor: checked ? colors.brand : colors.border,
                },
              ]}>
              <Icon
                name={checked ? 'checkbox-marked' : 'checkbox-blank-outline'}
                color={checked ? colors.brand : colors.textMuted}
                size={22}
              />
              <View style={styles.detail}>
                <Text style={{color: colors.textMuted}}>{label}</Text>
                <Text style={{color: colors.text}}>{excerpt}</Text>
              </View>
            </Pressable>
            {checked && (
              <Pressable
                accessibilityRole="switch"
                accessibilityLabel={'Needs verification. ' + excerpt}
                accessibilityState={{checked: flagged, disabled: busy}}
                disabled={busy}
                onPress={() => choose(!flagged)}
                style={styles.flag}>
                <Icon
                  name={flagged ? 'toggle-switch' : 'toggle-switch-off-outline'}
                  color={flagged ? colors.brand : colors.textMuted}
                  size={28}
                />
                <Text style={{color: colors.text, flex: 1}}>
                  Needs verification
                </Text>
              </Pressable>
            )}
          </View>
        );
      })}
    </>
  );
}
const styles = StyleSheet.create({
  sheet: {gap: 12, padding: 20, paddingBottom: 50},
  option: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    gap: 10,
    flexDirection: 'row',
  },
  flag: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
  },
  detail: {flex: 1, gap: 6},
});
