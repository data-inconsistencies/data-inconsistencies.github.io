import { test } from 'node:test';
import assert from 'node:assert/strict';
import { start } from '../assets/js/brevo.mjs';

test('it loads the Brevo SDK on start, with its key', () => {
  const scripts = [], win = {};
  start(win, { createElement: () => ({}), head: { append: (s) => scripts.push(s.src) } }, 'key123');
  assert.deepEqual(scripts, ['https://cdn.brevo.com/js/sdk-loader.js']);
  assert.deepEqual(win.Brevo, [['init', { client_key: 'key123' }]]);
});
