import {v4 as uuid} from 'uuid';
import {
  evidencePrompt,
  validateEvidence,
} from '../../firebase/functions/src/evidenceProtocol';
import {withContentRequest} from './privacy/contentPolicy';
import NativeEvidencePlayer from '../specs/NativeEvidencePlayer';
import {serverStore} from '../store/ServerStore';

// Only use the official device connection the user explicitly chose. A
// compatible endpoint or the model currently selected for chat is unrelated.
export function personalConnection() {
  return serverStore.servers.find(
    s => s.name === 'OpenAI' && s.url === 'https://api.openai.com',
  )?.id;
}

export function personalReview(
  serverId: string,
  terms: string[],
  video: string | undefined,
  image: string | undefined,
  parent: AbortSignal,
) {
  return withContentRequest(
    'Personal OpenAI review',
    async signal => {
      const bridge = NativeEvidencePlayer;
      if (
        !bridge?.analyzePersonal ||
        personalConnection() !== serverId ||
        (terms.length ? !image : !video) ||
        terms.length > 20 ||
        terms.join('\n').length > 2000
      )
        throw new Error('Invalid review');
      const key = await serverStore.getApiKey(serverId);
      if (!key || personalConnection() !== serverId)
        throw Object.assign(new Error('Reconnect OpenAI'), {
          code: 'E_OPENAI_401',
        });
      if (signal.aborted) throw new Error('Cancelled');
      const operation = uuid();
      const cancel = () => {
        bridge.cancelPersonal(operation).catch(() => {});
      };
      signal.addEventListener('abort', cancel);
      try {
        // Only the native module opens the snapshots and fills these slots.
        const media = {imageUrl: image ? 'selected' : undefined};
        const prompt = evidencePrompt(
          media,
          terms,
          video ? 'selected' : undefined,
        );
        const {durationMs, file, response} = JSON.parse(
          await bridge.analyzePersonal(
            operation,
            key,
            video ?? '',
            image ?? '',
            JSON.stringify(prompt),
          ),
        );
        if (
          Boolean(video) !== Boolean(file) ||
          (video && !(durationMs > 0 && durationMs <= 30000))
        )
          throw new Error('Incomplete review');
        return validateEvidence(response, {...media, durationMs}, terms, file);
      } finally {
        signal.removeEventListener('abort', cancel);
      }
    },
    parent,
  );
}

export function personalError(error: unknown) {
  switch ((error as {code?: string})?.code) {
    case 'E_OPENAI_401':
      return 'Reconnect your OpenAI key in Settings.';
    case 'E_OPENAI_403':
    case 'E_OPENAI_404':
      return 'Check your OpenAI project’s access to GPT-6.3 Astra and file tools.';
    case 'E_OPENAI_429':
      return 'Check your OpenAI spend limit, credits or rate limit before retrying.';
    case 'E_MEDIA':
      return 'Choose a supported image or a narrated MP4 up to 30 seconds and 1080p.';
    case 'E_CLEANUP':
      return 'Clip deletion could not be verified. The upload has a one-hour expiry.';
    default:
      return 'Review incomplete. Check your OpenAI activity before retrying.';
  }
}
