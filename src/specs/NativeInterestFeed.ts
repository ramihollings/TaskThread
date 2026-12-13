import type {TurboModule} from 'react-native';
import {TurboModuleRegistry} from 'react-native';

export interface Spec extends TurboModule {
  read(id: string, url: string, image: boolean): Promise<string>;
  cancel(id: string): void;
}

export default TurboModuleRegistry.get<Spec>('InterestFeed');
