/**
 * Tests for documentIngestion (M3): TXT/DOCX extraction, truncation,
 * injection formatting, bounded staging and PDF source text.
 *
 * The DOCX tests build a real minimal .docx zip in-memory with jszip, so
 * they exercise the genuine unzip + XML-parse path — no binary fixtures.
 */
import JSZip from 'jszip';
import * as RNFS from '@dr.pogodin/react-native-fs';
import nativePdf from '../../specs/NativeDocumentExtractor';
import {copyFileBounded} from '../files/boundedCopy';
jest.mock('../files/boundedCopy', () => ({
  copyFileBounded: jest.fn().mockResolvedValue(100),
}));
jest.mock('../../specs/NativeDocumentExtractor', () => ({
  __esModule: true,
  default: {
    extractPdf: jest.fn(),
    cancelExtraction: jest.fn().mockResolvedValue(undefined),
  },
}));

import {
  detectDocKind,
  docxXmlToText,
  DocumentExtractionError,
  extractDocumentText,
  formatAttachmentBlock,
  injectAttachmentIntoInput,
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENT_CHARS,
} from '../documentIngestion';

const mockReadFile = RNFS.readFile as unknown as jest.Mock;

const DOCX_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:t>Hello </w:t></w:r><w:r><w:t>world</w:t></w:r></w:p>
    <w:p><w:r><w:t>Fish &amp; chips — 100&#37; real</w:t></w:r></w:p>
    <w:p><w:r><w:t>tab</w:t></w:r><w:r><w:tab/></w:r><w:r><w:t>after</w:t></w:r></w:p>
    <w:p><w:r><w:t>line</w:t></w:r><w:r><w:br/></w:r><w:r><w:t>break</w:t></w:r></w:p>
    <w:p></w:p>
  </w:body>
</w:document>`;

async function makeDocxBase64(xml: string = DOCX_XML): Promise<string> {
  const zip = new JSZip();
  zip.file('word/document.xml', xml);
  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>',
  );
  return zip.generateAsync({type: 'base64'});
}

async function expectExtractionError(
  promise: Promise<unknown>,
  code: DocumentExtractionError['code'],
): Promise<DocumentExtractionError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(DocumentExtractionError);
    expect((error as DocumentExtractionError).code).toBe(code);
    return error as DocumentExtractionError;
  }
  throw new Error(`Expected DocumentExtractionError(${code}) but resolved`);
}

beforeEach(() => {
  jest.clearAllMocks();
  mockReadFile.mockReset();
  (RNFS.exists as jest.Mock).mockResolvedValue(false);
});

describe('detectDocKind', () => {
  it('detects by extension', () => {
    expect(detectDocKind('notes.TXT')).toBe('txt');
    expect(detectDocKind('report.docx')).toBe('docx');
    expect(detectDocKind('scan.pdf')).toBe('pdf');
  });
  it('falls back to MIME type when the extension is unknown', () => {
    expect(detectDocKind('noext', 'text/plain')).toBe('txt');
    expect(
      detectDocKind(
        'noext',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      ),
    ).toBe('docx');
    expect(detectDocKind('noext', 'application/pdf')).toBe('pdf');
  });
  it('returns null for unknown types', () => {
    expect(detectDocKind('photo.png', 'image/png')).toBeNull();
    expect(detectDocKind('archive.zip')).toBeNull();
  });
});

describe('docxXmlToText', () => {
  it('joins runs, decodes entities, and separates paragraphs', () => {
    expect(docxXmlToText(DOCX_XML)).toBe(
      'Hello world\n\nFish & chips — 100% real\n\ntab\tafter\n\nline\nbreak',
    );
  });
  it('drops empty paragraphs and trims trailing whitespace', () => {
    const xml = `<w:document xmlns:w="urn:x"><w:body><w:p><w:r><w:t>  padded  </w:t></w:r></w:p><w:p/></w:body></w:document>`;
    // Leading spaces are meaningful (xml:space="preserve"); trailing
    // line whitespace is trimmed and empty paragraphs dropped.
    expect(docxXmlToText(xml)).toBe('  padded');
  });
  it('flattens table cell paragraphs into lines', () => {
    const xml = `<w:document xmlns:w="urn:x"><w:body><w:tbl><w:tr><w:tc><w:p><w:r><w:t>cell one</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>cell two</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:body></w:document>`;
    expect(docxXmlToText(xml)).toBe('cell one\n\ncell two');
  });
});

describe('extractDocumentText', () => {
  it('reads TXT files as UTF-8', async () => {
    mockReadFile.mockResolvedValue('plain text content');
    const attachment = await extractDocumentText(
      'content://docs/notes.txt',
      'notes.txt',
      'text/plain',
    );
    expect(mockReadFile).toHaveBeenCalledWith(
      expect.stringMatching(/\/documents\/attachment-[^/]+\/original\.txt$/),
      'utf8',
    );
    expect(attachment).toEqual({
      filename: 'notes.txt',
      text: 'plain text content',
      truncated: false,
      originalCharCount: 'plain text content'.length,
    });
  });

  it('extracts DOCX text from a real zip archive', async () => {
    mockReadFile.mockResolvedValue(await makeDocxBase64());
    const attachment = await extractDocumentText(
      'content://docs/report.docx',
      'report.docx',
    );
    expect(mockReadFile).toHaveBeenCalledWith(
      expect.stringMatching(/\/documents\/attachment-[^/]+\/original\.docx$/),
      'base64',
    );
    expect(attachment.filename).toBe('report.docx');
    expect(attachment.truncated).toBe(false);
    expect(attachment.text).toBe(
      'Hello world\n\nFish & chips — 100% real\n\ntab\tafter\n\nline\nbreak',
    );
  });

  it('truncates very large documents and flags it', async () => {
    const long = 'x'.repeat(MAX_ATTACHMENT_CHARS + 500);
    mockReadFile.mockResolvedValue(long);
    const attachment = await extractDocumentText('uri', 'big.txt');
    expect(attachment.truncated).toBe(true);
    expect(attachment.text).toHaveLength(MAX_ATTACHMENT_CHARS);
    expect(attachment.originalCharCount).toBe(MAX_ATTACHMENT_CHARS + 500);
  });

  it('does not truncate documents at exactly the limit', async () => {
    const exact = 'y'.repeat(MAX_ATTACHMENT_CHARS);
    mockReadFile.mockResolvedValue(exact);
    const attachment = await extractDocumentText('uri', 'exact.txt');
    expect(attachment.truncated).toBe(false);
    expect(attachment.text).toHaveLength(MAX_ATTACHMENT_CHARS);
  });

  it('extracts PDF text with real page labels through bounded staging', async () => {
    (nativePdf!.extractPdf as jest.Mock).mockResolvedValue({
      pages: [
        {page: 1, text: 'First page'},
        {page: 2, text: 'Second page'},
      ],
    });
    const attachment = await extractDocumentText(
      'content://docs/test.pdf',
      'test.pdf',
      'application/pdf',
    );
    expect(attachment.text).toBe(
      '--- Page 1 ---\nFirst page\n\n--- Page 2 ---\nSecond page',
    );
    expect(copyFileBounded).toHaveBeenCalledWith(
      'content://docs/test.pdf',
      expect.stringMatching(/original\.pdf$/),
      MAX_ATTACHMENT_BYTES,
      expect.stringMatching(/^attachment-/),
      undefined,
    );
    expect(RNFS.unlink).toHaveBeenCalledWith(
      expect.stringMatching(/\/documents\/attachment-[^/]+$/),
    );
  });

  it('explains that scanned PDFs need selectable text instead of pretending OCR', async () => {
    (nativePdf!.extractPdf as jest.Mock).mockResolvedValue({
      pages: [{page: 1, text: ''}],
    });
    const error = await expectExtractionError(
      extractDocumentText('uri', 'scan.pdf', 'application/pdf'),
      'extraction-failed',
    );
    expect(error.message).toMatch(/no selectable text/i);
    expect(mockReadFile).not.toHaveBeenCalled();
  });

  it('rejects unsupported types', async () => {
    await expectExtractionError(
      extractDocumentText('uri', 'photo.png', 'image/png'),
      'unsupported-type',
    );
    expect(mockReadFile).not.toHaveBeenCalled();
  });

  it('rejects oversized files before reading', async () => {
    await expectExtractionError(
      extractDocumentText(
        'uri',
        'huge.txt',
        'text/plain',
        MAX_ATTACHMENT_BYTES + 1,
      ),
      'file-too-large',
    );
    expect(mockReadFile).not.toHaveBeenCalled();
  });

  it('wraps corrupt DOCX archives as extraction failures', async () => {
    mockReadFile.mockResolvedValue('not-a-zip-at-all');
    await expectExtractionError(
      extractDocumentText('uri', 'broken.docx'),
      'extraction-failed',
    );
  });

  it('fails when the DOCX has no document.xml', async () => {
    const zip = new JSZip();
    zip.file('word/other.xml', '<w:document/>');
    mockReadFile.mockResolvedValue(await zip.generateAsync({type: 'base64'}));
    await expectExtractionError(
      extractDocumentText('uri', 'empty.docx'),
      'extraction-failed',
    );
  });

  it('wraps RNFS read failures as extraction failures', async () => {
    mockReadFile.mockRejectedValue(new Error('permission denied'));
    await expectExtractionError(
      extractDocumentText('uri', 'notes.txt'),
      'extraction-failed',
    );
    expect(RNFS.unlink).toHaveBeenCalled();
  });
});

describe('formatAttachmentBlock / injectAttachmentIntoInput', () => {
  const attachment = {
    filename: 'report.docx',
    text: 'doc body',
    truncated: false,
    originalCharCount: 8,
  };

  it('formats the delimited block exactly', () => {
    expect(formatAttachmentBlock(attachment)).toBe(
      '--- Attached document: report.docx ---\ndoc body',
    );
  });

  it('prepends the block before the pattern input', () => {
    expect(injectAttachmentIntoInput('summarize this', attachment)).toBe(
      '--- Attached document: report.docx ---\ndoc body\n\nsummarize this',
    );
  });

  it('returns the block alone when the input is empty', () => {
    expect(injectAttachmentIntoInput('   ', attachment)).toBe(
      '--- Attached document: report.docx ---\ndoc body',
    );
  });

  it('passes input through unchanged without an attachment', () => {
    expect(injectAttachmentIntoInput('hello', null)).toBe('hello');
    expect(injectAttachmentIntoInput('hello', undefined)).toBe('hello');
  });
});
