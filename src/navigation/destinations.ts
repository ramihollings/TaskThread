import {ROUTES} from '../utils/navigationConstants';

export const PRIMARY_DESTINATIONS = [
  {route: ROUTES.THREAD, label: 'Home', icon: 'home-outline'},
  {route: ROUTES.ACTIVITY, label: 'Activity', icon: 'history'},
  {route: ROUTES.WORKSPACE, label: 'Projects', icon: 'folder-outline'},
  {route: ROUTES.EXPLORE, label: 'Explore', icon: 'compass-outline'},
] as const;

export type PrimaryDestination = (typeof PRIMARY_DESTINATIONS)[number]['route'];
export type WorkspaceDestination = {
  route: string;
  title: string;
  description: string;
  icon: string;
  label: string;
};

export function getDestinationForRoute(route: string): PrimaryDestination {
  switch (route) {
    case ROUTES.ACTIVITY:
    case ROUTES.CAPTURE:
    case ROUTES.VOICE_CONVERSATION:
      return ROUTES.ACTIVITY;
    case ROUTES.WORKSPACE:
    case ROUTES.PROJECTS:
    case ROUTES.PATTERNS:
    case ROUTES.SPACES:
    case ROUTES.MEMORIES:
    case ROUTES.ROUTINES:
    case ROUTES.ROUTINE_EDIT:
    case ROUTES.RECORD_ROUTINE:
    case ROUTES.AUTOMATION_DISCLOSURE:
    case ROUTES.PHONE_AGENT:
      return ROUTES.WORKSPACE;
    case ROUTES.DOCUMENTS:
      return ROUTES.WORKSPACE;
    case ROUTES.EXPLORE:
    case ROUTES.LIBRARY:
    case ROUTES.SKILLS:
    case ROUTES.MODELS:
    case ROUTES.PALS:
    case ROUTES.BENCHMARK:
    case ROUTES.BENCHMARK_RUNNER:
    case ROUTES.SETTINGS:
    case ROUTES.APP_INFO:
    case ROUTES.KNOWLEDGE_BASE:
    case ROUTES.DEV_TOOLS:
      return ROUTES.EXPLORE;
    default:
      return ROUTES.THREAD;
  }
}

export function getWorkspaceDestinations(
  phoneAgent: boolean,
): WorkspaceDestination[] {
  return [
    {
      route: ROUTES.PROJECTS,
      title: 'Projects & tasks',
      description:
        'Keep conversations, documents, meeting actions and next steps together.',
      icon: 'folder-outline',
      label: 'Follow the thread',
    },
    {
      route: ROUTES.PATTERNS,
      title: 'Patterns',
      description: 'A useful starting point for writing, learning and making.',
      icon: 'creation',
      label: 'Start with an idea',
    },
    {
      route: ROUTES.SPACES,
      title: 'Spaces',
      description: 'Your saved planners, trackers and interactive tools.',
      icon: 'view-dashboard-outline',
      label: 'Make room for a project',
    },
    {
      route: ROUTES.MEMORIES,
      title: 'Memories',
      description: 'Review what your Thread remembers. Keep what matters.',
      icon: 'bookmark-outline',
      label: 'Keep the important things',
    },
    {
      route: ROUTES.ROUTINES,
      title: 'Routines',
      description: 'Create and run the repeatable steps you choose.',
      icon: 'motion-play-outline',
      label: 'Put a routine to work',
    },
    ...(phoneAgent
      ? [
          {
            route: ROUTES.PHONE_AGENT,
            title: 'Phone agent',
            description:
              'Guide a task on your phone, with approvals along the way.',
            icon: 'cellphone-cog',
            label: 'Help on your phone',
          },
        ]
      : []),
  ];
}
