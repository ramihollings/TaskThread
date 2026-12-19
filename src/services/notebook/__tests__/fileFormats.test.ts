import * as fs from '@dr.pogodin/react-native-fs';
import {pick} from '@react-native-documents/picker';
import {MAX_ATTACHMENT_BYTES} from '../../documentIngestion';
import {activeDocumentStages} from '../../documents/temporaryFiles';
import {copyFileBounded} from '../../files/boundedCopy';
import {previewFile} from '../intake';
import {pickIntakeFile} from '../pickIntakeFile';

jest.mock('../../files/boundedCopy', () => ({copyFileBounded: jest.fn()}));
jest.mock('@react-native-documents/picker', () => ({
  types: {allFiles: '*/*'},
  pick: jest.fn(),
}));

const file = {uri: 'content://private/path/document', size: 820};
const select = (name: string, type?: string) =>
  previewFile({...file, name, type}, new AbortController().signal);

beforeEach(() => {
  jest.clearAllMocks();
  (fs.exists as jest.Mock).mockResolvedValue(false);
  (copyFileBounded as jest.Mock).mockResolvedValue(file.size);
  jest.spyOn(global, 'fetch').mockRejectedValue(Error('unexpected request'));
});
afterEach(() => {
  expect(activeDocumentStages.size).toBe(0);
  expect(global.fetch).not.toHaveBeenCalled();
  jest.restoreAllMocks();
});

it.each([
  [
    'Notes.MD',
    'application/octet-stream',
    '# Trees\nA [reference](https://example.org)',
  ],
  ['Teas.csv', 'application/vnd.ms-excel', 'name,price\nOolong,3'],
  ['settings', 'application/json; charset=UTF-8', '{"theme":"light"}'],
  ['Ideas.ts', undefined, 'fetch("https://never.example")'],
  ['podcast.srt', undefined, '00:01:00 --> 00:03:00\nA talk'],
  ['diagram', 'text/markdown', 'Leaf *shapes*'],
])(
  'reviews %s as inert text using bounded temporary storage',
  async (name, type, body) => {
    (fs.readFile as jest.Mock).mockResolvedValueOnce(body);
    const review = await select(name!, type);
    expect(review).toMatchObject({
      kind: 'file',
      source: 'File · ' + name,
      excerpts: [body],
    });
    expect(copyFileBounded).toHaveBeenCalledWith(
      file.uri,
      expect.stringContaining('/original.txt'),
      MAX_ATTACHMENT_BYTES,
      expect.any(String),
      expect.anything(),
    );
    expect(fs.unlink).toHaveBeenCalledWith(
      expect.stringContaining('/documents/attachment-'),
    );
  },
);

it('extracts visible text from local HTML before clipping the preview', async () => {
  (fs.readFile as jest.Mock).mockResolvedValueOnce(
    '<html><head><style>' +
      'A'.repeat(14000) +
      '</style></head>' +
      '<body><article><p>Light &amp; shade.</p><img src="https://tracking.example/hidden"><script>secret()</script></article></body></html>',
  );
  const review = await select('snapshot.htm', 'text/plain');
  expect(review.excerpts).toEqual(['Light & shade.']);
  expect(review.detail).not.toContain('12,000');
  expect(JSON.stringify(review)).not.toMatch(/tracking|secret|content:\/\//);
});

it('keeps the newsletter subject and plain body without addresses, attachments or HTML duplication', async () => {
  (fs.readFile as jest.Mock).mockResolvedValueOnce(
    [
      'Subject: =?UTF-8?Q?Briefing_=E2=9C=93?=',
      'From: news@example.org',
      'To: private@example.org',
      'Content-Type: multipart/mixed;',
      ' boundary="mixed+1"',
      '',
      'Mail client preamble.',
      '--mixed+1',
      'Content-Type: text/plain',
      'Content-Disposition: attachment; filename="private.txt"',
      '',
      'ATTACHMENT',
      '--mixed+1',
      'Content-Type: multipart/alternative; boundary=alternative',
      '',
      '--alternative',
      'Content-Type: text/plain; charset=utf-8',
      'Content-Transfer-Encoding: quoted-printable',
      '',
      'Cr=C3=A8me br=C3=BB=',
      'l=C3=A9e',
      '--alternative',
      'Content-Type: text/html',
      '',
      '<p>Duplicate</p><img src="https://tracking.example">',
      '--alternative--',
      '--mixed+1--',
      'Epilogue',
    ].join('\r\n'),
  );
  const review = await select('Digest.EML', 'application/octet-stream');
  expect(review.source).toBe('File · Digest.EML');
  expect(review.excerpts).toEqual(['Briefing ✓\n\nCrème brûlée']);
  expect(JSON.stringify(review)).not.toContain('example.org');
});

it('decodes a base64 HTML newsletter without exposing markup, callers or image URLs', async () => {
  (fs.readFile as jest.Mock).mockResolvedValueOnce(
    [
      'Content-Type: text/html; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      Buffer.from(
        '<table><tr><td>New 🌳</td></tr></table><img src="https://tracker.example/hidden"><script>secret()</script>',
      ).toString('base64'),
    ].join('\n'),
  );
  expect((await select('Weekly', 'message/rfc822')).excerpts).toEqual([
    'New 🌳',
  ]);
});

it.each([
  'Content-Type: multipart/mixed; boundary=no\n\nPrivate',
  'Content-Type: image/png\n\nPrivate',
  'Content-Type: text/plain; name=private.txt\n\nPrivate',
  'Content-Disposition: attachment\n\nPrivate',
  'Content-Type: text/html\n\n<img src="https://tracker.example/Private">',
  'From: Private',
])(
  'offers only an editable reference for an unreadable .eml (%#)',
  async raw => {
    (fs.readFile as jest.Mock).mockResolvedValueOnce(raw);
    const review = await select('Newsletter.eml');
    expect(review.detail).toContain('reference');
    expect(JSON.stringify(review)).not.toContain('Private');
    expect(fs.unlink).toHaveBeenCalledTimes(1);
  },
);

it('never copies or renders an unknown binary and suggests the safe share path for photos', async () => {
  const reference = await select('/private/folder/movie.mp4', 'video/mp4');
  expect(reference.detail).toContain('reference');
  expect(reference.source).toBe('File · movie.mp4');
  expect(reference.excerpts).toHaveLength(1);
  expect(JSON.stringify(reference)).not.toMatch(/private|content:/);
  expect((await select('image.jpg', 'image/jpeg')).detail).toContain('Share');
  expect(copyFileBounded).not.toHaveBeenCalled();
});

it('aborts on native byte-limit or binary-text failures and still removes the stage', async () => {
  (copyFileBounded as jest.Mock).mockRejectedValueOnce(Error('secret URI'));
  await expect(select('note.md')).rejects.toThrow(/read/);
  (fs.readFile as jest.Mock).mockResolvedValueOnce('PK\0\0binary');
  await expect(select('log.csv')).rejects.toThrow(/read/);
  expect(fs.unlink).toHaveBeenCalledTimes(2);
});

it('opens the system picker for all types, including unknown extensions, and handles cancellation', async () => {
  const controller = new AbortController();
  (pick as jest.Mock)
    .mockResolvedValueOnce([{...file, name: 'archive.zip'}])
    .mockRejectedValueOnce({code: 'OPERATION_CANCELED'})
    .mockResolvedValueOnce([])
    .mockImplementationOnce(() => {
      controller.abort();
      return [{...file, name: 'a.txt'}];
    });
  const result = await pickIntakeFile(controller.signal);
  expect(result?.source).toBe('File · archive.zip');
  expect(pick).toHaveBeenCalledWith(
    expect.objectContaining({type: '*/*', allowMultiSelection: false}),
  );
  for (let i = 0; i < 4; i++)
    expect(await pickIntakeFile(controller.signal)).toBeUndefined();
  expect(pick).toHaveBeenCalledTimes(4);
  expect(copyFileBounded).not.toHaveBeenCalled();
});

it('keeps email headers out of previews when the name or MIME is imprecise', async () => {
  const mail = 'To: Private\nSubject: Letters\n\nBirds';
  for (const [name, type] of [
    ['x'.repeat(210) + '.eml', 'text/plain'],
    ['export.txt', 'message/rfc822'],
  ]) {
    (fs.readFile as jest.Mock).mockResolvedValueOnce(mail);
    const review = await select(name, type);
    expect(review.excerpts).toEqual(['Letters\n\nBirds']);
    expect(review.notice).toContain('Email');
    if (name.length > 160) expect(review.source).toMatch(/…\.eml$/);
  }
});

it('falls back to another readable body for image-only HTML and skips encoded filenames', async () => {
  (fs.readFile as jest.Mock).mockResolvedValueOnce(
    [
      'Content-Type: multipart/alternative; boundary=alt',
      '',
      '--alt',
      'Content-Type: text/plain; name*0*=UTF8; name*1*=doc',
      '',
      'secret',
      '--alt',
      'Content-Type: text/html',
      '',
      '<img src="https://tracking.example">',
      '--alt',
      'Content-Type: text/plain',
      '',
      'Public text',
      '--alt--',
    ].join('\n'),
  );
  expect((await select('newsletter.eml')).excerpts).toEqual(['Public text']);
});

it('cancels in-flight staging without leaking provider errors or retaining temporary files', async () => {
  const controller = new AbortController();
  (pick as jest.Mock).mockResolvedValueOnce([{...file, name: 'article.html'}]);
  (copyFileBounded as jest.Mock).mockImplementationOnce(() => {
    controller.abort();
    throw Error('private provider path');
  });
  expect(await pickIntakeFile(controller.signal)).toBeUndefined();
  expect(fs.readFile).not.toHaveBeenCalled();
  expect(fs.unlink).toHaveBeenCalledTimes(1);
});
