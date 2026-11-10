/**
 * Lane A — recorder tests: the deterministic RecordedEvent[] → RoutineStep[]
 * mapping, scroll-spam compaction, and the never-persist-raw-text guarantee.
 */
import {
  convertRecordedEvents,
  startRoutineRecording,
  stopRoutineRecording,
} from '../recorder';
import type {RecordedEvent} from '../types';

describe('convertRecordedEvents', () => {
  it('maps tap_node with a label to a text-selector tap step', () => {
    const {steps, warnings} = convertRecordedEvents([
      {t: 0, type: 'tap_node', nodeId: 12, label: 'Search'},
    ]);
    expect(steps).toEqual([
      {kind: 'tap', selector: {by: 'text', value: 'Search'}},
    ]);
    expect(warnings).toEqual([]);
  });

  it('masks typed text as "***" and flags it for user edit — never raw text', () => {
    const events: RecordedEvent[] = [
      {
        t: 0,
        type: 'set_text',
        nodeId: 5,
        label: 'Password',
        text: 'hunter2-super-secret',
      },
      {t: 100, type: 'set_text', nodeId: 6, label: 'Username', text: 'alice'},
    ];
    const {steps, warnings} = convertRecordedEvents(events);
    expect(steps).toEqual([
      {kind: 'type', selector: {by: 'text', value: 'Password'}, text: '***'},
      {kind: 'type', selector: {by: 'text', value: 'Username'}, text: '***'},
    ]);
    // No raw text anywhere in the output — not in steps, not in warnings.
    expect(JSON.stringify({steps, warnings})).not.toContain('hunter2');
    expect(JSON.stringify({steps, warnings})).not.toContain('alice');
    expect(warnings).toHaveLength(2);
    expect(warnings[0]).toContain('***');
  });

  it('falls back to a node-id selector for set_text without a label', () => {
    const {steps} = convertRecordedEvents([
      {t: 0, type: 'set_text', nodeId: 7, text: '***'},
    ]);
    expect(steps).toEqual([
      {kind: 'type', selector: {by: 'id', value: '7'}, text: '***'},
    ]);
  });

  it('maps scroll events and compacts consecutive same-direction scroll spam', () => {
    const {steps, warnings} = convertRecordedEvents([
      {t: 0, type: 'scroll', nodeId: 3, direction: 'forward'},
      {t: 50, type: 'scroll', nodeId: 3, direction: 'forward'},
      {t: 100, type: 'scroll', nodeId: 3, direction: 'forward'},
      {t: 200, type: 'scroll', nodeId: 3, direction: 'backward'},
      {t: 250, type: 'tap_node', nodeId: 4, label: 'OK'},
    ]);
    expect(steps).toEqual([
      {kind: 'scroll', direction: 'forward'},
      {kind: 'scroll', direction: 'backward'},
      {kind: 'tap', selector: {by: 'text', value: 'OK'}},
    ]);
    expect(warnings).toEqual([]);
  });

  it('maps back, home, wait, and open_app events', () => {
    const {steps} = convertRecordedEvents([
      {t: 0, type: 'back'},
      {t: 10, type: 'home'},
      {t: 20, type: 'wait', ms: 1500},
      {t: 30, type: 'open_app', packageName: 'com.example.app'},
    ]);
    expect(steps).toEqual([
      {kind: 'back'},
      {kind: 'home'},
      {kind: 'wait', ms: 1500},
      {kind: 'openApp', packageName: 'com.example.app'},
    ]);
  });

  it('skips a tap without a label and warns instead of guessing', () => {
    const {steps, warnings} = convertRecordedEvents([
      {t: 0, type: 'tap_node', nodeId: 12},
    ]);
    expect(steps).toEqual([]);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('skipped');
  });

  it('warns on unsupported event types without failing', () => {
    const {steps, warnings} = convertRecordedEvents([
      {t: 0, type: 'mystery_gesture', nodeId: 1},
      {t: 10, type: 'tap_node', nodeId: 2, label: 'OK'},
    ]);
    expect(steps).toEqual([{kind: 'tap', selector: {by: 'text', value: 'OK'}}]);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('mystery_gesture');
  });

  it('returns empty steps for empty input', () => {
    expect(convertRecordedEvents([])).toEqual({steps: [], warnings: []});
  });
});

describe('start/stopRoutineRecording', () => {
  it('delegates to the bridge and converts the stopped events', async () => {
    const calls: string[] = [];
    const bridge = {
      startRecording: async () => {
        calls.push('start');
      },
      stopRecording: async (): Promise<RecordedEvent[]> => {
        calls.push('stop');
        return [{t: 0, type: 'tap_node', nodeId: 1, label: 'Go'}];
      },
    };
    await startRoutineRecording(bridge);
    const conversion = await stopRoutineRecording(bridge);
    expect(calls).toEqual(['start', 'stop']);
    expect(conversion.steps).toEqual([
      {kind: 'tap', selector: {by: 'text', value: 'Go'}},
    ]);
  });
});
