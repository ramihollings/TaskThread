import {
  getDestinationForRoute,
  getWorkspaceDestinations,
} from '../destinations';

describe('workspace navigation', () => {
  it.each([
    ['Chat', 'Thread'],
    ['Capture', 'Capture'],
    ['RoutineEdit', 'Workspace'],
    ['RecordRoutine', 'Workspace'],
    ['AutomationDisclosure', 'Workspace'],
    ['PhoneAgent', 'Workspace'],
    ['Memories', 'Workspace'],
    ['Pals (experimental)', 'Library'],
    ['Models', 'Library'],
    ['Benchmark', 'Library'],
    ['Knowledge Base', 'Settings'],
    ['App Info', 'Settings'],
    ['Dev Tools', 'Settings'],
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
