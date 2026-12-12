import React, {useContext, useEffect, useMemo, useRef, useState} from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useNavigation} from '@react-navigation/native';
import {observer} from 'mobx-react-lite';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';

import {L10nContext} from '../../utils';
import {AccessibleActivityIndicator} from '../../components/AccessibleActivityIndicator';
import {ThreadPage, ThreadSection} from '../../components/ThreadScaffold';
import {
  SuprButton,
  SuprCard,
  SuprChip,
  SuprInput,
  useSuprTheme,
} from '../../components/SuprSurface';
import {Sheet} from '../../components/Sheet';
import {ProjectPicker} from '../../components/ProjectPicker';
import {workspaceStore, type WorkspaceStore} from '../../store/WorkspaceStore';
import {threadHubStore} from '../../store/ThreadHubStore';
import {isCloudUiVisible} from '../../services/privacy/cloudVisibility';
import {
  formatTaskDueDate,
  parseTaskDueDate,
} from '../../services/workspace/taskDates';
import {openWorkspaceChat} from '../../services/workspace/openWorkspaceChat';
import {
  RESOURCE_LABELS,
  TASK_STATUS_LABELS,
  WORKSPACE_LIMITS,
  type TaskStatus,
  type WorkspaceProject,
  type WorkspaceResource,
  type WorkspaceTask,
} from '../../services/workspace/types';

export interface ProjectsScreenProps {
  route?: {
    params?: {projectId?: string | null; taskId?: string; all?: boolean};
  };
  onOpenResource?: (resource: WorkspaceResource) => void | Promise<void>;
  store?: WorkspaceStore;
}

type TaskFilter = 'open' | 'all' | TaskStatus;
type TaskDraft = {
  id?: string;
  title: string;
  due: string;
  projectId: string | null;
  status: TaskStatus;
};
type ProjectDraft = {id?: string; name: string; description: string};

const WorkspaceEditor: React.FC<{
  title: string;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  children: React.ReactNode;
}> = ({title, busy, error, onClose, children}) => {
  const supr = useSuprTheme();
  return (
    <Modal
      visible
      animationType="slide"
      onRequestClose={() => {
        if (!busy) {
          onClose();
        }
      }}>
      <SafeAreaView
        style={[styles.root, {backgroundColor: supr.colors.background}]}>
        <View
          style={[
            styles.editorHeader,
            {borderBottomColor: supr.colors.border},
          ]}>
          <Text
            accessibilityRole="header"
            style={[
              styles.taskTitle,
              {
                color: supr.colors.text,
                fontSize: supr.typography.sizes.xl.fontSize,
                lineHeight: supr.typography.sizes.xl.lineHeight,
                fontWeight: supr.typography.weights.bold,
              },
            ]}>
            {title}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close editor"
            disabled={busy}
            onPress={onClose}
            style={[
              styles.iconCircle,
              {
                backgroundColor: supr.colors.surfaceRaised,
                borderColor: supr.colors.border,
              },
            ]}>
            <Icon name="close" size={18} color={supr.colors.text} />
          </Pressable>
        </View>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.editorContent}>
          {error ? (
            <Text
              accessibilityRole="alert"
              style={{
                color: supr.colors.danger,
                fontSize: supr.typography.sizes.sm.fontSize,
                lineHeight: supr.typography.sizes.sm.lineHeight,
              }}>
              {error}
            </Text>
          ) : null}
          {children}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
};

/** Local projects connect existing sources; the underlying records keep their own homes. */
export const ProjectsScreen: React.FC<ProjectsScreenProps> = observer(
  ({route, onOpenResource, store = workspaceStore}) => {
    const supr = useSuprTheme();
    const l10n = useContext(L10nContext);
    const navigation = useNavigation<any>();
    const [selection, setSelection] = useState<string | null>(
      route?.params?.projectId ?? null,
    );
    const [showAll, setShowAll] = useState(
      route?.params?.projectId === undefined,
    );
    const [filter, setFilter] = useState<TaskFilter>('open');
    const [query, setQuery] = useState('');
    const [taskLimit, setTaskLimit] = useState(40);
    const [projectLimit, setProjectLimit] = useState(6);
    const [taskDraft, setTaskDraft] = useState<TaskDraft | null>(null);
    const [projectDraft, setProjectDraft] = useState<ProjectDraft | null>(null);
    const [manageSheetVisible, setManageSheetVisible] = useState(false);
    const [busy, setBusy] = useState(false);
    const busyRef = useRef(false);
    const [error, setError] = useState<string | null>(null);
    const [collaboratorUid, setCollaboratorUid] = useState('');
    const cloudVisible = isCloudUiVisible();
    useEffect(() => {
      setCollaboratorUid('');
    }, [selection, manageSheetVisible, cloudVisible]);

    useEffect(() => {
      store.load().catch(() => {});
      threadHubStore.load().catch(() => {});
    }, [store]);
    useEffect(() => {
      if (route?.params?.all) {
        setShowAll(true);
        setSelection(null);
        setFilter('open');
        setQuery('');
      } else if (route?.params?.projectId !== undefined) {
        setSelection(route.params.projectId);
        setShowAll(false);
      }
    }, [route?.params]);
    useEffect(() => {
      if (!store.loaded || !route?.params?.taskId) {
        return;
      }
      const task = store.tasks.find(item => item.id === route.params?.taskId);
      if (task) {
        setSelection(task.projectId);
        setShowAll(false);
        setTaskDraft({
          id: task.id,
          title: task.title,
          due: formatTaskDueDate(task.dueAt),
          projectId: task.projectId,
          status: task.status,
        });
      }
    }, [route?.params, store, store.loaded]);
    useEffect(() => {
      setTaskLimit(40);
    }, [selection, showAll, filter, query]);
    useEffect(() => {
      setManageSheetVisible(false);
    }, [selection, showAll]);

    const selected =
      !showAll && selection
        ? store.projects.find(item => item.id === selection)
        : undefined;
    const selectedMissing = !showAll && selection !== null && !selected;
    const scopedTasks = useMemo(
      () => store.tasks.filter(item => showAll || item.projectId === selection),
      [store.tasks, selection, showAll],
    );
    const tasks = useMemo(() => {
      const term = query.trim().toLocaleLowerCase();
      return scopedTasks
        .filter(
          task =>
            (filter === 'all' ||
              (filter === 'open'
                ? task.status !== 'done'
                : task.status === filter)) &&
            (!term ||
              `${task.title} ${task.source?.title ?? ''}`
                .toLocaleLowerCase()
                .includes(term)),
        )
        .sort((a, b) => {
          if ((a.status === 'done') !== (b.status === 'done')) {
            return a.status === 'done' ? 1 : -1;
          }
          if (a.status === 'done') {
            return (b.completedAt ?? 0) - (a.completedAt ?? 0);
          }
          return (
            (a.dueAt ?? Infinity) - (b.dueAt ?? Infinity) ||
            b.createdAt - a.createdAt
          );
        });
    }, [scopedTasks, filter, query]);
    const resources = selected ? store.getProjectResources(selected.id) : [];
    const activity = store.activity
      .filter(item => showAll || item.projectId === selection)
      .slice(0, 12);

    const perform = async (operation: () => Promise<unknown>) => {
      if (busyRef.current) {
        return;
      }
      busyRef.current = true;
      setBusy(true);
      setError(null);
      try {
        await operation();
      } catch (failure) {
        setError(
          failure instanceof Error
            ? failure.message
            : 'That change could not be saved. Please try again.',
        );
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    };
    const selectProject = (id: string | null) => {
      setSelection(id);
      setShowAll(false);
      setQuery('');
    };
    const editTask = (task: WorkspaceTask) => {
      setTaskDraft({
        id: task.id,
        title: task.title,
        projectId: task.projectId,
        due: formatTaskDueDate(task.dueAt),
        status: task.status,
      });
      setProjectDraft(null);
    };
    const saveTask = () =>
      perform(async () => {
        if (!taskDraft) {
          return;
        }
        const dueAt = parseTaskDueDate(taskDraft.due);
        if (taskDraft.id) {
          await store.updateTask(taskDraft.id, {
            title: taskDraft.title,
            projectId: taskDraft.projectId,
            dueAt,
            status: taskDraft.status,
          });
        } else {
          await store.addTask({
            title: taskDraft.title,
            projectId: taskDraft.projectId,
            dueAt,
          });
        }
        setTaskDraft(null);
      });
    const saveProject = () =>
      perform(async () => {
        if (!projectDraft) {
          return;
        }
        const project = projectDraft.id
          ? await store.updateProject(projectDraft.id, projectDraft)
          : await store.createProject(projectDraft);
        selectProject(project.id);
        setProjectDraft(null);
      });
    const removeProject = (project: WorkspaceProject) => {
      Alert.alert(
        `Remove “${project.name}”?`,
        'Your tasks will move to Inbox. Linked conversations, documents, meetings, memories and Spaces stay saved in their original locations.',
        [
          {text: 'Cancel', style: 'cancel'},
          {
            text: 'Remove project',
            style: 'destructive',
            onPress: () => {
              void perform(async () => {
                await store.removeProject(project.id);
                setManageSheetVisible(false);
                selectProject(null);
              });
            },
          },
        ],
      );
    };
    const removeTask = (task: WorkspaceTask) => {
      Alert.alert(
        'Remove this task?',
        task.source
          ? 'Its source will stay saved.'
          : 'This removes the task from your list.',
        [
          {text: 'Cancel', style: 'cancel'},
          {
            text: 'Remove task',
            style: 'destructive',
            onPress: () => {
              void perform(() => store.removeTask(task.id));
            },
          },
        ],
      );
    };
    const openResource = (resource: WorkspaceResource) => {
      if (onOpenResource) {
        void perform(async () => onOpenResource(resource));
      }
    };

    if (!store.loaded) {
      return (
        <SafeAreaView
          edges={['bottom']}
          style={[styles.root, {backgroundColor: supr.colors.background}]}>
          <ThreadPage
            title="Projects"
            description="Organize tasks and related conversations.">
            {store.error ? (
              <ThreadSection title="Projects need attention">
                <Text
                  accessibilityRole="alert"
                  style={{
                    color: supr.colors.danger,
                    fontSize: supr.typography.sizes.sm.fontSize,
                    lineHeight: supr.typography.sizes.sm.lineHeight,
                  }}>
                  {store.error}
                </Text>
                <SuprButton
                  variant="primary"
                  size="sm"
                  onPress={() => {
                    store.load().catch(() => {});
                  }}>
                  Retry loading projects
                </SuprButton>
              </ThreadSection>
            ) : (
              <AccessibleActivityIndicator
                color={supr.colors.brand}
                accessibilityLabel={l10n.accessibility.loadingProjects}
                announceOnMount
              />
            )}
          </ThreadPage>
        </SafeAreaView>
      );
    }

    const sharedProject = selected
      ? threadHubStore.getSharedProject(selected.id)
      : undefined;

    return (
      <SafeAreaView
        edges={['bottom']}
        style={[styles.root, {backgroundColor: supr.colors.background}]}>
        <ThreadPage
          title={
            selected?.name ??
            (showAll ? 'Projects' : selection ? 'Project unavailable' : 'Inbox')
          }

          action={
            selected ? (
              <View style={styles.row}>
                <SuprButton
                  testID="project-ask-thread"
                  variant="primary"
                  size="sm"
                  shape="pill"
                  disabled={busy}
                  onPress={() => {
                    void perform(() =>
                      openWorkspaceChat(
                        {projectId: selected.id},
                        (name, params) => navigation.navigate(name, params),
                      ),
                    );
                  }}>
                  Ask Thread
                </SuprButton>
                <SuprButton
                  testID="project-manage-share"
                  variant="secondary"
                  size="sm"
                  shape="pill"
                  disabled={busy}
                  onPress={() => setManageSheetVisible(true)}
                  icon={
                    <Icon
                      name="tune-variant"
                      size={15}
                      color={supr.colors.textMuted}
                    />
                  }>
                  {cloudVisible ? 'Manage & Share' : 'Manage'}
                </SuprButton>
              </View>
            ) : (
              <SuprButton
                testID="project-new-button"
                variant="primary"
                size="sm"
                shape="pill"
                disabled={busy}
                onPress={() => {
                  setProjectDraft({name: '', description: ''});
                  setTaskDraft(null);
                }}
                icon={
                  <Icon
                    name="folder-plus-outline"
                    size={15}
                    color={supr.colors.brandForeground}
                  />
                }>
                New project
              </SuprButton>
            )
          }>
          {!taskDraft && !projectDraft && (error || store.warning) ? (
            <ThreadSection>
              <Text
                accessibilityRole="alert"
                style={{
                  color: error ? supr.colors.danger : supr.colors.textMuted,
                  fontSize: supr.typography.sizes.sm.fontSize,
                  lineHeight: supr.typography.sizes.sm.lineHeight,
                }}>
                {error ?? store.warning}
              </Text>
            </ThreadSection>
          ) : null}

          {/* Compact Project Selector Bar */}
          <View style={styles.row}>
            <SuprButton
              variant={showAll ? 'primary' : 'secondary'}
              size="sm"
              shape="pill"
              onPress={() => {
                setShowAll(true);
                setSelection(null);
                setQuery('');
              }}
              icon={
                !showAll ? (
                  <Icon
                    name="arrow-left"
                    size={15}
                    color={supr.colors.textMuted}
                  />
                ) : undefined
              }>
              All work
            </SuprButton>
            <ProjectPicker
              store={store}
              label="Show"
              value={selection}
              disabled={busy}
              onChange={selectProject}
            />
          </View>

          {selectedMissing ? (
            <ThreadSection title="This project is no longer available">
              <Text
                style={{
                  color: supr.colors.textMuted,
                  fontSize: supr.typography.sizes.sm.fontSize,
                  lineHeight: supr.typography.sizes.sm.lineHeight,
                }}>
                Choose another project or Inbox to continue. Your original
                documents and conversations stay in their own libraries.
              </Text>
            </ThreadSection>
          ) : null}

          {/* Primary Focus Card: Next actions directly below selector bar */}
          {!selectedMissing ? (
            <ThreadSection
              index={0}
              title="Next actions"
              description={`${scopedTasks.filter(task => task.status !== 'done').length} open · ${scopedTasks.filter(task => task.status === 'done').length} finished`}
              trailing={
                <SuprButton
                  testID="project-add-task"
                  variant="primary"
                  size="sm"
                  shape="pill"
                  disabled={busy}
                  icon={
                    <Icon
                      name="plus"
                      size={16}
                      color={supr.colors.brandForeground}
                    />
                  }
                  onPress={() => {
                    setTaskDraft({
                      title: '',
                      projectId: showAll ? null : selection,
                      due: '',
                      status: 'todo',
                    });
                    setProjectDraft(null);
                  }}>
                  Add task
                </SuprButton>
              }>
              <SuprInput
                testID="project-task-search"
                accessibilityLabel="Find a task or source"
                placeholder="Find a task or source"
                value={query}
                onChangeText={setQuery}
              />
              <View style={styles.row}>
                {(
                  [
                    {id: 'open', label: 'Open'},
                    {id: 'todo', label: 'To do'},
                    {id: 'doing', label: 'In progress'},
                    {id: 'done', label: 'Done'},
                    {id: 'all', label: 'All'},
                  ] as const
                ).map(item => (
                  <SuprChip
                    key={item.id}
                    selected={filter === item.id}
                    onPress={() => setFilter(item.id)}>
                    {item.label}
                  </SuprChip>
                ))}
              </View>
              {!tasks.length ? (
                <View style={styles.empty}>
                  <Text
                    style={{
                      color: supr.colors.text,
                      fontSize: supr.typography.sizes.base.fontSize,
                      lineHeight: supr.typography.sizes.base.lineHeight,
                      fontWeight: supr.typography.weights.semibold,
                    }}>
                    {query
                      ? 'No matching tasks'
                      : filter === 'done'
                        ? 'Finished work will appear here'
                        : 'Room for your next idea'}
                  </Text>
                  <Text
                    style={{
                      color: supr.colors.textMuted,
                      fontSize: supr.typography.sizes.sm.fontSize,
                      lineHeight: supr.typography.sizes.sm.lineHeight,
                    }}>
                    {query
                      ? 'Try another title or source name.'
                      : 'Add a task here or turn a reviewed meeting action into a task from Capture.'}
                  </Text>
                </View>
              ) : null}
              {tasks.slice(0, taskLimit).map(task => {
                const project = store.projects.find(
                  item => item.id === task.projectId,
                );
                const overdue =
                  task.status !== 'done' &&
                  task.dueAt !== null &&
                  task.dueAt < Date.now();
                return (
                  <View
                    key={task.id}
                    style={[
                      styles.taskCard,
                      {borderColor: supr.colors.border},
                    ]}>
                    <View style={styles.taskHeading}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`${task.status === 'done' ? 'Reopen' : 'Complete'} task ${task.title}`}
                        disabled={busy}
                        onPress={() => {
                          void perform(() =>
                            store.updateTask(task.id, {
                              status: task.status === 'done' ? 'todo' : 'done',
                            }),
                          );
                        }}
                        style={[
                          styles.checkCircle,
                          {
                            borderColor:
                              task.status === 'done'
                                ? supr.colors.brand
                                : supr.colors.borderStrong,
                            backgroundColor:
                              task.status === 'done'
                                ? supr.colors.brand
                                : 'transparent',
                          },
                        ]}>
                        {task.status === 'done' ? (
                          <Icon
                            name="check"
                            size={14}
                            color={supr.colors.brandForeground}
                          />
                        ) : null}
                      </Pressable>
                      <View style={styles.taskCopy}>
                        <Text
                          style={[
                            styles.taskTitle,
                            {
                              color:
                                task.status === 'done'
                                  ? supr.colors.textMuted
                                  : supr.colors.text,
                              fontSize: supr.typography.sizes.sm.fontSize,
                              lineHeight: supr.typography.sizes.sm.lineHeight,
                              fontWeight: supr.typography.weights.medium,
                            },
                            task.status === 'done' && styles.done,
                          ]}>
                          {task.title}
                        </Text>
                        <Text
                          style={{
                            color: overdue
                              ? supr.colors.danger
                              : supr.colors.textMuted,
                            fontSize: supr.typography.sizes.xs.fontSize,
                            lineHeight: supr.typography.sizes.xs.lineHeight,
                          }}>
                          {TASK_STATUS_LABELS[task.status]} ·{' '}
                          {project?.name ?? 'Inbox'}
                          {task.dueAt !== null
                            ? ` · ${overdue ? 'Overdue ' : 'Due '}${formatTaskDueDate(task.dueAt)}`
                            : ''}
                        </Text>
                      </View>
                    </View>
                    {task.source ? (
                      <SuprButton
                        variant="outline"
                        size="sm"
                        disabled={!onOpenResource || busy}
                        accessibilityLabel={`Open source for ${task.title}`}
                        icon={
                          <Icon
                            name="link-variant"
                            size={14}
                            color={supr.colors.brand}
                          />
                        }
                        onPress={() => openResource(task.source!)}>
                        {`${RESOURCE_LABELS[task.source.kind]} · ${task.source.title}`}
                      </SuprButton>
                    ) : null}
                    <View style={styles.row}>
                      <SuprButton
                        variant="ghost"
                        size="sm"
                        disabled={busy}
                        accessibilityLabel={`Edit task ${task.title}`}
                        onPress={() => editTask(task)}>
                        Edit
                      </SuprButton>
                      <SuprButton
                        variant="ghost"
                        size="sm"
                        disabled={busy}
                        accessibilityLabel={`Remove task ${task.title}`}
                        onPress={() => removeTask(task)}>
                        Remove
                      </SuprButton>
                    </View>
                  </View>
                );
              })}
              {tasks.length > taskLimit ? (
                <SuprButton
                  variant="ghost"
                  size="sm"
                  onPress={() => setTaskLimit(count => count + 40)}>
                  Show more tasks
                </SuprButton>
              ) : null}
            </ThreadSection>
          ) : null}

          {/* Projects List (below Next actions in All work mode) */}
          {showAll && !projectDraft ? (
            <ThreadSection
              index={1}
              title="Your projects"
              description={
                store.projects.length
                  ? 'Pick up a thread and take the next step.'
                  : 'Create your first project, or capture a task in Inbox.'
              }>
              {store.projects.slice(0, projectLimit).map(project => {
                const open = store.tasks.filter(
                  task =>
                    task.projectId === project.id && task.status !== 'done',
                ).length;
                const links = store.getProjectResources(project.id).length;
                return (
                  <SuprCard
                    key={project.id}
                    raised
                    style={{padding: supr.spacing[3], gap: supr.spacing[2]}}>
                    <Text
                      style={{
                        color: supr.colors.text,
                        fontSize: supr.typography.sizes.base.fontSize,
                        lineHeight: supr.typography.sizes.base.lineHeight,
                        fontWeight: supr.typography.weights.semibold,
                      }}>
                      {project.name}
                    </Text>
                    {project.description ? (
                      <Text
                        numberOfLines={2}
                        style={{
                          color: supr.colors.textMuted,
                          fontSize: supr.typography.sizes.xs.fontSize,
                          lineHeight: supr.typography.sizes.xs.lineHeight,
                        }}>
                        {project.description}
                      </Text>
                    ) : null}
                    <Text
                      style={{
                        color: supr.colors.textMuted,
                        fontSize: supr.typography.sizes.xs.fontSize,
                        lineHeight: supr.typography.sizes.xs.lineHeight,
                      }}>
                      {open} open {open === 1 ? 'task' : 'tasks'} · {links}{' '}
                      linked {links === 1 ? 'item' : 'items'}
                    </Text>
                    <SuprButton
                      variant="secondary"
                      size="sm"
                      icon={
                        <Icon
                          name="arrow-right"
                          size={15}
                          color={supr.colors.brand}
                        />
                      }
                      onPress={() => selectProject(project.id)}>
                      {`Open ${project.name}`}
                    </SuprButton>
                  </SuprCard>
                );
              })}
              {store.projects.length > projectLimit ? (
                <SuprButton
                  variant="ghost"
                  size="sm"
                  onPress={() => setProjectLimit(count => count + 12)}>
                  Show more projects
                </SuprButton>
              ) : null}
            </ThreadSection>
          ) : null}

          {selected ? (
            <ThreadSection
              index={1}
              title={`Connected threads (${resources.length})`}
              description="Choose a project on a conversation, document, meeting, memory or Space to link it here.">
              {!resources.length ? (
                <Text
                  style={{
                    color: supr.colors.textMuted,
                    fontSize: supr.typography.sizes.sm.fontSize,
                    lineHeight: supr.typography.sizes.sm.lineHeight,
                  }}>
                  Your linked sources will appear here, ready to reopen.
                </Text>
              ) : (
                resources.map(resource => (
                  <View
                    key={`${resource.kind}:${resource.id}`}
                    style={[
                      styles.sourceCard,
                      {borderColor: supr.colors.border},
                    ]}>
                    <Text
                      style={{
                        color: supr.colors.brand,
                        fontSize: supr.typography.sizes.xs.fontSize,
                        lineHeight: supr.typography.sizes.xs.lineHeight,
                        fontWeight: supr.typography.weights.semibold,
                      }}>
                      {RESOURCE_LABELS[resource.kind]}
                    </Text>
                    <Text
                      style={{
                        color: supr.colors.text,
                        fontSize: supr.typography.sizes.base.fontSize,
                        lineHeight: supr.typography.sizes.base.lineHeight,
                        fontWeight: supr.typography.weights.medium,
                      }}>
                      {resource.title}
                    </Text>
                    <View style={styles.row}>
                      <SuprButton
                        variant="secondary"
                        size="sm"
                        disabled={!onOpenResource || busy}
                        accessibilityLabel={`Open ${RESOURCE_LABELS[resource.kind]}: ${resource.title}`}
                        onPress={() => openResource(resource)}>
                        Open
                      </SuprButton>
                      <SuprButton
                        variant="ghost"
                        size="sm"
                        disabled={busy}
                        accessibilityLabel={`Unlink ${resource.title}`}
                        onPress={() => {
                          void perform(() =>
                            store.unlinkResource(resource.kind, resource.id),
                          );
                        }}>
                        Unlink
                      </SuprButton>
                    </View>
                  </View>
                ))
              )}
            </ThreadSection>
          ) : null}

          {activity.length ? (
            <ThreadSection
              index={2}
              title="Recent movement"
              description="Changes you made in this workspace.">
              {activity.map(item => (
                <View key={item.id} style={styles.activity}>
                  <Text
                    style={{
                      color: supr.colors.text,
                      fontSize: supr.typography.sizes.sm.fontSize,
                      lineHeight: supr.typography.sizes.sm.lineHeight,
                    }}>
                    {item.text}
                  </Text>
                  <Text
                    style={{
                      color: supr.colors.textMuted,
                      fontSize: supr.typography.sizes.xs.fontSize,
                      lineHeight: supr.typography.sizes.xs.lineHeight,
                    }}>
                    {new Date(item.at).toLocaleString()}
                  </Text>
                </View>
              ))}
            </ThreadSection>
          ) : null}

          <Text
            style={[
              styles.footnote,
              {
                color: supr.colors.textMuted,
                fontSize: supr.typography.sizes.xs.fontSize,
                lineHeight: supr.typography.sizes.xs.lineHeight,
              },
            ]}>
            Projects and tasks are saved on this device. Due dates organize this
            list; they do not schedule notifications.
          </Text>
        </ThreadPage>

        {/* Manage & Share Bottom Sheet */}
        {selected ? (
          <Sheet
            isVisible={manageSheetVisible}
            onClose={() => setManageSheetVisible(false)}
            title={cloudVisible ? 'Manage & Share' : 'Manage'}
            snapPoints={['65%', '90%']}>
            {manageSheetVisible ? (
              <Sheet.ScrollView
                contentContainerStyle={[
                  styles.sheetContent,
                  {gap: supr.spacing[4]},
                ]}>
                <SuprCard raised>
                  <Text
                    style={{
                      color: supr.colors.text,
                      fontSize: supr.typography.sizes.base.fontSize,
                      lineHeight: supr.typography.sizes.base.lineHeight,
                      fontWeight: supr.typography.weights.semibold,
                    }}>
                    Keep this project in mind
                  </Text>
                  <Text
                    style={{
                      color: supr.colors.textMuted,
                      fontSize: supr.typography.sizes.sm.fontSize,
                      lineHeight: supr.typography.sizes.sm.lineHeight,
                    }}>
                    {store.activeProjectId === selected.id
                      ? 'New conversations use this project. Existing conversations keep their own project.'
                      : `New conversations currently use ${store.activeProject?.name ?? 'Inbox'}.`}
                  </Text>
                  <View style={styles.row}>
                    <SuprButton
                      variant="secondary"
                      size="sm"
                      disabled={busy}
                      onPress={() => {
                        void perform(() =>
                          store.setActiveProject(
                            store.activeProjectId === selected.id
                              ? null
                              : selected.id,
                          ),
                        );
                      }}>
                      {store.activeProjectId === selected.id
                        ? 'Use Inbox for new chats'
                        : 'Use for new chats'}
                    </SuprButton>
                    <SuprButton
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onPress={() => {
                        setManageSheetVisible(false);
                        setProjectDraft({
                          id: selected.id,
                          name: selected.name,
                          description: selected.description,
                        });
                        setTaskDraft(null);
                      }}>
                      Edit project
                    </SuprButton>
                    <SuprButton
                      variant="danger"
                      size="sm"
                      disabled={busy}
                      onPress={() => removeProject(selected)}>
                      Remove project
                    </SuprButton>
                  </View>
                </SuprCard>

                {cloudVisible ? (
                  <SuprCard raised>
                    <Text
                      style={{
                        color: supr.colors.text,
                        fontSize: supr.typography.sizes.base.fontSize,
                        lineHeight: supr.typography.sizes.base.lineHeight,
                        fontWeight: supr.typography.weights.semibold,
                      }}>
                      Share & collaborate
                    </Text>
                    {error ? (
                      <Text
                        accessibilityRole="alert"
                        style={{color: supr.colors.danger}}>
                        {error}
                      </Text>
                    ) : null}
                    <Text
                      style={{
                        color: supr.colors.textMuted,
                        fontSize: supr.typography.sizes.sm.fontSize,
                        lineHeight: supr.typography.sizes.sm.lineHeight,
                      }}>
                      {sharedProject
                        ? `Private project · Link: ${sharedProject.inviteUrl} · Members: ${sharedProject.memberIds.length}`
                        : 'Share a private snapshot of this project, tasks and resources. Enter a collaborator’s Firebase user ID to give them access.'}
                    </Text>
                    <View style={styles.row}>
                      <Sheet.TextInput
                        testID="project-collaborator-input"
                        accessibilityLabel="Collaborator Firebase UID"
                        placeholder="Collaborator Firebase UID"
                        placeholderTextColor={supr.colors.textMuted}
                        value={collaboratorUid}
                        onChangeText={setCollaboratorUid}
                        autoCapitalize="none"
                        style={{
                          flex: 1,
                          minWidth: 160,
                          height: supr.spacing[10],
                          paddingHorizontal: supr.spacing[3],
                          borderRadius: supr.radii.rounded,
                          borderWidth: supr.borderWidth.thin,
                          borderColor: supr.colors.border,
                          backgroundColor: supr.colors.surface,
                          color: supr.colors.text,
                          fontSize: supr.typography.sizes.sm.fontSize,
                        }}
                      />
                      <SuprButton
                        testID="project-share-submit"
                        variant="primary"
                        size="md"
                        disabled={busy}
                        icon={
                          <Icon
                            name="account-multiple-plus-outline"
                            size={16}
                            color={supr.colors.brandForeground}
                          />
                        }
                        onPress={() => {
                          void perform(async () => {
                            await threadHubStore.shareProject({
                              project: selected,
                              tasks: store.tasks.filter(
                                t => t.projectId === selected.id,
                              ),
                              resources: store.getProjectResources(selected.id),
                              collaboratorUid,
                            });
                            setCollaboratorUid('');
                          });
                        }}>
                        {sharedProject ? 'Sync & invite' : 'Share project'}
                      </SuprButton>
                    </View>
                  </SuprCard>
                ) : null}
              </Sheet.ScrollView>
            ) : null}
          </Sheet>
        ) : null}

        {projectDraft ? (
          <WorkspaceEditor
            title={projectDraft.id ? 'Edit project' : 'New project'}
            busy={busy}
            error={error}
            onClose={() => {
              setProjectDraft(null);
              setError(null);
            }}>
            <ThreadSection
              title={
                projectDraft.id ? 'Edit project' : 'Start something meaningful'
              }
              description="A launch, a course, a trip — one place to keep its threads together.">
              <SuprInput
                label="Project name"
                accessibilityLabel="Project name"
                value={projectDraft.name}
                maxLength={WORKSPACE_LIMITS.projectName}
                onChangeText={name => setProjectDraft({...projectDraft, name})}
              />
              <SuprInput
                label="What are you working toward?"
                accessibilityLabel="Project description"
                value={projectDraft.description}
                multiline
                maxLength={WORKSPACE_LIMITS.description}
                onChangeText={description =>
                  setProjectDraft({...projectDraft, description})
                }
              />
              <View style={styles.row}>
                <SuprButton
                  variant="primary"
                  size="md"
                  disabled={busy || !projectDraft.name.trim()}
                  onPress={() => {
                    void saveProject();
                  }}>
                  {projectDraft.id ? 'Save project' : 'Create project'}
                </SuprButton>
                <SuprButton
                  variant="ghost"
                  size="md"
                  disabled={busy}
                  onPress={() => setProjectDraft(null)}>
                  Cancel
                </SuprButton>
              </View>
            </ThreadSection>
          </WorkspaceEditor>
        ) : null}

        {taskDraft ? (
          <WorkspaceEditor
            title={taskDraft.id ? 'Edit task' : 'Add task'}
            busy={busy}
            error={error}
            onClose={() => {
              setTaskDraft(null);
              setError(null);
            }}>
            <ThreadSection
              title={
                taskDraft.id ? 'Shape the next step' : 'One clear next step'
              }
              description="Give it a useful title and, if it helps, an explicit due date.">
              <SuprInput
                label="Task title"
                accessibilityLabel="Task title"
                value={taskDraft.title}
                maxLength={WORKSPACE_LIMITS.taskTitle}
                onChangeText={title => setTaskDraft({...taskDraft, title})}
              />
              <ProjectPicker
                store={store}
                value={taskDraft.projectId}
                disabled={busy}
                onChange={projectId => setTaskDraft({...taskDraft, projectId})}
              />
              <SuprInput
                label="Due date (YYYY-MM-DD)"
                accessibilityLabel="Due date (YYYY-MM-DD)"
                placeholder="Optional"
                autoCapitalize="none"
                value={taskDraft.due}
                maxLength={10}
                onChangeText={due => setTaskDraft({...taskDraft, due})}
              />
              {taskDraft.id ? (
                <View style={styles.row}>
                  {(Object.keys(TASK_STATUS_LABELS) as TaskStatus[]).map(
                    status => (
                      <SuprChip
                        key={status}
                        selected={taskDraft.status === status}
                        onPress={() => {
                          if (!busy) {
                            setTaskDraft({...taskDraft, status});
                          }
                        }}>
                        {TASK_STATUS_LABELS[status]}
                      </SuprChip>
                    ),
                  )}
                </View>
              ) : null}
              <View style={styles.row}>
                <SuprButton
                  variant="primary"
                  size="md"
                  disabled={busy || !taskDraft.title.trim()}
                  onPress={() => {
                    void saveTask();
                  }}>
                  Save task
                </SuprButton>
                <SuprButton
                  variant="ghost"
                  size="md"
                  disabled={busy}
                  onPress={() => setTaskDraft(null)}>
                  Cancel
                </SuprButton>
              </View>
            </ThreadSection>
          </WorkspaceEditor>
        ) : null}
      </SafeAreaView>
    );
  },
);

const styles = StyleSheet.create({
  root: {flex: 1},
  editorHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    gap: 12,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editorContent: {padding: 20, gap: 16, paddingBottom: 40},
  row: {flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8},
  taskCard: {borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12, gap: 8},
  taskHeading: {flexDirection: 'row', alignItems: 'flex-start', gap: 10},
  checkCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  taskCopy: {flex: 1, minWidth: 0, gap: 2},
  taskTitle: {flex: 1, minWidth: 0},
  done: {textDecorationLine: 'line-through', opacity: 0.65},
  sourceCard: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 14,
    gap: 8,
  },
  activity: {gap: 4, paddingVertical: 4},
  empty: {gap: 8, paddingVertical: 16},
  footnote: {paddingHorizontal: 8, paddingBottom: 16},
  sheetContent: {paddingHorizontal: 16, paddingBottom: 32},
});
