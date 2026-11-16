import JSZip from 'jszip';
import * as RNFS from '@dr.pogodin/react-native-fs';
import native from '../../../specs/NativeDocumentExtractor';
import {docxBodyText, extractPages} from '../extraction';

jest.mock('../../../specs/NativeDocumentExtractor', () => ({
  __esModule: true,
  default: {
    extractPdf: jest.fn(),
    cancelExtraction: jest.fn().mockResolvedValue(undefined),
  },
}));

describe('document extraction boundary', () => {
  it('rejects a highly compressed DOCX body before unbounded inflation', async () => {
    const zip = new JSZip();
    zip.file('word/document.xml', 'x'.repeat(8 * 1024 * 1024 + 1));
    (RNFS.readFile as jest.Mock).mockResolvedValue(
      await zip.generateAsync({type: 'base64', compression: 'DEFLATE'}),
    );
    await expect(
      extractPages('/compressed.docx', 'docx', 'doc-test'),
    ).rejects.toThrow('safe extraction limit');
  });
  beforeEach(() => {
    jest.clearAllMocks();
  });
  it('preserves DOCX text-run, break and tab order', () => {
    expect(
      docxBodyText(
        '<w:document><w:body><w:p><w:r><w:t>Hello</w:t><w:br/><w:t>world</w:t><w:tab/><w:t>42</w:t></w:r></w:p><w:p><w:r><w:t>Next &amp; last.</w:t></w:r></w:p></w:body></w:document>',
      ),
    ).toBe('Hello\nworld\t42\n\nNext & last.');
  });
  it('extracts bounded DOCX body text without inventing print pagination', async () => {
    const zip = new JSZip();
    zip.file(
      'word/document.xml',
      '<w:document><w:body><w:p><w:r><w:t>Plan 123</w:t></w:r></w:p></w:body></w:document>',
    );
    (RNFS.readFile as jest.Mock).mockResolvedValue(
      await zip.generateAsync({type: 'base64'}),
    );
    expect(await extractPages('/safe.docx', 'docx', 'doc-test')).toEqual([
      {page: 1, text: 'Plan 123'},
    ]);
  });
  it('rejects DOCX entities and a renamed non-archive file', async () => {
    expect(() =>
      docxBodyText('<!DOCTYPE w:document [<!ENTITY x "boom">]><w:document/>'),
    ).toThrow('unsupported'.replace('u', 'U'));
    (RNFS.readFile as jest.Mock).mockResolvedValue('not a zip');
    await expect(
      extractPages('/bad.docx', 'docx', 'doc-test'),
    ).rejects.toThrow();
  });
  it('does not accept fabricated or reordered native page numbers', async () => {
    (native!.extractPdf as jest.Mock).mockResolvedValue({
      pages: [{page: 7, text: 'text'}],
    });
    await expect(extractPages('/x.pdf', 'pdf', 'doc-test')).rejects.toThrow(
      'invalid pages',
    );
  });
  it('forwards cancellation and waits for native extraction before rejecting', async () => {
    const controller = new AbortController();
    let finish!: (value: unknown) => void;
    (native!.extractPdf as jest.Mock).mockImplementation(
      () =>
        new Promise(resolve => {
          finish = resolve;
        }),
    );
    const result = extractPages('/x.pdf', 'pdf', 'doc-test', controller.signal);
    controller.abort();
    expect(native!.cancelExtraction).toHaveBeenCalledWith('doc-test');
    finish({pages: [{page: 1, text: 'partial'}]});
    await expect(result).rejects.toThrow('cancelled');
  });
  it('refuses oversized extracted text and unreadable binary TXT', async () => {
    (RNFS.readFile as jest.Mock).mockResolvedValue('a'.repeat(1_000_001));
    await expect(extractPages('/x.txt', 'txt', 'doc-test')).rejects.toThrow(
      '1 million',
    );
    (RNFS.readFile as jest.Mock).mockResolvedValue('binary\0text');
    await expect(extractPages('/x.txt', 'txt', 'doc-test')).rejects.toThrow(
      'UTF-8',
    );
  });
});
