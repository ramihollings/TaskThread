import type {TurboModule} from 'react-native';
import {TurboModuleRegistry} from 'react-native';
export interface Spec extends TurboModule {
  getPendingShares(): Promise<
    {
      id: string;
      kind: string;
      name: string;
      uri: string;
      text: string;
      type: string;
      size: number;
      error: string;
    }[]
  >;
  dismissShare(id: string): Promise<void>;
}
export default TurboModuleRegistry.get<Spec>('ShareInbox');
