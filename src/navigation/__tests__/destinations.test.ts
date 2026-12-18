import {
  getDestinationForRoute,
  getWorkspaceDestinations,
} from '../destinations';

describe('workspace navigation', () => {
  it.each([
    ['Chat', 'Thread'],
    ['Library', 'Explore'],
    ['Settings', 'Explore'],
    ['Documents', 'Workspace'],
    ['Capture', 'Activity'],
    ['RoutineEdit', 'Workspace'],
    ['RecordRoutine', 'Workspace'],
    ['AutomationDisclosure', 'Workspace'],
    ['PhoneAgent', 'Workspace'],
    ['Memories', 'Workspace'],
    ['Pals (experimental)', 'Explore'],
    ['Models', 'Explore'],
    ['Benchmark', 'Explore'],
    ['Knowledge Base', 'Explore'],
    ['App Info', 'Explore'],
    ['Dev Tools', 'Explore'],
  ])('keeps %s inside the %s destination', (route, expected) => {
    expect(getDestinationForRoute(route)).toBe(expected);
  });

  it('exposes routines and memories while respecting the phone agent edition', () => {
    const standard = getWorkspaceDestinations(false).map(item => item.route);
    expect(standard).toEqual([
      'Projects',
      'Patterns',
      'Spaces',
      'Memories',
      'Routines',
    ]);
    expect(getWorkspaceDestinations(true).map(item => item.route)).toEqual([
      'Projects',
      'Patterns',
      'Spaces',
      'Memories',
      'Routines',
      'PhoneAgent',
    ]);
  });
});
