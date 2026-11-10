import type {ScreenState} from './bridge';
import type {PhoneAgentAction} from './PhoneAgentSession';

/**
 * Lane B — plain-language action labels (SIDELOAD-ONLY).
 *
 * Maps a model-proposed action to the short human sentence the UI shows
 * in the step log and confirmation surfaces, so the user can follow what
 * the agent is about to do without reading raw JSON action names.
 */

// CI bundle-grep marker: a literal runtime string (Hermes can DCE
// pure-comment literals). If `phoneAgent/` appears in a prod Play APK's
// index.android.bundle, the __PHONE_AGENT__ gate has been violated.
export const PHONE_AGENT_LABELS_MARKER = 'phoneAgent/labels';

/** Tiny friendly-name map for well-known packages (open_app labels). */
const KNOWN_APP_NAMES: Record<string, string> = {
  'com.android.settings': 'Settings',
  'com.android.chrome': 'Chrome',
  'com.google.android.gm': 'Gmail',
  'com.google.android.apps.messaging': 'Messages',
  'com.android.messaging': 'Messages',
  'com.android.dialer': 'Phone',
  'com.google.android.dialer': 'Phone',
  'com.android.camera2': 'Camera',
  'com.google.android.GoogleCamera': 'Camera',
  'com.google.android.apps.photos': 'Photos',
  'com.google.android.apps.maps': 'Maps',
  'com.google.android.youtube': 'YouTube',
  'com.whatsapp': 'WhatsApp',
};

function truncateLabel(s: string, max: number): string {
  return s.length > max ? s.slice(0, max - 1) + '…' : s;
}

/** Display label of a node: its text, else its content description. */
function nodeLabel(
  state: ScreenState | null | undefined,
  nodeId: number | undefined,
): string | null {
  if (!state || typeof nodeId !== 'number') {
    return null;
  }
  const node = state.nodes?.find(n => n.id === nodeId);
  if (!node) {
    return null;
  }
  const label = (node.text ?? '').trim() || (node.contentDesc ?? '').trim();
  return label || null;
}

function isPasswordNode(
  state: ScreenState | null | undefined,
  nodeId: number | undefined,
): boolean {
  if (!state || typeof nodeId !== 'number') {
    return false;
  }
  return state.nodes?.find(n => n.id === nodeId)?.password === true;
}

/**
 * Plain human text for one action, resolved against the screen state the
 * action was proposed on (node labels come from `state`; pass null when
 * no state is available and the label falls back to element ids).
 *
 * Privacy rule: the typed text is NEVER included for password nodes.
 */
export function actionLabel(
  action: PhoneAgentAction,
  state?: ScreenState | null,
): string {
  switch (action.action) {
    case 'tap_index': {
      const label = nodeLabel(state, action.nodeId);
      if (label) {
        return `Tap "${truncateLabel(label, 40)}"`;
      }
      return typeof action.nodeId === 'number'
        ? `Tap element ${action.nodeId}`
        : 'Tap element';
    }
    case 'tap_xy':
      return `Tap at (${action.x ?? '?'}, ${action.y ?? '?'})`;
    case 'type': {
      const label = nodeLabel(state, action.nodeId);
      const target =
        label !== null
          ? `"${truncateLabel(label, 40)}"`
          : typeof action.nodeId === 'number'
            ? `element ${action.nodeId}`
            : 'field';
      const text = (action.text ?? '').trim();
      // Never reveal what is being typed into a password field.
      if (text && !isPasswordNode(state, action.nodeId)) {
        return `Type "${truncateLabel(text, 24)}" into ${target}`;
      }
      return `Type into ${target}`;
    }
    case 'scroll': {
      const dirWord = action.direction === 'backward' ? 'up' : 'down';
      const label = nodeLabel(state, action.nodeId);
      return label
        ? `Scroll ${dirWord} in "${truncateLabel(label, 40)}"`
        : `Scroll ${dirWord}`;
    }
    case 'back':
      return 'Go back';
    case 'home':
      return 'Go to home screen';
    case 'open_app': {
      const pkg = action.packageName ?? '';
      const friendly = KNOWN_APP_NAMES[pkg];
      return friendly ? `Open ${friendly}` : `Open ${pkg}`;
    }
    case 'ask_approval':
    case 'ask_choice':
      return `Ask: ${action.question ?? ''}`;
    case 'done':
      return 'Finish';
    default:
      return String((action as PhoneAgentAction).action);
  }
}
