/**
 * actionLabel tests: model actions → plain human sentences for the UI.
 */
import {actionLabel} from '../labels';
import type {ScreenNode, ScreenState} from '../bridge';

function node(partial: Partial<ScreenNode> & {id: number}): ScreenNode {
  return {
    className: 'android.widget.Button',
    text: null,
    contentDesc: null,
    viewId: null,
    bounds: {l: 0, t: 0, r: 100, b: 50},
    clickable: true,
    scrollable: false,
    checkable: false,
    enabled: true,
    password: false,
    focused: false,
    ...partial,
  };
}

function state(nodes: ScreenNode[]): ScreenState {
  return {
    packageName: 'com.example.app',
    activityName: 'com.example.app.Main',
    timestamp: 1,
    nodes,
  };
}

const SCREEN = state([
  node({id: 1, text: 'Settings'}),
  node({id: 3, className: 'android.widget.EditText', text: 'Search'}),
  node({id: 5, className: 'android.widget.EditText', password: true}),
  node({id: 7, text: 'Feed', scrollable: true}),
  node({id: 9, text: null, contentDesc: 'More options'}),
]);

describe('actionLabel', () => {
  test('tap_index resolves the node label, falling back to the element id', () => {
    expect(actionLabel({action: 'tap_index', nodeId: 1}, SCREEN)).toBe(
      'Tap "Settings"',
    );
    expect(actionLabel({action: 'tap_index', nodeId: 9}, SCREEN)).toBe(
      'Tap "More options"',
    );
    expect(actionLabel({action: 'tap_index', nodeId: 12}, SCREEN)).toBe(
      'Tap element 12',
    );
    expect(actionLabel({action: 'tap_index', nodeId: 1}, null)).toBe(
      'Tap element 1',
    );
  });

  test('tap_xy shows the coordinates', () => {
    expect(actionLabel({action: 'tap_xy', x: 540, y: 960}, SCREEN)).toBe(
      'Tap at (540, 960)',
    );
  });

  test('type shows the text for normal fields, truncated', () => {
    expect(
      actionLabel({action: 'type', nodeId: 3, text: 'hello'}, SCREEN),
    ).toBe('Type "hello" into "Search"');
    expect(actionLabel({action: 'type', nodeId: 3, text: ''}, SCREEN)).toBe(
      'Type into "Search"',
    );
    const long = actionLabel(
      {action: 'type', nodeId: 3, text: 'a'.repeat(60)},
      SCREEN,
    );
    expect(long.length).toBeLessThan(60);
    expect(long).toContain('…');
  });

  test('type NEVER reveals the text for password nodes', () => {
    const label = actionLabel(
      {action: 'type', nodeId: 5, text: 's3cret-password'},
      SCREEN,
    );
    expect(label).toBe('Type into element 5');
    expect(label).not.toContain('s3cret');
  });

  test('scroll names the direction and the container when known', () => {
    expect(
      actionLabel(
        {action: 'scroll', nodeId: 7, direction: 'forward'},
        SCREEN,
      ),
    ).toBe('Scroll down in "Feed"');
    expect(
      actionLabel({action: 'scroll', direction: 'backward'}, SCREEN),
    ).toBe('Scroll up');
    expect(actionLabel({action: 'scroll'}, SCREEN)).toBe('Scroll down');
  });

  test('back / home / done', () => {
    expect(actionLabel({action: 'back'}, SCREEN)).toBe('Go back');
    expect(actionLabel({action: 'home'}, SCREEN)).toBe('Go to home screen');
    expect(actionLabel({action: 'done'}, SCREEN)).toBe('Finish');
  });

  test('open_app uses friendly names for well-known apps', () => {
    expect(
      actionLabel({action: 'open_app', packageName: 'com.android.settings'}),
    ).toBe('Open Settings');
    expect(
      actionLabel({action: 'open_app', packageName: 'com.android.chrome'}),
    ).toBe('Open Chrome');
    expect(
      actionLabel({action: 'open_app', packageName: 'com.google.android.gm'}),
    ).toBe('Open Gmail');
    expect(actionLabel({action: 'open_app', packageName: 'com.whatsapp'})).toBe(
      'Open WhatsApp',
    );
    expect(
      actionLabel({
        action: 'open_app',
        packageName: 'com.google.android.youtube',
      }),
    ).toBe('Open YouTube');
    expect(
      actionLabel({action: 'open_app', packageName: 'com.example.app'}),
    ).toBe('Open com.example.app');
  });

  test('question actions show the question', () => {
    expect(
      actionLabel({action: 'ask_approval', question: 'Delete this photo?'}),
    ).toBe('Ask: Delete this photo?');
    expect(
      actionLabel({
        action: 'ask_choice',
        question: 'Which account?',
        options: ['Personal', 'Work'],
      }),
    ).toBe('Ask: Which account?');
  });
});
