import {DurableObject} from 'cloudflare:workers';

// Each deployment accepts a single private, encrypted notebook. The password
// authenticates the phone. Only the phone knows the encryption passphrase.
const limit = 4 * 1024 * 1024 + 49;
const response = (status, body = null, etag) =>
  new Response(body, {
    status,
    headers: {
      'Cache-Control': 'private, no-store, no-transform',
      'Content-Type': 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
      ...(etag ? {ETag: etag} : {}),
    },
  });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (
      url.protocol !== 'https:' ||
      url.pathname !== '/TaskThread.ttsync' ||
      url.search
    )
      return response(404);
    const password = env.SYNC_PASSWORD;
    if (
      typeof password !== 'string' ||
      !/^[a-zA-Z0-9_-]{32,128}$/.test(password)
    )
      return response(503);
    const encoder = new TextEncoder();
    const auth = encoder.encode(request.headers.get('Authorization') ?? '');
    const expected = encoder.encode('Basic ' + btoa('thread:' + password));
    if (
      auth.length !== expected.length ||
      !crypto.subtle.timingSafeEqual(auth, expected)
    )
      return response(401);
    const notebook = env.NOTEBOOK.getByName('personal');
    if (request.method === 'GET') {
      const row = await notebook.read();
      return row ? response(200, row.data, row.tag) : response(404);
    }
    if (request.method !== 'PUT') return response(405);
    const match = request.headers.get('If-Match');
    const create = request.headers.get('If-None-Match');
    if (
      match !== null
        ? create !== null || !/^"[a-f0-9-]{36}"$/.test(match)
        : create !== '*'
    )
      return response(412);
    const size = Number(request.headers.get('Content-Length'));
    if (
      !Number.isSafeInteger(size) ||
      size <= 49 ||
      size > limit ||
      request.headers.has('Content-Encoding')
    )
      return response(413);
    const data = await request.arrayBuffer();
    if (
      data.byteLength !== size ||
      new TextDecoder().decode(data.slice(0, 5)) !== 'TTKS1'
    )
      return response(400);
    const tag = await notebook.replace(match, data);
    return tag ? response(match ? 204 : 201, null, tag) : response(412);
  },
};

export class PersonalNotebook extends DurableObject {
  read() {
    return this.ctx.storage.kv.get('current') ?? null;
  }

  replace(previous, data) {
    // No async gap between comparing the client's version and committing.
    return this.ctx.storage.transactionSync(() => {
      const current = this.read();
      if ((current?.tag ?? null) !== previous) return null;
      const tag = '"' + crypto.randomUUID() + '"';
      this.ctx.storage.kv.put('current', {tag, data});
      return tag;
    });
  }
}
