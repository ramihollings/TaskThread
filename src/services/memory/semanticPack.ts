import * as fs from '@dr.pogodin/react-native-fs';

import {embedBatch, similarity} from './miniLM';
import type {MemoryRecord} from './types';

// Apache-2.0, https://huggingface.co/Xenova/all-MiniLM-L6-v2
const revision = '751bff37182d3f1213fa05d7196b954e230abad9';
const base =
  'https://huggingface.co/Xenova/all-MiniLM-L6-v2/resolve/' + revision;
const directory = fs.DocumentDirectoryPath + '/memory-minilm-v1';
const files = [
  {
    name: 'vocab.txt',
    size: 231508,
    sha: '07eced375cec144d27c900241f3e339478dec958f92fddbc551f295c992038a3',
  },
  {
    name: 'onnx/model_quantized.onnx',
    size: 22972370,
    sha: 'afdb6f1a0e45b715d0bb9b11772f032c399babd23bfc31fed1c170afc848bdb1',
  },
];
const pathFor = (name: string) => directory + '/' + name.split('/').pop();

async function verify(path: string, file: (typeof files)[number]) {
  if (
    Number((await fs.stat(path)).size) !== file.size ||
    (await fs.hash(path, 'sha256')).toLowerCase() !== file.sha
  ) {
    throw new Error('Memory search download failed verification.');
  }
}

// Serialize file changes against native execution. A busy or missing pack
// never blocks an ordinary keyword search. Vectors are process-local only.
let busy = false;
let vectors = new WeakMap<object, {text: string; vector: Float32Array}>();
export async function memoryPackInstalled() {
  try {
    return (
      await Promise.all(files.map(file => fs.exists(pathFor(file.name))))
    ).every(Boolean);
  } catch {
    return false;
  }
}

export async function checkMemoryPack() {
  if (!(await memoryPackInstalled())) return 'missing';
  try {
    for (const file of files) await verify(pathFor(file.name), file);
    return 'ready';
  } catch {
    return 'damaged';
  }
}

export async function setMemoryPackInstalled(install: boolean) {
  if (busy) throw new Error('Memory search is in use. Try again shortly.');
  busy = true;
  try {
    vectors = new WeakMap();
    if (await fs.exists(directory)) await fs.unlink(directory);
    if (!install) return;
    await fs.mkdir(directory, {NSURLIsExcludedFromBackupKey: true});
    for (const file of files) {
      const path = pathFor(file.name);
      const result = await fs.downloadFile({
        fromUrl: base + '/' + file.name,
        toFile: path + '.part',
      }).promise;
      if (result.statusCode !== 200)
        throw new Error('Could not download memory search.');
      await verify(path + '.part', file);
      await fs.moveFile(path + '.part', path);
    }
  } catch (error) {
    if (install) await fs.unlink(directory).catch(() => undefined);
    throw error;
  } finally {
    busy = false;
  }
}

export type SearchCandidate = {id: string; owner: object; text: string};

function memoryText(memory: MemoryRecord) {
  return (
    (memory.title ?? '').slice(0, 180) +
    ' ' +
    (memory.content ?? '').slice(0, 1200)
  );
}

export async function semanticMemoryScores(
  query: string,
  eligible: MemoryRecord[],
) {
  const candidates = eligible
    .filter(m => !m.pinnedToIndex && (m.title || m.content))
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 24)
    .map(owner => ({id: owner.id, owner, text: memoryText(owner)}));
  const scores = await semanticScores(query, candidates);
  for (const {id, owner, text} of candidates) {
    if (memoryText(owner) !== text) scores?.delete(id);
  }
  return scores;
}

// Chat and Notebook share the verified runtime, never the set of eligible
// records. Weak keys let deleted or replaced records leave memory naturally.
export async function semanticScores(
  query: string,
  candidates: SearchCandidate[],
  active: () => boolean = () => true,
) {
  if (busy || !query.trim() || !candidates.length || !active()) return;
  busy = true;
  try {
    if (!(await memoryPackInstalled()) || !active()) return;
    const hardware = (
      require('../../specs/NativeHardwareInfo') as typeof import('../../specs/NativeHardwareInfo')
    ).default;
    const available = await hardware.getAvailableMemory().catch(() => 0);
    if (available > 0 && available < 384 * 1024 * 1024) return;
    for (const file of files) await verify(pathFor(file.name), file);
    if (!active()) return;
    const runtime =
      require('onnxruntime-react-native') as typeof import('onnxruntime-react-native');
    const words = (await fs.readFile(pathFor(files[0].name), 'utf8')).split(
      /\r?\n/,
    );
    const vocab = new Map(words.map((word, i) => [word, i]));
    const session = await runtime.InferenceSession.create(
      pathFor(files[1].name),
      {intraOpNumThreads: 2},
    );
    try {
      const missing = candidates.filter(
        ({owner, text}) => vectors.get(owner)?.text !== text,
      );
      if (!active()) return;
      const [question] = await embedBatch(session, runtime.Tensor, vocab, [
        query,
      ]);
      for (let i = 0; i < missing.length; i += 4) {
        if (!active()) return;
        const batch = missing.slice(i, i + 4);
        const result = await embedBatch(
          session,
          runtime.Tensor,
          vocab,
          batch.map(item => item.text),
        );
        batch.forEach(({owner, text}, j) =>
          vectors.set(owner, {text, vector: result[j]}),
        );
      }
      const scores = new Map<string, number>();
      if (!active()) return;
      for (const {id, owner, text} of candidates) {
        const cached = vectors.get(owner);
        if (cached?.text === text)
          scores.set(id, similarity(question, cached.vector));
      }
      return scores;
    } finally {
      await session.release();
    }
  } catch {
    // Native runtime, storage and memory availability are optional.
    return;
  } finally {
    busy = false;
  }
}
