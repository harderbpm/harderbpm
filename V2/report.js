/* Only V2. A report never starts, pauses, or changes the stream. */
(() => {
  const issues = [
    ['no_sound', 'No sound'],
    ['not_starting', 'Stream does not start'],
    ['poor_sound', 'Poor or distorted sound'],
    ['buffering', 'Keeps buffering or cutting out'],
    ['wrong_station', 'Wrong station or stream'],
    ['other', 'Other problem']
  ];
  const dialog = document.createElement('dialog');
  dialog.className = 'report-dialog';
  dialog.setAttribute('aria-labelledby', 'report-heading');
  dialog.innerHTML = `
    <div class="report-header"><h2 id="report-heading"><span aria-hidden="true">⚑</span> Report a problem</h2>
      <button type="button" class="report-close" aria-label="Close report">×</button></div>
    <p class="report-station" id="report-station-name"></p>
    <form class="report-form">
      <fieldset><legend>What is not working? Choose one or more.</legend>
        ${issues.map(([value, label]) => `<label class="report-option"><input type="checkbox" name="issue" value="${value}"><span>${label}</span></label>`).join('')}
      </fieldset>
      <p class="report-privacy">Anonymous report. No name or email required.</p>
      <p class="report-message" role="status" aria-live="polite"></p>
      <button class="report-submit" type="submit">Send report</button>
    </form>`;
  document.body.append(dialog);
  const form = dialog.querySelector('form');
  const message = dialog.querySelector('.report-message');
  const button = form.querySelector('button[type=submit]');
  const fields = form.querySelector('fieldset');
  let chosen = null, originButton = null, requestId = null, pending = false;
  const close = () => { if (!pending) dialog.close(); };
  dialog.querySelector('.report-close').addEventListener('click', close);
  dialog.addEventListener('cancel', event => { if (pending) event.preventDefault(); });
  dialog.addEventListener('close', () => originButton?.focus());
  document.addEventListener('click', event => {
    const trigger = event.target.closest?.('[data-report-station]');
    if (!trigger || trigger.disabled || !trigger.dataset.reportStation || pending) return;
    chosen = trigger.dataset.reportStation;
    originButton = trigger;
    requestId = crypto.randomUUID();
    dialog.querySelector('.report-station').textContent = chosen;
    form.reset(); fields.disabled = false; button.disabled = false; button.textContent = 'Send report';
    message.textContent = ''; message.classList.remove('report-success');
    if (!dialog.open) dialog.showModal();
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (pending || !chosen) return;
    if (button.textContent === 'Close') { close(); return; }
    const selected = [...fields.querySelectorAll('input:checked')].map(input => input.value);
    if (!selected.length) { message.textContent = 'Please choose at least one problem.'; fields.querySelector('input').focus(); return; }
    pending = true; button.disabled = true; fields.disabled = true;
    message.textContent = 'Sending…';
    try {
      const response = await fetch('/V2/api/stream-report', {
        method: 'POST', headers: {'Content-Type':'application/json'},
        body: JSON.stringify({station: chosen, issues: selected, id: requestId}),
        signal: AbortSignal.timeout(10000), cache: 'no-store'
      });
      const result = await response.json().catch(() => null);
      if (response.ok && result?.received === true) {
        message.textContent = 'Thank you! Your report has been received.';
        message.classList.add('report-success'); button.textContent = 'Close';
        document.dispatchEvent(new Event('harderbpm:report-received'));
      } else {
        message.textContent = response.status === 429
          ? 'Too many reports for this station. Please try again later.'
          : 'Reporting is temporarily unavailable. Your report was not sent. Please try again later.';
        fields.disabled = false;
      }
    } catch {
      message.textContent = 'Could not confirm your report. Please try again.';
      fields.disabled = false;
    } finally { pending = false; button.disabled = false; }
  });
  // When the selected issues change, it is a new submission; transport retries stay idempotent.
  fields.addEventListener('change', () => { requestId = crypto.randomUUID(); });
})();
