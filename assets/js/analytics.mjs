// Google Analytics, started on page load. Loaded by layouts/_partials/blox-analytics/services/google_analytics.html.
export function start(win, doc, id) {
  win.dataLayer = win.dataLayer ?? [];
  win.gtag = function () { win.dataLayer.push(arguments); }; // must be `arguments`: gtag.js ignores arrays
  win.gtag('js', new Date());
  win.gtag('set', { cookie_flags: 'SameSite=None;Secure' });
  win.gtag('config', id);
  doc.head.append(Object.assign(doc.createElement('script'), {
    src: `https://www.googletagmanager.com/gtag/js?id=${id}`, async: true,
  }));

  // Outbound links, with the same fields as the theme's tracker that this replaces.
  doc.addEventListener('click', ({ target }) => {
    if (target.tagName !== 'A' || target.host === win.location.host) return;
    win.gtag('event', 'click', { event_category: 'outbound', event_label: target.href, transport_type: 'beacon' });
  });
}
