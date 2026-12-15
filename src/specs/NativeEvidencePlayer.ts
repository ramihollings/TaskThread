import type {TurboModule} from 'react-native';
import {TurboModuleRegistry} from 'react-native';

export interface Spec extends TurboModule {
  playSample(take: string, startMs: number): Promise<void>;
  play(id: string, startMs: number): Promise<void>;
}

export default TurboModuleRegistry.get<Spec>('EvidencePlayer');
