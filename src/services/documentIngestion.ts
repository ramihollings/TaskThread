/** Local pattern attachments. PDF uses the native text extractor; TXT/DOCX preserve
 * their existing formatting and 12k-character context limit. All source reads are
 * staged through a native 10 MiB byte cap and deleted after extraction. */

import {XMLParser} from 'fast-xml-parser';
import * as RNFS from '@dr.pogodin/react-native-fs';
import {v4 as uuid} from 'uuid';
import {copyFileBounded} from './files/boundedCopy';
import {boundedDocxXml, extractPages} from './documents/extraction';
import {activeDocumentStages} from './documents/temporaryFiles';
import {checkDocumentCancelled} from './documents/types';

/** Max characters of extracted text injected into a pattern run. */
export const MAX_ATTACHMENT_CHARS = 12000;

/** Refuse to read files larger than this (bytes) — guards against OOM. */
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

export type SupportedDocKind = 'txt' | 'docx' | 'pdf';

export interface DocumentAttachment {
  /** Original file name, e.g. "report.docx". */
  filename: string;
  /** Extracted text, already truncated to MAX_ATTACHMENT_CHARS. */
  text: string;
  /** True when the extracted text exceeded MAX_ATTACHMENT_CHARS. */
  truncated: boolean;
  /** Character count before truncation (for the UI note). */
  originalCharCount: number;
}

export type ExtractionErrorCode =
  | 'unsupported-type'
  | 'pdf-coming-soon'
  | 'file-too-large'
  | 'extraction-failed';

export class DocumentExtractionError extends Error {
  readonly code: ExtractionErrorCode;
  constructor(code: ExtractionErrorCode, message: string) {
    super(message);
    this.name = 'DocumentExtractionError';
    this.code = code;
  }
}

const TXT_MIME = 'text/plain';
const DOCX_MIME =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const PDF_MIME = 'application/pdf';

type DetectedKind = SupportedDocKind | 'pdf' | null;

/** Detect the document kind from file name extension, falling back to MIME. */
export function detectDocKind(
  filename: string,
  mimeType?: string,
): DetectedKind {
  const ext = filename.split('.').pop()?.toLowerCase();
  if (ext === 'txt') {
    return 'txt';
  }
  if (ext === 'docx') {
    return 'docx';
  }
  if (ext === 'pdf') {
    return 'pdf';
  }
  if (mimeType === TXT_MIME) {
    return 'txt';
  }
  if (mimeType === DOCX_MIME) {
    return 'docx';
  }
  if (mimeType === PDF_MIME) {
    return 'pdf';
  }
  return null;
}

function localName(key: string): string {
  const i = key.indexOf(':');
  return i >= 0 ? key.slice(i + 1) : key;
}

function textValue(value: unknown): string {
  if (value == null) {
    return '';
  }
  // fast-xml-parser coerces numeric-looking text to numbers.
  return typeof value === 'string' ? value : String(value);
}

/**
 * Flatten word/document.xml into plain text. Each <w:p> becomes a paragraph
 * (joined with a blank line); <w:t> runs are concatenated in document order,
 * <w:tab> becomes a tab and <w:br> a line break. Tables degrade gracefully:
 * their cells' paragraphs become plain lines.
 */
export function docxXmlToText(xml: string): string {
  const parser = new XMLParser({
    ignoreAttributes: true,
    trimValues: false,
    // processEntities decodes &amp;/&lt;/&gt;/&quot;/&apos;; htmlEntities
    // additionally decodes numeric references like &#37; / &#x41;.
    processEntities: true,
    htmlEntities: true,
  });
  const parsed: unknown = parser.parse(xml);
  const paragraphs: string[] = [];
  let current: string[] | null = null;

  const pushParagraph = () => {
    if (current !== null) {
      paragraphs.push(current.join(''));
      current = null;
    }
  };
  const appendText = (value: unknown) => {
    if (current === null) {
      current = [];
    }
    current.push(textValue(value));
  };

  const walk = (node: unknown): void => {
    if (node === null || node === undefined || typeof node !== 'object') {
      return;
    }
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    for (const [key, value] of Object.entries(
      node as Record<string, unknown>,
    )) {
      const name = localName(key);
      if (name === 'p') {
        // Repeated <w:p> elements parse as an array — each entry is its
        // own paragraph.
        const paras = Array.isArray(value) ? value : [value];
        for (const para of paras) {
          pushParagraph();
          current = [];
          walk(para);
          pushParagraph();
        }
      } else if (name === 't') {
        if (Array.isArray(value)) {
          value.forEach(appendText);
        } else {
          appendText(value);
        }
      } else if (name === 'tab') {
        appendText('\t');
      } else if (name === 'br') {
        appendText('\n');
      } else {
        walk(value);
      }
    }
  };

  walk(parsed);
  pushParagraph();
  return paragraphs
    .map(p => p.replace(/[ \t]+$/gm, ''))
    .filter(p => p.trim().length > 0)
    .join('\n\n');
}

async function extractDocxText(
  base64: string,
  signal?: AbortSignal,
): Promise<string> {
  return docxXmlToText(await boundedDocxXml(base64, signal));
}

async function removeAttachmentStage(directory: string): Promise<void> {
  try {
    await RNFS.unlink(directory);
  } catch {
    throw new DocumentExtractionError(
      'extraction-failed',
      'The temporary attachment copy could not be removed. Free storage and reopen Documents to retry cleanup.',
    );
  }
}

/**
 * Extract text from a picked document. Reads the file with RNFS
 * (content:// URIs included) and returns the attachment payload with
 * truncation applied.
 *
 * @throws DocumentExtractionError with a machine-readable `code` for the UI.
 */
export async function extractDocumentText(
  uri: string,
  filename: string,
  mimeType?: string,
  sizeBytes?: number,
  signal?: AbortSignal,
  decodeText?: (raw: string) => string,
): Promise<DocumentAttachment> {
  const kind = detectDocKind(filename, mimeType);
  if (kind === null) {
    throw new DocumentExtractionError(
      'unsupported-type',
      `Unsupported file type: ${filename}`,
    );
  }
  if (sizeBytes !== undefined && sizeBytes > MAX_ATTACHMENT_BYTES) {
    throw new DocumentExtractionError(
      'file-too-large',
      `File exceeds the ${MAX_ATTACHMENT_BYTES / (1024 * 1024)} MB limit`,
    );
  }

  let raw: string;
  const operationId = `attachment-${uuid()}`;
  const directory = `${RNFS.DocumentDirectoryPath}/documents/${operationId}`;
  activeDocumentStages.add(operationId);
  let created = false;
  try {
    checkDocumentCancelled(signal);
    if (await RNFS.exists(directory)) {
      throw new Error(
        'Attachment staging identifier already exists. Try again.',
      );
    }
    await RNFS.mkdir(directory, {NSURLIsExcludedFromBackupKey: true});
    created = true;
    const path = `${directory}/original.${kind}`;
    await copyFileBounded(uri, path, MAX_ATTACHMENT_BYTES, operationId, signal);
    checkDocumentCancelled(signal);
    if (kind === 'txt') {
      raw = await RNFS.readFile(path, 'utf8');
    } else if (kind === 'docx') {
      raw = await extractDocxText(await RNFS.readFile(path, 'base64'), signal);
    } else {
      const pages = await extractPages(path, 'pdf', operationId, signal);
      if (!pages.some(page => page.text.trim())) {
        throw new Error(
          'This PDF has no selectable text. Import a text-enabled copy; OCR is not included yet.',
        );
      }
      raw = pages
        .map(page => `--- Page ${page.page} ---\n${page.text}`)
        .join('\n\n');
    }
    checkDocumentCancelled(signal);
  } catch (error) {
    if (error instanceof DocumentExtractionError) {
      throw error;
    }
    throw new DocumentExtractionError(
      'extraction-failed',
      error instanceof Error ? error.message : String(error),
    );
  } finally {
    try {
      if (created) {
        await removeAttachmentStage(directory);
      }
    } finally {
      activeDocumentStages.delete(operationId);
    }
  }

  // Local newsletter and HTML headers can exceed the entire preview budget.
  // Decode only after the temporary copy is gone and before clipping the body.
  if (kind === 'txt' && decodeText) raw = decodeText(raw);
  const originalCharCount = raw.length;
  const truncated = raw.length > MAX_ATTACHMENT_CHARS;
  return {
    filename,
    text: truncated ? raw.slice(0, MAX_ATTACHMENT_CHARS) : raw,
    truncated,
    originalCharCount,
  };
}

/**
 * Format an attachment as the delimited block injected into a pattern run:
 * `--- Attached document: <filename> ---\n<text>`
 */
export function formatAttachmentBlock(attachment: DocumentAttachment): string {
  return `--- Attached document: ${attachment.filename} ---\n${attachment.text}`;
}

/**
 * Prepend an attachment block to the rendered pattern input. The block goes
 * first so the document is unmissable regardless of the pattern template.
 */
export function injectAttachmentIntoInput(
  input: string,
  attachment: DocumentAttachment | null | undefined,
): string {
  if (!attachment) {
    return input;
  }
  const block = formatAttachmentBlock(attachment);
  return input.trim() ? `${block}\n\n${input}` : block;
}
