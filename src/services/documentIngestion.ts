/**
 * DocumentIngestion — on-device text extraction for pattern-run attachments.
 *
 * v1 scope: TXT and DOCX only. Everything runs in JS on-device; no server,
 * no vector DB, no chunking, no embeddings.
 *
 * PDF: there is no viable pure-JS PDF text-extraction library for React
 * Native (pdfjs-dist needs a browser/Node worker environment and breaks on
 * Hermes; native PDF text APIs would add native build risk). PDFs therefore
 * surface a "coming soon" error (see PDF_COMING_SOON below) until a
 * native- or WebView-based extractor lands. TODO(M3-followup): evaluate
 * react-native-pdf text APIs or a WebView-hosted pdfjs-dist worker.
 *
 * Dependencies (both pure JS, zero native code / native build risk):
 * - jszip — unzips the DOCX (OOXML) container. Dual-licensed MIT *or*
 *   GPLv3; we use it under the MIT license. (package.json "license" field
 *   reads "(MIT OR GPL-3.0-or-later)"; LICENSE.markdown confirms the MIT
 *   option. No GPL code is incorporated — the GPLv3 option is not exercised.)
 * - fast-xml-parser (MIT) — parses word/document.xml.
 */

import JSZip from 'jszip';
import {XMLParser} from 'fast-xml-parser';
import * as RNFS from '@dr.pogodin/react-native-fs';

/** Max characters of extracted text injected into a pattern run. */
export const MAX_ATTACHMENT_CHARS = 12000;

/** Refuse to read files larger than this (bytes) — guards against OOM. */
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

export type SupportedDocKind = 'txt' | 'docx';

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

async function extractDocxText(base64: string): Promise<string> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(base64, {base64: true});
  } catch (error) {
    throw new DocumentExtractionError(
      'extraction-failed',
      `Not a readable .docx archive: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  const docFile = zip.file('word/document.xml');
  if (!docFile) {
    throw new DocumentExtractionError(
      'extraction-failed',
      'The .docx archive has no word/document.xml',
    );
  }
  const xml = await docFile.async('string');
  return docxXmlToText(xml);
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
): Promise<DocumentAttachment> {
  const kind = detectDocKind(filename, mimeType);
  if (kind === 'pdf') {
    throw new DocumentExtractionError(
      'pdf-coming-soon',
      'PDF attachments are coming soon',
    );
  }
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
  try {
    if (kind === 'txt') {
      raw = await RNFS.readFile(uri, 'utf8');
    } else {
      const base64 = await RNFS.readFile(uri, 'base64');
      raw = await extractDocxText(base64);
    }
  } catch (error) {
    if (error instanceof DocumentExtractionError) {
      throw error;
    }
    throw new DocumentExtractionError(
      'extraction-failed',
      error instanceof Error ? error.message : String(error),
    );
  }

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
