import type {TurboModule} from 'react-native';
import {TurboModuleRegistry} from 'react-native';
export interface Spec extends TurboModule {
  extractPdf(
    path: string,
    operationId: string,
  ): Promise<{pages: {page: number; text: string}[]}>;
  cancelExtraction(operationId: string): Promise<void>;
}
// Missing native support is an explicit import error, never fake extracted text.
export default TurboModuleRegistry.get<Spec>('DocumentExtractor');
