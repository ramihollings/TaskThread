import type {TurboModule} from 'react-native';
import {TurboModuleRegistry} from 'react-native';

export interface Spec extends TurboModule {
  normalizeAudio(
    inputPath: string,
    outputDirectory: string,
    operationId: string,
  ): Promise<{segments: string[]; durationMs: number}>;
  cancelAudioNormalization(operationId: string): Promise<void>;
}

// Optional: opening Capture must also work on builds without the native importer.
export default TurboModuleRegistry.get<Spec>('AudioNormalizer');
