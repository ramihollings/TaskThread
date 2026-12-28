import React, {useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import {Sheet} from '../../components/Sheet';
import {SuprButton, useSuprTheme} from '../../components/SuprSurface';
import {agentExcerpt, exportForAgent} from '../../services/notebook/export';
import type {
  Source,
  personalScope,
} from '../../services/notebook/privateRecall';
import {interests} from '../../services/interests/store';
import {documentStore} from '../../store/DocumentStore';
import {
  type AgentCollection,
  type ReviewDetails,
  rememberSelection,
  reviewCollection,
  agentCollectionsSchema,
} from '../../services/notebook/collections';

type ReviewProps = {
  sources: Source[];
  scope?: ReturnType<typeof personalScope>;
};

// Changing the search, a source or the personal scope invalidates approvals.
export function AgentReview({sources, scope}: ReviewProps) {
  const {colors} = useSuprTheme();
  const [review, open] = useState<ReviewProps>();
  const [message, tell] = useState('');
  if (!sources.length && !interests.data.collections?.length && !message)
    return null;
  return (
    <>
      {sources.length || interests.data.collections?.length ? (
        <SuprButton
          size="sm"
          variant="ghost"
          onPress={() => {
            tell('');
            open({sources, scope});
          }}>
          {sources.length
            ? 'Choose excerpts for an agent'
            : 'Review agent collections'}
        </SuprButton>
      ) : null}
      {message ? (
        <Text
          accessibilityLiveRegion="polite"
          style={{color: colors.textMuted}}>
          {message}
        </Text>
      ) : null}
      {review?.sources === sources && review.scope === scope && (
        <AgentSheet
          sources={sources}
          scope={scope}
          close={result => {
            open(undefined);
            if (result) tell(result);
          }}
        />
      )}
    </>
  );
}

function AgentSheet({
  sources,
  scope,
  close,
}: ReviewProps & {
  close: (message?: string) => void;
}) {
  const {colors} = useSuprTheme();
  const [chosen, choose] = useState(new Map<Source, boolean>());
  const [active, setActive] = useState<{
    collection: AgentCollection;
    details: Map<Source, ReviewDetails>;
  }>();
  const [listing, list] = useState(!sources.length);
  const [naming, name] = useState(false);
  const [label, edit] = useState('');
  const [deleting, confirm] = useState(false);
  const [markdown, setMarkdown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState('');
  const collections = interests.data.collections ?? [];
  const refresh = async (collection: AgentCollection) => {
    if (busy || !scope) return;
    setBusy(true);
    fail('');
    try {
      const details = await reviewCollection(
        collection,
        interests.data,
        scope,
        id => documentStore.read(id),
      );
      setActive({collection, details});
      choose(new Map());
      list(false);
      name(false);
      confirm(false);
    } catch {
      fail(
        'Couldn’t refresh the collection. Check your local sources and try again.',
      );
    } finally {
      setBusy(false);
    }
  };
  const remember = async (remove = false) => {
    if (busy || (remove ? !active : !chosen.size)) return;
    const title = active?.collection.name ?? label.trim();
    const remaining = collections.filter(c => c !== active?.collection);
    if (
      !remove &&
      remaining.some(c => c.name.toLowerCase() === title.toLowerCase())
    )
      return fail('This name is taken. Open that collection to update it.');
    if (!remove && remaining.length >= 100)
      return fail('Remove a collection before saving another.');
    setBusy(true);
    fail('');
    try {
      const next = remove
        ? remaining
        : [rememberSelection(title, chosen), ...remaining];
      await interests.update({collections: agentCollectionsSchema.parse(next)});
      close(
        remove
          ? 'Collection removed. Exported files are unchanged.'
          : 'Collection saved on this device. Reopen it here to review or export.',
      );
    } catch {
      close('Couldn’t save the collection on this device. Please try again.');
    } finally {
      setBusy(false);
    }
  };
  const save = async () => {
    if (!chosen.size || busy) return;
    setBusy(true);
    fail('');
    const selected = Array.from(chosen, ([s, needsReview]) =>
      needsReview ? {...s, needsReview: true as const} : s,
    );
    try {
      if (
        await (markdown
          ? exportForAgent(selected, 'markdown')
          : exportForAgent(selected))
      ) {
        close(
          'Copy saved. Open the ' +
            (markdown ? 'Markdown' : 'JSON') +
            ' file with an agent you trust.',
        );
      }
    } catch {
      fail('Couldn’t save the file. Please try again.');
    } finally {
      setBusy(false);
    }
  };
  const muted = {color: colors.textMuted};
  const reviewed = Array.from(active?.details.keys() ?? []);
  const missing = (active?.collection.entries.length ?? 0) - reviewed.length;
  const candidates = active
    ? [
        ...reviewed,
        ...sources.filter(
          s =>
            !reviewed.some(
              r =>
                r.item.key === s.item.key &&
                r.page === s.page &&
                r.excerpt === s.excerpt,
            ),
        ),
      ]
    : sources;
  return (
    <Sheet
      title={active?.collection.name ?? 'Share with an agent'}
      isVisible
      onClose={() => close()}
      snapPoints={['84%', '95%']}>
      <Sheet.ScrollView contentContainerStyle={styles.sheet}>
        {!!scope && collections.length > 0 && !active && (
          <>
            <SuprButton
              size="sm"
              variant="outline"
              disabled={busy}
              onPress={() => list(!listing)}>
              {listing
                ? 'Hide collections'
                : 'My collections (' + collections.length + ')'}
            </SuprButton>
            {listing &&
              collections.map(c => (
                <SuprButton
                  key={c.name}
                  variant="secondary"
                  disabled={busy}
                  onPress={() => refresh(c)}>
                  {c.name + ' · ' + c.entries.length}
                </SuprButton>
              ))}
          </>
        )}
        {active && (
          <Text style={muted}>
            Last review ·{' '}
            {new Date(active.collection.reviewedAt).toLocaleDateString()}
            {'\n'}Check the latest passages again. Updated passages start marked
            for verification.
            {missing
              ? '\n' + missing + ' unavailable or outside personal search.'
              : ''}
          </Text>
        )}
        {!!candidates.length && (
          <>
            <Text style={{color: colors.text}}>
              Choose exactly what the agent can read. Your question and AI
              answer stay out.
            </Text>
            <ExcerptPicker
              sources={candidates}
              selected={chosen}
              busy={busy}
              onChange={choose}
              details={active?.details}
            />
            <View style={styles.formats}>
              {(['JSON · MCP', 'Markdown'] as const).map((title, i) => (
                <Pressable
                  key={title}
                  accessibilityRole="radio"
                  accessibilityState={{
                    checked: markdown === !!i,
                    disabled: busy,
                  }}
                  disabled={busy}
                  style={[
                    styles.format,
                    {
                      backgroundColor:
                        markdown === !!i ? colors.surface : colors.background,
                      borderColor:
                        markdown === !!i ? colors.brand : colors.border,
                    },
                  ]}
                  onPress={() => setMarkdown(!!i)}>
                  <Text style={{color: colors.text}}>{title}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={muted}>
              This saves an unencrypted {markdown ? 'Markdown' : 'JSON'} file. A
              cloud folder or agent may upload or keep a copy. Edits and
              deletions in Task Thread won’t change that copy.
            </Text>
            <SuprButton disabled={busy || !chosen.size} onPress={save}>
              {busy ? 'Saving…' : 'Save selected (' + chosen.size + ')'}
            </SuprButton>
          </>
        )}
        {scope && active ? (
          <>
            <Text style={muted}>
              Updating keeps only checked items in this collection on your
              device. No file is shared.
            </Text>
            <SuprButton
              variant="secondary"
              disabled={busy || !chosen.size}
              onPress={() => remember()}>
              Update collection ({chosen.size})
            </SuprButton>
            <SuprButton
              variant={deleting ? 'danger' : 'ghost'}
              disabled={busy}
              onPress={() => (deleting ? remember(true) : confirm(true))}>
              {deleting ? 'Confirm removal' : 'Remove collection'}
            </SuprButton>
          </>
        ) : scope && chosen.size > 0 && interests.ready ? (
          naming ? (
            <>
              <Sheet.TextInput
                accessibilityLabel="Collection name"
                placeholder="Collection name"
                placeholderTextColor={colors.textMuted}
                autoCorrect={false}
                maxLength={60}
                editable={!busy}
                style={[
                  styles.name,
                  {color: colors.text, borderColor: colors.border},
                ]}
                value={label}
                onChangeText={edit}
              />
              <Text style={muted}>
                Save references on this device. No file is shared. You’ll review
                each passage again before exporting.
              </Text>
              <SuprButton
                variant="secondary"
                disabled={busy || !label.trim()}
                onPress={() => remember()}>
                Save collection
              </SuprButton>
            </>
          ) : (
            <SuprButton
              variant="secondary"
              disabled={busy}
              onPress={() => name(true)}>
              Remember as a collection
            </SuprButton>
          )
        ) : null}
        {error ? (
          <Text accessibilityRole="alert" style={{color: colors.danger}}>
            {error}
          </Text>
        ) : null}
        <SuprButton variant="ghost" disabled={busy} onPress={() => close()}>
          Cancel
        </SuprButton>
      </Sheet.ScrollView>
    </Sheet>
  );
}
export function ExcerptPicker({
  sources,
  selected,
  busy = false,
  details,
  onChange,
}: {
  sources: Source[];
  selected: Map<Source, boolean>;
  busy?: boolean;
  details?: Map<Source, ReviewDetails>;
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
        const refresh = details?.get(source);
        const label = [
          details && (refresh?.status ?? 'From search'),
          kind,
          date,
          page ? 'Page ' + page : null,
        ]
          .filter(Boolean)
          .join(' · ');
        return (
          <View key={i}>
            <Pressable
              accessibilityRole="checkbox"
              accessibilityLabel={label + '. ' + excerpt}
              accessibilityState={{checked, disabled}}
              disabled={disabled}
              onPress={() =>
                choose(checked ? undefined : (refresh?.needsReview ?? false))
              }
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
                <Text style={[styles.flagLabel, {color: colors.text}]}>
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
  formats: {flexDirection: 'row', gap: 8},
  format: {
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
    flex: 1,
    borderWidth: 1,
    borderRadius: 16,
  },
  name: {borderWidth: 1, borderRadius: 16, padding: 12, minHeight: 48},
  sheet: {gap: 12, padding: 20, paddingBottom: 50},
  option: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    gap: 10,
    flexDirection: 'row',
  },
  flagLabel: {flex: 1},
  flag: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
  },
  detail: {flex: 1, gap: 6},
});
