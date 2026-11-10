/**
 * Lane A — recorder: capture real user gestures and convert them into
 * RoutineStep[] drafts.
 *
 * Play-compliance: recording only observes what the USER does — it never
 * plans or synthesizes behavior. Conversion is a fixed, deterministic
 * mapping (see convertRecordedEvents); anything ambiguous is skipped with a
 * warning the UI must surface.
 *
 * Privacy: typed text is NEVER captured raw. The native side masks password
 * fields as "***", and the mapping below emits the "***" placeholder for
 * every set_text event regardless of what the event carries, so a native
 * regression can never leak the user's input into a stored routine.
 */
import {RecordedEvent, RoutineStep, TYPED_TEXT_PLACEHOLDER} from './types';

export interface RecordingConversion {
  steps: RoutineStep[];
  /**
   * Human-readable notes the UI must show before save: skipped events,
   * masked text that needs replacing, etc.
   */
  warnings: string[];
}

/**
 * Collapse runs of consecutive same-direction scroll events into one —
 * mirrors the native "drop redundant scroll spam" compaction.
 */
function compactScrollSpam(events: RecordedEvent[]): RecordedEvent[] {
  const out: RecordedEvent[] = [];
  for (const event of events) {
    const prev = out[out.length - 1];
    if (
      event.type === 'scroll' &&
      prev &&
      prev.type === 'scroll' &&
      (prev.direction ?? 'forward') === (event.direction ?? 'forward')
    ) {
      continue;
    }
    out.push(event);
  }
  return out;
}

/**
 * Deterministic mapping from recorded events to routine steps.
 * Unknown event types are skipped with a warning — never guessed.
 */
export function convertRecordedEvents(
  events: RecordedEvent[],
): RecordingConversion {
  const steps: RoutineStep[] = [];
  const warnings: string[] = [];

  for (const event of compactScrollSpam(events)) {
    const n = steps.length + 1;
    switch (event.type) {
      case 'tap_node': {
        if (event.label) {
          steps.push({
            kind: 'tap',
            selector: {by: 'text', value: event.label},
          });
        } else {
          warnings.push(
            'A tap without a text label was skipped — re-add it manually as a tap step.',
          );
        }
        break;
      }
      case 'set_text': {
        // Always emit the placeholder, never event.text: even non-password
        // input is the user's private data and must not be persisted.
        const selector = event.label
          ? {by: 'text' as const, value: event.label}
          : event.nodeId !== undefined
            ? {by: 'id' as const, value: String(event.nodeId)}
            : null;
        if (!selector) {
          warnings.push(
            'A text-entry event without a target label was skipped — re-add it manually as a type step.',
          );
          break;
        }
        steps.push({
          kind: 'type',
          selector,
          text: TYPED_TEXT_PLACEHOLDER,
        });
        warnings.push(
          `Step ${n} types text: replace "${TYPED_TEXT_PLACEHOLDER}" with the text to type before running.`,
        );
        break;
      }
      case 'scroll': {
        steps.push({
          kind: 'scroll',
          direction: event.direction ?? 'forward',
        });
        break;
      }
      case 'back': {
        steps.push({kind: 'back'});
        break;
      }
      case 'home': {
        steps.push({kind: 'home'});
        break;
      }
      case 'wait': {
        steps.push({kind: 'wait', ms: event.ms ?? 1000});
        break;
      }
      case 'open_app': {
        if (event.packageName) {
          steps.push({kind: 'openApp', packageName: event.packageName});
        } else {
          warnings.push(
            'An app-open event without a package name was skipped.',
          );
        }
        break;
      }
      default: {
        warnings.push(
          `An event of type "${event.type}" is not supported and was skipped.`,
        );
        break;
      }
    }
  }

  return {steps, warnings};
}

/** Minimal bridge surface the recorder needs (structural). */
export interface RecorderBridge {
  startRecording(): Promise<void> | void;
  stopRecording(): Promise<RecordedEvent[]>;
}

export async function startRoutineRecording(
  bridge: RecorderBridge,
): Promise<void> {
  await bridge.startRecording();
}

export async function stopRoutineRecording(
  bridge: RecorderBridge,
): Promise<RecordingConversion> {
  const events = await bridge.stopRecording();
  return convertRecordedEvents(events);
}
