import {saveDocuments} from '@react-native-documents/picker';
import * as fs from '@dr.pogodin/react-native-fs';
import {v4 as uuid} from 'uuid';
import type {Snapshot} from '../interests/snapshot';

// Build a readable copy from an explicit allowlist. Feed subscriptions,
// image URLs, sync metadata, private questions and unsaved stories stay out.
export async function exportNotebook({
  notes,
  saved,
}: Pick<Snapshot, 'notes' | 'saved'>) {
  const filename = 'Task-Thread-Notebook.txt';
  const path = fs.CachesDirectoryPath + '/' + uuid() + '.txt';
  const text = [
    'Task Thread · Notebook',
    ...notes.map(
      n => 'Note · ' + new Date(n.updated).toLocaleDateString() + '\n' + n.text,
    ),
    ...saved.map(s =>
      [s.title, s.source.name, s.summary, s.url].filter(Boolean).join('\n'),
    ),
  ].join('\n\n');
  try {
    await fs.writeFile(path, text, 'utf8');
    const [file] = await saveDocuments({
      sourceUris: [encodeURI('file://' + path)],
      fileName: filename,
      mimeType: 'text/plain',
    });
    if (!file?.uri || file.error) throw Error('Export failed');
    return true;
  } catch (e) {
    const code = (e as {code?: string})?.code;
    if (code === 'OPERATION_CANCELED' || code === 'DOCUMENT_PICKER_CANCELED')
      return false;
    throw e;
  } finally {
    await fs.unlink(path).catch(() => {});
  }
}
