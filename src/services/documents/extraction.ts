import * as RNFS from '@dr.pogodin/react-native-fs';
import JSZip from 'jszip';
import {XMLParser} from 'fast-xml-parser';
import NativeDocumentExtractor from '../../specs/NativeDocumentExtractor';
import {
  checkDocumentCancelled,
  MAX_DOCUMENT_CHARS,
  MAX_DOCUMENT_PAGES,
  type DocumentKind,
  type DocumentPage,
} from './types';

/** Keep interleaved text/runs/tabs/breaks in the order Word stores them. */
export function docxBodyText(xml: string): string {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) {
    throw new Error('Unsupported DOCX XML declarations.');
  }
  const nodes: unknown = new XMLParser({
    preserveOrder: true,
    ignoreAttributes: true,
    trimValues: false,
    parseTagValue: false,
    processEntities: true,
    htmlEntities: true,
  }).parse(xml);
  const output: string[] = [];
  const visit = (node: unknown, textNode = false): void => {
    if (Array.isArray(node)) {
      node.forEach(value => visit(value, textNode));
      return;
    }
    if (!node || typeof node !== 'object') {
      return;
    }
    for (const [key, value] of Object.entries(node)) {
      const tag = key.split(':').pop();
      if (key === '#text') {
        if (textNode) {
          output.push(String(value));
        }
      } else if (tag === 'tab') {
        output.push('\t');
      } else if (tag === 'br' || tag === 'cr') {
        output.push('\n');
      } else {
        visit(value, tag === 't');
        if (tag === 'p') {
          output.push('\n\n');
        }
      }
    }
  };
  visit(nodes);
  return output.join('').trim();
}

export async function boundedDocxXml(
  base64: string,
  signal?: AbortSignal,
): Promise<string> {
  const archive = await JSZip.loadAsync(base64, {
    base64: true,
  });
  const document = archive.file('word/document.xml');
  if (!document) {
    throw new Error('The DOCX archive has no document text.');
  }
  // Check the central directory before inflating; also check actual output below.
  const advertised = (
    document as unknown as {_data?: {uncompressedSize?: number}}
  )._data?.uncompressedSize;
  if (
    typeof advertised !== 'number' ||
    advertised < 0 ||
    advertised > 8 * 1024 * 1024
  ) {
    throw new Error('DOCX text exceeds the safe extraction limit.');
  }
  const xml = await new Promise<string>((resolve, reject) => {
    const parts: string[] = [];
    let size = 0;
    let stopped = false;
    // JSZip exposes this documented streaming method but omits it from JSZipObject's typings.
    const stream = (
      document as typeof document & {
        internalStream(type: 'string'): JSZip.JSZipStreamHelper<string>;
      }
    ).internalStream('string');
    stream.on('data', (part: string) => {
      if (stopped) {
        return;
      }
      size += part.length;
      if (size > 8 * 1024 * 1024 || signal?.aborted) {
        stopped = true;
        stream.pause();
        reject(
          new Error(
            signal?.aborted
              ? 'Document import cancelled.'
              : 'DOCX text exceeds the safe extraction limit.',
          ),
        );
        return;
      }
      parts.push(part);
    });
    stream.on('error', reject);
    stream.on('end', () => {
      if (!stopped) {
        resolve(parts.join(''));
      }
    });
    stream.resume();
  });
  if (xml.length > 8 * 1024 * 1024 || /<!DOCTYPE|<!ENTITY/i.test(xml)) {
    throw new Error('This DOCX contains unsupported or oversized XML.');
  }
  return xml;
}

export async function extractPages(
  path: string,
  kind: DocumentKind,
  operationId: string,
  signal?: AbortSignal,
): Promise<DocumentPage[]> {
  checkDocumentCancelled(signal);
  let pages: DocumentPage[];
  if (kind === 'pdf') {
    if (!NativeDocumentExtractor) {
      throw new Error(
        'PDF text extraction requires an updated native app build.',
      );
    }
    const cancel = () => {
      NativeDocumentExtractor?.cancelExtraction(operationId).catch(() => {});
    };
    signal?.addEventListener('abort', cancel);
    try {
      pages = (await NativeDocumentExtractor.extractPdf(path, operationId))
        .pages;
    } finally {
      signal?.removeEventListener('abort', cancel);
    }
  } else if (kind === 'txt') {
    const text = await RNFS.readFile(path, 'utf8');
    if (text.includes('\u0000')) {
      throw new Error(
        'This file is not readable UTF-8 text. Export it as UTF-8 and import again.',
      );
    }
    pages = [{page: 1, text}];
  } else {
    const xml = await boundedDocxXml(
      await RNFS.readFile(path, 'base64'),
      signal,
    );
    // DOCX pagination depends on fonts/layout. Label it one text section, not invented printed pages.
    pages = [{page: 1, text: docxBodyText(xml)}];
  }
  checkDocumentCancelled(signal);
  if (
    !Array.isArray(pages) ||
    pages.length < 1 ||
    pages.length > MAX_DOCUMENT_PAGES ||
    pages.some(
      (page, index) => page.page !== index + 1 || typeof page.text !== 'string',
    )
  ) {
    throw new Error('Document extraction returned invalid pages.');
  }
  if (
    pages.reduce((sum, page) => sum + page.text.length, 0) > MAX_DOCUMENT_CHARS
  ) {
    throw new Error(
      'Document text exceeds the 1 million character limit. Split it into smaller files.',
    );
  }
  return pages;
}
