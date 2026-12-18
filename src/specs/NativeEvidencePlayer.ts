import type {TurboModule} from 'react-native';
import {TurboModuleRegistry} from 'react-native';

export interface Spec extends TurboModule {
  analyzePersonal(
    operation: string,
    apiKey: string,
    videoId: string,
    imageId: string,
    request: string,
  ): Promise<string>;
  cancelPersonal(operation: string): Promise<void>;
  speakSample(take: string): Promise<void>;
  stopSampleVoice(): void;
  playSample(take: string, startMs: number): Promise<void>;
  play(id: string, startMs: number): Promise<void>;
}

export default TurboModuleRegistry.get<Spec>('EvidencePlayer');
