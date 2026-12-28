import {computed, observable, runInAction} from 'mobx';
import {z} from 'zod';
import native from '../../specs/NativeShareInbox';

// Files remain private to this device. Never put a path, pixels or OCR metadata
// into a note, sync payload, chat context or agent export.
const previews = observable.map<string, string>();
export const previewIndex = computed(() => new Map(previews));
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
let loading: Promise<void> | undefined;

const localImage = (id: string, uri: string) =>
  uuid.test(id) &&
  uri.startsWith('file:///') &&
  uri.endsWith('/knot-previews/' + id + '/preview.jpg');

export function loadKnotPreviews() {
  if (!native?.listKnotPreviews) return Promise.resolve();
  return (loading ??= native
    .listKnotPreviews()
    .then(items => {
      runInAction(() => {
        for (const {id, uri} of items) {
          if (localImage(id, uri)) previews.set(id, uri);
        }
      });
    })
    .catch(error => {
      loading = undefined;
      throw error;
    }));
}

export function knotPreviewUri(id: string) {
  return previews.get(id);
}

export async function removeKnotPreview(id: string) {
  if (!uuid.test(id) || !native?.removeKnotPreview) return;
  await native.removeKnotPreview(id);
  runInAction(() => {
    previews.delete(id);
  });
}

// Called only after the complete Notebook has loaded. Never prune against
// a paginated, not-yet-loaded or failed result.
export async function pruneKnotPreviews(noteIds: string[]) {
  await loadKnotPreviews();
  const active = new Set(noteIds);
  for (const id of [...previews.keys()]) {
    if (!active.has(id)) await removeKnotPreview(id);
  }
}

export async function keepKnotPreview(
  shareId: string,
  noteId: string,
  approved: string,
  commit: () => Promise<unknown>,
) {
  if (!native?.saveKnotPreview || !uuid.test(shareId) || !uuid.test(noteId))
    throw new Error('Image previews are unavailable. Choose text only.');
  await loadKnotPreviews();
  const uri = await native.saveKnotPreview(shareId, noteId, approved);
  try {
    if (!localImage(noteId, uri)) throw new Error('Invalid local image.');
    await commit();
    runInAction(() => {
      previews.set(noteId, uri);
    });
  } catch (e) {
    await removeKnotPreview(noteId);
    throw e;
  }
}

const size = z.number().int().positive().max(16384);
const position = z.number().int().nonnegative();
const layout = z.object({
  width: size,
  height: size,
  boxes: z
    .array(z.tuple([z.string().max(64), position, position, size, size]))
    .max(2000),
});
export type Layout = z.infer<typeof layout>;

export async function previewLayout(id: string): Promise<Layout | undefined> {
  if (!previews.has(id) || !native?.knotPreviewLayout) return;
  return layout.parse(JSON.parse(await native.knotPreviewLayout(id)));
}

export function matchedRegions({boxes, width, height}: Layout, query: string) {
  const terms = new Set(query.toLowerCase().match(/[\p{L}\p{N}]+/gu));
  return boxes
    .filter(
      ([term, x, y, w, h]) =>
        terms.has(term) && x + w <= width && y + h <= height,
    )
    .slice(0, 24);
}
