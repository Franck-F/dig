import assert from 'node:assert/strict';
import test from 'node:test';
import { escapeHtml } from '../escape-html.ts';

test('escapeHtml protects text inserted into HTML', () => {
  assert.equal(escapeHtml(`<img src=x onerror="alert('x')"> &`), '&lt;img src=x onerror=&quot;alert(&#39;x&#39;)&quot;&gt; &amp;');
});

test('escapeHtml leaves ordinary text readable', () => {
  assert.equal(escapeHtml('Bonjour Franck'), 'Bonjour Franck');
});
