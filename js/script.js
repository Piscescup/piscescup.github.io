(() => {
  'use strict';
  document.documentElement.classList.add('js');

  const menuButton = document.querySelector('.menu-toggle');
  const navigation = document.querySelector('#site-nav');
  const navLinks = [...document.querySelectorAll('.nav-link')];
  const header = document.querySelector('.site-header');
  const themeButtons = [...document.querySelectorAll('[data-theme-toggle]')];
  const themeMeta = document.querySelector('meta[name="theme-color"]');

  const menuLabel = (open) =>
    window.siteI18n?.t(open ? 'nav.close' : 'nav.open') || (open ? '收起导航' : '展开导航');

  function closeMenu(returnFocus = false) {
    menuButton?.setAttribute('aria-expanded', 'false');
    menuButton?.setAttribute('aria-label', menuLabel(false));
    navigation?.classList.remove('is-open');
    if (returnFocus) menuButton?.focus();
  }

  menuButton?.addEventListener('click', () => {
    const open = menuButton.getAttribute('aria-expanded') !== 'true';
    menuButton.setAttribute('aria-expanded', String(open));
    menuButton.setAttribute('aria-label', menuLabel(open));
    navigation?.classList.toggle('is-open', open);
  });

  navigation?.addEventListener('click', (event) => {
    if (event.target.closest('a')) closeMenu();
  });

  document.addEventListener('click', (event) => {
    if (!event.target.closest('.nav-shell')) closeMenu();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menuButton?.getAttribute('aria-expanded') === 'true') closeMenu(true);
  });

  document.addEventListener('languagechange', () => {
    menuButton?.setAttribute('aria-label', menuLabel(menuButton.getAttribute('aria-expanded') === 'true'));
  });

  window.matchMedia('(min-width: 44rem)').addEventListener('change', () => closeMenu());
  document.addEventListener('focusin', event => {
    if (!navigation?.contains(event.target) && event.target !== menuButton) closeMenu();
  });

  /* ---------- Theme switcher ---------- */

  function applyTheme(theme, persist = false) {
    const normalized = theme === 'dark' ? 'dark' : 'light';
    if (persist) document.documentElement.classList.add('theme-switching');
    document.documentElement.dataset.theme = normalized;
    themeButtons.forEach((btn) => btn.setAttribute('aria-pressed', String(normalized === 'dark')));
    if (themeMeta) themeMeta.content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
    if (persist) {
      requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.remove('theme-switching')));
      const url = new URL(location.href);
      if (url.searchParams.has('theme')) {
        url.searchParams.set('theme', normalized);
        try { history.replaceState(history.state, '', url); } catch { /* Local file. */ }
      }
      try {
        localStorage.setItem('piscescup.theme', normalized);
      } catch { /* storage is optional */ }
    }
  }

  applyTheme(document.documentElement.dataset.theme || 'light', false);
  themeButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      applyTheme(next, true);
    });
  });

  /* ---------- Header scroll state & tutorial reading progress ---------- */

  const progressBar = document.querySelector('.reading-progress-fill');

  // The section bar is already sticky. Compare anchors with the visible area
  // just below both bars, including when the page opens on a fragment link.
  const sectionBar = document.querySelector('.project-section-bar');
  const sections = [...document.querySelectorAll('.project-sections a[href^="#"]')]
    .map(link => ({ link, element: document.getElementById(link.hash.slice(1)) }))
    .filter(entry => entry.element);
  let activeSection;

  function trackSection() {
    const edge = header.offsetHeight + sectionBar.offsetHeight + 32;
    const atEnd = Math.ceil(window.scrollY + innerHeight) >= document.documentElement.scrollHeight;
    let next = sections[0];
    for (const entry of sections) {
      if (!atEnd && entry.element.getBoundingClientRect().top > edge) break;
      next = entry;
    }
    if (next === activeSection) return;
    activeSection?.link.classList.remove('is-active');
    activeSection?.link.removeAttribute('aria-current');
    next.link.classList.add('is-active');
    next.link.setAttribute('aria-current', 'location');
    activeSection = next;
    // A long section menu can overflow horizontally on a phone.
    const nav = next.link.parentElement;
    const bounds = nav.getBoundingClientRect();
    const position = next.link.getBoundingClientRect();
    if (position.left < bounds.left) nav.scrollLeft += position.left - bounds.left;
    else if (position.right > bounds.right) nav.scrollLeft += position.right - bounds.right;
  }

  function onScroll() {
    if (sections.length) trackSection();
    if (header) header.classList.toggle('is-scrolled', window.scrollY > 12);
    if (progressBar) {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const ratio = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      progressBar.style.transform = `scaleX(${ratio})`;
    }
  }

  if (document.body.dataset.page !== 'home') {
    window.addEventListener('scroll', onScroll, { passive: true });
    if (sections.length) {
      window.addEventListener('resize', trackSection);
      window.addEventListener('pageshow', trackSection);
      document.addEventListener('languagechange', trackSection);
    }
    onScroll();
  }

  /* ---------- Page navigation ---------- */

  const page = document.body.dataset.page;
  for (const link of navLinks) {
    const target = new URL(link.href);
    const active = (page === 'tutorial' && target.pathname.endsWith('/tutorials/index.html'))
      || (page === 'tool' && target.pathname.endsWith('/tools/index.html'))
      || ((page === 'catalog' || page === 'project') && target.hash === '#projects');
    if (active) link.setAttribute('aria-current', 'location');
  }

  /* ---------- Footer copyright year ---------- */

  const year = document.querySelector('#year');
  if (year) year.textContent = String(new Date().getFullYear());
})();
