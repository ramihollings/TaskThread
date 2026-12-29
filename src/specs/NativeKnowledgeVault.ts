import type {TurboModule} from 'react-native';
import {TurboModuleRegistry} from 'react-native';
export interface Spec extends TurboModule {
  cloudRead(
    url: string,
    username: string,
    password: string,
    passphrase: string,
  ): Promise<string>;
  cloudWrite(
    url: string,
    username: string,
    password: string,
    passphrase: string,
    etag: string,
    payload: string,
  ): Promise<boolean>;
  cloudCancel(): Promise<boolean>;
  page(section: string, after: number): Promise<string>;
  commit(changes: string): Promise<boolean>;
  matches(words: string): Promise<string>;
  encryptArchive(payload: string, passphrase: string): Promise<string>;
  decryptArchive(uri: string, passphrase: string): Promise<string>;
}
export default TurboModuleRegistry.get<Spec>('KnowledgeVault');
