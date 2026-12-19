import {destination, previewInput, previewFile} from '../intake';
import {
  extractDocumentText,
  MAX_ATTACHMENT_BYTES,
} from '../../documentIngestion';
jest.mock('../../documentIngestion', () => ({
  ...jest.requireActual('../../documentIngestion'),
  extractDocumentText: jest.fn(),
}));
const file = {
  uri: 'content://local/1',
  name: 'folder/Research.txt',
  type: 'text/plain',
  size: 7400,
};
beforeEach(() => jest.clearAllMocks());

it('keeps link fragments and line breaks while rejecting standalone credential URLs', () => {
  const address = 'https://example.org/rock?lang=en#types';
  expect(previewInput(address)).toMatchObject({
    kind: 'link',
    source: 'Link · example.org',
    excerpts: [address],
  });
  expect(previewInput(' A\nB ')).toMatchObject({
    kind: 'text',
    excerpts: ['A\nB'],
  });
  expect(previewInput(address + ' #rocks').source).toBe('Link · example.org');
  for (const text of [
    '',
    'https://',
    'https://someone:pass@example.org',
    'Article https://name:pass@example.org/details #rocks',
    'x'.repeat(4001),
  ])
    expect(() => previewInput(text)).toThrow();
  expect(destination(address, 'rocks')).toEqual({
    note: address + '\n#rocks',
    label: 'Save to #rocks',
  });
  expect(destination('Keep #Earth', '#earth').note).toBe('Keep #Earth');
  expect(destination('Keep #Earth', 'not a tag').note).toBe('');
});
it('does not open an external, empty, oversized or canceled file', async () => {
  for (const patch of [
    {uri: 'https://example.org/sample.txt'},
    {uri: 'file://remote.example/sample.txt'},
    {size: 0},
    {size: MAX_ATTACHMENT_BYTES + 1},
  ]) {
    await expect(
      previewFile({...file, ...patch}, new AbortController().signal),
    ).rejects.toThrow();
  }
  const controller = new AbortController();
  controller.abort();
  await expect(previewFile(file, controller.signal)).rejects.toThrow();
  expect(extractDocumentText).not.toHaveBeenCalled();
});
it('keeps the filename without its directory, flags partial previews and splits safely', async () => {
  const text = 'a'.repeat(3699) + '🌍' + 'b'.repeat(6500);
  (extractDocumentText as jest.Mock).mockResolvedValueOnce({
    text,
    truncated: true,
  });
  const result = await previewFile(file, new AbortController().signal);
  expect(result.source).toBe('File · Research.txt');
  expect(result.detail).toContain('12,000');
  expect(result.notice).toContain('12,000');
  expect(result.notice).not.toContain('knot');
  expect(result.excerpts[0]).toBe('a'.repeat(3699));
  expect(result.excerpts.join('')).toEqual(text);
  expect(result.excerpts.every(e => e.length <= 3700)).toBe(true);
  expect(JSON.stringify(result)).not.toContain('content://');
});
