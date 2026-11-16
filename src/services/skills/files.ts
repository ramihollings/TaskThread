import * as RNFS from '@dr.pogodin/react-native-fs';
import Share from 'react-native-share';
import {Buffer} from 'buffer';
import {MAX_SKILL_FILE_BYTES, utf8Size} from './types';

/** Read at most one small text pack. Nothing in a pack is fetched or executed. */
export async function readSkillFile(file: {
  uri: string;
  name?: string | null;
  size?: number | null;
}): Promise<string> {
  if (!file.name || !/\.(md|txt)$/i.test(file.name)) {
    throw new Error('Choose a SKILL.md or plain .txt instruction file.');
  }
  if (!/^(content:\/\/|file:\/\/|\/)/.test(file.uri)) {
    throw new Error('Choose a local document from the file picker.');
  }
  if (
    file.size !== undefined &&
    file.size !== null &&
    (!Number.isFinite(file.size) ||
      file.size < 0 ||
      file.size > MAX_SKILL_FILE_BYTES)
  ) {
    throw new Error('Skill files must be smaller than 48 KB.');
  }
  const size = Number((await RNFS.stat(file.uri)).size);
  if (!Number.isSafeInteger(size) || size < 0 || size > MAX_SKILL_FILE_BYTES) {
    throw new Error('Skill files must have a known size smaller than 48 KB.');
  }
  const chunks: Buffer[] = [];
  let position = 0;
  while (position < size) {
    const requested = Math.min(4096, size - position);
    const chunk = Buffer.from(
      await RNFS.read(file.uri, requested, position, 'base64'),
      'base64',
    );
    if (!chunk.length || chunk.length > requested) {
      throw new Error(
        'The instruction file could not be read completely. Choose the file again.',
      );
    }
    chunks.push(chunk);
    position += chunk.length;
  }
  if (Number((await RNFS.stat(file.uri)).size) !== size) {
    throw new Error(
      'The instruction file changed while reading. Choose it again.',
    );
  }
  const text = Buffer.concat(chunks).toString('utf8');
  if (utf8Size(text) > MAX_SKILL_FILE_BYTES || text.includes('\uFFFD')) {
    throw new Error('Choose a UTF-8 text file smaller than 48 KB.');
  }
  return text;
}

/** A fixed app cache file is handed to the OS share sheet only after an explicit tap. */
export async function shareLocalTextFile(input: {
  filename: string;
  mimeType: string;
  content: string;
}): Promise<void> {
  const filename = input.filename
    .replace(/[^a-zA-Z0-9_.-]/g, '-')
    .replace(/^\.+/, '')
    .slice(0, 100);
  if (!filename) {
    throw new Error('This export needs a file name.');
  }
  const directory = `${RNFS.CachesDirectoryPath}/thread-local-exports`;
  await RNFS.mkdir(directory);
  // Cache-only exports have stable names, so exporting again does not grow one file per tap.
  const path = `${directory}/${filename}`;
  await RNFS.writeFile(path, input.content, 'utf8');
  await Share.open({
    url: `file://${path}`,
    filename,
    type: input.mimeType,
    title: 'Export from Task Thread',
    failOnCancel: false,
  });
}
