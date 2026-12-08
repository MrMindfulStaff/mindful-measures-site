// Shared behaviour for the service, product and guide pages (the homepage keeps its own inline copy).
// The video player, the three-step "Start a project" form, and the year in the footer.
(() => {
  const yr = document.getElementById('yr');
  if (yr) yr.textContent = new Date().getFullYear();

  // Video player
  const dlg = document.getElementById('player');
  if (dlg) {
    const vid = dlg.querySelector('video');
    document.querySelectorAll('[data-video]').forEach(b => b.addEventListener('click', () => {
      vid.src = b.dataset.video;
      dlg.setAttribute('aria-label', (b.dataset.title || 'Video') + ' video');
      dlg.showModal();
      vid.play().catch(() => {});
    }));
    const close = () => { vid.pause(); vid.removeAttribute('src'); vid.load(); dlg.close(); };
    dlg.querySelector('.close').addEventListener('click', close);
    dlg.addEventListener('click', e => { if (e.target === dlg) close(); });
    dlg.addEventListener('cancel', e => { e.preventDefault(); close(); });
  }

  // Project intake
  const intake = document.getElementById('intake');
  if (!intake) return;
  const form = intake.querySelector('form');
  const steps = [...form.querySelectorAll('.step')];
  const dots = [...form.querySelectorAll('.dots li')];
  const errBox = form.querySelector('.form-error');
  const back = form.querySelector('[data-back]');
  const next = form.querySelector('[data-next]');
  const page = document.body.dataset.page || 'page';
  // Which link brought them (utm_source, utm_medium, utm_campaign), kept for the visit so a request
  // sent from a later page still counts. The homepage and /executive-intelligence do the same.
  const utm = (() => {
    const q = new URLSearchParams(location.search), ok = v => /^[\w.-]{1,60}$/.test(v || '') ? v : '';
    let u = { source: ok(q.get('utm_source')), medium: ok(q.get('utm_medium')), campaign: ok(q.get('utm_campaign')) };
    try {
      if (u.source || u.medium || u.campaign) sessionStorage.setItem('mm-utm', JSON.stringify(u));
      else u = JSON.parse(sessionStorage.getItem('mm-utm') || 'null') || u;
    } catch (e) {}
    return u;
  })();
  let step = 1, openedAt = 0, source = page;

  const show = n => {
    step = n;
    steps.forEach(s => s.hidden = Number(s.dataset.step) !== n);
    dots.forEach((d, i) => d.classList.toggle('on', i < n));
    back.hidden = n === 1 || n === 4;
    next.hidden = n === 4;
    next.textContent = n === 3 ? 'Send request' : 'Next';
    form.querySelector('.dots').hidden = n === 4;
    errBox.hidden = true;
    const first = steps[n - 1].querySelector('input:not([type=hidden]), textarea, select, button');
    if (first && n !== 1) first.focus();
  };
  const fail = msgs => { errBox.textContent = [].concat(msgs).join(' '); errBox.hidden = false; };
  const val = name => (form.elements[name]?.value || '').trim();
  const needs = () => [...form.querySelectorAll('input[name=needs]:checked')].map(i => i.value);
  const check = n => {
    if (n === 1 && !needs().length) return 'Choose at least one thing we can help with.';
    if (n === 2 && val('details').length < 10) return 'Tell us a little about the project.';
    if (n === 3) {
      if (!val('name')) return 'Please add your name.';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(val('email'))) return 'Please add a valid email address.';
      if (val('contactBy') !== 'Email' && val('phone').replace(/\D/g, '').length < 10) return 'Add a phone number so we can call or text you.';
    }
    return '';
  };

  document.querySelectorAll('[data-intake]').forEach(b => b.addEventListener('click', e => {
    e.preventDefault();
    if (intake.open) return;
    form.reset();
    const pre = b.dataset.intake;
    if (pre) form.querySelectorAll('input[name=needs]').forEach(i => i.checked = i.value === pre);
    source = page;
    openedAt = Date.now();
    show(1);
    intake.showModal();
  }));
  intake.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => intake.close()));
  intake.addEventListener('click', e => { if (e.target === intake) intake.close(); });
  back.addEventListener('click', () => show(step - 1));

  next.addEventListener('click', async () => {
    const problem = check(step);
    if (problem) return fail(problem);
    if (step < 3) return show(step + 1);
    next.disabled = true; next.textContent = 'Sending…';
    try {
      const r = await fetch('/api/intake', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          needs: needs(), details: val('details'), timeline: val('timeline'), budget: val('budget'), link: val('link'),
          name: val('name'), organization: val('organization'), email: val('email'), phone: val('phone'),
          contactBy: val('contactBy'), heardAbout: val('heardAbout'), heardFrom: val('heardFrom'), website: val('website'),
          utmSource: utm.source, utmMedium: utm.medium, utmCampaign: utm.campaign,
          source, elapsedMs: Date.now() - openedAt,
        }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok || !data.ok) throw new Error((data.errors || ['Something went wrong. Please try again.']).join(' '));
      form.querySelector('[data-first]').textContent = ', ' + val('name').split(/\s+/)[0];
      show(4);
    } catch (err) {
      fail(err.message || 'Something went wrong. Please try again.');
    } finally {
      next.disabled = false;
      if (step === 3) next.textContent = 'Send request';
    }
  });
})();
