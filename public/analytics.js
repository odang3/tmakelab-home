(() => {
  const { hostname, origin, protocol } = window.location;
  const isHome = hostname === 'tmakelab.com';
  if (protocol !== 'https:' || (!isHome && !hostname.endsWith('.tmakelab.com'))) return;
  if (isHome && /^\/dashboard(?:\/|$)/i.test(window.location.pathname)) return;
  const referrer = document.referrer ? new URL(document.referrer).origin : '';
  const safeReferrer = referrer === 'null' ? '' : referrer;
  let lastPath;
  let measurementId;

  function pageLocation(path) {
    if (!isHome || path === '/') return origin + '/';
    return origin + (path.startsWith('/projects/') ? '/projects' : '/other');
  }

  function track() {
    const path = window.location.pathname.replace(/\/+$/, '') || '/';
    if (!measurementId || path === lastPath || /^\/dashboard(?:\/|$)/i.test(path)) return;
    const previous = lastPath;
    lastPath = path;
    window.gtag('event', 'page_view', {
      send_to: measurementId,
      page_location: pageLocation(path),
      page_referrer: previous ? pageLocation(previous) : safeReferrer,
      page_title: isHome ? 'the make lab' : hostname,
    });
  }

  if (isHome) window.addEventListener('tml:route-changed', track);
  const config = new URL('https://tmakelab.com/analytics-config');
  config.searchParams.set('host', hostname);
  fetch(config, { credentials: 'omit', referrerPolicy: 'no-referrer' })
    .then((response) => response.ok ? response.json() : null)
    .then((data) => {
      if (!/^G-[A-Z0-9]+$/.test(data?.measurementId || '')) return;
      measurementId = data.measurementId;
      window.dataLayer = window.dataLayer || [];
      window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
      window.gtag('js', new Date());
      window.gtag('config', measurementId, {
        send_page_view: false,
        allow_google_signals: false,
        allow_ad_personalization_signals: false,
        page_location: pageLocation(window.location.pathname),
        page_referrer: safeReferrer,
        page_title: isHome ? 'the make lab' : hostname,
      });
      const script = document.createElement('script');
      script.async = true;
      script.referrerPolicy = 'no-referrer';
      script.src = 'https://www.googletagmanager.com/gtag/js?id=' + measurementId;
      document.head.append(script);
      track();
    })
    .catch(() => {});
})();
