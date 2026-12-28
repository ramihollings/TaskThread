import AsyncStorage from '@react-native-async-storage/async-storage';
import vault from '../../specs/NativeKnowledgeVault';

type Section = 'book' | 'reading';
type Row = {id?: string; url?: string};
type Data = {notes?: Row[]; saved?: Row[]; copies?: Row[]};
type Patch = {
  section: Section;
  put: [string, string][];
  remove: string[];
  count: number;
};
export const indexed = !!vault;

const ref = (type: keyof Data, item: Row) => {
  const id = type === 'saved' ? item.url : item.id;
  if (!id) throw Error('Missing library ID');
  return {notes: 'Note:', saved: 'Story:', copies: 'Copy:'}[type] + id;
};

function records(data: Data, section: Section) {
  const rows = new Map<string, Row | string>();
  const meta = {...data};
  for (const type of fields(section)) {
    const list = data[type];
    if (!Array.isArray(list)) throw Error('Missing library records');
    const keys = list.map(item => {
      const key = ref(type, item);
      if (rows.has(key)) throw Error('Duplicate library record');
      rows.set(key, item);
      return key;
    });
    Object.assign(meta, {[type]: keys});
  }
  // Even large ordering lists, reading marks and feed metadata fit CursorWindow.
  // JSON encoding the slices preserves Unicode at a split surrogate pair.
  const raw = JSON.stringify(meta);
  for (let i = 0; i < raw.length; i += 65536)
    rows.set('meta:' + i / 65536, raw.slice(i, i + 65536));
  return rows;
}
const fields = (section: Section): (keyof Data)[] =>
  section === 'book' ? ['notes', 'saved'] : ['copies'];

export function patch(
  section: Section,
  previous: Data | undefined,
  next: Data,
): Patch {
  const old = previous ? records(previous, section) : new Map();
  const rows = records(next, section);
  const put: Patch['put'] = [];
  for (const [key, row] of rows) {
    if (old.get(key) !== row) put.push([key, JSON.stringify(row)]);
    old.delete(key);
  }
  return {section, put, remove: [...old.keys()], count: rows.size};
}

export async function commit(...changes: Patch[]) {
  if (!vault || !(await vault.commit(JSON.stringify(changes))))
    throw Error('Library write failed');
}

async function read(section: Section) {
  const rows = new Map<string, string>();
  let after = 0;
  for (;;) {
    const page: [number, string, string][] = JSON.parse(
      await vault!.page(section, after),
    );
    if (!page.length) break;
    for (const [id, key, raw] of page) {
      if (id <= after || rows.has(key)) throw Error('Damaged library');
      rows.set(key, raw);
      after = id;
    }
  }
  if (!rows.size) return;
  const chunks: string[] = [];
  while (rows.has('meta:' + chunks.length)) {
    const key = 'meta:' + chunks.length;
    chunks.push(JSON.parse(rows.get(key)!));
    rows.delete(key);
  }
  const data = JSON.parse(chunks.join(''));
  for (const type of fields(section)) {
    data[type] = data[type].map((key: string) => {
      const item = JSON.parse(rows.get(key)!);
      if (ref(type, item) !== key) throw Error('Damaged record');
      rows.delete(key);
      return item;
    });
  }
  if (rows.size) throw Error('Unreferenced library records');
  return data;
}

// Keep the original until a transaction has committed AND been read back.
// Never interpret a read failure as an empty collection.
export async function loadRows<T extends Data>(
  section: Section,
  key: string,
  empty: T,
  validate: (value: unknown) => T,
): Promise<T> {
  const existing = vault && (await read(section));
  const legacy = await AsyncStorage.getItem(key);
  if (existing && legacy == null) return validate(existing);
  const data = legacy == null ? empty : validate(JSON.parse(legacy));
  if (vault) {
    if (!existing) await commit(patch(section, undefined, data));
    // A restart can land between commit, verification and retiring the old row.
    // Verify on every retry and block modifications until retirement succeeds.
    const check = validate(existing ?? (await read(section)));
    if (JSON.stringify(check) !== JSON.stringify(data))
      throw Error('Migration verification failed');
    if (legacy != null) await AsyncStorage.removeItem(key);
  }
  return data;
}

export async function saveRows(
  section: Section,
  key: string,
  previous: Data,
  next: Data,
) {
  if (!vault) return AsyncStorage.setItem(key, JSON.stringify(next));
  return commit(patch(section, previous, next));
}

export async function indexedKeys(terms: string) {
  if (!vault || !terms) return;
  try {
    return new Set<string>(JSON.parse(await vault.matches(terms)));
  } catch {
    // An unavailable index must not make saved knowledge inaccessible.
    return;
  }
}
