import {
  database,
  ChatSession,
  Message,
  CompletionSetting,
  isDatabaseDegraded,
} from '../../database';
import {defaultCompletionParams} from '../../utils/completionSettingsVersions';
import {mergeRows, type Dataset} from './workspaceSync';

type Line = {
  id: string;
  author: string;
  text: string;
  position: number;
  createdAt: number;
};
type Conversation = {
  id: string;
  title: string;
  date: string;
  pinned: boolean;
  messages: Line[];
};
const byId = (a: {id: string}, b: {id: string}) => a.id.localeCompare(b.id);
const validId = (s: string) =>
  typeof s === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(s);
function parse(raw: string): Conversation[] {
  const chats: Conversation[] = JSON.parse(raw);
  const sessions = new Set<string>(),
    messages = new Set<string>();
  if (!Array.isArray(chats)) throw Error('Invalid chats');
  for (const c of chats) {
    if (
      !validId(c.id) ||
      sessions.has(c.id) ||
      typeof c.title !== 'string' ||
      typeof c.date !== 'string' ||
      !Number.isFinite(Date.parse(c.date)) ||
      typeof c.pinned !== 'boolean' ||
      !Array.isArray(c.messages)
    )
      throw Error('Invalid chat');
    sessions.add(c.id);
    for (const m of c.messages) {
      if (
        !validId(m.id) ||
        messages.has(m.id) ||
        typeof m.text !== 'string' ||
        typeof m.author !== 'string' ||
        !Number.isSafeInteger(m.position) ||
        !Number.isFinite(m.createdAt)
      )
        throw Error('Invalid message');
      messages.add(m.id);
    }
  }
  return chats;
}

// Only visible words travel. Never copy tool calls, file URIs, provider settings
// or hidden reasoning into another device's executable conversation state.
async function scan() {
  if (isDatabaseDegraded()) throw Error('Chat database unavailable');
  const sessions = database.collections.get<ChatSession>('chat_sessions');
  const messages = database.collections.get<Message>('messages');
  const rows = await sessions.query().fetch();
  const lines = await messages.query().fetch();
  const map = new Map<string, Line[]>();
  for (const m of lines) {
    if (m.type !== 'text' && m.type !== 'assistant_turn') continue;
    const text =
      m.type === 'text'
        ? (m.text ?? '')
        : (JSON.parse(m.metadata || '{}').steps ?? [])
            .map((s: {content?: string}) => s.content)
            .filter(Boolean)
            .join('\n');
    const group = map.get(m.sessionId) ?? [];
    group.push({
      id: m.id,
      author: m.author,
      text,
      position: m.position,
      createdAt: m.createdAt,
    });
    map.set(m.sessionId, group);
  }
  const data = rows
    .map(s => ({
      id: s.id,
      title: s.title,
      date: s.date,
      pinned: !!s.pinned,
      messages: (map.get(s.id) ?? []).sort(byId),
    }))
    .sort(byId);
  return {sessions, messages, rows, lines, data};
}

export function chatDataset(store: {
  activeSessionId: string | null;
  isGenerating: boolean;
  isPreparing: boolean;
  loadSessionList(opts: {force: boolean}): Promise<void>;
}): Dataset<Conversation[]> {
  const idle = () => {
    if (store.isGenerating || store.isPreparing) throw Error('Chat busy');
  };
  return {
    channel: 'chats',
    parse,
    read: () =>
      database.read(async () => {
        idle();
        return (await scan()).data;
      }),
    merge: (base, a, b, choose) =>
      mergeRows(base ?? [], a, b, choose, 'a chat').sort(byId),
    async apply(expected, next, current) {
      await database.write(async () => {
        const {sessions, messages, rows, lines, data} = await scan();
        const settings = database.collections.get<CompletionSetting>(
          'completion_settings',
        );
        const configs = await settings.query().fetch();
        current();
        idle();
        if (JSON.stringify(data) !== expected) throw Error('Chat changed');
        const target = new Map(next.map(c => [c.id, c]));
        const changed = new Set(
          data
            .filter(c => JSON.stringify(c) !== JSON.stringify(target.get(c.id)))
            .map(c => c.id),
        );
        if (store.activeSessionId && changed.has(store.activeSessionId))
          throw Error('Chat open');
        const before = new Map(rows.map(s => [s.id, s]));
        const existing = new Map(lines.map(m => [m.id, m]));
        const keep = new Set<string>();
        for (const chat of next) {
          for (const line of chat.messages) {
            const original = existing.get(line.id);
            if (
              original &&
              (original.sessionId !== chat.id ||
                !['text', 'assistant_turn'].includes(original.type))
            )
              throw Error('Message ID collision');
            keep.add(line.id);
          }
        }
        const batch: (ChatSession | Message | CompletionSetting)[] = [];
        for (const c of rows)
          if (!target.has(c.id)) batch.push(c.prepareDestroyPermanently());
        for (const s of configs)
          if (changed.has(s.sessionId) && !target.has(s.sessionId))
            batch.push(s.prepareDestroyPermanently());
        for (const m of lines)
          if (
            changed.has(m.sessionId) &&
            (!target.has(m.sessionId) ||
              (!keep.has(m.id) && ['text', 'assistant_turn'].includes(m.type)))
          )
            batch.push(m.prepareDestroyPermanently());
        for (const c of next) {
          const old = before.get(c.id);
          if (old && !changed.has(c.id)) continue;
          const fill = (row: ChatSession) => {
            row.title = c.title;
            row.date = c.date;
            row.pinned = c.pinned;
          };
          if (old) batch.push(old.prepareUpdate(fill));
          else {
            batch.push(
              sessions.prepareCreate(row => {
                row._raw.id = c.id;
                fill(row);
              }),
            );
            batch.push(
              settings.prepareCreate(row => {
                row.sessionId = c.id;
                row.settings = JSON.stringify(defaultCompletionParams);
              }),
            );
          }
          for (const line of c.messages) {
            const previous = existing.get(line.id);
            const write = (m: Message) => {
              m.sessionId = c.id;
              m.author = line.author;
              m.text = line.text;
              m.position = line.position;
              m.createdAt = line.createdAt;
              m.type = 'text';
              m.metadata = '{}';
            };
            if (!previous)
              batch.push(
                messages.prepareCreate(row => {
                  row._raw.id = line.id;
                  write(row);
                }),
              );
            else {
              const original = data
                .find(x => x.id === c.id)
                ?.messages.find(x => x.id === line.id);
              if (JSON.stringify(original) !== JSON.stringify(line))
                batch.push(previous.prepareUpdate(write));
            }
          }
        }
        await database.batch(...batch);
      });
      await store.loadSessionList({force: true});
    },
  };
}
