import native from '../../../specs/NativeShareInbox';
import {
  keepKnotPreview,
  knotPreviewUri,
  matchedRegions,
  previewLayout,
  pruneKnotPreviews,
  removeKnotPreview,
} from '../previews';
jest.mock('../../../specs/NativeShareInbox', () => ({
  __esModule: true,
  default: {
    listKnotPreviews: jest.fn().mockResolvedValue([]),
    saveKnotPreview: jest.fn(),
    knotPreviewLayout: jest.fn(),
    removeKnotPreview: jest.fn().mockResolvedValue(undefined),
  },
}));
const share = '76543210-1234-1234-1234-123456789abc';
const note = '12345678-1234-1234-1234-123456789abc';
const uri = 'file:///app/no_backup/knot-previews/' + note + '/preview.jpg';
const approved = 'Blue bird #garden';
const save = jest.mocked(native!.saveKnotPreview);
const remove = jest.mocked(native!.removeKnotPreview);
const commit = jest.fn().mockResolvedValue(undefined);
beforeEach(() => {
  jest.clearAllMocks();
  save.mockResolvedValue(uri);
});

it('keeps image attachment private until the note commits and removes it independently', async () => {
  commit.mockImplementationOnce(async () => {
    expect(knotPreviewUri(note)).toBeUndefined();
  });
  await keepKnotPreview(share, note, approved, commit);
  expect(save).toHaveBeenCalledWith(share, note, approved);
  expect(commit).toHaveBeenCalledWith();
  expect(knotPreviewUri(note)).toBe(uri);
  await removeKnotPreview(note);
  expect(remove).toHaveBeenCalledWith(note);
  expect(knotPreviewUri(note)).toBeUndefined();
});

it('never commits if the image cannot be saved or points outside private storage', async () => {
  save.mockRejectedValueOnce(new Error('full'));
  await expect(keepKnotPreview(share, note, approved, commit)).rejects.toThrow(
    'full',
  );
  save.mockResolvedValueOnce('https://bad.example/' + note);
  await expect(keepKnotPreview(share, note, approved, commit)).rejects.toThrow(
    'Invalid',
  );
  expect(remove).toHaveBeenCalledWith(note);
  expect(commit).not.toHaveBeenCalled();
  expect(knotPreviewUri(note)).toBeUndefined();
});

it('rolls back an attachment on write failure and rejects paths as note IDs', async () => {
  commit.mockRejectedValueOnce(new Error('write failed'));
  await expect(keepKnotPreview(share, note, approved, commit)).rejects.toThrow(
    'write failed',
  );
  expect(remove).toHaveBeenCalledWith(note);
  await expect(
    keepKnotPreview(share, '../escape', approved, commit),
  ).rejects.toThrow('unavailable');
  expect(save).toHaveBeenCalledTimes(1);
});

it('only shows exact OCR words in bounds and cleans unreferenced previews', async () => {
  await keepKnotPreview(share, note, approved, commit);
  const layout = {
    width: 100,
    height: 200,
    boxes: [
      ['blue', 1, 10, 32, 8],
      ['bird', 45, 10, 19, 8],
      ['blue', 99, 100, 39, 10],
    ],
  };
  jest
    .mocked(native!.knotPreviewLayout)
    .mockResolvedValue(JSON.stringify(layout));
  const result = await previewLayout(note);
  expect(matchedRegions(result!, 'Was it BLUE?')).toEqual([layout.boxes[0]]);
  expect(matchedRegions(result!, 'bluebird')).toEqual([]);
  await pruneKnotPreviews([note]);
  expect(remove).not.toHaveBeenCalled();
  await pruneKnotPreviews([]);
  expect(remove).toHaveBeenCalledWith(note);
  expect(await previewLayout(note)).toBeUndefined();
});
