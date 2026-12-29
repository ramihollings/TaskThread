import type {TurboModule} from 'react-native';
import {TurboModuleRegistry} from 'react-native';

export interface Spec extends TurboModule {
  read(id: string, url: string, image: boolean): Promise<string>;
  requestComposio(
    id: string,
    url: string,
    method: string,
    body: string,
    key: string,
  ): Promise<{status: number; text: string}>;
  requestConnectLink(
    id: string,
    url: string,
    body: string,
    code: string,
  ): Promise<{status: number; text: string}>;
  readMcp(
    id: string,
    url: string,
    body: string,
    authorization: string,
    session: string,
    version: string,
  ): Promise<{status: number; type: string; session: string; text: string}>;
  setScheduled(urls: string[]): Promise<boolean>;
  scheduled(): Promise<string[]>;
  cached(url: string): Promise<{xml: string; at: number}>;
  cancel(id: string): void;
}

export default TurboModuleRegistry.get<Spec>('InterestFeed');
