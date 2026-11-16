import type {Space} from './types';
import {KIND_LABELS} from './types';
import {buildSpaceHtml} from './render';

export function buildSpaceExport(
  space: Space,
  format: 'html' | 'text',
): {filename: string; mimeType: string; content: string} {
  const stem =
    space.name
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) || 'thread-space';
  if (format === 'html') {
    return {
      filename: `${stem}.html`,
      mimeType: 'text/html',
      content: buildSpaceHtml(space).replace(
        '<body>',
        '<body><p class="note">Exported snapshot · This copy does not refresh.</p>',
      ),
    };
  }
  return {
    filename: `${stem}.txt`,
    mimeType: 'text/plain',
    content: `${space.name}\n${KIND_LABELS[space.kind]} · Task Thread\n\n${space.description}\n\n${space.data.map(row => `• ${row.title}${row.status ? ` [${row.status}]` : ''}${row.detail ? `\n  ${row.detail}` : ''}`).join('\n\n')}\n\nSaved locally: ${new Date(space.updatedAt).toISOString()}\nThis is an exported snapshot; it does not refresh.\n`,
  };
}
