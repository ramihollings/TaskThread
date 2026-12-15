/* eslint-env browser */
'use strict';
// The invitation is in a fragment, so hosting, access logs and referrers never receive it.
// Opening a different invitation in the same tab must switch the whole review.
window.addEventListener('hashchange', () => location.reload());
const el = id => document.getElementById(id);
const [id, key] = location.hash.slice(1).split('.');
const storageKey = 'review.' + id + '.' + key;
let session = '',
  current,
  busy = false,
  reading,
  newer;
if (id) {
  try {
    session = sessionStorage.getItem(storageKey) || '';
  } catch {}
}
function leave(message) {
  try {
    sessionStorage.removeItem(storageKey);
  } catch {}
  session = '';
  reading?.abort();
  current = newer = null;
  el('sync').hidden = true;
  el('review').remove();
  el('heading').textContent = 'Review an agreement';
  for (const name of ['unlock', 'refresh', 'exit']) el(name).hidden = true;
  el('message').textContent = message;
}

function historyRow(title, body) {
  const row = document.createElement('details');
  for (const [tag, value] of [
    ['summary', title],
    ['p', body],
  ]) {
    const node = document.createElement(tag);
    node.textContent = value;
    row.append(node);
  }
  el('history').append(row);
}

function showChecks(a) {
  const latest = a.deliveries.at(-1);
  const check = latest?.revision === a.history.length ? latest : undefined;
  el('delivery').hidden = !check;
  el('heading').textContent = check ? 'Delivery review' : 'Review an agreement';
  // Each finding already shows the exact line from this revision.
  el('terms').hidden = !!check;
  el('reply').hidden = true;
  el('reply').querySelector('button').disabled = false;
  el('answer').value = '';
  if (check) {
    const {correction, exception} = check;
    const open = check.findings.filter(f => f !== 'Matched').length;
    const status = exception
      ? 'Exception recorded'
      : open
        ? open + ' open ' + (open === 1 ? 'item' : 'items')
        : 'All items matched';
    el('check-title').textContent =
      'Check ' + a.deliveries.length + ' · ' + status;
    el('evidence').textContent = check.evidence;
    el('findings').replaceChildren();
    const terms = a.history.at(-1).terms.split('\n');
    check.findings.forEach((f, i) => {
      const item = document.createElement('li');
      const tag = document.createElement('strong');
      tag.textContent = f;
      item.append(tag, document.createTextNode(terms[i]));
      if (f !== 'Matched') item.className = 'unresolved';
      el('findings').append(item);
    });
    el('request').hidden = !correction;
    el('question').textContent = correction?.message || '';
    el('reply').hidden = Boolean(
      !correction || correction.reply || a.closedAt || exception,
    );
    const notes = [];
    if (correction?.reply)
      notes.push('Your reply\n' + correction.reply.message);
    if (exception) notes.push('Owner’s exception\n' + exception.message);
    el('resolution').hidden = !notes.length;
    el('resolution').textContent = notes.join('\n\n');
  }
  for (let i = a.deliveries.length - 1; i >= 0; i--) {
    const d = a.deliveries[i];
    if (d === check) continue;
    const lines = a.history[d.revision - 1].terms.split('\n');
    const details = [
      d.evidence,
      d.findings.map((f, k) => f + ' — ' + lines[k]).join('\n'),
    ];
    if (d.correction)
      details.push('Correction requested\n' + d.correction.message);
    if (d.correction?.reply)
      details.push('Your reply\n' + d.correction.reply.message);
    if (d.exception) details.push('Owner’s exception\n' + d.exception.message);
    historyRow(
      'Check ' + (i + 1) + ' · Version ' + d.revision,
      details.join('\n\n'),
    );
  }
}

function render(a) {
  newer = null;
  el('proposal').querySelector('button').disabled = false;
  current = a;
  el('refresh').textContent = 'Refresh';
  const last = a.history.at(-1);
  el('unlock').hidden = true;
  el('review').hidden = el('refresh').hidden = el('exit').hidden = false;
  el('state').textContent =
    'For ' +
    a.reviewer +
    ' · ' +
    (a.closedAt
      ? 'Closed by owner'
      : last.confirmedAt
        ? 'Confirmed by both'
        : last.author === 'reviewer'
          ? 'Waiting for the owner'
          : 'Your review requested');
  el('version').textContent = 'Version ' + a.history.length;
  el('terms').textContent = last.terms;
  el('proposal').hidden = true;
  el('actions').hidden = Boolean(
    a.closedAt || last.confirmedAt || last.author === 'reviewer',
  );
  el('history').replaceChildren();
  showChecks(a);
  for (let i = a.history.length - 2; i >= 0; i--) {
    const r = a.history[i];
    historyRow(
      'Version ' + (i + 1) + (r.confirmedAt ? ' · Confirmed' : ' · Proposed'),
      r.terms,
    );
  }
  el('history-title').hidden = !el('history').childElementCount;
}

function syncMessage(text) {
  el('sync').hidden = !text;
  el('sync').textContent = text;
}

// A background read never blocks typing or changes the revision under a tap.
async function sync() {
  if (!session || busy || reading || document.hidden) return;
  const request = new AbortController();
  reading = request;
  const timeout = setTimeout(() => request.abort(), 20000);
  try {
    const response = await post('read', {}, request.signal);
    const result = await response.json();
    if (request.signal.aborted || !session) return;
    if (response.status === 403)
      return leave('Access ended. Ask for a new invitation.');
    if (!response.ok) throw Error();
    if (result.unchanged) return syncMessage('');
    const next = result.agreement;
    const replying = !el('reply').hidden && el('answer').value.trim();
    if (
      current &&
      (current.history.length !== next.history.length || replying)
    ) {
      newer = next;
      el('proposal').querySelector('button').disabled = true;
      el('reply').querySelector('button').disabled = true;
      el('actions').hidden = true;
      el('refresh').textContent = replying
        ? 'Open updated review'
        : 'Review new version';
      if (replying)
        return syncMessage(
          'The review changed. Copy your reply before opening the update.',
        );
      syncMessage(
        el('proposal').hidden
          ? 'The terms changed. Review them before confirming.'
          : 'The terms changed. Copy any edits you want to keep before opening the new version.',
      );
      return;
    }
    render(next);
    syncMessage('Updated just now');
    el('message').textContent = '';
  } catch {
    if (session && !busy && !document.hidden)
      syncMessage('Updates paused. Reconnecting…');
  } finally {
    clearTimeout(timeout);
    if (reading === request) reading = null;
  }
}

function post(action, fields, signal) {
  return fetch('/v1/agreements', {
    method: 'POST',
    credentials: 'omit',
    redirect: 'error',
    cache: 'no-store',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({
      guest: true,
      id,
      action,
      session,
      version: current?.version,
      ...fields,
    }),
    signal,
  });
}

async function send(action, fields = {}) {
  if (busy || newer) return;
  busy = true;
  reading?.abort();
  syncMessage('');
  const controls = document.querySelectorAll('button,input,textarea');
  controls.forEach(n => (n.disabled = true));
  el('message').textContent = 'Checking access…';
  try {
    const response = await post(action, fields, AbortSignal.timeout(20000));
    const result = await response.json();
    if (response.status === 403 && session)
      return leave('Access ended. Ask for a new invitation.');
    if (!response.ok) {
      if (response.status === 409) {
        el('actions').hidden = true;
        setTimeout(sync, 0);
      }
      el('message').textContent = result.error || 'Please try again.';
      return;
    }
    if (action === 'decline') return leave('You declined. Access has ended.');
    if (result.session) {
      session = result.session;
      el('code').value = '';
      try {
        sessionStorage.setItem(storageKey, session);
      } catch {}
    }
    if (!result.unchanged) render(result.agreement);
    el('message').textContent = '';
  } catch {
    el('message').textContent =
      'Could not verify the result. Check your connection and try again.';
  } finally {
    controls.forEach(n => (n.disabled = false));
    busy = false;
  }
}

el('unlock').onsubmit = e => {
  e.preventDefault();
  send('redeem', {key, code: el('code').value});
};
el('edit').onclick = () => {
  el('changes').value = current.history.at(-1).terms;
  el('actions').hidden = true;
  el('proposal').hidden = false;
  el('changes').focus();
};
el('cancel').onclick = () => {
  render(newer || current);
  syncMessage('');
  el('message').textContent = '';
};
el('proposal').onsubmit = e => {
  e.preventDefault();
  const terms = el('changes').value;
  if (terms.trim() === current.history.at(-1).terms) {
    el('message').textContent =
      'Change a term or cancel to confirm the current version.';
    return;
  }
  send('propose', {terms});
};
el('reply').onsubmit = e => {
  e.preventDefault();
  const message = el('answer').value.trim();
  if (!message) {
    el('message').textContent = 'Write a reply first.';
    return;
  }
  if (!el('reply').hidden)
    send('reply', {message, check: current.deliveries.length});
};
el('confirm').onclick = () => send('confirm');
el('decline').onclick = () => {
  if (window.confirm('Decline this proposal and leave the review?'))
    send('decline');
};
el('refresh').onclick = () => {
  if (newer) return el('cancel').click();
  sync();
};
window.addEventListener('online', sync);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) reading?.abort();
  else sync();
});
setInterval(sync, 15000);
el('exit').onclick = () =>
  leave('You left the review. Ask for a new invitation to return.');
if (!/^[a-f0-9-]{36}$/.test(id) || !/^[a-f0-9]{64}$/.test(key)) {
  leave('Open the complete invitation link to get started.');
} else if (session) {
  el('refresh').hidden = el('exit').hidden = false;
  send('read');
} else {
  el('unlock').hidden = false;
}
