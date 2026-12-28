import type {TurboModule} from 'react-native';
import {TurboModuleRegistry} from 'react-native';
export interface Spec extends TurboModule {
  page(section: string, after: number): Promise<string>;
  commit(changes: string): Promise<boolean>;
  matches(words: string): Promise<string>;
  encryptArchive(payload: string, passphrase: string): Promise<string>;
  decryptArchive(uri: string, passphrase: string): Promise<string>;
}
export default TurboModuleRegistry.get<Spec>('KnowledgeVault');
