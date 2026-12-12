import type {InferenceSession, Tensor} from 'onnxruntime-react-native';

// all-MiniLM-L6-v2 uses uncased BERT WordPiece. Bound both the tokenizer
// work per note and the size of the native token embeddings copied into JS.
export function tokenize(text: string, vocab: Map<string, number>): number[] {
  const tokens = [101]; // CLS
  const words =
    text
      .slice(0, 2048)
      .toLowerCase()
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .match(/[\p{L}\p{N}]+|[^\s]/gu) ?? [];
  for (const word of words) {
    if (tokens.length >= 95) break;
    const parts: number[] = [];
    let start = 0;
    while (start < word.length && word.length <= 100) {
      let end = word.length;
      let id: number | undefined;
      for (; end > start; end--) {
        id = vocab.get((start ? '##' : '') + word.slice(start, end));
        if (id !== undefined) break;
      }
      if (id === undefined) break;
      parts.push(id);
      start = end;
    }
    tokens.push(...(start === word.length ? parts : [100])); // UNK
  }
  return [...tokens.slice(0, 95), 102]; // SEP
}

export async function embedBatch(
  session: InferenceSession,
  TensorClass: typeof Tensor,
  vocab: Map<string, number>,
  texts: string[],
): Promise<Float32Array[]> {
  const rows = texts.map(text => tokenize(text, vocab));
  const width = Math.max(...rows.map(row => row.length));
  const shape = [rows.length, width];
  const ids = new BigInt64Array(rows.length * width);
  const mask = new BigInt64Array(ids.length);
  rows.forEach((row, i) => {
    ids.set(
      row.map(id => BigInt(id)),
      i * width,
    );
    mask.fill(BigInt(1), i * width, i * width + row.length);
  });
  const output = await session.run({
    input_ids: new TensorClass('int64', ids, shape),
    attention_mask: new TensorClass('int64', mask, shape),
    token_type_ids: new TensorClass(
      'int64',
      new BigInt64Array(ids.length),
      shape,
    ),
  });
  const hidden = output.last_hidden_state.data as Float32Array;
  if (hidden.length !== ids.length * 384)
    throw new Error('Unexpected memory model output');
  // Masked mean pooling followed by L2 normalization. The common divisor
  // cancels during normalization. Padding must never affect the score.
  return rows.map((row, i) => {
    const vector = new Float32Array(384);
    for (let t = 0; t < row.length; t++) {
      const offset = (i * width + t) * 384;
      for (let d = 0; d < vector.length; d++) vector[d] += hidden[offset + d];
    }
    const norm = Math.sqrt(vector.reduce((sum, v) => sum + v * v, 0)) || 1;
    return vector.map(v => v / norm);
  });
}

export function similarity(a: Float32Array, b: Float32Array): number {
  return a.reduce((sum, v, i) => sum + v * b[i], 0);
}
