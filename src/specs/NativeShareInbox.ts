import type {TurboModule} from 'react-native';
import {TurboModuleRegistry} from 'react-native';
export interface Spec extends TurboModule {
  readImageText(id: string): Promise<string>;
  saveKnotPreview(
    id: string,
    noteId: string,
    approved: string,
  ): Promise<string>;
  listKnotPreviews(): Promise<{id: string; uri: string}[]>;
  knotPreviewLayout(noteId: string): Promise<string>;
  removeKnotPreview(noteId: string): Promise<void>;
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
