// Runs before first paint. A theme URL previews a palette without saving it.
(() => {
  const requested = new URLSearchParams(location.search).get('theme');
  let theme = requested;
  if (theme !== 'light' && theme !== 'dark') {
    try { theme = localStorage.getItem('piscescup.theme'); } catch { /* Optional storage. */ }
  }
  document.documentElement.dataset.theme = theme === 'dark' ? 'dark' : 'light';
})();
