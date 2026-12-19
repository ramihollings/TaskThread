import {saveDocuments} from '@react-native-documents/picker';
import * as fs from '@dr.pogodin/react-native-fs';
import {v4 as uuid} from 'uuid';
import type {Snapshot} from '../interests/snapshot';
import type {Source} from './privateRecall';
import {formatTaskDueDate} from '../workspace/taskDates';

// Build a readable copy from an explicit allowlist. Feed subscriptions,
// image URLs, sync metadata, private questions and unsaved stories stay out.
export async function exportNotebook({
  notes,
  saved,
}: Pick<Snapshot, 'notes' | 'saved'>) {
  const text = [
    'Task Thread · Notebook',
    ...notes.map(
      n => 'Note · ' + new Date(n.updated).toLocaleDateString() + '\n' + n.text,
    ),
    ...saved.map(s =>
      [s.title, s.source.name, s.summary, s.url].filter(Boolean).join('\n'),
    ),
  ].join('\n\n');
  return saveCopy(text, 'Task-Thread-Notebook.txt', 'text/plain');
}

// Preview and export are intentionally the same projection. Source.item can
// contain whole documents, local IDs, URLs and an owner record. Never spread it.
type Selection = Source & {needsReview?: true};
export function agentExcerpt({item, excerpt, page, needsReview}: Selection) {
  if (
    !['Note', 'Story', 'Task', 'Document'].includes(item.kind) ||
    !excerpt.trim() ||
    excerpt.length > 360 ||
    (item.kind === 'Document' &&
      (!Number.isSafeInteger(page) || !page || page < 1))
  ) {
    throw Error('Unsupported source');
  }
  const date = item.updated > 0 ? formatTaskDueDate(item.updated) : '';
  return {
    kind: item.kind,
    ...(date ? {date} : {}),
    ...(item.kind === 'Document' ? {page} : {}),
    excerpt,
    ...(needsReview === true ? {needsReview: true} : {}),
  };
}

export function exportForAgent(selected: Selection[]) {
  if (!selected.length || selected.length > 5)
    throw Error('Select one to five sources');
  const content = JSON.stringify(
    {format: 'task-thread.knowledge.v1', entries: selected.map(agentExcerpt)},
    null,
    2,
  );
  return saveCopy(content, 'Task-Thread-Knowledge.json', 'application/json');
}

async function saveCopy(text: string, filename: string, mimeType: string) {
  const path =
    fs.CachesDirectoryPath +
    '/' +
    uuid() +
    (mimeType === 'text/plain' ? '.txt' : '.json');
  try {
    await fs.writeFile(path, text, 'utf8');
    const [file] = await saveDocuments({
      sourceUris: [encodeURI('file://' + path)],
      fileName: filename,
      mimeType,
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
