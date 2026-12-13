import {avatarPresence} from '../services/avatarPresence';
import {makeAutoObservable, runInAction} from 'mobx';
import 'react-native-get-random-values';
import {v4 as uuidv4} from 'uuid';
import {
  createWorkspaceFileStorage,
  type WorkspaceStorage,
} from '../services/workspace/storage';
import {
  emptyWorkspace,
  isWorkspaceDate,
  parseWorkspaceSnapshot,
  validateWorkspaceResource,
  workspaceText,
  WORKSPACE_LIMITS,
  TASK_STATUS_LABELS,
  type AddWorkspaceTask,
  type ResourceKind,
  type WorkspaceActivity,
  type WorkspaceLink,
  type WorkspaceProject,
  type WorkspaceResource,
  type WorkspaceSnapshot,
  type WorkspaceTask,
  type WorkspaceTaskPatch,
} from '../services/workspace/types';

function cleanSource(source: WorkspaceResource): WorkspaceResource {
  if (!validateWorkspaceResource(source)) {
    throw new Error(
      'Choose a valid conversation, document, meeting, memory or Space.',
    );
  }
  return {kind: source.kind, id: source.id, title: source.title.trim()};
}

export class WorkspaceStore {
  projects: WorkspaceProject[] = [];
  tasks: WorkspaceTask[] = [];
  resources: WorkspaceLink[] = [];
  activity: WorkspaceActivity[] = [];
  activeProjectId: string | null = null;
  loaded = false;
  loading = false;
  saving = false;
  error: string | null = null;
  warning: string | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private readonly storage: WorkspaceStorage;

  constructor(storage: WorkspaceStorage = createWorkspaceFileStorage()) {
    this.storage = storage;
    makeAutoObservable<this, 'storage' | 'queue'>(
      this,
      {storage: false, queue: false},
      {autoBind: true},
    );
  }

  private exclusive<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.queue.then(operation);
    this.queue = result.catch(() => {});
    return result;
  }

  private apply(snapshot: WorkspaceSnapshot): void {
    this.projects = snapshot.projects;
    this.tasks = snapshot.tasks;
    this.resources = snapshot.resources;
    this.activity = snapshot.activity;
    this.activeProjectId = snapshot.activeProjectId;
  }

  private async hydrate(): Promise<void> {
    if (this.loaded) {
      return;
    }
    runInAction(() => {
      this.loading = true;
    });
    try {
      const next = parseWorkspaceSnapshot(await this.storage.read());
      runInAction(() => {
        this.apply(next);
        this.loaded = true;
        this.error = null;
      });
    } catch (error) {
      runInAction(() => {
        this.error =
          error instanceof Error
            ? error.message
            : 'Projects could not be loaded. Your files have been retained.';
      });
      throw error;
    } finally {
      runInAction(() => {
        this.loading = false;
      });
    }
  }

  /** Idempotent hydration; refocusing a screen cannot overwrite queued edits. */
  load(): Promise<void> {
    return this.exclusive(() => this.hydrate());
  }

  private snapshot(): WorkspaceSnapshot {
    return JSON.parse(
      JSON.stringify({
        ...emptyWorkspace(),
        projects: this.projects,
        tasks: this.tasks,
        resources: this.resources,
        activity: this.activity,
        activeProjectId: this.activeProjectId,
      }),
    );
  }

  syncSnapshot() {
    return this.exclusive(async () => {
      await this.hydrate();
      return {...this.snapshot(), activeProjectId: null};
    });
  }

  applySync(expected: string, next: WorkspaceSnapshot, current: () => void) {
    return this.mutate(draft => {
      current();
      if (JSON.stringify({...draft, activeProjectId: null}) !== expected)
        throw new Error('Workspace changed during sync');
      const active = draft.activeProjectId;
      Object.assign(draft, next, {
        activeProjectId: next.projects.some(p => p.id === active)
          ? active
          : null,
      });
    });
  }

  private mutate<T>(edit: (draft: WorkspaceSnapshot) => T): Promise<T> {
    return this.exclusive(async () => {
      await this.hydrate();
      const draft = this.snapshot();
      try {
        const result = edit(draft);
        const raw = JSON.stringify(draft);
        parseWorkspaceSnapshot(raw);
        runInAction(() => {
          this.saving = true;
        });
        const saved = await this.storage.write(raw);
        runInAction(() => {
          this.apply(draft);
          this.error = null;
          this.warning = saved?.warning ?? null;
        });
        avatarPresence.signal('SUCCESS');
        return result;
      } catch (error) {
        avatarPresence.signal('ERROR');
        runInAction(() => {
          this.error =
            error instanceof Error
              ? error.message
              : 'Projects could not be saved. Please try again.';
        });
        throw error;
      } finally {
        runInAction(() => {
          this.saving = false;
        });
      }
    });
  }

  private requireProject(
    snapshot: WorkspaceSnapshot,
    id: string | null,
  ): WorkspaceProject | undefined {
    if (id === null) {
      return undefined;
    }
    const project = snapshot.projects.find(item => item.id === id);
    if (!project) {
      throw new Error(
        'This project is no longer available. Choose another project or Inbox.',
      );
    }
    return project;
  }

  private record(
    snapshot: WorkspaceSnapshot,
    projectId: string | null,
    text: string,
  ): void {
    snapshot.activity.unshift({id: uuidv4(), projectId, text, at: Date.now()});
    snapshot.activity = snapshot.activity.slice(0, WORKSPACE_LIMITS.activity);
  }

  get activeProject(): WorkspaceProject | undefined {
    return this.projects.find(item => item.id === this.activeProjectId);
  }

  projectForResource(
    kind: ResourceKind,
    id: string,
  ): WorkspaceProject | undefined {
    const link = this.resources.find(
      item => item.kind === kind && item.id === id,
    );
    return this.projects.find(item => item.id === link?.projectId);
  }

  getProjectResources(projectId: string): WorkspaceLink[] {
    return this.resources.filter(item => item.projectId === projectId);
  }

  getProjectTasks(projectId: string | null): WorkspaceTask[] {
    return this.tasks.filter(item => item.projectId === projectId);
  }

  setActiveProject(id: string | null): Promise<void> {
    return this.mutate(snapshot => {
      this.requireProject(snapshot, id);
      snapshot.activeProjectId = id;
    });
  }

  createProject(input: {
    name: string;
    description?: string;
  }): Promise<WorkspaceProject> {
    return this.mutate(snapshot => {
      if (snapshot.projects.length >= WORKSPACE_LIMITS.projects) {
        throw new Error(
          `You can keep up to ${WORKSPACE_LIMITS.projects} projects. Remove an unused project before creating another.`,
        );
      }
      const name = workspaceText(
        input.name,
        WORKSPACE_LIMITS.projectName,
        'Project name',
      );
      const description = input.description?.trim() ?? '';
      if (
        description.length > WORKSPACE_LIMITS.description ||
        description.includes('\0')
      ) {
        throw new Error(
          `Project description must be ${WORKSPACE_LIMITS.description} characters or fewer.`,
        );
      }
      const now = Date.now();
      const project = {
        id: uuidv4(),
        name,
        description,
        createdAt: now,
        updatedAt: now,
      };
      snapshot.projects.push(project);
      this.record(snapshot, project.id, `Created ${name}`);
      return project;
    });
  }

  updateProject(
    id: string,
    patch: {name?: string; description?: string},
  ): Promise<WorkspaceProject> {
    return this.mutate(snapshot => {
      const project = this.requireProject(snapshot, id)!;
      if (patch.name !== undefined) {
        project.name = workspaceText(
          patch.name,
          WORKSPACE_LIMITS.projectName,
          'Project name',
        );
      }
      if (patch.description !== undefined) {
        if (
          typeof patch.description !== 'string' ||
          patch.description.length > WORKSPACE_LIMITS.description ||
          patch.description.includes('\0')
        ) {
          throw new Error(
            `Project description must be ${WORKSPACE_LIMITS.description} characters or fewer.`,
          );
        }
        project.description = patch.description.trim();
      }
      project.updatedAt = Date.now();
      this.record(snapshot, id, `Updated ${project.name}`);
      return project;
    });
  }

  removeProject(id: string): Promise<void> {
    return this.mutate(snapshot => {
      const project = this.requireProject(snapshot, id)!;
      snapshot.projects = snapshot.projects.filter(item => item.id !== id);
      snapshot.resources = snapshot.resources.filter(
        item => item.projectId !== id,
      );
      snapshot.tasks = snapshot.tasks.map(task =>
        task.projectId === id
          ? {...task, projectId: null, updatedAt: Date.now()}
          : task,
      );
      snapshot.activity = snapshot.activity.filter(
        item => item.projectId !== id,
      );
      if (snapshot.activeProjectId === id) {
        snapshot.activeProjectId = null;
      }
      this.record(
        snapshot,
        null,
        `Removed ${project.name}; tasks kept in Inbox`,
      );
    });
  }

  linkResource(
    projectId: string,
    resource: WorkspaceResource,
  ): Promise<WorkspaceLink> {
    return this.mutate(snapshot => {
      const project = this.requireProject(snapshot, projectId)!;
      const source = cleanSource(resource);
      const previous = snapshot.resources.find(
        item => item.kind === source.kind && item.id === source.id,
      );
      if (
        !previous &&
        snapshot.resources.length >= WORKSPACE_LIMITS.resources
      ) {
        throw new Error(
          'The project link limit has been reached. Remove an unused link first.',
        );
      }
      const link = {
        ...source,
        projectId,
        linkedAt:
          previous?.projectId === projectId ? previous.linkedAt : Date.now(),
      };
      snapshot.resources = snapshot.resources.filter(
        item => item.kind !== source.kind || item.id !== source.id,
      );
      snapshot.resources.push(link);
      project.updatedAt = Date.now();
      if (
        previous?.projectId !== projectId ||
        previous.title !== source.title
      ) {
        this.record(snapshot, projectId, `Linked ${source.title}`);
      }
      return link;
    });
  }

  unlinkResource(kind: ResourceKind, id: string): Promise<void> {
    return this.mutate(snapshot => {
      const previous = snapshot.resources.find(
        item => item.kind === kind && item.id === id,
      );
      if (previous) {
        snapshot.resources = snapshot.resources.filter(
          item => item !== previous,
        );
        this.record(snapshot, previous.projectId, `Unlinked ${previous.title}`);
      }
    });
  }

  addTask(input: AddWorkspaceTask): Promise<WorkspaceTask> {
    return this.mutate(snapshot => {
      const title = workspaceText(
        input.title,
        WORKSPACE_LIMITS.taskTitle,
        'Task title',
      );
      const projectId = input.projectId ?? null;
      this.requireProject(snapshot, projectId);
      const source = input.source ? cleanSource(input.source) : undefined;
      const sourceActionId =
        input.sourceActionId === undefined
          ? undefined
          : workspaceText(input.sourceActionId, 512, 'Action identity');
      if (sourceActionId && !source) {
        throw new Error('An action identity requires its source.');
      }
      const normalizedTitle = title.replace(/\s+/g, ' ').toLowerCase();
      const existing =
        source &&
        snapshot.tasks.find(
          task =>
            task.source?.kind === source.kind &&
            task.source.id === source.id &&
            (sourceActionId
              ? task.sourceActionId === sourceActionId
              : task.projectId === projectId &&
                task.title.replace(/\s+/g, ' ').toLowerCase() ===
                  normalizedTitle),
        );
      if (existing) {
        return existing;
      }
      if (snapshot.tasks.length >= WORKSPACE_LIMITS.tasks) {
        throw new Error(
          `You can keep up to ${WORKSPACE_LIMITS.tasks} tasks. Remove finished tasks before adding more.`,
        );
      }
      const dueAt = input.dueAt ?? null;
      if (dueAt !== null && !isWorkspaceDate(dueAt)) {
        throw new Error('Choose a valid due date.');
      }
      const now = Date.now();
      const task: WorkspaceTask = {
        id: uuidv4(),
        title,
        status: 'todo',
        projectId,
        dueAt,
        ...(source ? {source} : {}),
        ...(sourceActionId ? {sourceActionId} : {}),
        createdAt: now,
        updatedAt: now,
        completedAt: null,
      };
      snapshot.tasks.push(task);
      this.record(snapshot, projectId, `Added ${title}`);
      return task;
    });
  }

  updateTask(id: string, patch: WorkspaceTaskPatch): Promise<WorkspaceTask> {
    return this.mutate(snapshot => {
      const task = snapshot.tasks.find(item => item.id === id);
      if (!task) {
        throw new Error('This task is no longer available.');
      }
      if (patch.title !== undefined) {
        task.title = workspaceText(
          patch.title,
          WORKSPACE_LIMITS.taskTitle,
          'Task title',
        );
      }
      if (patch.projectId !== undefined) {
        this.requireProject(snapshot, patch.projectId);
        task.projectId = patch.projectId;
      }
      if (patch.status !== undefined) {
        if (
          !Object.prototype.hasOwnProperty.call(
            TASK_STATUS_LABELS,
            patch.status,
          )
        ) {
          throw new Error('Choose To do, In progress or Done.');
        }
        task.status = patch.status;
        task.completedAt =
          patch.status === 'done' ? (task.completedAt ?? Date.now()) : null;
      }
      if (patch.dueAt !== undefined) {
        if (patch.dueAt !== null && !isWorkspaceDate(patch.dueAt)) {
          throw new Error('Choose a valid due date.');
        }
        task.dueAt = patch.dueAt;
      }
      task.updatedAt = Date.now();
      this.record(
        snapshot,
        task.projectId,
        `Updated ${task.title} · ${TASK_STATUS_LABELS[task.status]}`,
      );
      return task;
    });
  }

  removeTask(id: string): Promise<void> {
    return this.mutate(snapshot => {
      const task = snapshot.tasks.find(item => item.id === id);
      if (task) {
        snapshot.tasks = snapshot.tasks.filter(item => item.id !== id);
        this.record(snapshot, task.projectId, `Removed ${task.title}`);
      }
    });
  }
}

/** Lazy hydration avoids starting filesystem work while the module graph loads. */
export const workspaceStore = new WorkspaceStore();
