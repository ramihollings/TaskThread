import React, {useState} from 'react';
import {StyleSheet, Text} from 'react-native';
import {observer} from 'mobx-react-lite';
import {
  SuprButton,
  SuprCard,
  SuprInput,
  useSuprTheme,
} from '../components/SuprSurface';
import {noteText} from '../services/connections/source';
import {reason, type Match} from '../services/notebook/discovery';
import {interests} from '../services/interests/store';

type Props = {
  preview: string;
  match?: Match;
  syncs: boolean;
  pending: boolean;
  save: (note: string) => void;
};

// Evidence stays on the device. Only the text in the preview card is saved.
export const KnotReview = observer(
  ({preview, match, syncs, pending, save}: Props) => {
    const {colors} = useSuprTheme();
    const [thread, setThread] = useState('');
    const [editing, edit] = useState(false);
    const lines = preview.split('\n');
    // Preserve the provider, title and canonical link even if the excerpt is trimmed.
    const hasBody =
      lines.length > 2 &&
      (lines.length > 3 || !lines[2].startsWith('https://'));
    const original = hasBody ? lines.pop()! : '';
    const [body, change] = useState(original);
    const text = [...lines, body.trim()].filter(Boolean).join('\n');
    const note = noteText(text, thread);
    const duplicate = !!note && interests.data.notes.some(n => n.text === note);
    const muted = {color: colors.textMuted};
    return (
      <>
        <Text style={[styles.heading, {color: colors.text}]}>
          Review this knot
        </Text>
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
          {syncs
            ? 'Saved notes sync with Firebase.'
            : 'Saves to Notebook on this device.'}{' '}
          Keep only text you have permission to save.
        </Text>
        <SuprCard>
          <Text selectable style={{color: colors.text}}>
            {note || text}
          </Text>
        </SuprCard>
        {hasBody &&
          (editing ? (
            <>
              <SuprInput
                label="Excerpt"
                value={body}
                onChangeText={change}
                multiline
                maxLength={Math.min(2001, 3950 - lines.join('\n').length)}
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
        {!thread && match?.tag && (
          <SuprButton
            size="sm"
            variant="secondary"
            disabled={pending}
            onPress={() => setThread(match.tag!)}>
            {'Connect to ' + match.tag}
          </SuprButton>
        )}
        <SuprInput
          label="Thread (optional)"
          placeholder="#topic"
          value={thread}
          autoCapitalize="none"
          onChangeText={setThread}
          editable={!pending}
          error={
            !note
              ? 'One tag, up to 40 letters, digits, underscores or dashes.'
              : undefined
          }
        />
        <SuprButton
          disabled={!note || pending || duplicate || !interests.ready}
          onPress={() => save(note)}>
          {duplicate ? 'Already in Notebook' : 'Save knot'}
        </SuprButton>
      </>
    );
  },
);

const styles = StyleSheet.create({heading: {fontSize: 20, fontWeight: '700'}});
