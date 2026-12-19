import {pick, types} from '@react-native-documents/picker';
import {previewFile, type Intake} from './intake';

/** The picker grant is temporary. Never retain or show the provider URI. */
export async function pickIntakeFile(
  signal: AbortSignal,
): Promise<Intake | undefined> {
  if (signal.aborted) return;
  let chosen;
  try {
    [chosen] = await pick({type: types.allFiles, allowMultiSelection: false});
  } catch (error) {
    const code = (error as {code?: string})?.code;
    if (
      signal.aborted ||
      code === 'OPERATION_CANCELED' ||
      code === 'DOCUMENT_PICKER_CANCELED'
    )
      return;
    throw Error('Couldn’t open the file picker. Try again.');
  }
  if (!chosen || signal.aborted) return;
  try {
    const review = await previewFile(chosen, signal);
    return signal.aborted ? undefined : review;
  } catch (error) {
    if (!signal.aborted) throw error;
  }
}
