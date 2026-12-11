import React, {useContext, useEffect, useState} from 'react';
import {Alert, StyleSheet, View} from 'react-native';
import {Button, Text, TextInput} from 'react-native-paper';
import {SafeAreaView} from 'react-native-safe-area-context';
import {observer} from 'mobx-react';
import Clipboard from '@react-native-clipboard/clipboard';
import {useNavigation} from '@react-navigation/native';
import {openWorkspaceChat} from '../../services/workspace/openWorkspaceChat';
import {pick, types} from '@react-native-documents/picker';
import {ThreadPage, ThreadSection} from '../../components/ThreadScaffold';
import {ThreadAvatar} from '../../components/ThreadAvatar';
import {AccessibleActivityIndicator} from '../../components/AccessibleActivityIndicator';
import {useTheme} from '../../hooks/useTheme';
import {L10nContext} from '../../utils';
import {skillStore, type SkillStore} from '../../store/SkillStore';
import {threadHubStore} from '../../store/ThreadHubStore';
import {readSkillFile, shareLocalTextFile} from '../../services/skills/files';
import {
  MAX_SKILL_INSTRUCTIONS,
  type PersonalSkill,
  type SkillDraft,
} from '../../services/skills/types';

const EMPTY: SkillDraft = {
  name: '',
  command: '',
  description: '',
  instructions: '',
};
const STARTERS: SkillDraft[] = [
  {
    name: 'Clear writing',
    command: 'clear',
    description: 'Make your words easier to read.',
    instructions:
      'Rewrite the provided text in clear, concise language. Preserve the meaning, tone and important details. Do not add unsupported facts. Return the rewrite, followed by a short note only if something was ambiguous.',
  },
  {
    name: 'Meeting follow-through',
    command: 'followup',
    description: 'Turn notes into a reviewable next-step list.',
    instructions:
      'Review the provided meeting notes. List decisions, open questions and proposed next steps separately. For each next step, quote the supporting note. Include a person or date only when explicitly present; otherwise write "not specified". Do not claim any task has been created or scheduled.',
  },
  {
    name: 'Think it through',
    command: 'think',
    description: 'Explore a decision with a thoughtful second opinion.',
    instructions:
      'Help me think through the decision described below. Identify my goal, important constraints, two or three practical options, their tradeoffs and a recommended next step. Separate known facts from assumptions. Ask one focused question if essential information is missing.',
  },
];

export const SkillsScreen = observer(
  ({store = skillStore}: {store?: SkillStore}) => {
    const theme = useTheme();
    const l10n = useContext(L10nContext);
    const navigation = useNavigation<any>();
    const [draft, setDraft] = useState<SkillDraft | null>(null);
    const [editingId, setEditingId] = useState<string | undefined>();
    const [imported, setImported] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    useEffect(() => {
      void store
        .load()
        .catch(value => setError(String(value.message || value)));
    }, [store]);
    const perform = async (action: () => Promise<unknown>) => {
      setBusy(true);
      setError(null);
      setNotice(null);
      try {
        await action();
      } catch (value) {
        setError(value instanceof Error ? value.message : String(value));
      } finally {
        setBusy(false);
      }
    };
    const edit = (input: SkillDraft, id?: string, isImport = false) => {
      setDraft({...input});
      setEditingId(id);
      setImported(isImport);
      setError(null);
      setNotice(null);
    };
    const closeEditor = () => {
      Alert.alert(
        'Discard these edits?',
        'Your last saved skill will stay in your library.',
        [
          {text: 'Keep editing', style: 'cancel'},
          {
            text: 'Discard edits',
            style: 'destructive',
            onPress: () => setDraft(null),
          },
        ],
      );
    };
    const importFile = async () => {
      try {
        const [file] = await pick({
          type: [types.allFiles],
          allowMultiSelection: false,
        });
        if (file) {
          edit(store.previewImport(await readSkillFile(file)), undefined, true);
        }
      } catch (value) {
        const code = (value as {code?: string})?.code;
        if (
          code !== 'OPERATION_CANCELED' &&
          code !== 'DOCUMENT_PICKER_CANCELED'
        ) {
          throw value;
        }
      }
    };
    const remove = (skill: PersonalSkill) =>
      Alert.alert(
        `Delete “${skill.name}”?`,
        'Your conversations and other skills stay saved.',
        [
          {text: 'Cancel', style: 'cancel'},
          {
            text: 'Delete',
            style: 'destructive',
            onPress: () => {
              void perform(() => store.remove(skill.id));
            },
          },
        ],
      );

    return (
      <SafeAreaView
        edges={['bottom']}
        style={[styles.root, {backgroundColor: theme.colors.background}]}>
        <ThreadPage
          title={
            draft
              ? imported
                ? 'Review your skill'
                : editingId
                  ? 'Shape your skill'
                  : 'Create a skill'
              : 'Personal skills'
          }
          eyebrow="Workspace / Your way"
          description={
            draft
              ? 'A reusable way to ask Thread for help. Read and edit the full instructions before saving.'
              : 'Give Thread your favorite ways of thinking, writing and getting things done.'
          }>
          {(error || store.error) && (
            <ThreadSection>
              <Text
                accessibilityRole="alert"
                style={{color: theme.colors.error}}>
                {error || store.error}
              </Text>
              {!store.loaded && (
                <Button
                  onPress={() => {
                    void perform(() => store.load());
                  }}>
                  Try loading again
                </Button>
              )}
            </ThreadSection>
          )}
          {notice && <Text accessibilityLiveRegion="polite">{notice}</Text>}
          {!store.loaded && !store.error ? (
            <AccessibleActivityIndicator
              accessibilityLabel={l10n.accessibility.loadingSkills}
              announceOnMount
            />
          ) : draft ? (
            <>
              <ThreadSection
                title={
                  imported
                    ? 'Imported instructions · not saved yet'
                    : 'Make it yours'
                }>
                <View style={styles.fields}>
                  <TextInput
                    label="Skill name"
                    value={draft.name}
                    maxLength={60}
                    disabled={busy}
                    onChangeText={name => setDraft({...draft, name})}
                  />
                  <TextInput
                    label="Command (without /)"
                    value={draft.command}
                    autoCapitalize="none"
                    autoCorrect={false}
                    maxLength={32}
                    disabled={busy}
                    onChangeText={command => setDraft({...draft, command})}
                  />
                  <TextInput
                    label="Short description"
                    value={draft.description}
                    maxLength={280}
                    disabled={busy}
                    onChangeText={description =>
                      setDraft({...draft, description})
                    }
                  />
                  <TextInput
                    label="Instructions"
                    value={draft.instructions}
                    multiline
                    maxLength={MAX_SKILL_INSTRUCTIONS}
                    disabled={busy}
                    style={styles.instructions}
                    onChangeText={instructions =>
                      setDraft({...draft, instructions})
                    }
                  />
                  <Text variant="bodySmall">
                    {draft.instructions.length.toLocaleString()} /{' '}
                    {MAX_SKILL_INSTRUCTIONS.toLocaleString()} characters.
                    Instructions guide the selected model; they cannot enable
                    tools, run scripts or change your privacy settings.
                  </Text>
                  <View style={styles.actions}>
                    <Button
                      mode="contained"
                      loading={busy}
                      disabled={busy || !store.loaded}
                      onPress={() => {
                        void perform(async () => {
                          const saved = await store.save(draft, editingId);
                          setDraft(null);
                          setNotice(
                            `Saved. Start a message with /${saved.command} to use it.`,
                          );
                        });
                      }}>
                      Save skill
                    </Button>
                    <Button disabled={busy} onPress={closeEditor}>
                      Cancel
                    </Button>
                  </View>
                </View>
              </ThreadSection>
            </>
          ) : (
            <>
              <ThreadSection>
                <View style={styles.intro}>
                  <ThreadAvatar size={80} aiState="IDLE" paused />
                  <View style={styles.copy}>
                    <Text variant="titleMedium">
                      A little more you, in every Thread
                    </Text>
                    <Text>
                      Start a chat message with a saved /command. Only that
                      message uses its instructions.
                    </Text>
                  </View>
                </View>
                <View style={styles.actions}>
                  <Button
                    mode="contained"
                    icon="plus"
                    disabled={busy || !store.loaded}
                    onPress={() => edit(EMPTY)}>
                    Create skill
                  </Button>
                  <Button
                    mode="outlined"
                    icon="import"
                    disabled={busy || !store.loaded}
                    loading={busy}
                    onPress={() => {
                      void perform(importFile);
                    }}>
                    Import SKILL.md
                  </Button>
                </View>
                <Text variant="bodySmall">
                  Imports are text only, up to 48 KB. Metadata supports name,
                  command and description. Other pack files, scripts and tool
                  permissions are never loaded.
                </Text>
              </ThreadSection>
              {store.skills.map(skill => (
                <ThreadSection key={skill.id} title={skill.name}>
                  <Text
                    variant="labelLarge"
                    style={{color: theme.colors.champagne}}>
                    /{skill.command}
                  </Text>
                  <Text>
                    {skill.description || 'Your own reusable instructions.'}
                  </Text>
                  <Text
                    numberOfLines={3}
                    style={{color: theme.colors.textSecondary}}>
                    {skill.instructions}
                  </Text>
                  <View style={styles.actions}>
                    <Button
                      mode="contained-tonal"
                      disabled={busy}
                      onPress={() => {
                        void perform(() =>
                          openWorkspaceChat(
                            {prompt: `/${skill.command} `},
                            (route, params) =>
                              navigation.navigate(route, params),
                          ),
                        );
                      }}>
                      Use in chat
                    </Button>
                    <Button
                      mode="outlined"
                      onPress={() => {
                        Clipboard.setString(`/${skill.command} `);
                        setNotice(
                          `Copied /${skill.command}. Paste it at the start of your next chat message.`,
                        );
                      }}>
                      Copy /{skill.command}
                    </Button>
                    <Button
                      disabled={busy}
                      onPress={() => edit(skill, skill.id)}>
                      Edit
                    </Button>
                    <Button
                      disabled={busy}
                      onPress={() => {
                        void perform(() =>
                          shareLocalTextFile({
                            filename: `${skill.command}.SKILL.md`,
                            mimeType: 'text/markdown',
                            content: store.exportMarkdown(skill.id),
                          }),
                        );
                      }}>
                      Export
                    </Button>
                    <Button
                      disabled={busy}
                      onPress={() => {
                        void perform(async () => {
                          await threadHubStore.publishToHub({
                            kind: 'skill',
                            title: `/${skill.command} — ${skill.name}`,
                            description:
                              skill.description ||
                              'Community reusable /command skill.',
                            tags: ['skill', skill.command],
                            payload: {
                              name: skill.name,
                              command: skill.command,
                              description: skill.description,
                              instructions: skill.instructions,
                            },
                          });
                          setNotice(
                            `Published /${skill.command} to Thread Hub.`,
                          );
                        });
                      }}>
                      Share to Hub
                    </Button>
                    <Button
                      disabled={busy}
                      textColor={theme.colors.error}
                      onPress={() => remove(skill)}>
                      Delete
                    </Button>
                  </View>
                </ThreadSection>
              ))}
              <ThreadSection title="Start with an idea">
                <Text>
                  Choose a starting point, then make the instructions your own.
                </Text>
                {STARTERS.map(starter => (
                  <View key={starter.command} style={styles.starter}>
                    <Text variant="titleSmall">{starter.name}</Text>
                    <Text>{starter.description}</Text>
                    <Button
                      mode="outlined"
                      disabled={busy || !store.loaded}
                      onPress={() => edit(starter)}>
                      Customize /{starter.command}
                    </Button>
                  </View>
                ))}
              </ThreadSection>
            </>
          )}
        </ThreadPage>
      </SafeAreaView>
    );
  },
);
const styles = StyleSheet.create({
  root: {flex: 1},
  fields: {gap: 14},
  instructions: {minHeight: 220},
  actions: {flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 12},
  intro: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 12,
  },
  copy: {flex: 1, gap: 8},
  starter: {gap: 8, marginTop: 18},
});
