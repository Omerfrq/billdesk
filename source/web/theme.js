// Sets light or dark before anything is drawn, so the page never flashes the wrong one.
(() => {
  const system = matchMedia('(prefers-color-scheme: dark)');
  const saved = () => {
    try {
      return localStorage.getItem('billdesk-theme');
    } catch {
      return null;
    }
  };
  const apply = () => {
    const theme = saved() ?? (system.matches ? 'dark' : 'light');
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', theme === 'dark' ? '#111113' : '#ffffff');
    dispatchEvent(new Event('themechange'));
  };
  window.setTheme = (theme) => {
    try {
      localStorage.setItem('billdesk-theme', theme);
    } catch {
      /* It still changes until the page is closed. */
    }
    document.documentElement.dataset.theme = theme;
    apply();
  };
  system.addEventListener('change', apply);
  apply();
})();
