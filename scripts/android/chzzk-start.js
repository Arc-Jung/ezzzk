(() => {
  const url = new URL(location.href);
  const isStartPage =
    window.top === window &&
    url.origin === 'https://chzzk.naver.com' &&
    (url.pathname === '/' || url.pathname === '/lives') &&
    url.searchParams.get('ezzzk-start') === '1';
  if (!isStartPage) return;

  function openLogin() {
    if (location.href !== url.href) return;
    const header = document.getElementById('header') ?? document.querySelector('header');
    const login = Array.from(header?.querySelectorAll('a, button') ?? []).find(
      (element) =>
        (element.getAttribute('aria-label') || element.textContent || '').trim() === '로그인',
    );
    if (!login || login.matches(':disabled')) return;
    observer.disconnect();
    clearTimeout(deadline);
    url.searchParams.delete('ezzzk-start');
    history.replaceState(history.state, '', url);
    login.click();
  }

  const observer = new MutationObserver(openLogin);
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['aria-label', 'disabled'],
  });
  const deadline = setTimeout(() => {
    observer.disconnect();
    const current = new URL(location.href);
    if (current.href === url.href) {
      current.searchParams.delete('ezzzk-start');
      history.replaceState(history.state, '', current);
    }
  }, 10000);
  openLogin();
})();
