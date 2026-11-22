(() => {
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
  const store = {
    get: k => { try { return localStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
  };

  /* ---------- Bees ---------- */
  const BEE = `<svg viewBox="0 0 72 52" aria-hidden="true" focusable="false">
    <g class="wing" fill="#DCEBFF" fill-opacity=".85" stroke="#1E1912" stroke-width="1.6"><ellipse cx="30" cy="12" rx="9" ry="12" transform="rotate(-18 30 12)"/></g>
    <g class="wing w2" fill="#EEF5FF" fill-opacity=".9" stroke="#1E1912" stroke-width="1.6"><ellipse cx="40" cy="12" rx="8" ry="11" transform="rotate(16 40 12)"/></g>
    <defs><clipPath id="bodyclip"><ellipse cx="34" cy="32" rx="20" ry="14"/></clipPath></defs>
    <path d="M13 33 4 36l9 2" fill="#1E1912"/>
    <ellipse cx="34" cy="32" rx="20" ry="14" fill="#EBA937"/>
    <g clip-path="url(#bodyclip)" fill="#1E1912"><rect x="20" y="16" width="5" height="32" rx="2"/><rect x="30" y="16" width="5" height="32" rx="2"/><rect x="40" y="16" width="4" height="32" rx="2"/></g>
    <ellipse cx="34" cy="32" rx="20" ry="14" fill="none" stroke="#1E1912" stroke-width="1.8"/>
    <circle cx="57" cy="30" r="9" fill="#1E1912"/><circle cx="60" cy="27.5" r="2.4" fill="#fff"/>
    <path d="M59 22c1-6 4-9 8-10M55 22c-1-6 1-10 4-12" fill="none" stroke="#1E1912" stroke-width="1.6" stroke-linecap="round"/>
    <circle cx="67" cy="12" r="1.8" fill="#1E1912"/><circle cx="59" cy="10" r="1.8" fill="#1E1912"/>
  </svg>`;
  document.querySelectorAll('[data-bee]').forEach((el, i) => {
    el.classList.add('bee');
    el.innerHTML = BEE.replaceAll('bodyclip', 'bodyclip' + i);
  });

  const live = document.createElement('div');
  live.className = 'sr';
  live.setAttribute('aria-live', 'polite');
  document.body.appendChild(live);

  /* ---------- Theme: Night hive (default) / Daylight hive ---------- */
  const themeBtn = document.querySelector('[data-theme-toggle]');
  function syncThemeBtn() {
    if (!themeBtn) return;
    const light = root.dataset.theme === 'light';
    const label = light ? 'Switch to Night hive (dark theme)' : 'Switch to Daylight hive (light theme)';
    themeBtn.setAttribute('aria-label', label);
    themeBtn.title = label;
  }
  themeBtn?.addEventListener('click', () => {
    const next = root.dataset.theme === 'light' ? 'dark' : 'light';
    root.dataset.theme = next;
    store.set('surbee-theme', next);
    syncThemeBtn();
    live.textContent = next === 'light' ? 'Daylight hive on' : 'Night hive on';
  });
  syncThemeBtn();

  /* ---------- Bee vision ---------- */
  const bvToggles = document.querySelectorAll('[data-bv-toggle]');
  function setBV(on, announce) {
    root.classList.toggle('bv', on);
    bvToggles.forEach(b => {
      if (b.hasAttribute('aria-pressed')) b.setAttribute('aria-pressed', String(on));
      b.querySelector('.bee')?.classList.toggle('flap', on);
    });
    document.querySelectorAll('.bv-notes, .bv-inline').forEach(n => {
      n.setAttribute('aria-hidden', String(!on));
      if ('inert' in n) n.inert = !on;
    });
    store.set('surbee-bv', on ? '1' : '0');
    if (announce) live.textContent = on ? 'Bee vision on. Design notes are showing.' : 'Bee vision off.';
    if (on) requestAnimationFrame(layoutFigs);
  }
  bvToggles.forEach(b => b.addEventListener('click', () => setBV(!root.classList.contains('bv'), true)));
  addEventListener('keydown', e => {
    if (e.key !== 'b' && e.key !== 'B') return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target.closest('input, textarea, select, [contenteditable]')) return;
    setBV(!root.classList.contains('bv'), true);
  });
  setBV(store.get('surbee-bv') === '1', false);

  /* ---------- Honey level + honey jar ---------- */
  const level = document.querySelector('.honeylevel i');
  const jar = document.querySelector('.jar');
  function onScroll() {
    const max = document.documentElement.scrollHeight - innerHeight;
    const p = max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0;
    level?.style.setProperty('--p', p.toFixed(4));
    if (jar) {
      jar.style.setProperty('--p', p.toFixed(4));
      jar.classList.toggle('full', p > .985);
      jar.classList.toggle('hide', scrollY < 240);
    }
  }
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  onScroll();

  /* ---------- Principles flower ---------- */
  document.querySelectorAll('[data-flower]').forEach(flower => {
    const cap = flower.parentElement.querySelector('.flower-cap');
    const initial = cap.innerHTML;
    const petals = [...flower.querySelectorAll('button.petal')];
    const show = p => {
      petals.forEach(q => q.setAttribute('aria-pressed', String(q === p)));
      cap.innerHTML = `<b>${p.dataset.title}.</b> ${p.dataset.desc}`;
    };
    const reset = () => {
      if (flower.contains(document.activeElement)) return;
      petals.forEach(q => q.setAttribute('aria-pressed', 'false'));
      cap.innerHTML = initial;
    };
    petals.forEach(p => {
      p.addEventListener('mouseenter', () => show(p));
      p.addEventListener('focus', () => show(p));
      p.addEventListener('click', () => show(p));
      p.addEventListener('blur', () => setTimeout(reset, 0));
    });
    flower.addEventListener('mouseleave', reset);
  });

  /* ---------- Comb: lay hex cells out as a honeycomb that fits the width ---------- */
  const combs = [...document.querySelectorAll('[data-comb]')];
  function layoutComb(comb) {
    const cells = comb._cells || (comb._cells = [...comb.querySelectorAll('.cell')]);
    const rows = comb.querySelector('.comb-rows');
    const pref = parseFloat(comb.dataset.w) || 240;
    const g = parseFloat(comb.dataset.g) || 10;
    const minN = parseInt(comb.dataset.min, 10) || 1;
    const W = comb.clientWidth;
    let w = pref;
    let n = Math.floor((W + g - (w + g) / 2) / (w + g));
    if (n < minN) {
      n = minN;
      w = Math.floor((W - g * (n - 1) - g / 2) / (n + .5));
    }
    const shown = cells.filter(c => n > 1 || !('optional' in c.dataset));
    n = Math.max(1, Math.min(n, shown.length));
    const key = n + ':' + w;
    if (comb._key === key) return;
    comb._key = key;
    comb.style.setProperty('--w', w + 'px');
    comb.style.setProperty('--g', g + 'px');
    rows.textContent = '';
    for (let i = 0; i < shown.length; i += n) {
      const row = document.createElement('div');
      row.className = 'comb-row' + ((i / n) % 2 ? ' odd' : '');
      shown.slice(i, i + n).forEach(c => row.appendChild(c));
      rows.appendChild(row);
    }
    comb.classList.add('ready');
    comb.dispatchEvent(new Event('comb:layout'));
  }
  combs.forEach(layoutComb);

  /* ---------- Hive bee: one predictable arc to the hovered cell, then home ---------- */
  const hive = document.querySelector('.hive-wrap');
  const hiveBee = hive?.querySelector('.hive-bee');
  const homeSpot = document.querySelector('.hive-home');
  if (hive && hiveBee && homeSpot) {
    let flight = null, timer = 0, atHome = true;
    const beeW = () => hiveBee.offsetWidth;
    const rel = r => { const h = hive.getBoundingClientRect(); return { x: r.left - h.left, y: r.top - h.top }; };
    const homePoint = () => {
      const p = rel(homeSpot.getBoundingClientRect());
      return { x: p.x, y: p.y + (homeSpot.offsetHeight - beeW() * .72) / 2 };
    };
    const cellPoint = cell => {
      const r = cell.getBoundingClientRect(), p = rel(r);
      return { x: p.x + r.width / 2 - beeW() * .42, y: p.y - beeW() * .62 };
    };
    const current = () => {
      const m = new DOMMatrixReadOnly(getComputedStyle(hiveBee).transform);
      return { x: m.e, y: m.f, flip: m.a < 0 ? -1 : 1 };
    };
    const place = (p, flip = 1) => { hiveBee.style.transform = `translate(${p.x}px, ${p.y}px) scaleX(${flip})`; };
    place(homePoint());

    const canFly = () => !reduce.matches && finePointer.matches;
    function fly(to, home) {
      atHome = home;
      if (!canFly()) { if (home) place(to); return; }
      const from = current();
      if (flight) { flight.cancel(); flight = null; }
      const dx = to.x - from.x, dy = to.y - from.y, dist = Math.hypot(dx, dy);
      if (dist < 3) { place(to, from.flip); return; }
      const face = dx === 0 ? from.flip : Math.sign(dx);
      const c = { x: from.x + dx / 2, y: Math.min(from.y, to.y) - Math.min(130, 36 + dist * .3) };
      const frames = [];
      const N = 24;
      for (let i = 0; i <= N; i++) {
        const t = i / N, u = 1 - t;
        const x = u * u * from.x + 2 * u * t * c.x + t * t * to.x;
        const y = u * u * from.y + 2 * u * t * c.y + t * t * to.y;
        const tx = 2 * u * (c.x - from.x) + 2 * t * (to.x - c.x);
        const ty = 2 * u * (c.y - from.y) + 2 * t * (to.y - c.y);
        let rot = Math.atan2(ty, Math.abs(tx) || .001) * 180 / Math.PI;
        rot = Math.max(-24, Math.min(24, rot)) * (i === N ? 0 : 1);
        frames.push({ transform: `translate(${x}px, ${y}px) scaleX(${face}) rotate(${rot}deg)` });
      }
      hiveBee.classList.add('flap');
      flight = hiveBee.animate(frames, { duration: 520 + Math.min(480, dist * .55), easing: 'cubic-bezier(.45,0,.25,1)', fill: 'forwards' });
      flight.onfinish = () => {
        place(to, face);
        flight?.cancel();
        flight = null;
        hiveBee.classList.remove('flap');
      };
    }
    const cells = () => hive.querySelectorAll('a.cell');
    function wire() {
      cells().forEach(cell => {
        if (cell._wired) return;
        cell._wired = true;
        const go = () => { clearTimeout(timer); timer = setTimeout(() => fly(cellPoint(cell), false), 110); };
        cell.addEventListener('mouseenter', go);
        cell.addEventListener('focus', go);
      });
    }
    wire();
    hive.addEventListener('mouseleave', () => { clearTimeout(timer); timer = setTimeout(() => fly(homePoint(), true), 450); });
    hive.addEventListener('focusout', e => { if (!hive.contains(e.relatedTarget)) { clearTimeout(timer); timer = setTimeout(() => fly(homePoint(), true), 300); } });
    const rehome = () => { if (flight) { flight.cancel(); flight = null; hiveBee.classList.remove('flap'); } atHome = true; place(homePoint()); };
    hive.querySelector('[data-comb]')?.addEventListener('comb:layout', () => { wire(); rehome(); });
    addEventListener('resize', () => { if (atHome) place(homePoint()); });
    document.fonts?.ready.then(rehome);
  }

  /* ---------- Bee vision figures: stack side notes and draw leader lines ---------- */
  const figs = [...document.querySelectorAll('.bv-fig')];
  figs.forEach(fig => fig.querySelectorAll('.bv-notes .note').forEach((n, i) => n.style.setProperty('--i', i)));
  const NOTE_W = 212, GUTTER = 224;
  // Rings and redlines with data-for="key" wrap the union of [data-anchor~="key"] elements in the mock.
  function anchorMarks(fig) {
    const wrap = fig.querySelector('.mock-wrap');
    if (!wrap) return;
    const wr = wrap.getBoundingClientRect();
    fig.querySelectorAll('.bv-rings [data-for]').forEach(m => {
      const els = [...wrap.querySelectorAll(`[data-anchor~="${m.dataset.for}"]`)].filter(e => e.getClientRects().length);
      if (!els.length) { m.hidden = true; return; }
      m.hidden = false;
      const rs = els.map(e => e.getBoundingClientRect());
      const L = Math.min(...rs.map(r => r.left)) - wr.left, T = Math.min(...rs.map(r => r.top)) - wr.top;
      const R = Math.max(...rs.map(r => r.right)) - wr.left, B = Math.max(...rs.map(r => r.bottom)) - wr.top;
      const s = m.style;
      if (m.classList.contains('ring')) {
        const p = 5;
        s.setProperty('--x', L - p + 'px'); s.setProperty('--y', T - p + 'px');
        s.setProperty('--w', R - L + 2 * p + 'px'); s.setProperty('--h', B - T + 2 * p + 'px');
      } else if (m.classList.contains('v')) {
        s.setProperty('--x', R + 8 + 'px'); s.setProperty('--y', T + 'px'); s.setProperty('--h', B - T + 'px');
      } else {
        s.setProperty('--x', L + 'px'); s.setProperty('--y', B + 8 + 'px'); s.setProperty('--w', R - L + 'px');
      }
    });
  }
  function layoutFig(fig) {
    anchorMarks(fig);
    const svg = fig.querySelector('.bv-leaders');
    const sideMode = fig.classList.contains('side') && innerWidth >= 1100;
    const notes = [...fig.querySelectorAll('.bv-notes .note')];
    if (!sideMode) {
      notes.forEach(n => (n.style.top = ''));
      if (svg) svg.innerHTML = '';
      fig.style.minHeight = '';
      return;
    }
    const fr = fig.getBoundingClientRect();
    const items = notes.map(n => {
      const ring = fig.querySelector(`.ring[data-n="${n.dataset.n}"]`);
      const r = ring.getBoundingClientRect();
      return { n, side: n.dataset.side === 'left' ? 'left' : 'right', l: r.left - fr.left, r: r.right - fr.left, cy: r.top - fr.top + r.height / 2 };
    }).sort((a, b) => a.cy - b.cy);
    const floor = { left: 0, right: 0 };
    let d = '', dots = '';
    for (const it of items) {
      const top = Math.max(it.cy - 18, floor[it.side]);
      it.n.style.top = top + 'px';
      floor[it.side] = top + it.n.offsetHeight + 10;
      const ny = top + 18;
      const left = it.side === 'left';
      const nx = left ? NOTE_W : fr.width - NOTE_W;
      const gx = left ? GUTTER : fr.width - GUTTER;
      const rx = left ? it.l : it.r;
      d += `M${rx.toFixed(1)} ${it.cy.toFixed(1)}H${gx}V${ny.toFixed(1)}H${nx}`;
      dots += `<circle cx="${rx.toFixed(1)}" cy="${it.cy.toFixed(1)}" r="2.5"/>`;
    }
    if (svg) svg.innerHTML = `<path d="${d}"/>${dots}`;
    const need = Math.max(floor.left, floor.right);
    fig.style.minHeight = '';
    if (need > fig.offsetHeight) fig.style.minHeight = need + 'px';
  }
  function layoutFigs() { figs.forEach(layoutFig); }

  /* ---------- Resize + fonts ---------- */
  let raf = 0;
  const relayout = () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => { combs.forEach(layoutComb); layoutFigs(); onScroll(); });
  };
  if ('ResizeObserver' in window) {
    const ro = new ResizeObserver(relayout);
    combs.forEach(c => ro.observe(c));
    figs.forEach(f => ro.observe(f.querySelector('.mock-wrap') || f));
  }
  addEventListener('resize', relayout);
  document.fonts?.ready.then(relayout);
  layoutFigs();
})();
