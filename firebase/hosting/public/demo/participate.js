/* eslint-env browser */
// Shared by the sample reviews and the private checklist. Never read draft
// fields, the query string, the clipboard or uploaded files.
'use strict';
window.ThreadReview = (() => {
  const seen = new Set();
  const slot = document.getElementById('review-actions');
  const privacy = document.getElementById('count-toggle');
  const optedOut =
    navigator.globalPrivacyControl === true ||
    [navigator.doNotTrack, window.doNotTrack].includes('1');
  // Only the Cloudflare package installs the counter. Checklists stay offline.
  if (privacy && document.querySelector('meta[name="sample-counter"]')) {
    privacy.hidden = false;
    privacy.disabled = optedOut;
    privacy.setAttribute('aria-checked', String(!optedOut));
    const refresh = () => {
      privacy.textContent =
        'Anonymous counts ' +
        (privacy.getAttribute('aria-checked') === 'true' ? 'on' : 'off');
    };
    privacy.onclick = () => {
      privacy.setAttribute(
        'aria-checked',
        String(privacy.getAttribute('aria-checked') !== 'true'),
      );
      refresh();
    };
    refresh();
  }
  function count(code) {
    if (
      !privacy ||
      privacy.hidden ||
      optedOut ||
      seen.has(code) ||
      !['A', 'B', 'C', 'fence'].includes(code)
    )
      return;
    seen.add(code);
    if (privacy.getAttribute('aria-checked') !== 'true') return;
    fetch('/demo/complete/' + code, {
      method: 'POST',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      mode: 'cors',
      cache: 'no-store',
      keepalive: true,
      redirect: 'error',
    }).catch(() => {});
  }

  const dialog = document.createElement('dialog');
  dialog.className = 'participate';
  dialog.setAttribute('aria-labelledby', 'participate-title');
  dialog.innerHTML = `
    <div class="participate-head">
      <h2 id="participate-title"></h2>
      <button class="end" aria-label="Close dialog" autofocus>×</button>
    </div>
    <div class="proof-card">
      <img alt="" width="58" height="58" src="/demo/avatar.svg">
      <div><span class="sample-name"></span><p class="card-result"></p></div>
    </div>
    <div class="feedback-body">
      <label for="feedback-note">What would you change?</label>
      <textarea id="feedback-note" rows="4" maxlength="400" autocomplete="off"
        spellcheck="false" placeholder="One detail we missed or one step that felt confusing…"></textarea>
      <p>Leave out client details. Your email app will open a draft with just the example name and your feedback. You decide whether to send it.</p>
      <p class="address">editor@mr.technology</p>
    </div>
    <div class="share-body">
      <p class="share-detail"></p>
      <input id="challenge-url" aria-label="Challenge link" readonly>
    </div>
    <div class="participate-controls">
      <a class="send-feedback">Open email</a>
      <button class="native-share">Share…</button>
      <button class="copy-action"></button>
    </div>
    <p class="copy-hint" role="status"></p>`;
  document.body.append(dialog);
  const find = selector => dialog.querySelector(selector);
  const note = find('textarea');
  const link = find('#challenge-url');
  const mail = find('.send-feedback');
  const hint = find('.copy-hint');
  const native = find('.native-share');
  const copy = find('.copy-action');
  find('.end').onclick = () => dialog.close();
  dialog.onclose = () => {
    note.value = '';
    mail.removeAttribute('href');
    link.value = '';
    hint.textContent = '';
  };
  function open(review, feedback) {
    review.pause?.();
    find('#participate-title').textContent = feedback
      ? 'Give feedback'
      : 'Share result';
    find('.sample-name').textContent = review.title;
    find('.card-result').textContent = feedback ? review.prompt : review.result;
    find('.feedback-body').hidden = !feedback;
    find('.share-body').hidden = feedback;
    native.hidden = feedback || !navigator.share;
    mail.hidden = !feedback;
    copy.textContent = feedback ? 'Copy feedback' : 'Copy challenge link';
    const prepare = () => {
      const ready = !!note.value.trim();
      copy.disabled = feedback && !ready;
      mail.setAttribute('aria-disabled', String(!ready));
      mail.removeAttribute('href');
      if (feedback && ready)
        mail.href =
          'mailto:editor@mr.technology?subject=' +
          encodeURIComponent('Task Thread feedback · ' + review.title) +
          '&body=' +
          encodeURIComponent(
            note.value.trim().replace(/[\uD800-\uDFFF]/gu, '�'),
          );
      hint.textContent = '';
    };
    note.oninput = prepare;
    prepare();
    if (!feedback) {
      link.value = location.origin + review.path;
      find('.share-detail').textContent = review.detail;
      native.onclick = async () => {
        try {
          await navigator.share({
            title: 'Task Thread',
            text: review.invite,
            url: link.value,
          });
        } catch (error) {
          if (error.name !== 'AbortError')
            hint.textContent = 'Sharing unavailable. Copy the link instead.';
        }
      };
    }
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(
          feedback ? review.title + '\n' + note.value.trim() : link.value,
        );
        hint.textContent = feedback
          ? 'Feedback copied.'
          : 'Challenge link copied.';
      } catch {
        const field = feedback ? note : link;
        field.focus();
        field.select();
        hint.textContent = 'Use Copy on your device.';
      }
    };
    dialog.showModal();
    if (feedback) note.focus();
  }
  function finish(review) {
    slot.replaceChildren();
    const action = (label, feedback) => {
      const button = document.createElement('button');
      button.textContent = label;
      button.onclick = () => open(review, feedback);
      slot.append(button);
    };
    action('Give feedback', true);
    if (review.path && location.protocol.startsWith('http'))
      action('Share result', false);
    count(review.code);
  }
  return {finish};
})();
