/**
 * Render a Space as a self-contained HTML document for the sandboxed WebView.
 *
 * Security envelope — follows the HtmlPreviewBubble / sandbox pattern:
 * - CSP `default-src 'none'` (no network, no images, no fonts, no forms);
 *   inline `<style>` only. No `<script>` at all in generated output, so
 *   there is no script surface to audit.
 * - No native bridge: no `onMessage`, no `injectedJavaScript`, no
 *   `postMessage`. The page is inert display.
 * - Loaded with `baseUrl: 'about:blank'` by the screen (opaque origin).
 * - All data is HTML-escaped before interpolation. Rows that arrive from
 *   a connected app are UNTRUSTED input (same rule as browser-extracted
 *   text): escaping is what stops a crafted email subject / calendar title
 *   / issue title from breaking out of its element. `escapeHtml` also
 *   neutralises `</script` sequences even though no script block exists.
 *
 * Look: the dark obsidian tokens from WS5b (background #0A0C10, surfaces
 * #0F1218, champagne #FFE5B4 accent) — the same palette as the app, not a
 * different look invented for Spaces.
 */
import type {Space, SpaceDataRow} from './types';
import {KIND_LABELS, refreshLabel} from './types';

/**
 * CSP for a generated Space page. `default-src 'none'` denies every
 * resource type; `style-src 'unsafe-inline'` exists only so the
 * on-device-generated `<style>` block can apply. No script-src at all:
 * generated Spaces contain no JavaScript.
 */
export const SPACE_CSP =
  "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'";

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Truncate a row field so one hostile/oversized value cannot bloat the page. */
export function truncateRowText(value: string, max = 200): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

function renderRow(row: SpaceDataRow): string {
  const title = escapeHtml(truncateRowText(row.title || 'Untitled'));
  const detail = row.detail
    ? `<div class="detail">${escapeHtml(truncateRowText(row.detail))}</div>`
    : '';
  const status = row.status
    ? `<span class="status">${escapeHtml(truncateRowText(row.status, 40))}</span>`
    : '';
  return `<li class="row"><div class="row-main"><div class="title">${title}</div>${detail}</div>${status}</li>`;
}

/**
 * Normalise raw Composio tool output into display rows. The shape of a
 * tool result varies by toolkit (arrays, `{items: [...]}`, `{data: [...]}`,
 * single objects), so this is deliberately tolerant — but it never trusts
 * field names blindly: only plain string fields are read, everything is
 * escaped at render time, and at most MAX rows survive.
 */
export function extractRowsFromComposioData(
  data: unknown,
  maxRows = 50,
): SpaceDataRow[] {
  if (typeof data === 'string') {
    return data.trim() ? [{title: data.trim()}] : [];
  }
  const items: unknown[] = Array.isArray(data)
    ? data
    : Array.isArray((data as any)?.items)
      ? (data as any).items
      : Array.isArray((data as any)?.data)
        ? (data as any).data
        : data && typeof data === 'object'
          ? [data]
          : [];
  const rows: SpaceDataRow[] = [];
  for (const item of items) {
    if (rows.length >= maxRows) {
      break;
    }
    if (typeof item === 'string') {
      if (item.trim()) {
        rows.push({title: item.trim()});
      }
      continue;
    }
    if (typeof item !== 'object' || item === null) {
      continue;
    }
    const o = item as Record<string, unknown>;
    const pick = (...keys: string[]): string | undefined => {
      for (const k of keys) {
        const v = o[k];
        if (typeof v === 'string' && v.trim()) {
          return v.trim();
        }
      }
      return undefined;
    };
    const title = pick(
      'title',
      'subject',
      'summary',
      'name',
      'text',
      'message',
      'description',
    );
    if (!title) {
      continue;
    }
    rows.push({
      title,
      detail: pick('detail', 'snippet', 'body', 'start', 'date', 'due', 'assignee', 'from'),
      status: pick('status', 'state', 'label', 'priority'),
    });
  }
  return rows;
}

export function buildSpaceHtml(space: Space): string {
  const kindLabel = KIND_LABELS[space.kind];
  const name = escapeHtml(space.name);
  const description = escapeHtml(space.description);
  const rows = space.data.slice(0, 50);
  const body =
    rows.length > 0
      ? `<ul class="rows">${rows.map(renderRow).join('')}</ul>`
      : `<p class="empty">Nothing here yet. ${
          space.source.connected
            ? 'Refresh to pull the latest from ' +
              escapeHtml(space.source.label) +
              '.'
            : 'Add items on this device, or connect ' +
              escapeHtml(space.source.label) +
              ' to fill this in automatically.'
        }</p>`;
  const sourceNote = space.source.connected
    ? `Refreshes from ${escapeHtml(space.source.label)} · ${escapeHtml(
        refreshLabel(space.refreshMinutes),
      )}`
    : `${escapeHtml(space.source.enrichmentNote)} · ${escapeHtml(
        refreshLabel(space.refreshMinutes),
      )}`;
  const refreshed = space.lastRefreshedAt
    ? `Last refreshed ${escapeHtml(
        new Date(space.lastRefreshedAt).toLocaleString(),
      )}`
    : 'Not refreshed yet';
  const refreshNote = space.lastRefreshNote
    ? `<p class="note">${escapeHtml(space.lastRefreshNote)}</p>`
    : '';

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta http-equiv="Content-Security-Policy" content="${SPACE_CSP}" />
<style>
  html, body { margin: 0; padding: 0; background: #0A0C10; color: #F5F5F7; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; }
  body { padding: 16px; }
  .kind { font-size: 12px; letter-spacing: 0.12em; text-transform: uppercase; color: #FFE5B4; }
  h1 { font-size: 22px; margin: 8px 0 4px 0; font-weight: 600; }
  .desc { font-size: 14px; line-height: 20px; color: rgba(245,245,247,0.7); margin: 0 0 16px 0; }
  .rows { list-style: none; margin: 0; padding: 0; }
  .row { display: flex; justify-content: space-between; gap: 12px; background: #0F1218; border: 1px solid rgba(255,255,255,0.08); border-radius: 12px; padding: 12px; margin-bottom: 8px; }
  .row-main { min-width: 0; }
  .title { font-size: 16px; line-height: 24px; }
  .detail { font-size: 14px; line-height: 20px; color: rgba(245,245,247,0.7); margin-top: 2px; word-break: break-word; }
  .status { flex-shrink: 0; font-size: 12px; color: #FFE5B4; border: 1px solid rgba(255,229,180,0.4); border-radius: 999px; padding: 2px 8px; height: fit-content; }
  .empty { font-size: 14px; line-height: 20px; color: rgba(245,245,247,0.7); background: #0F1218; border: 1px solid rgba(255,255,255,0.08); border-radius: 12px; padding: 16px; }
  .meta { font-size: 12px; line-height: 16px; color: rgba(245,245,247,0.55); margin: 16px 0 0 0; }
  .note { font-size: 12px; line-height: 16px; color: rgba(245,245,247,0.55); margin: 4px 0 0 0; }
</style>
</head>
<body>
<div class="kind">${escapeHtml(kindLabel)}</div>
<h1>${name}</h1>
<p class="desc">${description}</p>
${body}
<p class="meta">${sourceNote} · ${refreshed}</p>
${refreshNote}
</body>
</html>`;
}
