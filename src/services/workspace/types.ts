/** References identify existing records. Workspace membership never owns them. */
export type ResourceKind = 'chat' | 'document' | 'meeting' | 'memory' | 'space';
export type TaskStatus = 'todo' | 'doing' | 'done';

export interface WorkspaceResource {
  kind: ResourceKind;
  id: string;
  title: string;
}

export interface WorkspaceLink extends WorkspaceResource {
  projectId: string;
  linkedAt: number;
}

export interface WorkspaceProject {
  id: string;
  name: string;
  description: string;
  createdAt: number;
  updatedAt: number;
}

export interface WorkspaceTask {
  id: string;
  title: string;
  status: TaskStatus;
  projectId: string | null;
  dueAt: number | null;
  source?: WorkspaceResource;
  /** Stable proposal identity supplied by a reviewed meeting action. */
  sourceActionId?: string;
  createdAt: number;
  updatedAt: number;
  completedAt: number | null;
}

export interface WorkspaceActivity {
  id: string;
  projectId: string | null;
  text: string;
  at: number;
}

export interface WorkspaceSnapshot {
  version: 1;
  projects: WorkspaceProject[];
  tasks: WorkspaceTask[];
  resources: WorkspaceLink[];
  activity: WorkspaceActivity[];
  activeProjectId: string | null;
}

export interface AddWorkspaceTask {
  title: string;
  projectId?: string | null;
  source?: WorkspaceResource;
  sourceActionId?: string;
  dueAt?: number | null;
}

export type WorkspaceTaskPatch = Partial<
  Pick<WorkspaceTask, 'title' | 'status' | 'projectId' | 'dueAt'>
>;

export const WORKSPACE_LIMITS = {
  projects: 100,
  tasks: 2000,
  resources: 3000,
  activity: 250,
  maxBytes: 4 * 1024 * 1024,
  projectName: 160,
  description: 4000,
  taskTitle: 500,
} as const;

export const RESOURCE_LABELS: Record<ResourceKind, string> = {
  chat: 'Conversation',
  document: 'Document',
  meeting: 'Meeting',
  memory: 'Memory',
  space: 'Space',
};

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  todo: 'To do',
  doing: 'In progress',
  done: 'Done',
};

export function emptyWorkspace(): WorkspaceSnapshot {
  return {
    version: 1,
    projects: [],
    tasks: [],
    resources: [],
    activity: [],
    activeProjectId: null,
  };
}

export function workspaceText(
  value: unknown,
  max: number,
  label: string,
): string {
  if (
    typeof value !== 'string' ||
    !value.trim() ||
    value.length > max ||
    value.includes('\0')
  ) {
    throw new Error(`${label} must contain between 1 and ${max} characters.`);
  }
  return value.trim();
}

function validText(
  value: unknown,
  max: number,
  empty = false,
): value is string {
  return (
    typeof value === 'string' &&
    value.length <= max &&
    !value.includes('\0') &&
    (empty || value.trim().length > 0)
  );
}

export function isWorkspaceDate(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 8.64e15
  );
}

export function validateWorkspaceResource(
  value: unknown,
): value is WorkspaceResource {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const item = value as WorkspaceResource;
  return (
    Object.prototype.hasOwnProperty.call(RESOURCE_LABELS, item.kind) &&
    validText(item.id, 512) &&
    validText(item.title, 500)
  );
}

/** Fail closed: damaged or newer records are retained, never replaced by an empty list. */
export function parseWorkspaceSnapshot(raw: string | null): WorkspaceSnapshot {
  if (raw === null) {
    return emptyWorkspace();
  }
  const fail = () =>
    new Error(
      'Saved projects could not be read. Your files have been retained; retry after restoring storage access.',
    );
  if (raw.length > WORKSPACE_LIMITS.maxBytes) {
    throw fail();
  }
  let value: WorkspaceSnapshot;
  try {
    value = JSON.parse(raw);
  } catch {
    throw fail();
  }
  if (
    !value ||
    value.version !== 1 ||
    !Array.isArray(value.projects) ||
    !Array.isArray(value.tasks) ||
    !Array.isArray(value.resources) ||
    !Array.isArray(value.activity) ||
    value.projects.length > WORKSPACE_LIMITS.projects ||
    value.tasks.length > WORKSPACE_LIMITS.tasks ||
    value.resources.length > WORKSPACE_LIMITS.resources ||
    value.activity.length > WORKSPACE_LIMITS.activity
  ) {
    throw fail();
  }
  const projectIds = new Set<string>();
  for (const project of value.projects) {
    if (
      !project ||
      !validText(project.id, 128) ||
      projectIds.has(project.id) ||
      !validText(project.name, WORKSPACE_LIMITS.projectName) ||
      !validText(project.description, WORKSPACE_LIMITS.description, true) ||
      !isWorkspaceDate(project.createdAt) ||
      !isWorkspaceDate(project.updatedAt)
    ) {
      throw fail();
    }
    projectIds.add(project.id);
  }
  const projectValid = (id: unknown) =>
    id === null || (typeof id === 'string' && projectIds.has(id));
  if (!projectValid(value.activeProjectId)) {
    throw fail();
  }
  const taskIds = new Set<string>();
  for (const task of value.tasks) {
    if (
      !task ||
      !validText(task.id, 128) ||
      taskIds.has(task.id) ||
      !validText(task.title, WORKSPACE_LIMITS.taskTitle) ||
      !Object.prototype.hasOwnProperty.call(TASK_STATUS_LABELS, task.status) ||
      !projectValid(task.projectId) ||
      !(task.dueAt === null || isWorkspaceDate(task.dueAt)) ||
      !(task.completedAt === null || isWorkspaceDate(task.completedAt)) ||
      !isWorkspaceDate(task.createdAt) ||
      !isWorkspaceDate(task.updatedAt) ||
      (task.source !== undefined && !validateWorkspaceResource(task.source)) ||
      (task.sourceActionId !== undefined &&
        (!task.source || !validText(task.sourceActionId, 512))) ||
      (task.status === 'done') !== (task.completedAt !== null)
    ) {
      throw fail();
    }
    taskIds.add(task.id);
  }
  const linkIds = new Set<string>();
  for (const resource of value.resources) {
    const key = JSON.stringify([resource?.kind, resource?.id]);
    if (
      !validateWorkspaceResource(resource) ||
      !projectIds.has(resource.projectId) ||
      !isWorkspaceDate(resource.linkedAt) ||
      linkIds.has(key)
    ) {
      throw fail();
    }
    linkIds.add(key);
  }
  const activityIds = new Set<string>();
  for (const activity of value.activity) {
    if (
      !activity ||
      !validText(activity.id, 128) ||
      activityIds.has(activity.id) ||
      !projectValid(activity.projectId) ||
      !validText(activity.text, 700) ||
      !isWorkspaceDate(activity.at)
    ) {
      throw fail();
    }
    activityIds.add(activity.id);
  }
  return value;
}
