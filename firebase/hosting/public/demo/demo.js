/* eslint-env browser */
'use strict';

// Synthetic examples only. Nothing here invokes an account, model, or review API.
const takes = {
  A: {
    first: 'The pointer rests on the amber sun.',
    change: 'The pointer moves to the teal moon.',
    verdict: 'change',
    title: 'The designer kept the wrong symbol.',
    reason:
      'The client switched from the sun to the moon. The new label still shows the sun.',
    design: 'Use the teal moon',
    status: 'Mismatch',
    action: 'Draft correction',
    draft:
      'Please switch the sun to the teal moon. Keep “North Pier” and “Decaf” as shown.',
    next: 'B',
  },
  B: {
    first: 'The pointer rests on the teal moon.',
    change: 'The pointer moves to the amber sun.',
    verdict: 'match',
    title: 'All three details match.',
    reason:
      'The client switched from the moon to the sun. The new label shows the sun and both requested words. Approval is up to you.',
    design: 'Use the amber sun',
    status: 'Matched',
    action: 'Review approval',
    draft:
      'I approve this sample proof with the amber sun and the wording “North Pier Decaf”.',
    next: 'C',
  },
  C: {
    first: 'The pointer sits between the two labels.',
    change: 'The pointer stays between the sun and the moon.',
    verdict: 'ask',
    title: 'The client’s choice is unclear.',
    reason:
      'The pointer sits between the two designs. Both text changes match, but the symbol needs confirmation.',
    design: 'Confirm the symbol',
    status: 'Unclear',
    action: 'Draft a question',
    draft:
      'Should we use the amber sun or the teal moon on the North Pier Decaf label?',
    next: 'A',
  },
};
const byId = id => document.getElementById(id);
const clip = byId('clip');
const proof = byId('proof').querySelector('img');
const modal = byId('modal');
const buttons = document.querySelectorAll('[data-take]');
const answers = document.querySelectorAll('[data-choice]');
const notes = new Map();
const hosted = ['https:', 'http:'].includes(location.protocol);
const requested = location.hash.match(/^#take=([ABC])(?:&pick=([123]))?$/);
const choices = ['Looks right', 'Needs edits', 'Ask first'];
const challenger = requested?.[2] && choices[Number(requested[2]) - 1];
let archive;
let findings;
let prediction;
let proofDigest;
let current;
let load;
let objectURL;
let videoFailed = false;
let stopAt;

// The summaries are recordings, never a live voice service. Only offer one
// when the saved review agrees with all three checks in that recording.
const listen = byId('listen');
const audioStatus = byId('audio-status');
const voice = new Audio();
voice.preload = 'none';
function speaking(active) {
  byId('review').classList.toggle('speaking', active);
  listen.querySelector('span').textContent = active
    ? 'Stop voice'
    : 'Hear Thread';
}
function stopVoice() {
  voice.pause();
  speaking(false);
  audioStatus.hidden = true;
}
function noVoice() {
  stopVoice();
  audioStatus.textContent = 'Voice unavailable. Read the findings below.';
  audioStatus.hidden = false;
}
voice.onended = stopVoice;
voice.onplaying = () => speaking(!voice.paused);
voice.onpause = () => speaking(false);
voice.onerror = () => {
  if (!listen.hidden) noVoice();
};
listen.onclick = () => {
  if (!voice.paused) return stopVoice();
  clip.pause();
  audioStatus.hidden = true;
  voice.src = 'thread-' + current + '.mp3';
  voice.play().catch(error => {
    if (error.name !== 'AbortError' && !listen.hidden) noVoice();
  });
};
clip.addEventListener('play', stopVoice);
window.addEventListener('pagehide', stopVoice);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopVoice();
});
// WebKit can leave a default track disabled. Respect later viewer changes.
clip.addEventListener(
  'play',
  () => {
    if (clip.textTracks[0]) clip.textTracks[0].mode = 'showing';
  },
  {once: true},
);

function showPanel(id, title) {
  stopVoice();
  clip.pause();
  byId('modal-title').textContent = title;
  for (const section of byId('modal-body').children)
    section.hidden = section.id !== id;
  modal.showModal();
  modal.scrollTop = 0;
}
function openTranscript() {
  const take = takes[current];
  byId('lines').replaceChildren();
  for (const [time, words, description] of [
    [0, 'I was thinking of this one.', take.first],
    [2.34, 'Actually, use this one instead.', take.change],
    [
      5.4,
      'Keep North Pier. Change coffee to decaf.',
      'The client is describing the wording.',
    ],
  ]) {
    const row = document.createElement('button');
    const stamp = document.createElement('span');
    stamp.className = 'stamp';
    stamp.textContent = '0:0' + Math.floor(time);
    const quote = document.createElement('span');
    const gesture = document.createElement('small');
    gesture.textContent = description;
    quote.append('“' + words + '”', gesture);
    row.append(stamp, quote);
    row.disabled = !clip.readyState || videoFailed;
    row.onclick = () => replay(time);
    byId('lines').append(row);
  }
  showPanel('words', 'Take ' + current + ' · Transcript');
}
function missingEvidence() {
  const failed = videoFailed || (proof.complete && !proof.naturalWidth);
  byId('play').disabled = !clip.readyState;
  byId('play').hidden = videoFailed || clip.controls;
  byId('missing').hidden = !failed;
  byId('missing').textContent = failed
    ? 'Check unavailable. Reload the sample to see both pieces of evidence.'
    : '';
  byId('media-error').hidden = !videoFailed;
  byId('proof').disabled = proof.complete && !proof.naturalWidth;
  for (const button of answers)
    button.disabled = failed || !proof.complete || !clip.readyState;
  if (failed) {
    if (modal.open) modal.close();
    resetReview();
  }
}
function resetReview() {
  stopVoice();
  listen.hidden = true;
  byId('spot').hidden = true;
  byId('cue-note').hidden = true;
  byId('results').hidden = true;
  byId('decide').hidden = false;
  byId('again').hidden = true;
  byId('review').classList.remove('revealed');
  byId('prompt').textContent = 'What’s your call?';
  prediction = undefined;
  if (findings) showCitations(true);
  else byId('explanation').textContent = 'Choose to see the sample check.';
  for (const details of byId('citations').querySelectorAll('details'))
    details.open = false;
}
// These bundled examples are about 200 KB each. A local media URL lets
// WebKit seek even on static hosts without byte-range responses.
async function loadSample(button) {
  findings = undefined;
  byId('disclosure').textContent =
    'AI voices and a sample checklist. No live AI calls or uploads.';
  byId('archive').hidden = true;
  byId('guide').hidden = false;
  byId('citations').replaceChildren();
  load?.abort();
  const controller = new AbortController();
  load = controller;
  videoFailed = false;
  clip.removeAttribute('src');
  clip.poster = button.dataset.poster;
  clip.load();
  if (objectURL) URL.revokeObjectURL(objectURL);
  objectURL = undefined;
  const file = button.dataset.clip;
  if (file.startsWith('data:video/mp4;')) {
    clip.src = file;
    return;
  }
  try {
    const response = await fetch(file, {
      credentials: 'omit',
      redirect: 'error',
      signal: controller.signal,
    });
    if (!response.ok) throw new Error('Clip unavailable');
    const data = await response.blob();
    if (controller.signal.aborted) return;
    objectURL = URL.createObjectURL(data);
    clip.src = objectURL;
    loadReplay(button.dataset.take, data, controller.signal).catch(() => {
      // A missing, unreadable or stale archive leaves the scripted guide intact.
    });
  } catch {
    if (controller.signal.aborted) return;
    videoFailed = true;
    missingEvidence();
  }
}
async function sampleFile(name) {
  const response = await fetch(name, {
    credentials: 'omit',
    redirect: 'error',
    cache: name === 'revision.png' ? 'force-cache' : 'no-cache',
  });
  if (!response.ok) throw new Error('No saved review');
  return response;
}

async function digest(file) {
  const hash = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return Array.from(new Uint8Array(hash), byte =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}

// Compare the viewer's prediction to the saved findings. The separate
// hand-written checklist is also the fallback when the archive is unavailable.
function compareVerdict() {
  stopVoice();
  listen.hidden = true;
  if (!prediction) {
    byId('explanation').textContent = 'Choose to see Astra’s saved review.';
    return;
  }
  const take = takes[current];
  let {title, verdict, reason} = take;
  if (findings && !byId('citations').hidden) {
    const issue = findings.find(row => row.status === 'Discrepancy');
    const question = findings.find(row => row.status === 'Needs clarification');
    verdict = issue ? 'change' : question ? 'ask' : 'match';
    listen.hidden = !(
      verdict === take.verdict &&
      findings.length === 3 &&
      findings.slice(1).every(row => row.status === 'Matched')
    );
    title = issue
      ? 'Astra found a mismatch.'
      : question
        ? 'Astra needs clarification.'
        : 'Astra found a match on every detail.';
    reason = (issue || question || findings[0]).source.replace(
      /^Recording: /,
      '',
    );
  }
  const guess = document.querySelector(
    '[data-choice="' + prediction + '"]',
  ).textContent;
  byId('prompt').textContent = title;
  byId('explanation').textContent =
    (prediction === verdict ? 'You got it. ' : 'You picked “' + guess + '”. ') +
    reason;
}

function showCitations(visible) {
  byId('citations').hidden = !visible;
  byId('guide').hidden = visible;
  compareVerdict();
  byId('archive-title').textContent = visible
    ? 'Saved Astra review'
    : 'Sample checklist';
  byId('archive-detail').hidden = !visible;
  byId('switch-list').textContent = visible
    ? 'See sample checklist'
    : 'See saved Astra review';
}
byId('switch-list').onclick = () => showCitations(byId('citations').hidden);

function citation(row, duration) {
  const {term, status, startMs, endMs, source, location, observation, next} =
    row;
  if (
    !Number.isInteger(startMs) ||
    !Number.isInteger(endMs) ||
    startMs < 0 ||
    endMs <= startMs ||
    endMs > duration ||
    !['Matched', 'Discrepancy', 'Needs clarification'].includes(status) ||
    ![term, source, location, observation, next].every(
      value => typeof value === 'string' && value.length <= 2000,
    ) ||
    !term.trim() ||
    !source.trim()
  )
    throw new Error('Invalid saved evidence');
  const item = document.createElement('div');
  const button = document.createElement('button');
  const stamp = document.createElement('span');
  stamp.className = 'stamp';
  stamp.textContent = '0:' + (startMs / 1000).toFixed(1).padStart(4, '0');
  button.setAttribute(
    'aria-label',
    'Replay ' + stamp.textContent + ' · ' + term,
  );
  const details = document.createElement('details');
  const text = document.createElement('summary');
  const label = document.createElement('strong');
  label.textContent = status;
  label.dataset.status = status;
  const intent = document.createElement('small');
  intent.className = 'intent';
  intent.textContent =
    status === 'Needs clarification' ? 'Unclear' : 'Requested';
  text.append(label, intent, term);
  details.append(text);
  for (const [heading, line] of [
    ['Feedback', source],
    ['Proof', [location, observation].filter(Boolean).join(' · ')],
    ['Next step', next],
  ]) {
    if (!line) continue;
    const detail = document.createElement('p');
    const name = document.createElement('span');
    name.textContent = heading + ' · ';
    detail.append(name, line);
    details.append(detail);
  }
  button.append(stamp);
  button.onclick = () => replay(startMs / 1000, endMs / 1000);
  item.append(button, details);
  return item;
}

// Only render results for the exact synthetic clip and proof reviewed offline.
// Public pages never send media, user notes, or requests to a model.
async function loadReplay(take, data, signal) {
  if (!hosted || !window.crypto?.subtle) return;
  archive ??= sampleFile('replays.json').then(response => response.json());
  const saved = await archive;
  if (signal.aborted || saved.version !== 1 || !Array.isArray(saved.takes))
    return;
  const matches = saved.takes.filter(entry => entry.take === take);
  if (matches.length !== 1) return;
  const record = matches[0];
  const {model, suggestions, capturedAt, durationMs} = record;
  if (
    model !== 'gpt-6.3-astra' ||
    !Array.isArray(suggestions) ||
    !suggestions.length ||
    suggestions.length > 20 ||
    !Number.isInteger(durationMs) ||
    durationMs < 1 ||
    durationMs > 30000 ||
    new Date(capturedAt).toISOString() !== capturedAt
  )
    return;
  if ((await digest(data)) !== record.clipSha256 || signal.aborted) return;
  proofDigest ??= sampleFile('revision.png').then(digest);
  if ((await proofDigest) !== record.proofSha256 || signal.aborted) return;
  const rows = suggestions.map(row => citation(row, durationMs));
  findings = suggestions;
  byId('disclosure').textContent =
    'AI voices · Saved GPT-6.3 Astra results · No live AI calls or uploads.';
  byId('citations').replaceChildren(...rows);
  byId('archive-detail').textContent =
    'GPT-6.3 Astra · ' +
    capturedAt.slice(0, 10) +
    ' · Tap a time to replay or a finding for details.';
  showCitations(true);
  byId('archive').hidden = false;
}

function selectTake(code) {
  if (code === current) return;
  clip.pause();
  stopAt = undefined;
  clip.controls = false;
  byId('play').hidden = false;
  for (const button of buttons) {
    const selected = button.dataset.take === code;
    button.setAttribute('aria-pressed', String(selected));
    if (selected) loadSample(button);
  }
  current = code;
  document.querySelector('.intro-copy p').textContent =
    challenger && requested[1] === code
      ? 'Make your call to see how you compare.'
      : 'Same words. Watch the pointer.';
  byId('transfer').href = '/demo/check#clip=' + code;
  clip.setAttribute('aria-label', 'Take ' + code + ', client feedback');
  resetReview();
  missingEvidence();
  if (hosted && location.hash !== '#take=' + code)
    history.replaceState(null, '', location.pathname + '#take=' + code);
  byId('announce').textContent =
    'Take ' + code + ' loaded. Same words and proof, different pointer.';
}
function play() {
  byId('play').hidden = true;
  clip.controls = true;
  const attempt = clip.play();
  if (attempt)
    attempt.catch(() => {
      if (clip.error) missingEvidence();
      else if (clip.paused && clip.controls)
        byId('announce').textContent =
          'Use the video controls to play the example.';
    });
}
function replay(start, end, cue) {
  if (modal.open) modal.close();
  if (videoFailed || !clip.readyState) return openTranscript();
  stopAt = end;
  clip.currentTime = start;
  play();
  clip.focus({preventScroll: true});
  byId('spot').hidden = !cue;
  byId('cue-note').hidden = !cue;
  if (cue) {
    byId('spot').dataset.cue = cue;
    byId('cue-note').textContent = {
      design: takes[current].change + ' The proof shows an amber sun.',
      brand:
        '“Keep North Pier.” The name still curves around the top of the label.',
      roast:
        '“Change coffee to decaf.” The bottom of the label now reads “Decaf”.',
    }[cue];
  }
  document.querySelector('.pair').scrollIntoView({block: 'center'});
}
clip.onloadedmetadata = missingEvidence;
clip.ontimeupdate = () => {
  if (stopAt && clip.currentTime >= stopAt) {
    stopAt = undefined;
    clip.pause();
  }
};
clip.onended = () => {
  stopAt = undefined;
  byId('announce').textContent =
    'Feedback finished. Choose a verdict below the proof.';
};
clip.onerror = () => {
  if (!clip.error) return;
  videoFailed = true;
  missingEvidence();
};
proof.onerror = missingEvidence;
proof.onload = missingEvidence;
byId('play').onclick = play;
byId('read').onclick = byId('transcript').onclick = openTranscript;
byId('about').onclick = () => showPanel('instructions', 'How it works');
byId('dismiss').onclick = byId('cancel').onclick = () => modal.close();
for (const button of buttons)
  button.onclick = () => selectTake(button.dataset.take);

function displayNote() {
  const note = notes.get(current);
  byId('saved').textContent = note ? 'Saved in this demo only · ' + note : '';
  byId('saved').hidden = !note;
  byId('draft').textContent = note ? 'Edit demo note' : takes[current].action;
}
function setAside(confirmed) {
  byId('aside-intent').textContent = confirmed
    ? 'Requested · The client confirmed the change.'
    : 'Suggested · Ask before adding it to the draft.';
  const toggle = byId('confirm-aside');
  toggle.textContent = confirmed
    ? 'Undo confirmation'
    : 'Simulate client confirmation';
  toggle.onclick = () => setAside(!confirmed);
}
function reveal(choice) {
  if (
    !proof.complete ||
    !proof.naturalWidth ||
    videoFailed ||
    !clip.readyState
  ) {
    byId('missing').hidden = false;
    byId('missing').textContent =
      'Play the feedback and load the proof before checking.';
    return;
  }
  clip.pause();
  const take = takes[current];
  prediction = choice;
  compareVerdict();
  byId('design-text').textContent = take.design;
  byId('finding').textContent = take.status;
  byId('finding').dataset.state = take.verdict;
  byId('next-take').querySelector('span').textContent = 'Try Take ' + take.next;
  displayNote();
  setAside(false);
  byId('design-intent').textContent = current === 'C' ? 'Unclear' : 'Requested';
  const pick = ['match', 'change', 'ask'].indexOf(choice);
  const comparison = byId('comparison');
  comparison.hidden = !challenger || requested[1] !== current;
  comparison.textContent = comparison.hidden
    ? ''
    : challenger === choices[pick]
      ? 'You both chose “' + challenger + '”.'
      : 'They chose “' + challenger + '”. You chose “' + choices[pick] + '”.';
  window.ThreadReview?.finish({
    code: current,
    title: 'North Pier · Take ' + current,
    prompt: 'Did we miss a request or mistake an idea for one?',
    result: 'My call · ' + choices[pick],
    path: '/demo/#take=' + current + '&pick=' + (pick + 1),
    invite:
      'Would you sign off on this label? Watch ten seconds and compare our calls.',
    detail:
      'Your choice travels in this link. The other person sees it after making their own call. Your notes stay here.',
    pause: () => {
      clip.pause();
      stopVoice();
    },
  });
  byId('decide').hidden = true;
  byId('missing').hidden = true;
  byId('results').hidden = false;
  byId('again').hidden = false;
  byId('review').classList.add('revealed');
  byId('prompt').focus({preventScroll: true});
  byId('review').scrollIntoView({block: 'nearest'});
}
for (const answer of answers)
  answer.onclick = () => reveal(answer.dataset.choice);
byId('again').onclick = () => {
  resetReview();
  clip.pause();
  stopAt = undefined;
  clip.currentTime = 0;
  clip.controls = false;
  byId('play').hidden = false;
  byId('play').focus();
};
byId('next-take').onclick = () => {
  selectTake(takes[current].next);
  document
    .querySelector('[data-take][aria-pressed=true]')
    .focus({preventScroll: true});
  window.scrollTo(0, 0);
};
// Start just before each spoken phrase so the first word is audible.
const segments = {design: [2.34, 5.35], brand: [5.4, 6.95], roast: [6.97, 9.2]};
byId('decision').onclick = () => {
  const design = findings?.[0];
  if (design && !byId('citations').hidden)
    replay(design.startMs / 1000, design.endMs / 1000, 'design');
  else replay(...segments.design, 'design');
};
byId('proof').onclick = () =>
  showPanel('detail', 'Delivered proof · Revision 01');
for (const button of document.querySelectorAll('button[data-cue]')) {
  const cue = button.dataset.cue;
  button.onclick = () => replay(...segments[cue], cue);
}

byId('draft').onclick = () => {
  const take = takes[current];
  byId('note').value = notes.get(current) ?? take.draft;
  byId('draft-hint').textContent =
    'Practice only. Nothing will be sent or approved. Avoid personal details.';
  byId('save').disabled = false;
  showPanel('message', take.action);
};
byId('note').oninput = () => {
  byId('save').disabled = !byId('note').value.trim();
};
byId('save').onclick = () => {
  const note = byId('note').value.trim();
  if (!note) return;
  notes.set(current, note);
  displayNote();
  modal.close();
  byId('saved').scrollIntoView({block: 'nearest'});
  byId('announce').textContent = 'Sample note saved for Take ' + current + '.';
};
byId('share-demo').hidden = !hosted;
byId('share-demo').onclick = () => {
  byId('url').value = location.origin + location.pathname + '#take=' + current;
  byId('copy-status').textContent = '';
  showPanel('link', 'Share Take ' + current);
};
byId('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(byId('url').value);
    byId('copy-status').textContent = 'Link copied.';
  } catch {
    byId('url').select();
    byId('copy-status').textContent =
      'Select Copy on your device to copy this link.';
  }
};
selectTake(requested?.[1] ?? 'A');
