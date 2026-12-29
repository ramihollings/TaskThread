import type {
  ComposioClient,
  ComposioToolkitConnection,
} from '../composio/client';
import {clean, excerpt, PAGE, type Candidate, type Source} from './source';

type Row = Record<string, unknown>;

function record(value: unknown): Row {
  return value && typeof value === 'object' ? (value as Row) : {};
}

function notionTitle(item: Row) {
  for (const field of [item, ...Object.values(record(item.properties))]) {
    const value = record(field).title;
    if (Array.isArray(value)) {
      return value.map(part => record(part).plain_text).join('');
    }
  }
  return item.title;
}

// No tool name, argument, model instruction or credential can come from a
// remote catalog. A new integration must explicitly declare the fields it reads.
const readers = [
  {
    slug: 'github',
    title: 'GitHub stars',
    host: 'github.com',
    operation: 'GITHUB_LIST_REPOSITORIES_STARRED_BY_THE_AUTHENTICATED_USER',
    args: {page: 1, per_page: PAGE, sort: 'created', direction: 'desc'},
    fields: (row: Row) => {
      const repo = record(row.repo ?? row);
      return [repo.full_name, repo.description, repo.html_url];
    },
  },
  {
    slug: 'googledrive',
    title: 'Recent Drive files',
    host: 'google.com',
    operation: 'GOOGLEDRIVE_FIND_FILE',
    args: {
      q: 'trashed = false',
      orderBy: 'modifiedTime desc',
      pageSize: PAGE,
      fields:
        'nextPageToken,files(id,name,webViewLink,description,modifiedTime)',
    },
    fields: (row: Row) => [row.name, row.description, row.webViewLink],
  },
  {
    slug: 'notion',
    title: 'Notion pages',
    host: 'notion.so',
    operation: 'NOTION_SEARCH_NOTION_PAGE',
    args: {
      page_size: PAGE,
      filter_value: 'page',
      timestamp: 'last_edited_time',
      direction: 'descending',
    },
    fields: (row: Row) => [notionTitle(row), '', row.url],
  },
];

function rows(value: unknown): unknown[] {
  for (let i = 0; i < 5; i++) {
    if (Array.isArray(value)) return value.slice(0, PAGE);
    if (typeof value === 'string') {
      value = JSON.parse(value);
    } else {
      const item = record(value);
      value =
        item.files ??
        item.results ??
        item.items ??
        item.data ??
        item.response_data;
    }
  }
  throw Error('Unrecognized source response');
}

function safeLink(value: unknown, host: string) {
  if (typeof value !== 'string' || value.length > 1024) return;
  try {
    const url = new URL(value);
    if (
      url.protocol === 'https:' &&
      !url.port &&
      !url.username &&
      !url.password &&
      (url.hostname === host || url.hostname.endsWith('.' + host))
    ) {
      return url.origin + url.pathname;
    }
  } catch {
    return;
  }
}

type PersonalProject = {
  hasApiKey: boolean;
  userId: string;
  connections: ComposioToolkitConnection[];
  getClient(): Promise<Pick<ComposioClient, 'executeTool'> | null>;
};

export function composioSources(project: PersonalProject): Source[] {
  const {userId} = project;
  if (!project.hasApiKey || !userId) return [];
  const sources: Source[] = [];
  for (const account of project.connections) {
    const reader = readers.find(r => r.slug === account.toolkitSlug);
    const id = account.connectedAccountId;
    const active = () =>
      project.hasApiKey &&
      project.userId === userId &&
      project.connections.includes(account) &&
      account.status === 'ACTIVE' &&
      account.connectedAccountId === id &&
      account.toolkitSlug === reader?.slug;
    if (
      !reader ||
      !active() ||
      !id.trim() ||
      id.trim().toLowerCase() === 'instant_account'
    )
      continue;
    sources.push({
      title: reader.title + ' · …' + id.slice(-5),
      async list(signal) {
        const client = await project.getClient();
        if (!client || signal.aborted || !active()) throw Error('Disconnected');
        const result = await client.executeTool(
          reader.operation,
          userId,
          reader.args,
          id,
          signal,
        );
        if (!result.successful || signal.aborted || !active())
          throw Error('Read failed');
        return candidates(
          reader,
          result.data,
          () => active() && !signal.aborted,
        );
      },
    });
  }
  return sources;
}

function candidates(
  reader: (typeof readers)[number],
  data: unknown,
  active: () => boolean,
) {
  const items: Candidate[] = [];
  for (const item of rows(data)) {
    const [name, description, url] = reader.fields(record(item));
    const title = clean(name);
    if (!title) continue;
    const link = safeLink(url, reader.host);
    const text = excerpt(title, reader.title, description, link);
    items.push({
      title,
      summary: clean(description, 350),
      detail: 'Preview · ' + reader.title,
      preview: async () => {
        if (!active()) throw Error('Disconnected');
        return text;
      },
    });
  }
  return items;
}

// Hosted imports reuse the exact same preview policy. The device sends only
// the selected account and toolkit, never a tool name, query or notebook.
export function linkedSource(
  account: ComposioToolkitConnection,
  read: (signal: AbortSignal) => Promise<unknown>,
): Source {
  const reader = readers.find(r => r.slug === account.toolkitSlug);
  if (!reader || account.status !== 'ACTIVE') throw Error('Unavailable');
  return {
    title: reader.title + ' · …' + account.connectedAccountId.slice(-5),
    async list(signal) {
      const data = await read(signal);
      if (signal.aborted) throw Error('Cancelled');
      return candidates(reader, data, () => !signal.aborted);
    },
  };
}
