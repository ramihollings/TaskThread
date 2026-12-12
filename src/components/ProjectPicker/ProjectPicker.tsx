import React, {useContext, useEffect, useMemo, useState} from 'react';
import {FlatList, Modal, Pressable, StyleSheet, View} from 'react-native';
import {Button, IconButton, Text, TextInput} from 'react-native-paper';
import {SafeAreaView} from 'react-native-safe-area-context';
import {observer} from 'mobx-react-lite';
import {useTheme} from '../../hooks';
import {L10nContext} from '../../utils';
import {AccessibleActivityIndicator} from '../AccessibleActivityIndicator';
import {workspaceStore, type WorkspaceStore} from '../../store/WorkspaceStore';

export interface ProjectPickerProps {
  value: string | null;
  onChange: (projectId: string | null) => void | Promise<void>;
  label?: string;
  disabled?: boolean;
  includeInbox?: boolean;
  store?: WorkspaceStore;
}

export const ProjectPicker: React.FC<ProjectPickerProps> = observer(
  ({
    value,
    onChange,
    label = 'Project',
    disabled = false,
    includeInbox = true,
    store = workspaceStore,
  }) => {
    const theme = useTheme();
    const l10n = useContext(L10nContext);
    const [visible, setVisible] = useState(false);
    const [query, setQuery] = useState('');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => {
      store.load().catch(() => {});
    }, [store]);
    const selected = store.projects.find(item => item.id === value);
    const projects = useMemo(
      () =>
        store.projects.filter(item =>
          item.name
            .toLocaleLowerCase()
            .includes(query.trim().toLocaleLowerCase()),
        ),
      [query, store.projects],
    );
    const choose = async (id: string | null) => {
      if (saving) {
        return;
      }
      setSaving(true);
      setError(null);
      try {
        await onChange(id);
        setVisible(false);
      } catch (failure) {
        setError(
          failure instanceof Error
            ? failure.message
            : 'The project could not be selected. Please try again.',
        );
      } finally {
        setSaving(false);
      }
    };
    return (
      <>
        <Button
          mode="outlined"
          icon="folder-outline"
          accessibilityLabel={`${label}: ${selected?.name ?? (value ? 'Unavailable project' : 'Inbox')}`}
          disabled={disabled || saving}
          onPress={() => {
            setQuery('');
            setError(null);
            setVisible(true);
          }}>
          {label}: {selected?.name ?? (value ? 'Unavailable project' : 'Inbox')}
        </Button>
        <Modal
          visible={visible}
          animationType="slide"
          onRequestClose={() => {
            if (!saving) {
              setVisible(false);
            }
          }}>
          <SafeAreaView
            style={[styles.modal, {backgroundColor: theme.colors.background}]}>
            <View style={styles.header}>
              <Text
                variant="headlineSmall"
                accessibilityRole="header"
                style={styles.heading}>
                Choose a project
              </Text>
              <IconButton
                icon="close"
                accessibilityLabel="Close project picker"
                disabled={saving}
                onPress={() => setVisible(false)}
              />
            </View>
            <Text
              variant="bodyMedium"
              style={{color: theme.colors.textSecondary}}>
              {includeInbox
                ? 'Keep related work together. Choosing Inbox leaves this item outside a project.'
                : 'Choose the project that should contain this item.'}
            </Text>
            <TextInput
              mode="outlined"
              label="Find a project"
              value={query}
              onChangeText={setQuery}
              autoCapitalize="none"
            />
            {error || (!store.loaded && store.error) ? (
              <Text
                accessibilityRole="alert"
                style={{color: theme.colors.error}}>
                {error ?? store.error}
              </Text>
            ) : null}
            {!store.loaded ? (
              store.error ? (
                <Button onPress={() => store.load().catch(() => {})}>
                  Retry loading projects
                </Button>
              ) : (
                <AccessibleActivityIndicator
                  accessibilityLabel={l10n.accessibility.loadingProjects}
                  announceOnMount
                />
              )
            ) : (
              <FlatList
                data={projects}
                keyExtractor={item => item.id}
                keyboardShouldPersistTaps="handled"
                ListHeaderComponent={
                  includeInbox ? (
                    <Button
                      disabled={saving}
                      mode={value === null ? 'contained-tonal' : 'text'}
                      icon="inbox-outline"
                      onPress={() => {
                        void choose(null);
                      }}>
                      Inbox · No project
                    </Button>
                  ) : null
                }
                ListEmptyComponent={
                  <Text style={styles.empty}>
                    {query
                      ? 'No matching projects.'
                      : 'Create a project in Workspace to group related work.'}
                  </Text>
                }
                renderItem={({item}) => (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Choose project ${item.name}`}
                    accessibilityState={{
                      selected: value === item.id,
                      disabled: saving,
                    }}
                    disabled={saving}
                    onPress={() => {
                      void choose(item.id);
                    }}
                    style={[
                      styles.row,
                      {
                        backgroundColor:
                          value === item.id
                            ? theme.colors.secondaryContainer
                            : theme.colors.surface,
                        borderColor: theme.colors.dividerChampagne,
                      },
                    ]}>
                    <Text variant="titleMedium">{item.name}</Text>
                    {item.description ? (
                      <Text
                        variant="bodySmall"
                        numberOfLines={2}
                        style={{color: theme.colors.textSecondary}}>
                        {item.description}
                      </Text>
                    ) : null}
                  </Pressable>
                )}
              />
            )}
          </SafeAreaView>
        </Modal>
      </>
    );
  },
);

const styles = StyleSheet.create({
  modal: {flex: 1, paddingHorizontal: 20, gap: 16},
  header: {flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 16},
  heading: {flex: 1},
  row: {
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 18,
    gap: 6,
    marginTop: 12,
  },
  empty: {paddingVertical: 24},
});
