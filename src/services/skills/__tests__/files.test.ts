import * as RNFS from '@dr.pogodin/react-native-fs';
import {Buffer} from 'buffer';
import {readSkillFile, shareLocalTextFile} from '../files';
import Share from 'react-native-share';

jest.mock('react-native-share', () => ({
  __esModule: true,
  default: {open: jest.fn(async () => undefined)},
}));

jest.mock('@dr.pogodin/react-native-fs', () => ({
  CachesDirectoryPath: '/cache',
  read: jest.fn(),
  stat: jest.fn(),
  mkdir: jest.fn(),
  writeFile: jest.fn(),
}));

describe('bounded skill file intake', () => {
  beforeEach(() => jest.clearAllMocks());
  it('assembles partial native reads without truncating UTF8 instructions', async () => {
    const bytes = Buffer.from(
      '---\nname: Notes\ncommand: notes\n---\n你好 there',
    );
    (RNFS.stat as jest.Mock).mockResolvedValue({size: bytes.length});
    (RNFS.read as jest.Mock).mockImplementation(
      async (_uri, length, position) =>
        bytes
          .subarray(position, position + Math.min(7, length))
          .toString('base64'),
    );
    expect(
      await readSkillFile({uri: 'content://picked/text', name: 'SKILL.md'}),
    ).toBe(bytes.toString('utf8'));
    expect(RNFS.read).toHaveBeenCalledWith(
      'content://picked/text',
      expect.any(Number),
      expect.any(Number),
      'base64',
    );
  });
  it('refuses oversized and nonlocal sources before reading', async () => {
    await expect(
      readSkillFile({uri: 'https://evil/file', name: 'SKILL.md'}),
    ).rejects.toThrow(/local/);
    (RNFS.stat as jest.Mock).mockResolvedValue({size: 999999});
    await expect(
      readSkillFile({uri: 'file:///local', name: 'SKILL.md'}),
    ).rejects.toThrow(/48 KB/);
    expect(RNFS.read).not.toHaveBeenCalled();
  });
  it('exports only to an app cache basename and explicitly opens the share sheet', async () => {
    await shareLocalTextFile({
      filename: '../../bad.md',
      content: 'reviewed text',
      mimeType: 'text/markdown',
    });
    const path = (RNFS.writeFile as jest.Mock).mock.calls[0][0];
    expect(path).toMatch(/^\/cache\/thread-local-exports\/[^/]+$/);
    expect(Share.open).toHaveBeenCalledWith(
      expect.objectContaining({url: `file://${path}`, failOnCancel: false}),
    );
  });
});
