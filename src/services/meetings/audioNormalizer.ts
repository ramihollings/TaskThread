import NativeAudioNormalizer from '../../specs/NativeAudioNormalizer';

export type NormalizedAudio = {segments: string[]; durationMs: number};

function nativeNormalizer() {
  if (!NativeAudioNormalizer) {
    throw new Error(
      'Audio import is unavailable in this build. Install a build with the native audio normalizer.',
    );
  }
  return NativeAudioNormalizer;
}

/** Decodes local audio into app-owned, mono 16kHz PCM16 WAV segments. */
export async function normalizeAudio(
  inputPath: string,
  outputDirectory: string,
  operationId: string,
): Promise<NormalizedAudio> {
  return nativeNormalizer().normalizeAudio(
    inputPath,
    outputDirectory,
    operationId,
  );
}

/** Resolves once the running operation has stopped and removed its partial files. */
export async function cancelAudioNormalization(
  operationId: string,
): Promise<void> {
  await nativeNormalizer().cancelAudioNormalization(operationId);
}
