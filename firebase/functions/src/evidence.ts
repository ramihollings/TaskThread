import {imageSize} from 'image-size';
import {BufferSource, Input, MP4} from 'mediabunny';
import {AgreementError} from './agreements';

import {
  evidencePrompt,
  validateEvidence,
  requireProof,
  type ResponseData,
} from './evidenceProtocol';
export {
  EVIDENCE_MODEL,
  evidencePrompt,
  validateEvidence,
} from './evidenceProtocol';

function requireMedia(ok: unknown): asserts ok {
  if (!ok)
    throw new AgreementError(400, 'Check the selected files and permission.');
}
function decode(value: unknown, mb: number) {
  requireMedia(
    typeof value === 'string' &&
      value.length > 0 &&
      value.length <= Math.ceil((mb * 1024 * 1024) / 3) * 4,
  );
  const bytes = Buffer.from(value, 'base64');
  requireMedia(
    bytes.length <= mb * 1024 * 1024 && bytes.toString('base64') === value,
  );
  return bytes;
}

// Inspect the actual file, never the picker MIME type or client duration.
// The pilot accepts a single narrated track and a single video track.
export async function inspectEvidence(image?: unknown, video?: unknown) {
  let imageUrl: string | undefined;
  let clip: Blob | undefined;
  let durationMs = 0;
  try {
    requireMedia(image !== undefined || video !== undefined);
    if (image !== undefined) {
      const bytes = decode(image, 2);
      const {width, height, type} = imageSize(bytes);
      requireMedia(
        (type === 'png' || type === 'jpg') &&
          width > 0 &&
          height > 0 &&
          width <= 4096 &&
          height <= 4096 &&
          width * height <= 12000000,
      );
      imageUrl =
        'data:image/' + (type === 'jpg' ? 'jpeg' : 'png') + ';base64,' + image;
    }
    if (video !== undefined) {
      const bytes = decode(video, 6);
      requireMedia(bytes.toString('ascii', 4, 8) === 'ftyp');
      const input = new Input({
        formats: [MP4],
        source: new BufferSource(bytes),
      });
      try {
        const picture = await input.getPrimaryVideoTrack();
        const sound = await input.getPrimaryAudioTrack();
        requireMedia(
          picture && sound && (await input.getTracks()).length === 2,
        );
        requireMedia(
          (await picture.getDisplayWidth()) *
            (await picture.getDisplayHeight()) <=
            1920 * 1080,
        );
        for (const track of [picture, sound]) {
          const seconds = await track.computeDuration();
          requireMedia(seconds > 0 && seconds <= 30);
          durationMs = Math.max(durationMs, Math.ceil(seconds * 1000));
        }
      } finally {
        input.dispose();
      }
      clip = new Blob([new Uint8Array(bytes)], {type: 'video/mp4'});
    }
  } catch {
    throw new AgreementError(
      400,
      'Choose a supported image or short narrated MP4.',
    );
  }
  return {imageUrl, clip, durationMs};
}
type Media = Awaited<ReturnType<typeof inspectEvidence>>;
// Keep credentials and temporary IDs inside this call. There are no redirects,
// automatic retries, client-selected URLs or background work.
export type EvidenceTarget =
  string | {project: string; token: () => Promise<string>};

export async function analyzeEvidence(
  target: EvidenceTarget,
  media: Media,
  terms: string[],
  signal: AbortSignal,
  send: typeof fetch = fetch,
) {
  let base = 'https://api.openai.com/v1/';
  let key: string;
  if (typeof target === 'string') {
    key = target;
  } else {
    // The Google partner route supports inline images, without the hosted
    // Files API or video_read. Never forward a Google token to another host.
    requireMedia(!media.clip && media.imageUrl && terms.length);
    requireProof(/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(target.project));
    base =
      'https://aiplatform.googleapis.com/v1/projects/' +
      target.project +
      '/locations/global/publishers/openai/v1/';
    key = await target.token();
  }
  requireProof(key);
  signal.throwIfAborted();
  const request = async (path: string, options: RequestInit) => {
    const response = await send(base + path, {
      signal,
      ...options,
      redirect: 'error',
      headers: {Authorization: 'Bearer ' + key, ...options.headers},
    });
    requireProof(response.ok);
    return response.json();
  };
  let file: string | undefined;
  try {
    if (media.clip) {
      const form = new FormData();
      form.set('purpose', 'user_data');
      form.set('expires_after[anchor]', 'created_at');
      form.set('expires_after[seconds]', '3600');
      form.set('file', media.clip, 'review.mp4');
      const uploaded = await request('files', {method: 'POST', body: form});
      requireProof(
        typeof uploaded?.id === 'string' &&
          /^file-[a-zA-Z0-9_-]{1,128}$/.test(uploaded.id),
      );
      file = uploaded.id;
    }
    signal.throwIfAborted();
    const data: ResponseData = await request('responses', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(evidencePrompt(media, terms, file)),
    });
    const result = validateEvidence(data, media, terms, file);
    return {result, usage: data.usage};
  } catch {
    throw new AgreementError(
      502,
      'Analysis incomplete. Your manual review is still available.',
    );
  } finally {
    if (file) {
      try {
        // Use a fresh signal so cancelling analysis never cancels cleanup.
        const deletion = await request('files/' + file, {
          method: 'DELETE',
          signal: AbortSignal.timeout(5000),
        });
        requireProof(deletion?.deleted === true && deletion.id === file);
      } catch {
        throw new AgreementError(
          503,
          'Deletion unverified. The uploaded file has a one-hour expiry.',
        );
      }
    }
  }
}
