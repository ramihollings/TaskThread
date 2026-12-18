/* eslint-env browser */
// The Android example uses the same figures. No user files or text leave this tab.
const el = id => document.getElementById(id);
function showJob(job) {
  const {quantity, billed, rate, haul} = job;
  const total = units => units * rate + haul;
  const extra = total(billed) - total(quantity);
  el('quote').textContent = job.quote;
  el('quoted').textContent = '$' + total(quantity);
  el('billed').textContent = '$' + total(billed);
  el('panels').textContent = billed + ' panels × $' + rate;
  el('materials').textContent = '$' + billed * rate;
  el('haul').textContent = '$' + haul;
  el('change').textContent = job.change;
  const fence = document.querySelector('.fence');
  for (let i = 0; i < billed; i++) {
    const panel = document.createElement('span');
    if (i >= quantity) panel.className = 'extra';
    fence.append(panel);
  }
  let signed = false;
  const drafts = [job.ask, job.acknowledge];
  const shared = location.hash.match(/^#case=(quoted|signed)$/)?.[1];
  function update() {
    el('job').classList.toggle('signed', signed);
    el('change').hidden = !signed;
    el('verdict').textContent = signed
      ? 'Matches revised order'
      : '$' + extra + ' needs approval';
    el('reason').textContent = signed ? job.match : job.question;
    el('draft-text').value = drafts[Number(signed)];
    el('amend').textContent = signed
      ? 'Remove change order'
      : 'Add signed change order';
    el('amend').setAttribute('aria-pressed', String(signed));
    const comparison = el('comparison');
    comparison.hidden = !shared;
    comparison.textContent = !shared
      ? ''
      : shared === 'signed'
        ? signed
          ? 'You both found the signed change covering the extra panels.'
          : 'They added a signed order. Add it below to compare results.'
        : 'Shared result · The original quote required approval for extras.';
    if (el('finding-box').hidden) return;
    window.ThreadReview?.finish({
      code: 'fence',
      title: 'Fence repair · Invoice review',
      prompt: 'Would you check anything else before paying?',
      result: el('verdict').textContent,
      path: '/demo/field/#case=' + (signed ? 'signed' : 'quoted'),
      invite: 'Would you pay this fence invoice? Check the paperwork first.',
      detail:
        'Your link shares this example and its result after comparison. Your edited reply stays here.',
    });
  }
  el('draft-text').oninput = e => {
    drafts[Number(signed)] = e.target.value;
  };
  el('compare').onclick = () => {
    el('compare').hidden = true;
    el('finding-box').hidden = false;
    el('job').classList.add('checked');
    update();
    el('verdict').focus({preventScroll: true});
    el('finding-box').scrollIntoView({block: 'nearest'});
  };
  el('amend').onclick = () => {
    signed = !signed;
    update();
  };
  el('reset').onclick = () => {
    signed = false;
    drafts.splice(0, 2, job.ask, job.acknowledge);
    update();
    el('job').classList.remove('checked');
    el('finding-box').hidden = true;
    el('compare').hidden = false;
    el('compare').focus();
    window.scrollTo(0, 0);
  };
  el('loading').hidden = true;
  el('job').hidden = false;
}
fetch('../fence.json', {credentials: 'omit'})
  .then(response => {
    if (!response.ok) throw Error();
    return response.json();
  })
  .then(job => {
    if (
      ![job.quantity, job.billed, job.rate, job.haul].every(
        Number.isSafeInteger,
      ) ||
      job.quantity <= 0 ||
      job.billed !== job.quantity + 2 ||
      job.billed > 30 ||
      job.rate <= 0 ||
      job.haul < 0 ||
      !['quote', 'change', 'question', 'match', 'ask', 'acknowledge'].every(
        key => typeof job[key] === 'string' && job[key].trim(),
      )
    )
      throw Error();
    showJob(job);
  })
  .catch(() => {
    el('loading').textContent =
      'The quote couldn’t load. Refresh to retry or try the design video.';
  });
