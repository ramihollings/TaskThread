/* eslint-env worker, es2021 */
// Cloudflare serves existing assets before invoking this Worker. Only a fixed
// sample code can enter Analytics Engine. No cookies, body, identity or choices.
export default {
  fetch(request, env) {
    const url = new URL(request.url);
    const sample = /^\/demo\/complete\/(A|B|C|fence)$/.exec(url.pathname);
    if (
      !sample ||
      url.search ||
      request.method !== 'POST' ||
      request.headers.get('Origin') !== url.origin ||
      request.headers.get('Cookie') ||
      // workerd can expose an empty POST as a zero-length stream.
      (request.body !== null && request.headers.get('Content-Length') !== '0')
    )
      return new Response(null, {status: 404});
    const headers = {'Cache-Control': 'no-store'};
    if (
      request.headers.get('DNT') !== '1' &&
      request.headers.get('Sec-GPC') !== '1'
    )
      env.COMPLETIONS.writeDataPoint({blobs: [sample[1]]});
    return new Response(null, {status: 204, headers});
  },
};
