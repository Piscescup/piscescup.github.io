(() => {
  'use strict';

  const motion = window.siteMotion;
  const i18n = window.siteI18n;
  if (!motion || !i18n) return; // All project links also work without enhancement.

  const get = id => document.getElementById(id);
  const hero = document.querySelector('.hero');
  const slides = [...document.querySelectorAll('.slide')];
  const filters = [...document.querySelectorAll('[data-filter]')];
  const views = [...document.querySelectorAll('[data-view]')];
  const indicator = document.querySelector('.indicator');
  const records = get('records');
  const rows = [...records.children];
  const widths = new Map(rows.map(row => [row, row.dataset.span]));
  const bySlug = new Map(rows.map(row => [row.dataset.project, row]));
  const dialog = get('detail');
  const mobile = matchMedia('(max-width: 43.999rem)');
  const params = () => new URLSearchParams(location.search);
  const twoDigits = n => String(n).padStart(2, '0');
  let category, view, current, featured;

  function updateURL(changes, push = false) {
    const url = new URL(location.href);
    for (const [key, value] of Object.entries(changes)) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    try {
      if (push) history.pushState({ projectDetail: true }, '', url);
      else history.replaceState(history.state, '', url);
    } catch { /* A browser can restrict history on file: URLs. */ }
  }

  // Each feature remains a normal anchor. Only a deliberate horizontal gesture
  // changes slides, leaving page scroll and pinch zoom to the browser.
  function showCover(slug, announce = false) {
    current = featured.find(slide => slide.dataset.feature === slug) || featured[0];
    hero.dataset.cover = current.dataset.feature;
    for (const slide of slides) {
      const active = slide === current;
      slide.classList.toggle('current', active);
      slide.setAttribute('aria-hidden', String(!active));
      slide.tabIndex = active ? 0 : -1;
    }
    get('page').textContent = twoDigits(featured.indexOf(current) + 1);
    get('total').textContent = twoDigits(featured.length);
    hero.querySelector('.pagination').hidden = featured.length < 2;
    if (announce) {
      const caption = current.querySelector('.caption').textContent.trim();
      get('announcement').textContent = caption;
      updateURL({ cover: current.dataset.feature });
    }
  }

  function turnPage(step) {
    const index = (featured.indexOf(current) + step + featured.length) % featured.length;
    showCover(featured[index].dataset.feature, true);
  }
  get('previous').addEventListener('click', () => turnPage(-1));
  get('next').addEventListener('click', () => turnPage(1));
  hero.addEventListener('keydown', event => {
    if (event.altKey || event.metaKey || event.ctrlKey || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    turnPage(event.key === 'ArrowRight' ? 1 : -1);
    if (event.target.closest('.slide')) current.focus({ preventScroll: true });
  });
  let swipe;
  hero.addEventListener('touchstart', event => {
    swipe = event.touches.length === 1 && event.target.closest('.slide') ? event.touches[0] : null;
  }, { passive: true });
  hero.addEventListener('touchcancel', () => { swipe = null; });
  hero.addEventListener('touchend', event => {
    if (!swipe) return;
    const dx = event.changedTouches[0].clientX - swipe.clientX;
    const dy = event.changedTouches[0].clientY - swipe.clientY;
    swipe = null;
    if (Math.abs(dx) < Math.max(44, Math.abs(dy) * 1.5)) return;
    if (event.cancelable) event.preventDefault();
    turnPage(dx < 0 ? 1 : -1);
  });

  const underline = motion.create({ x: 0, y: 0, width: 0 }, ({ x, y, width }) => {
    indicator.style.transform = `translate3d(${x}px, ${y}px, 0) scaleX(${width / 100})`;
  }, { response: .24 });

  function positionIndicator(animate = false) {
    const tab = filters.find(button => button.dataset.filter === category);
    const padding = parseFloat(getComputedStyle(tab).paddingLeft);
    const rect = {
      x: tab.offsetLeft + padding,
      y: tab.offsetTop + tab.offsetHeight - 1,
      width: tab.offsetWidth - 2 * padding
    };
    if (animate) underline.to(rect);
    else underline.jump(rect);
  }

  // Read the displayed rectangles first, write the layout once, then invert the
  // visible changes. Retargeting a moving row keeps its current velocity.
  const identity = { x: 0, y: 0, scale: 1, opacity: 1 };
  function clearRow(row) {
    row.style.removeProperty('transform');
    row.style.removeProperty('opacity');
  }
  const movement = new Map(rows.map(row => [row, motion.create(identity, ({ x, y, scale, opacity }) => {
    row.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${scale})`;
    row.style.opacity = opacity;
  }, { response: .32, rest: () => clearRow(row) })]));
  const inView = box => box.bottom > 0 && box.top < innerHeight;
  function measureRows() {
    const result = new Map();
    for (const row of rows) {
      if (row.hidden) continue;
      const box = row.getBoundingClientRect();
      if (inView(box)) result.set(row, box);
    }
    return result;
  }
  // Leaving rows are inert and outside layout. Only the visible ones need
  // a short fade. Discard the old layer immediately on another selection.
  function fadeOut(before, nextCategory, nextView) {
    document.querySelector('.exiting')?.remove();
    if (!before?.size || !records.animate) return;
    const overlay = document.createElement('ol');
    overlay.className = 'records exiting ' + view;
    overlay.inert = true;
    overlay.setAttribute('aria-hidden', 'true');
    const origin = records.getBoundingClientRect();
    overlay.style.top = records.offsetTop + 'px';
    for (const [row, box] of before) {
      if (view === nextView && (nextCategory === 'all' || row.dataset.category === nextCategory)) continue;
      const ghost = row.cloneNode(true);
      ghost.style.transform = 'none';
      ghost.style.left = box.left - origin.left + 'px';
      ghost.style.top = box.top - origin.top + 'px';
      ghost.style.width = box.width + 'px';
      overlay.append(ghost);
    }
    if (!overlay.childElementCount) return;
    records.after(overlay);
    const fade = overlay.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 90, easing: 'ease-out' });
    fade.onfinish = fade.oncancel = () => overlay.remove();
  }
  function animateRows(before, sameView) {
    const after = measureRows();
    for (const row of rows) {
      const from = before.get(row);
      const to = after.get(row);
      const spring = movement.get(row);
      if (!to) {
        spring.jump(identity);
        clearRow(row);
        continue;
      }
      const initial = from && sameView
        ? { x: from.left - to.left, y: from.top - to.top, scale: from.width / to.width, opacity: Number(row.style.opacity || 1) }
        : { x: 0, y: 12, scale: 1, opacity: 0 };
      if (!from || !sameView) {
        spring.jump(initial);
        spring.to(identity);
      } else {
        spring.to(identity, { from: initial });
      }
    }
  }

  function announceResult() {
    const count = rows.filter(row => !row.hidden).length;
    get('result').textContent = i18n.t(count === 1 ? 'home.resultOne' : 'home.result').replace('{count}', count);
  }

  function arrange(nextCategory, nextView, cover, animate) {
    const sameView = nextView === view;
    const before = animate && !motion.reduced ? measureRows() : null;
    fadeOut(before, nextCategory, nextView);
    category = nextCategory;
    view = nextView;
    for (const button of filters) button.setAttribute('aria-pressed', String(button.dataset.filter === category));
    for (const button of views) button.setAttribute('aria-pressed', String(button.dataset.view === view));
    records.className = 'records ' + view;
    for (const row of rows) {
      row.hidden = category !== 'all' && row.dataset.category !== category;
      row.dataset.span = category === 'all' ? widths.get(row) : row.dataset.filteredSpan;
      row.style.removeProperty('transform');
      if (!before) movement.get(row).finish();
    }
    featured = slides.filter(slide => category === 'all' || slide.dataset.category === category);
    showCover(cover);
    announceResult();
    positionIndicator(animate);
    if (before) animateRows(before, sameView);
  }

  function choose(nextCategory, nextView) {
    if (nextCategory === category && nextView === view) return;
    const top = get('projects').getBoundingClientRect().top;
    if (top < 0) window.scrollTo({ top: scrollY + top, behavior: 'instant' });
    arrange(nextCategory, nextView, current.dataset.feature, true);
    updateURL({
      category: category === 'all' ? null : category,
      view: view === 'gallery' ? null : view,
      cover: current === featured[0] ? null : current.dataset.feature
    });
  }
  for (const filter of filters) filter.addEventListener('click', () => choose(filter.dataset.filter, view));
  for (const button of views) button.addEventListener('click', () => choose(category, button.dataset.view));
  document.querySelector('.filters').hidden = false;
  document.querySelector('.views').hidden = false;
  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(() => positionIndicator());
    observer.observe(document.querySelector('.controls'));
  } else {
    window.addEventListener('resize', () => positionIndicator());
  }

  // The native dialog supplies focus containment, background inertness and
  // Escape. Keep it open until the reversible exit has actually settled.
  let progress = 0;
  let closing = false;
  let selected = null;
  let dragging = null;
  let returnFocus;
  let anchor = 0;
  let copyTimer;
  const head = dialog.querySelector('.detail-head');
  const close = head.querySelector('.close');
  function paintSheet(open) {
    progress = Math.max(0, Math.min(open, 1));
    const offset = 1 - progress;
    dialog.style.setProperty('--backdrop-opacity', progress);
    dialog.style.opacity = mobile.matches ? 1 : 1 - offset * offset;
    dialog.style.transform = mobile.matches
      ? `translate3d(0, ${offset * 100}%, 0)`
      : `translate3d(${offset * 64}px, ${offset * anchor}px, 0) scale(${1 - offset * .035})`;
  }
  const sheet = motion.create({ open: 0 }, ({ open }) => paintSheet(open), {
    response: mobile.matches ? .32 : .36,
    rest({ open }) {
      if (open || !dialog.open) return;
      dialog.close();
      clearTimeout(copyTimer);
      get('detail-body').replaceChildren();
      closing = false;
      if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
      selected = null;
    }
  });

  function showDetails(row, trigger) {
    const slug = row.dataset.project;
    closing = false;
    if (dialog.open && row === selected) {
      sheet.to({ open: 1 });
      return;
    }
    selected = row;
    returnFocus = trigger;
    const box = trigger.closest('.record, .slide').getBoundingClientRect();
    anchor = Math.max(-32, Math.min(32, (box.top + box.height / 2 - innerHeight / 2) * .1));
    get('detail-name').textContent = row.querySelector('.open').textContent;
    get('detail-number').textContent = row.querySelector('.number').textContent;
    const kind = row.querySelector('.kind');
    get('detail-kind').replaceChildren(...Array.from(kind.childNodes, node => node.cloneNode(true)));
    const fragment = document.querySelector(`template[data-detail="${slug}"]`).content.cloneNode(true);
    i18n.localize(fragment);
    get('detail-body').replaceChildren(fragment);
    if (!dialog.open) {
      trigger.focus({ preventScroll: true });
      sheet.jump({ open: 0 });
      dialog.showModal();
    }
    dialog.scrollTop = 0;
    sheet.to({ open: 1 });
  }

  function closeSheet(speed) {
    if (!dialog.open || closing) return;
    closing = true;
    dragging = null;
    const release = speed === undefined ? {} : { speed: { open: Math.max(-16 * progress, Math.min(0, speed)) } };
    sheet.to({ open: 0 }, release);
  }

  function dismiss(speed) {
    if (closing || !dialog.open) return;
    closeSheet(speed);
    if (history.state?.projectDetail && params().has('show')) history.back();
    else updateURL({ show: null });
  }

  if (typeof dialog.showModal === 'function') {
    for (const target of [...slides, ...records.querySelectorAll('.open')]) {
      target.setAttribute('aria-haspopup', 'dialog');
      target.addEventListener('click', event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
        event.preventDefault();
        const row = target.closest('.record') || bySlug.get(target.dataset.feature);
        updateURL({ show: row.dataset.project }, true);
        showDetails(row, target);
      });
    }
  }
  close.addEventListener('click', () => dismiss());
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    dismiss();
  });
  let outside = false;
  dialog.addEventListener('pointerdown', event => { outside = event.target === dialog; });
  dialog.addEventListener('click', async event => {
    if (outside && event.target === dialog) return dismiss();
    const button = event.target.closest('[data-copy]');
    if (!button) return;
    const code = get('detail-body').querySelector('code');
    const copied = await window.SiteClipboard.writeText(code.textContent);
    if (!code.isConnected) return;
    if (!copied) window.SiteClipboard.selectCode(code);
    button.textContent = i18n.t(copied ? 'home.code.copied' : 'home.code.selected');
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => { button.textContent = i18n.t('home.code.copy'); }, 1800);
  });

  // Drag only from the mobile handle. Scrolling text and code stays native.
  head.addEventListener('pointerdown', event => {
    if (closing || !mobile.matches || !event.isPrimary || event.button !== 0 || event.target.closest('button')) return;
    head.setPointerCapture(event.pointerId);
    dragging = {
      id: event.pointerId, start: event.clientY, last: event.clientY,
      time: event.timeStamp, speed: 0, open: progress, height: dialog.offsetHeight
    };
    sheet.jump({ open: progress });
  });
  head.addEventListener('pointermove', event => {
    if (dragging?.id !== event.pointerId) return;
    const dy = event.clientY - dragging.start;
    const elapsed = event.timeStamp - dragging.time;
    if (elapsed > 0) dragging.speed = (event.clientY - dragging.last) / elapsed;
    dragging.last = event.clientY;
    dragging.time = event.timeStamp;
    if (Math.abs(dy) >= 8) dragging.tracking = true;
    if (dragging.tracking && !motion.reduced) sheet.jump({ open: Math.min(1, Math.max(0, dragging.open - dy / dragging.height)) });
  });
  function release(event) {
    if (dragging?.id !== event.pointerId) return;
    const distance = event.clientY - dragging.start;
    const speed = event.timeStamp - dragging.time > 90 ? 0 : dragging.speed;
    const dismissing = event.type === 'pointerup' &&
      (distance > dragging.height * .2 || (distance > 24 && speed > .55));
    const velocity = -1000 * speed / dragging.height;
    dragging = null;
    if (dismissing) dismiss(velocity);
    else sheet.to({ open: 1 }, { speed: { open: Math.min(16 * (1 - progress), Math.max(0, velocity)) } });
  }
  head.addEventListener('pointerup', release);
  head.addEventListener('pointercancel', release);
  head.addEventListener('lostpointercapture', release);
  mobile.addEventListener('change', () => {
    if (dialog.open) paintSheet(progress);
  });

  const tweaks = document.querySelector('.tweaks');
  function toggleTweaks(open) {
    tweaks.hidden = !open;
    updateURL({ tweaks: open ? '1' : null });
    if (open) tweaks.querySelector('.close').focus({ preventScroll: true });
  }
  get('density').addEventListener('change', event => {
    document.body.dataset.density = event.target.value;
    updateURL({ density: event.target.value === 'standard' ? null : event.target.value });
  });
  tweaks.querySelector('.close').addEventListener('click', () => toggleTweaks(false));
  document.addEventListener('keydown', event => {
    if (dialog.open || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'Escape' && !tweaks.hidden) toggleTweaks(false);
    else if (event.shiftKey && event.key.toLowerCase() === 't' && !event.target.closest('input, textarea, [contenteditable]')) {
      toggleTweaks(tweaks.hidden);
    }
  });

  function restore() {
    const query = params();
    const filter = filters.find(item => item.dataset.filter === query.get('category')) || filters[0];
    const layout = query.get('view') === 'list' ? 'list' : 'gallery';
    const density = query.get('density');
    tweaks.hidden = query.get('tweaks') !== '1';
    get('density').value = ['compact', 'relaxed'].includes(density) ? density : 'standard';
    document.body.dataset.density = get('density').value;
    if (filter.dataset.filter !== category || layout !== view) {
      arrange(filter.dataset.filter, layout, query.get('cover'), false);
    } else {
      showCover(query.get('cover'));
    }
    const row = bySlug.get(query.get('show'));
    if (row && !row.hidden && typeof dialog.showModal === 'function') {
      const trigger = row.dataset.project === current.dataset.feature ? current : row.querySelector('.open');
      showDetails(row, trigger);
    } else closeSheet();
  }
  window.addEventListener('popstate', restore);
  document.addEventListener('languagechange', () => {
    announceResult();
    positionIndicator();
  });
  restore();
})();
