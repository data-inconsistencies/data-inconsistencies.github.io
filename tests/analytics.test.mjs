import { test } from 'node:test';
import assert from 'node:assert/strict';
import { start } from '../assets/js/analytics.mjs';

const ID = 'G-TEST';

function browser() {
  const scripts = [], listeners = {};
  const win = { location: { host: 'example.org' } };
  const doc = {
    createElement: () => ({}),
    head: { append: (s) => scripts.push(s.src) },
    addEventListener: (name, fn) => { listeners[name] = fn; },
  };
  start(win, doc, ID);
  return {
    win, scripts,
    click: (props) => listeners.click({ target: { tagName: 'A', host: 'trino.io', href: 'https://trino.io/', ...props } }),
    events: () => win.dataLayer.map((a) => [...a]).filter(([name]) => name === 'event'),
  };
}

test('it loads gtag.js on start and configures the property', () => {
  const b = browser();
  assert.deepEqual(b.scripts, [`https://www.googletagmanager.com/gtag/js?id=${ID}`]);
  const calls = b.win.dataLayer.map((a) => [...a]);
  assert.deepEqual(calls.map(([name]) => name), ['js', 'set', 'config']);
  assert.deepEqual(calls[2].slice(0, 2), ['config', ID]);
  assert.equal(typeof b.win.gtag, 'function'); // the rankings page checks this before sending engine_click
});

test('gtag receives an arguments object, because gtag.js ignores arrays', () => {
  const b = browser();
  assert.equal(Array.isArray(b.win.dataLayer[0]), false);
});

test('outbound clicks keep the fields the theme sent', () => {
  const b = browser();
  b.click();
  b.click({ host: 'example.org' });   // same site
  b.click({ tagName: 'DIV' });        // not a link
  assert.deepEqual(b.events(), [['event', 'click',
    { event_category: 'outbound', event_label: 'https://trino.io/', transport_type: 'beacon' }]]);
});
