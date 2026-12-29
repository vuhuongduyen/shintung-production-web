// One clock per mounted view. Start it after a read settles, not at the
// beginning of a potentially slow request. Never share data between views.
export function watchProductionRefresh(refresh, browser=window, page=document, now=Date.now) {
  let last = now();
  const wake = () => {
    if (page.hidden || browser.navigator.onLine === false || now()-last < 5000) return;
    last = now();
    refresh();
  };
  const timer = browser.setInterval(wake,15000);
  browser.addEventListener('focus',wake);
  browser.addEventListener('online',wake);
  page.addEventListener('visibilitychange',wake);
  return () => {
    browser.clearInterval(timer);
    browser.removeEventListener('focus',wake);
    browser.removeEventListener('online',wake);
    page.removeEventListener('visibilitychange',wake);
  };
}
