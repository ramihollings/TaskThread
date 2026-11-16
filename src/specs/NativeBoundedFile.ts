import type {TurboModule} from 'react-native';
import {TurboModuleRegistry} from 'react-native';
export interface Spec extends TurboModule {
  copyFile(
    source: string,
    destination: string,
    maxBytes: number,
    operationId: string,
  ): Promise<number>;
  cancelCopy(operationId: string): Promise<void>;
}
export default TurboModuleRegistry.get<Spec>('BoundedFile');
