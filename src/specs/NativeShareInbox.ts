import type {TurboModule} from 'react-native';
import {TurboModuleRegistry} from 'react-native';
export interface Spec extends TurboModule {
  readImageText(id: string): Promise<string>;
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
  draftCalendarEvent(title: string, startsAt: number): Promise<void>;
  dismissShare(id: string): Promise<void>;
}
export default TurboModuleRegistry.get<Spec>('ShareInbox');
