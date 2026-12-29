import React, {useMemo, useState} from 'react';
import {StyleSheet, Text, View} from 'react-native';
import {KnotMark} from '../components/KnotMark';
import {observer} from 'mobx-react-lite';
import {
  SuprButton,
  SuprCard,
  SuprChip,
  SuprInput,
  useSuprTheme,
} from '../components/SuprSurface';
import {suggestedTopic, knotFingerprint} from '../services/notebook/curation';
import {tagsIn} from '../services/notebook/recall';
import {destination, type Intake} from '../services/notebook/intake';
import {noteText} from '../services/connections/source';
import {buildMatcher, reason, type Match} from '../services/notebook/discovery';
import {personalCloud} from '../store/PersonalCloudStore';
import {interests} from '../services/interests/store';

type Props = {
  preview: string;
  match?: Match;
  local?: Intake;
  syncs: boolean;
  pending: boolean;
  save: (note: string) => void;
};

// Evidence stays on the device. Only the text in the preview card is saved.
export const KnotReview = observer(
  ({preview, match, local, syncs, pending, save}: Props) => {
    const {colors, mode} = useSuprTheme();
    const [thread, setThread] = useState(() =>
      local && !tagsIn(preview).length && preview.length <= 3993
        ? '#inbox'
        : '',
    );
    const {notes, saved} = interests.data;
    const choices = useMemo(() => {
      if (!local) return [];
      const tags = new Set<string>();
      const suggested = suggestedTopic(preview);
      if (suggested && suggested !== match?.tag) tags.add(suggested);
      for (const item of [...notes, ...saved]) {
        for (const tag of tagsIn(
          'text' in item ? item.text : item.title + ' ' + item.summary,
        )) {
          if (tag !== match?.tag && noteText('x', tag)) tags.add(tag);
          if (tags.size === 3) return [...tags];
        }
      }
      return [...tags];
    }, [local, preview, notes, saved, match?.tag]);
    const [editing, edit] = useState(false);
    // A local file has a fixed filename and a multiline editable excerpt.
    // Connected sources provide a title, origin, optional link and one-line body.
    const lines = local
      ? [local.kind === 'file' ? local.source : preview]
      : preview.split('\n');
    const hasBody = local
      ? local.kind === 'file'
      : lines.length > 2 &&
        (lines.length > 3 || !lines[2].startsWith('https://'));
    const original = hasBody ? (local ? preview : lines.pop()!) : '';
    const [body, change] = useState(original);
    const text = [...lines, body.trim()].filter(Boolean).join('\n');
    const {note, label} = local
      ? destination(text, thread)
      : {note: noteText(text, thread), label: 'Save knot'};
    const tooLong = note.length > 4000;
    const empty = local?.kind === 'file' && !body.trim();
    const duplicate = !!note && interests.data.notes.some(n => n.text === note);
    const fingerprints = useMemo(
      () => new Set(notes.map(n => knotFingerprint(n.text))),
      [notes],
    );
    const similar =
      !duplicate && !!note && fingerprints.has(knotFingerprint(note));
    const muted = {color: colors.textMuted};
    return (
      <>
        <View style={styles.identity}>
          <KnotMark mode={mode} size={32} />
          <View style={styles.summary}>
            <Text
              accessibilityRole="header"
              style={[styles.heading, {color: colors.text}]}>
              {local?.source ?? 'Review this knot'}
            </Text>
            {local && <Text style={muted}>{local.detail}</Text>}
          </View>
        </View>
        {match && (
          <>
            <Text style={{color: colors.brand}}>
              {'Matched ' + reason(match)}
            </Text>
            <Text style={muted} numberOfLines={3}>
              {match.evidence.title}
            </Text>
          </>
        )}
        <Text style={muted}>
          {personalCloud.enabled
            ? 'Saved notes are included in your encrypted cloud sync.'
            : syncs
              ? 'Saved notes sync with Firebase.'
              : 'Saves to Notebook on this device.'}{' '}
          {!local && 'Keep only text you have permission to save.'}
        </Text>
        <SuprCard>
          <Text selectable style={[styles.preview, {color: colors.text}]}>
            {note || text}
          </Text>
        </SuprCard>
        {similar && (
          <Text accessibilityLiveRegion="polite" style={muted}>
            A similar knot is already in Notebook. You can still keep a separate
            copy.
          </Text>
        )}
        {hasBody &&
          (editing ? (
            <>
              <SuprInput
                label="Excerpt"
                value={body}
                onChangeText={change}
                multiline
                maxLength={
                  local
                    ? 3700
                    : Math.max(
                        0,
                        Math.min(2001, 3950 - lines.join('\n').length),
                      )
                }
                editable={!pending}
              />
              <SuprButton
                size="sm"
                variant="ghost"
                onPress={() => {
                  change(original);
                  edit(false);
                }}>
                Restore original
              </SuprButton>
            </>
          ) : (
            <SuprButton size="sm" variant="ghost" onPress={() => edit(true)}>
              Edit excerpt
            </SuprButton>
          ))}
        {local && (
          <Text style={{color: colors.text}}>
            {tagsIn(text).length
              ? 'Keep the tags in the text or add another thread.'
              : 'Choose a thread or name a new one.'}
          </Text>
        )}
        {(local || !thread) && match?.tag && (
          <SuprButton
            size="sm"
            variant="secondary"
            disabled={pending}
            onPress={() => setThread(match.tag!)}>
            {'Connect to ' + match.tag}
          </SuprButton>
        )}
        {!!choices.length && (
          <View style={styles.choices}>
            {choices.map(tag => (
              <SuprChip
                key={tag}
                selected={thread === tag}
                disabled={pending}
                onPress={() => setThread(tag)}>
                {tag}
              </SuprChip>
            ))}
          </View>
        )}
        <SuprInput
          label={local ? 'Thread' : 'Thread (optional)'}
          selectTextOnFocus={!!local}
          placeholder="#topic"
          value={thread}
          autoCapitalize="none"
          onChangeText={setThread}
          editable={!pending}
          error={
            !note
              ? 'One tag, up to 40 letters, digits, underscores or dashes.'
              : tooLong
                ? 'A knot including its tag can have up to 4,000 characters.'
                : empty
                  ? 'Keep some text from the file.'
                  : undefined
          }
        />
        <SuprButton
          disabled={
            !note ||
            empty ||
            tooLong ||
            pending ||
            duplicate ||
            !interests.ready
          }
          onPress={() => save(note)}>
          {duplicate ? 'Already in Notebook' : label}
        </SuprButton>
      </>
    );
  },
);

export const LocalKnotReview = observer(
  ({
    review,
    syncs,
    pending,
    save,
  }: Pick<Props, 'pending' | 'save' | 'syncs'> & {review: Intake}) => {
    const [part, select] = useState(0);
    const preview = review.excerpts[part];
    const {notes, saved} = interests.data;
    const match = useMemo(
      () => buildMatcher({notes, saved})(preview),
      [notes, saved, preview],
    );
    return (
      <>
        {review.excerpts.length > 1 && (
          <View style={styles.choices}>
            {review.excerpts.map((_, index) => (
              <SuprButton
                key={index}
                size="sm"
                disabled={pending}
                variant={part === index ? 'secondary' : 'ghost'}
                onPress={() => select(index)}>
                {'Part ' + (index + 1)}
              </SuprButton>
            ))}
          </View>
        )}
        <KnotReview
          key={part}
          local={review}
          preview={preview}
          match={match}
          syncs={syncs}
          pending={pending}
          save={save}
        />
      </>
    );
  },
);

const styles = StyleSheet.create({
  choices: {flexDirection: 'row', flexWrap: 'wrap', gap: 6},
  identity: {flexDirection: 'row', alignItems: 'center', gap: 12},
  summary: {flex: 1, gap: 3},
  preview: {fontSize: 16, lineHeight: 24},
  heading: {fontSize: 19, lineHeight: 25, fontWeight: '600'},
});
