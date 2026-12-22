import assert from 'node:assert/strict';
import test from 'node:test';
import { getAppUrl } from '../../app-url.ts';

test('prefers an explicit app URL and removes its trailing slash', () => {
  assert.equal(getAppUrl({ NEXT_PUBLIC_APP_URL: 'https://app.example.test/' }), 'https://app.example.test');
});

test('uses the active Vercel deployment for preview links', () => {
  assert.equal(getAppUrl({ VERCEL_URL: 'dig-preview.vercel.app' }), 'https://dig-preview.vercel.app');
});

test('removes the Auth.js endpoint from NEXTAUTH_URL', () => {
  assert.equal(getAppUrl({ NEXTAUTH_URL: 'https://digizelle.fr/api/auth' }), 'https://digizelle.fr');
});

test('rejects unsafe and malformed URLs before falling back', () => {
  assert.equal(getAppUrl({ NEXT_PUBLIC_APP_URL: 'javascript:alert(1)' }), 'https://digizelle.fr');
});
