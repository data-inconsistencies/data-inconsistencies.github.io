// Brevo (web push and marketing), started on page load. Loaded by layouts/_partials/hooks/head-end/brevo.html.
export function start(win, doc, key) {
  win.Brevo = win.Brevo ?? [];
  win.Brevo.push(['init', { client_key: key }]);
  doc.head.append(Object.assign(doc.createElement('script'), {
    src: 'https://cdn.brevo.com/js/sdk-loader.js', async: true,
  }));
}
