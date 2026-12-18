/* eslint-env browser */
import {
  feedbackIntent,
  lines,
  organize,
  questions,
  reference,
  reply,
} from './recap.js';

const el = id => document.getElementById(id);
const show = (id, visible) => {
  el(id).hidden = !visible;
};
function make(tag, text, css) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (css) node.className = css;
  return node;
}
const sampleBrief = el('request').textContent.trim().replace(/\s+/g, ' ');
const sampleDelivery =
  'Invoice\n' +
  [...el('invoice').querySelectorAll('dl > div')]
    .map(pair =>
      [...pair.children].map(item => item.textContent.trim()).join(' · '),
    )
    .join('\n');
const outcomes = ['Matched', 'Discrepancy', 'Needs clarification'];
let own = false;
let customDelivery = false;
let photoURL;
let clipURL;
const player = el('player');
const replay = el('replay');
const stamp = /^\[(\d{1,4}):([0-5]\d)\]\s*/;
const withoutTime = term => term.replace(stamp, '');
const clipHelp = el('permission').textContent;
function clearClip() {
  for (const video of [player, replay]) {
    video.pause();
    video.removeAttribute('src');
    video.replaceChildren();
    video.load();
  }
  if (clipURL?.startsWith('blob:')) URL.revokeObjectURL(clipURL);
  clipURL = undefined;
  show('replay', false);
  show('attach', true);
  show('clip-tools', false);
  el('mark').disabled = true;
  el('permission').textContent = clipHelp;
}
function setClip(url, demo) {
  clearClip();
  clipURL = url;
  show('attach', false);
  show('clip-tools', true);
  el('permission').textContent = demo
    ? 'Practice clip with synthetic audio. Edit the example notes or mark another moment.'
    : 'Mark a moment, then type that request on the same line. No transcription or upload.';
  player.src = url;
  if (demo) {
    for (const video of [player, replay]) {
      const track = make('track');
      track.kind = 'captions';
      track.label = 'English';
      track.srclang = 'en';
      track.default = true;
      track.src = '/demo/review.vtt';
      video.append(track);
      track.track.mode = 'showing';
    }
  }
}
player.onloadedmetadata = () => {
  el('mark').disabled = !Number.isFinite(player.duration);
};
player.onerror = () => {
  if (!clipURL) return;
  clearClip();
  notice(
    'Cannot play that clip here. Try a supported MP4 or WebM, or type the brief.',
  );
};
el('attach').onclick = () => el('clip-file').click();
el('remove-clip').onclick = () => {
  clearClip();
  el('brief').focus();
};
el('clip-file').onchange = async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  const attempt = ++reading;
  el('check').disabled = true;
  try {
    if (file.size > 150 * 1024 * 1024)
      throw Error('Choose a clip under 150 MB.');
    const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    if (attempt !== reading) return;
    if (!(
      (file.type === 'video/mp4' &&
        String.fromCharCode(...header.slice(4, 8)) === 'ftyp') ||
      (file.type === 'video/webm' &&
        [26, 69, 223, 163].every((val, i) => header[i] === val))
    ))
      throw Error('Choose an MP4 or WebM video.');
    notice();
    setClip(URL.createObjectURL(file), false);
  } catch (error) {
    if (attempt === reading) notice(error.message);
  } finally {
    if (attempt === reading) el('check').disabled = false;
  }
};
el('mark').onclick = () => {
  player.pause();
  const seconds = Math.floor(player.currentTime);
  const time =
    Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  const brief = el('brief');
  const value = (brief.value.trimEnd() + '\n[' + time + '] ').trimStart();
  if (value.length >= brief.maxLength)
    return notice('Shorten your brief before adding a moment.');
  brief.value = value;
  hideSplit();
  notice();
  brief.focus();
  brief.setSelectionRange(value.length, value.length);
  brief.scrollTop = brief.scrollHeight;
};
function cueButton(match) {
  const at = Number(match[1]) * 60 + Number(match[2]);
  const cue = make('button', 'Replay ' + match[1] + ':' + match[2], 'cue');
  cue.onclick = () => {
    if (
      !replay.readyState ||
      !Number.isFinite(replay.duration) ||
      at >= replay.duration
    )
      return notice(
        'This moment is unavailable. Check the timestamp and clip.',
      );
    notice();
    replay.currentTime = at;
    replay.focus({preventScroll: true});
    replay.scrollIntoView({block: 'nearest'});
    replay.play().catch(error => {
      if (error.name !== 'AbortError')
        notice('Use the controls on the feedback clip to replay it.');
    });
  };
  return cue;
}
let reading = 0;
let current;
let revisions = [];
let editedReply = false;
let confirmAction;
const clearPhoto = () => {
  if (photoURL?.startsWith('blob:')) URL.revokeObjectURL(photoURL);
  photoURL = undefined;
  el('photo').removeAttribute('src');
  el('proof-photo').replaceChildren();
  show('preview', false);
};
function notice(message = '') {
  el('notice').textContent = message;
  if (message) el('notice').scrollIntoView({block: 'nearest'});
}
function ask(title, detail, label, action) {
  confirmAction = action;
  el('confirm-title').textContent = title;
  el('confirm-detail').textContent = detail;
  el('clear').textContent = label;
  el('confirm').showModal();
  el('keep').focus();
}
el('clear').onclick = () => {
  const action = confirmAction;
  confirmAction = undefined;
  el('confirm').close();
  action();
};
el('confirm').onclose = () => {
  confirmAction = undefined;
};
el('keep').onclick = () => el('confirm').close();
el('dismiss').onclick = () => el('help').close();
el('about').onclick = () => el('help').showModal();

function setEditor(id, editing) {
  show(id, editing);
  if (id === 'brief') show('footage', editing);
  show(id === 'brief' ? 'letter' : 'invoice', !editing);
  const button = el(id + '-action');
  button.querySelector('span').textContent = editing ? 'Import' : 'Edit';
  button
    .querySelector('use')
    .setAttribute('href', editing ? '#upload' : '#edit');
  button.setAttribute('aria-label', (editing ? 'Import ' : 'Edit ') + id);
  if (id === 'delivery') customDelivery = editing;
  if (editing) {
    show('limits', true);
    button.onclick = () => el(id + '-file').click();
  } else {
    button.onclick = () => {
      own = true;
      updateMode();
      setEditor(id, true);
      el(id).focus();
    };
  }
}
function updateMode() {
  document.body.classList.toggle('own', own);
  el('example-label').textContent = own
    ? 'Your private review'
    : 'Sample · North Pier Coffee';
  el('switch').querySelector('span').textContent = own
    ? 'Load example'
    : 'Use my own brief';
  el('switch')
    .querySelector('use')
    .setAttribute('href', own ? '#doc' : '#add');
}
function start(blank) {
  ++reading;
  el('check').disabled = false;
  el('prices').checked = false;
  el('brief-action').disabled = el('delivery-action').disabled = false;
  el('check').blur();
  own = blank;
  updateMode();
  current = undefined;
  revisions = [];
  editedReply = false;
  clearPhoto();
  clearClip();
  for (const id of [
    'brief',
    'delivery',
    'items',
    'reply',
    'brief-file',
    'delivery-file',
  ])
    el(id).value = '';
  for (const id of [
    'rows',
    'source',
    'trail',
    'explanation',
    'report',
    'question',
    'progress',
  ])
    el(id).replaceChildren();
  if (!blank) {
    el('brief').value = sampleBrief;
    el('delivery').value = sampleDelivery;
  }
  setEditor('brief', blank);
  setEditor('delivery', blank);
  show('limits', blank);
  show('review', false);
  show('start', true);
  hideSplit();
  notice();
  window.scrollTo(0, 0);
}
function reset(blank) {
  const apply = () => {
    start(blank);
    if (blank) el('brief').focus();
  };
  if (
    current ||
    revisions.length ||
    (own && (el('brief').value || el('delivery').value || photoURL || clipURL))
  )
    ask(
      'Clear this review?',
      'This clears the text, media, decisions, reply and history in this tab. Saved files stay on your device.',
      'Clear review',
      apply,
    );
  else apply();
}
el('reset').onclick = () => reset(true);
el('switch').onclick = () => reset(!own);
function hideSplit() {
  show('split', false);
  el('check').querySelector('span').textContent = 'Check delivery';
}
el('brief').oninput = hideSplit;
el('items').oninput = () => {
  el('question').textContent = questions(el('items').value).join(' ');
};
el('photo').onerror = () => {
  if (!photoURL) return;
  clearPhoto();
  notice(
    'This photo could not be displayed. Add a delivery or choose another photo.',
  );
};
el('remove').onclick = () => {
  clearPhoto();
  el('delivery').focus();
};
for (const id of ['brief', 'delivery']) {
  const input = el(id + '-file');
  input.onchange = async () => {
    const file = input.files[0];
    if (!file) return;
    input.value = '';
    const attempt = ++reading;
    notice();
    el('check').disabled = true;
    try {
      if (id === 'delivery' && /^image\/(png|jpeg|webp)$/.test(file.type)) {
        if (file.size > 8 * 1024 * 1024)
          throw Error('Choose a photo under 8 MB.');
        const url = URL.createObjectURL(file);
        const image = new Image();
        image.src = url;
        try {
          await image.decode();
          if (image.naturalWidth * image.naturalHeight > 24000000)
            throw Error();
        } catch {
          URL.revokeObjectURL(url);
          throw Error(
            'Choose a readable PNG, JPEG or WebP under 24 megapixels.',
          );
        }
        if (attempt !== reading) {
          URL.revokeObjectURL(url);
          return;
        }
        clearPhoto();
        photoURL = url;
        el('photo').src = url;
        show('preview', true);
      } else {
        if (!/\.(txt|md)$/i.test(file.name) || file.size > 16384)
          throw Error('Choose a .txt or .md file under 16 KB.');
        const text = await file.text();
        if (attempt !== reading) return;
        if (
          !text.trim() ||
          text.includes('\0') ||
          text.length > el(id).maxLength
        )
          throw Error(
            'Choose text between 1 and ' + el(id).maxLength + ' characters.',
          );
        const apply = () => {
          el(id).value = text;
          if (id === 'brief') hideSplit();
        };
        if (el(id).value.trim())
          ask(
            'Replace the ' + id + '?',
            'The imported text will replace the current text in this field.',
            'Replace',
            apply,
          );
        else apply();
      }
    } catch (error) {
      if (attempt === reading) notice(error.message);
    } finally {
      if (attempt === reading) el('check').disabled = false;
    }
  };
}
// Look up a short source line with the most shared words. This is a hint for
// the reader. It never marks a decision, even if the entire sentence recurs.
function clue(term, source) {
  if (!source.trim()) return 'Inspect the attached photo for this detail.';
  const hint = reference(term, source);
  if (hint.startsWith('Check the ')) return hint;
  const tokens = text => text.toLowerCase().match(/[\p{L}\d]+/gu) || [];
  const keywords = new Set(
    tokens(term).filter(
      word =>
        word.length > 2 &&
        !/^(the|and|for|are|with|use|please|has|our|from|was)$/.test(word),
    ),
  );
  let best = '',
    score = 0;
  for (const part of lines(source)) {
    const rank = [...new Set(tokens(part))].filter(token =>
      keywords.has(token),
    ).length;
    if (rank > score) {
      score = rank;
      best = part;
    }
  }
  if (!best) return hint;
  return (
    'In the delivery · “' +
    best.slice(0, 146) +
    (best.length > 146 ? '…' : '') +
    '”'
  );
}
// Only compute a difference for one explicit, like-for-like currency pair.
// Keep all monetary amounts in integer cents. Avoid guessing at $ or ranges.
function difference(terms, source) {
  const single = text => {
    if (
      (text.match(/[$£€¥]|\b(?:USD|EUR|GBP|CAD|AUD|JPY)\b/gi) || []).length !==
      1
    )
      return;
    const amount = text.match(
      /\b(USD|EUR|GBP|CAD|AUD)\s+((?:\d{1,3}(?:,\d{3})+|\d{1,10}))(?:\.(\d{1,2}))?(?=[.,]?(?:\s|$))/i,
    );
    if (
      !amount ||
      /^(?:[–—-]|to\s+\d|through\s+\d)/i.test(
        text.slice(amount.index + amount[0].length).trimStart(),
      )
    )
      return;
    const cents =
      Number(amount[2].replace(/,/g, '')) * 100 +
      Number((amount[3] || '').padEnd(2, '0'));
    if (Number.isSafeInteger(cents))
      return {
        unit: amount[1].toUpperCase(),
        cents,
        text: amount[0].replace(/\s+/g, ' '),
      };
  };
  const a = single(terms.join('\n')),
    b = single(source);
  if (!a || a.unit !== b?.unit || a.cents === b.cents) return;
  const delta = b.cents - a.cents;
  const value = (Math.abs(delta) / 100).toLocaleString('en-US', {
    minimumFractionDigits: delta % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  });
  return {
    expected: a.text,
    seen: b.text,
    label: a.unit + ' ' + value + (delta > 0 ? ' higher.' : ' lower.'),
  };
}
function fillReply() {
  const {terms, findings, comparison} = current;
  current.includePrices = el('prices').checked;
  if (comparison && current.includePrices) {
    const {expected, seen} = comparison;
    const question =
      findings.includes('Discrepancy') &&
      feedbackIntent(terms[comparison.index]) === 'Requested'
        ? 'Could you send a corrected invoice before I sign off?'
        : 'Could you confirm which amount applies before I sign off?';
    el('reply').value =
      'Thanks for sending this over. The brief lists ' +
      expected +
      ', but the invoice shows ' +
      seen +
      '. ' +
      question;
  } else el('reply').value = reply(terms.map(withoutTime), findings);
  editedReply = false;
}
el('prices').onchange = () => {
  if (!editedReply) return fillReply();
  const include = el('prices').checked;
  el('prices').checked = !include;
  ask(
    'Replace your draft?',
    'Changing the price detail replaces your edits.',
    'Update reply',
    () => {
      el('prices').checked = include;
      fillReply();
    },
  );
};
function showDetails(visible) {
  show('decisions', visible);
  el('details').setAttribute('aria-expanded', String(visible));
  el('details').textContent = visible ? 'Hide decisions' : 'Review decisions';
  if (!visible) replay.pause();
}
el('details').onclick = () => showDetails(el('decisions').hidden);
function updateProgress() {
  const {terms, findings} = current;
  const count = findings.filter(Boolean).length;
  el('progress').textContent = count + ' of ' + terms.length + ' reviewed';
  const complete = count === terms.length;
  show('outcome', complete);
  show('details', complete);
  showDetails(!complete);
  if (complete) {
    const open = findings.filter(f => f !== 'Matched').length;
    el('report').textContent = open
      ? open + (open === 1 ? ' item needs' : ' items need') + ' follow-up.'
      : 'You marked everything as matched.';
    el('explanation').textContent =
      'Your reply is ready to edit below. Nothing has been sent.';
    el('state').src = open ? '/attention.svg' : '/done.svg';
    window.ThreadReview?.finish({
      title: own ? 'Private checklist' : 'Print checklist',
      prompt: 'Where did the review slow you down?',
      pause: () => replay.pause(),
    });
    const {comparison} = current;
    const offer =
      !!comparison &&
      open === 1 &&
      findings[comparison.index] !== 'Matched' &&
      /\binvoice\b/i.test(current.source);
    show('include-price', offer);
    if (!editedReply) {
      el('prices').checked = offer && (current.includePrices ?? !own);
      fillReply();
    }
  }
}
function decide(i, finding, group) {
  if (current.findings[i] === finding) return;
  const apply = () => {
    replay.pause();
    current.includePrices = undefined;
    current.findings[i] = finding;
    [...group.children].forEach((button, index) =>
      button.setAttribute('aria-pressed', String(outcomes[index] === finding)),
    );
    editedReply = false;
    updateProgress();
    if (!el('outcome').hidden) {
      el('report').focus({preventScroll: true});
      window.scrollTo(0, 0);
    } else {
      const next = el('rows').querySelector(
        '.row:not(:has([aria-pressed="true"]))',
      );
      next?.scrollIntoView({block: 'nearest'});
    }
  };
  if (editedReply)
    ask(
      'Update the reply?',
      'Changing your decision rebuilds the reply and replaces your edits.',
      'Update reply',
      apply,
    );
  else apply();
}

function report() {
  notice();
  const {terms, source, findings} = current;
  player.pause();
  const rows = terms
    .map((term, i) => {
      const hint = clue(withoutTime(term), source);
      return {term, i, hint, warn: hint.startsWith('Check the ')};
    })
    .sort((a, b) => Number(b.warn) - Number(a.warn));
  const flagged = rows.filter(row => row.warn);
  const delta =
    flagged.length === 1 &&
    flagged[0].hint.startsWith('Check the price') &&
    difference(terms, source);
  current.comparison = delta ? {...delta, index: flagged[0].i} : undefined;
  el('report').textContent =
    flagged.length === 1
      ? delta?.label || flagged[0].hint.split(' · ')[0] + '.'
      : flagged.length
        ? flagged.length + ' possible changes.'
        : 'Check each detail.';
  el('explanation').textContent = flagged.length
    ? flagged[0].hint.split(' · ').slice(1).join(' · ')
    : 'Choose a finding for each item. Missing evidence? Ask for it.';
  el('state').src = flagged.length ? '/attention.svg' : '/thread.svg';
  el('rows').replaceChildren();
  for (const {term, i, hint, warn} of rows) {
    const row = make('section', '', warn ? 'row warn' : 'row');
    const title = make('h2');
    title.id = 'term-' + i;
    title.append(
      make('span', String(i + 1).padStart(2, '0'), 'num'),
      document.createTextNode(term),
    );
    const group = make('div', '', 'choices');
    group.setAttribute('role', 'group');
    group.setAttribute('aria-labelledby', title.id);
    ['Matches', 'Needs a fix', 'Ask first'].forEach((text, k) => {
      const button = make('button', text);
      button.setAttribute('aria-pressed', String(findings[i] === outcomes[k]));
      button.onclick = () => decide(i, outcomes[k], group);
      group.append(button);
    });
    const moment = term.match(stamp);
    if (moment && clipURL) {
      title.lastChild.textContent = withoutTime(term);
      row.append(title, cueButton(moment));
    } else row.append(title);
    const intent = feedbackIntent(withoutTime(term));
    const marker = make('small', intent, 'intent');
    row.prepend(marker);
    if (intent !== 'Requested')
      row.append(
        make('p', 'Confirm with the client before treating this as a request.'),
      );
    row.append(make('p', hint, warn ? 'flag' : ''), group);
    el('rows').append(row);
  }
  el('evidence-title').textContent = clipURL
    ? 'Feedback & delivery'
    : 'Source delivery';
  show('replay', !!clipURL);
  if (clipURL && replay.getAttribute('src') !== clipURL) replay.src = clipURL;
  const delivery = el('source');
  delivery.replaceChildren();
  if (!customDelivery) {
    const receipt = el('invoice').cloneNode(true);
    receipt.removeAttribute('id');
    receipt.hidden = false;
    if (delta) receipt.classList.add('price-alert');
    delivery.append(receipt);
  } else delivery.textContent = source;
  delivery.hidden = !source;
  el('proof-photo').replaceChildren();
  if (photoURL) el('proof-photo').append(el('photo').cloneNode());
  el('proof-photo').firstChild?.removeAttribute('id');
  show('review', true);
  show('start', false);
  updateProgress();
  el('report').focus({preventScroll: true});
  window.scrollTo(0, 0);
}

el('check').onclick = () => {
  const raw = el('brief').value.trim(),
    source = el('delivery').value.trim();
  if (!raw) {
    el('brief').focus();
    notice('Enter the original brief.');
    return;
  }
  if (!source && !photoURL) {
    el('delivery').focus();
    notice('Add a delivery note or photo.');
    return;
  }
  if (own && el('split').hidden) {
    const proposed = organize(raw);
    el('items').value = proposed;
    el('items').oninput();
    show('split', true);
    el('check').querySelector('span').textContent = 'Compare checks';
    notice();
    el('split').scrollIntoView({block: 'center'});
    return;
  }
  const terms = lines(own ? el('items').value : organize(raw));
  if (!terms.length || terms.length > 20) {
    notice('Use 1 to 20 lines in the checklist.');
    return;
  }
  if (terms.some(term => !withoutTime(term).trim()))
    return notice('Write a requirement after each timestamp.');
  const same =
    current &&
    current.clip === clipURL &&
    current.raw === raw &&
    current.source === source &&
    current.photo === photoURL &&
    current.terms.join('\n') === terms.join('\n');
  const run = () => {
    if (!same) {
      current = {
        raw,
        terms,
        source,
        clip: clipURL,
        photo: photoURL,
        findings: Array(terms.length).fill(null),
      };
      editedReply = false;
      el('reply').value = '';
    }
    report();
  };
  if (!same && current?.findings.some(Boolean))
    ask(
      'Start a fresh check?',
      'The inputs changed. Existing decisions and reply edits will be cleared. Previous saved rounds are unchanged.',
      'Compare again',
      run,
    );
  else run();
};
el('edit-inputs').onclick = () => {
  replay.pause();
  show('start', true);
  show('review', false);
  notice();
  window.scrollTo(0, 0);
};
el('reply').oninput = () => {
  editedReply = true;
};
el('copy').onclick = async () => {
  const text = el('reply').value;
  if (!text.trim()) return notice('Write a reply before copying.');
  try {
    await navigator.clipboard.writeText(text);
    notice('Reply copied. Nothing sent.');
  } catch {
    el('reply').focus();
    el('reply').select();
    notice('Copy the selected reply using your device menu.');
  }
};
function record() {
  const {raw, terms, source, photo, findings, clip} = current;
  return [
    'Review ' + (revisions.length + 1),
    'Original brief',
    raw,
    clip ? 'Timestamps refer to your local clip. File omitted.' : '',
    '',
    'Delivery',
    source,
    photo ? 'Photo reviewed locally. File omitted.' : '',
    '',
    'Your decisions',
    ...terms.map((term, i) => findings[i] + ' · ' + term),
    '',
    'Reply draft',
    el('reply').value,
  ].join('\n');
}
el('download').onclick = () => {
  const body = ['Task Thread · Private review', ...revisions, record()].join(
    '\n\n———\n\n',
  );
  const link = make('a');
  link.href = URL.createObjectURL(
    new Blob([body], {type: 'text/plain;charset=utf-8'}),
  );
  link.download = 'Task-Thread-review.txt';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
};
el('recheck').onclick = () => {
  const summary = record();
  revisions.push(summary);
  const entry = make('details');
  entry.append(
    make('summary', 'Review ' + revisions.length + ' · Previous delivery'),
    make('p', summary),
  );
  el('trail').prepend(entry);
  el('brief').value = current.terms.join('\n');
  el('items').value = el('brief').value;
  el('items').oninput();
  el('delivery').value = '';
  el('reply').value = '';
  current = undefined;
  editedReply = false;
  own = true;
  updateMode();
  setEditor('brief', true);
  setEditor('delivery', true);
  clearPhoto();
  el('edit-inputs').click();
  hideSplit();
  el('delivery').focus();
  notice('Previous review kept in this tab. Add the new delivery.');
};
window.addEventListener('pagehide', () => {
  if (el('confirm').open) el('confirm').close();
  confirmAction = undefined;
  start(location.hash === '#new');
});
const take =
  location.pathname === '/demo/check' &&
  location.hash.match(/^#clip=([ABC])$/)?.[1];
start(!!take || location.hash === '#new');
// Only the practice route can request a bundled clip. Load the small example
// once for both players so seek works even without byte-range support.
async function loadPractice(code) {
  const attempt = ++reading;
  el('check').disabled = true;
  el('brief-action').disabled = el('delivery-action').disabled = true;
  show('attach', false);
  el('permission').textContent = 'Loading the example clip…';
  const design = {
    A: 'Use the teal moon.',
    B: 'Use the amber sun.',
    C: 'Confirm which symbol to use.',
  };
  el('example-label').textContent = 'Practice · Take ' + code;
  el('brief').value =
    '[0:04] ' +
    design[code] +
    '\n[0:06] Keep North Pier.\n[0:07] Change Coffee to Decaf.';

  photoURL = '/demo/revision.png';
  el('photo').src = photoURL;
  show('preview', true);
  try {
    const response = await fetch('/demo/review-' + code + '.mp4', {
      credentials: 'omit',
      redirect: 'error',
    });
    if (!response.ok) throw Error();
    const blob = await response.blob();
    if (attempt === reading) setClip(URL.createObjectURL(blob), true);
  } catch {
    if (attempt === reading) {
      clearClip();
      notice(
        'Practice clip unavailable. Reload the example or work from the written brief.',
      );
    }
  } finally {
    if (attempt === reading) {
      el('check').disabled = false;
      el('brief-action').disabled = el('delivery-action').disabled = false;
    }
  }
}
if (take) loadPractice(take);
