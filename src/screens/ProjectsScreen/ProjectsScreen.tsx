import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Alert, Modal, ScrollView, StyleSheet, View} from 'react-native';
import {
  ActivityIndicator,
  Button,
  Chip,
  IconButton,
  Text,
  TextInput,
} from 'react-native-paper';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useNavigation} from '@react-navigation/native';
import {observer} from 'mobx-react-lite';
import {useTheme} from '../../hooks';
import {ThreadPage, ThreadSection} from '../../components/ThreadScaffold';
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
  route?: {params?: {projectId?: string | null; taskId?: string}};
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
  const theme = useTheme();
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
        style={[styles.root, {backgroundColor: theme.colors.background}]}>
        <View style={styles.editorHeader}>
          <Text
            variant="headlineSmall"
            accessibilityRole="header"
            style={styles.taskTitle}>
            {title}
          </Text>
          <IconButton
            icon="close"
            accessibilityLabel="Close editor"
            disabled={busy}
            onPress={onClose}
          />
        </View>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.editorContent}>
          {error ? (
            <Text accessibilityRole="alert" style={{color: theme.colors.error}}>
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
    const theme = useTheme();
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
    const [busy, setBusy] = useState(false);
    const busyRef = useRef(false);
    const [error, setError] = useState<string | null>(null);
    const [collaboratorHandle, setCollaboratorHandle] = useState('');
    const cloudVisible = isCloudUiVisible();

    useEffect(() => {
      store.load().catch(() => {});
      threadHubStore.load().catch(() => {});
    }, [store]);
    useEffect(() => {
      if (route?.params?.projectId !== undefined) {
        setSelection(route.params.projectId);
        setShowAll(false);
      }
    }, [route?.params?.projectId]);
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
    }, [route?.params?.taskId, store, store.loaded]);
    useEffect(() => {
      setTaskLimit(40);
    }, [selection, showAll, filter, query]);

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
        <SafeAreaView edges={['bottom']} style={styles.root}>
          <ThreadPage
            title="Projects"
            eyebrow="Your workspace"
            description="A place for ideas to become finished work.">
            {store.error ? (
              <ThreadSection title="Projects need attention">
                <Text accessibilityRole="alert">{store.error}</Text>
                <Button onPress={() => store.load().catch(() => {})}>
                  Retry loading projects
                </Button>
              </ThreadSection>
            ) : (
              <ActivityIndicator accessibilityLabel="Loading projects" />
            )}
          </ThreadPage>
        </SafeAreaView>
      );
    }

    return (
      <SafeAreaView edges={['bottom']} style={styles.root}>
        <ThreadPage
          title={
            selected?.name ??
            (showAll ? 'Projects' : selection ? 'Project unavailable' : 'Inbox')
          }
          eyebrow="Your workspace"
          description={
            selected?.description ||
            'Give related conversations, documents and actions a shared home.'
          }>
          {!taskDraft && !projectDraft && (error || store.warning) ? (
            <ThreadSection>
              <Text
                accessibilityRole="alert"
                style={{
                  color: error
                    ? theme.colors.error
                    : theme.colors.textSecondary,
                }}>
                {error ?? store.warning}
              </Text>
            </ThreadSection>
          ) : null}
          <View style={styles.row}>
            <Button
              mode={showAll ? 'contained-tonal' : 'outlined'}
              onPress={() => {
                setShowAll(true);
                setSelection(null);
                setQuery('');
              }}>
              All work
            </Button>
            <ProjectPicker
              store={store}
              label="Show"
              value={selection}
              disabled={busy}
              onChange={selectProject}
            />
            <Button
              icon="folder-plus-outline"
              disabled={busy}
              onPress={() => {
                setProjectDraft({name: '', description: ''});
                setTaskDraft(null);
              }}>
              New project
            </Button>
          </View>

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
                  projectDraft.id
                    ? 'Edit project'
                    : 'Start something meaningful'
                }
                description="A launch, a course, a trip — one place to keep its threads together.">
                <TextInput
                  mode="outlined"
                  label="Project name"
                  accessibilityLabel="Project name"
                  value={projectDraft.name}
                  maxLength={WORKSPACE_LIMITS.projectName}
                  onChangeText={name =>
                    setProjectDraft({...projectDraft, name})
                  }
                />
                <TextInput
                  mode="outlined"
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
                  <Button
                    mode="contained"
                    disabled={busy || !projectDraft.name.trim()}
                    loading={busy}
                    onPress={() => {
                      void saveProject();
                    }}>
                    {projectDraft.id ? 'Save project' : 'Create project'}
                  </Button>
                  <Button disabled={busy} onPress={() => setProjectDraft(null)}>
                    Cancel
                  </Button>
                </View>
              </ThreadSection>
            </WorkspaceEditor>
          ) : null}

          {showAll && !projectDraft ? (
            <ThreadSection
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
                  <View
                    key={project.id}
                    style={[
                      styles.projectCard,
                      {borderColor: theme.colors.dividerChampagne},
                    ]}>
                    <Text variant="titleMedium">{project.name}</Text>
                    {project.description ? (
                      <Text
                        variant="bodySmall"
                        numberOfLines={2}
                        style={{color: theme.colors.textSecondary}}>
                        {project.description}
                      </Text>
                    ) : null}
                    <Text
                      variant="bodySmall"
                      style={{color: theme.colors.textSecondary}}>
                      {open} open {open === 1 ? 'task' : 'tasks'} · {links}{' '}
                      linked {links === 1 ? 'item' : 'items'}
                    </Text>
                    <Button
                      icon="arrow-right"
                      contentStyle={styles.reverse}
                      onPress={() => selectProject(project.id)}>
                      Open {project.name}
                    </Button>
                  </View>
                );
              })}
              {store.projects.length > projectLimit ? (
                <Button onPress={() => setProjectLimit(count => count + 12)}>
                  Show more projects
                </Button>
              ) : null}
            </ThreadSection>
          ) : null}

          {selected ? (
            <ThreadSection
              title="Keep this project in mind"
              description={
                store.activeProjectId === selected.id
                  ? 'New conversations use this project. Existing conversations keep their own project.'
                  : `New conversations currently use ${store.activeProject?.name ?? 'Inbox'}.`
              }>
              <View style={styles.row}>
                <Button
                  mode="contained"
                  icon="creation"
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
                </Button>
                <Button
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
                </Button>
                <Button
                  disabled={busy}
                  onPress={() => {
                    setProjectDraft({
                      id: selected.id,
                      name: selected.name,
                      description: selected.description,
                    });
                    setTaskDraft(null);
                  }}>
                  Edit project
                </Button>
                <Button
                  textColor={theme.colors.error}
                  disabled={busy}
                  onPress={() => removeProject(selected)}>
                  Remove project
                </Button>
              </View>
              {cloudVisible
                ? (() => {
                    const shared = threadHubStore.getSharedProject(selected.id);
                    return (
                      <View style={{marginTop: 12, gap: 8}}>
                        <Text
                          variant="bodySmall"
                          style={{color: theme.colors.textSecondary}}>
                          {shared
                            ? `Multiplayer Project on Firebase · Invite link: ${shared.inviteUrl} · Members: ${shared.memberIds.join(', ')}`
                            : 'Share this project on Firebase Firestore to collaborate on tasks, documents and Threads in real time.'}
                        </Text>
                        <View style={styles.row}>
                          <TextInput
                            mode="outlined"
                            dense
                            label="Collaborator (@handle)"
                            value={collaboratorHandle}
                            onChangeText={setCollaboratorHandle}
                            style={{flex: 1, minWidth: 160}}
                          />
                          <Button
                            mode="outlined"
                            icon="account-multiple-plus-outline"
                            disabled={busy}
                            onPress={() => {
                              void perform(async () => {
                                await threadHubStore.shareProject({
                                  project: selected,
                                  tasks: store.tasks.filter(
                                    t => t.projectId === selected.id,
                                  ),
                                  resources: store.getProjectResources(
                                    selected.id,
                                  ),
                                  collaboratorHandle,
                                });
                                setCollaboratorHandle('');
                              });
                            }}>
                            {shared ? 'Sync & invite' : 'Share project'}
                          </Button>
                        </View>
                      </View>
                    );
                  })()
                : null}
            </ThreadSection>
          ) : null}

          {selectedMissing ? (
            <ThreadSection title="This project is no longer available">
              <Text>
                Choose another project or Inbox to continue. Your original
                documents and conversations stay in their own libraries.
              </Text>
            </ThreadSection>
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
                <TextInput
                  mode="outlined"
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
                  onChange={projectId =>
                    setTaskDraft({...taskDraft, projectId})
                  }
                />
                <TextInput
                  mode="outlined"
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
                        <Chip
                          key={status}
                          selected={taskDraft.status === status}
                          disabled={busy}
                          onPress={() => setTaskDraft({...taskDraft, status})}>
                          {TASK_STATUS_LABELS[status]}
                        </Chip>
                      ),
                    )}
                  </View>
                ) : null}
                <View style={styles.row}>
                  <Button
                    mode="contained"
                    disabled={busy || !taskDraft.title.trim()}
                    loading={busy}
                    onPress={() => {
                      void saveTask();
                    }}>
                    Save task
                  </Button>
                  <Button disabled={busy} onPress={() => setTaskDraft(null)}>
                    Cancel
                  </Button>
                </View>
              </ThreadSection>
            </WorkspaceEditor>
          ) : null}

          {!selectedMissing ? (
            <ThreadSection
              title="Next actions"
              description={`${scopedTasks.filter(task => task.status !== 'done').length} open · ${scopedTasks.filter(task => task.status === 'done').length} finished`}
              trailing={
                <Button
                  icon="plus"
                  disabled={busy}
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
                </Button>
              }>
              <TextInput
                mode="outlined"
                label="Find a task or source"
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
                  <Chip
                    key={item.id}
                    selected={filter === item.id}
                    onPress={() => setFilter(item.id)}>
                    {item.label}
                  </Chip>
                ))}
              </View>
              {!tasks.length ? (
                <View style={styles.empty}>
                  <Text variant="titleMedium">
                    {query
                      ? 'No matching tasks'
                      : filter === 'done'
                        ? 'Finished work will appear here'
                        : 'Room for your next idea'}
                  </Text>
                  <Text style={{color: theme.colors.textSecondary}}>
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
                      {borderColor: theme.colors.dividerChampagne},
                    ]}>
                    <View style={styles.taskHeading}>
                      <IconButton
                        icon={
                          task.status === 'done'
                            ? 'check-circle'
                            : 'circle-outline'
                        }
                        accessibilityLabel={`${task.status === 'done' ? 'Reopen' : 'Complete'} task ${task.title}`}
                        iconColor={theme.colors.champagne}
                        disabled={busy}
                        onPress={() => {
                          void perform(() =>
                            store.updateTask(task.id, {
                              status: task.status === 'done' ? 'todo' : 'done',
                            }),
                          );
                        }}
                      />
                      <Text
                        variant="titleMedium"
                        style={[
                          styles.taskTitle,
                          task.status === 'done' && styles.done,
                        ]}>
                        {task.title}
                      </Text>
                    </View>
                    <Text
                      variant="bodySmall"
                      style={{color: theme.colors.textSecondary}}>
                      {TASK_STATUS_LABELS[task.status]} ·{' '}
                      {project?.name ?? 'Inbox'}
                    </Text>
                    {task.dueAt !== null ? (
                      <Text
                        variant="bodySmall"
                        style={{
                          color: overdue
                            ? theme.colors.error
                            : theme.colors.textSecondary,
                        }}>
                        {overdue ? 'Overdue · ' : 'Due '}
                        {formatTaskDueDate(task.dueAt)}
                      </Text>
                    ) : null}
                    {task.source ? (
                      <Button
                        icon="link-variant"
                        disabled={!onOpenResource || busy}
                        accessibilityLabel={`Open source for ${task.title}`}
                        onPress={() => openResource(task.source!)}>
                        {RESOURCE_LABELS[task.source.kind]} ·{' '}
                        {task.source.title}
                      </Button>
                    ) : null}
                    <View style={styles.row}>
                      <Button
                        disabled={busy}
                        accessibilityLabel={`Edit task ${task.title}`}
                        onPress={() => editTask(task)}>
                        Edit
                      </Button>
                      <Button
                        disabled={busy}
                        accessibilityLabel={`Remove task ${task.title}`}
                        onPress={() => removeTask(task)}>
                        Remove
                      </Button>
                    </View>
                  </View>
                );
              })}
              {tasks.length > taskLimit ? (
                <Button onPress={() => setTaskLimit(count => count + 40)}>
                  Show more tasks
                </Button>
              ) : null}
            </ThreadSection>
          ) : null}

          {selected ? (
            <ThreadSection
              title="Connected threads"
              description="Choose a project on a conversation, document, meeting, memory or Space to link it here.">
              {!resources.length ? (
                <Text style={{color: theme.colors.textSecondary}}>
                  Your linked sources will appear here, ready to reopen.
                </Text>
              ) : (
                resources.map(resource => (
                  <View
                    key={`${resource.kind}:${resource.id}`}
                    style={[
                      styles.sourceCard,
                      {borderColor: theme.colors.dividerChampagne},
                    ]}>
                    <Text
                      variant="bodySmall"
                      style={{color: theme.colors.champagne}}>
                      {RESOURCE_LABELS[resource.kind]}
                    </Text>
                    <Text variant="titleMedium">{resource.title}</Text>
                    <View style={styles.row}>
                      <Button
                        disabled={!onOpenResource || busy}
                        accessibilityLabel={`Open ${RESOURCE_LABELS[resource.kind]}: ${resource.title}`}
                        onPress={() => openResource(resource)}>
                        Open
                      </Button>
                      <Button
                        disabled={busy}
                        accessibilityLabel={`Unlink ${resource.title}`}
                        onPress={() => {
                          void perform(() =>
                            store.unlinkResource(resource.kind, resource.id),
                          );
                        }}>
                        Unlink
                      </Button>
                    </View>
                  </View>
                ))
              )}
            </ThreadSection>
          ) : null}

          {activity.length ? (
            <ThreadSection
              title="Recent movement"
              description="Changes you made in this workspace.">
              {activity.map(item => (
                <View key={item.id} style={styles.activity}>
                  <Text variant="bodyMedium">{item.text}</Text>
                  <Text
                    variant="bodySmall"
                    style={{color: theme.colors.textSecondary}}>
                    {new Date(item.at).toLocaleString()}
                  </Text>
                </View>
              ))}
            </ThreadSection>
          ) : null}
          <Text
            variant="bodySmall"
            style={[styles.footnote, {color: theme.colors.textSecondary}]}>
            Projects and tasks are saved on this device. Due dates organize this
            list; they do not schedule notifications.
          </Text>
        </ThreadPage>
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
    paddingTop: 12,
  },
  editorContent: {padding: 20, gap: 16, paddingBottom: 40},
  row: {flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8},
  reverse: {flexDirection: 'row-reverse'},
  projectCard: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 18,
    padding: 16,
    gap: 8,
  },
  taskCard: {borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12, gap: 6},
  taskHeading: {flexDirection: 'row', alignItems: 'center'},
  taskTitle: {flex: 1, minWidth: 0},
  done: {textDecorationLine: 'line-through', opacity: 0.65},
  sourceCard: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 16,
    gap: 8,
  },
  activity: {gap: 4, paddingVertical: 4},
  empty: {gap: 8, paddingVertical: 16},
  footnote: {paddingHorizontal: 8, paddingBottom: 16},
});
