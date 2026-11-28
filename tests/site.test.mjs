// Checks on the built site/ output (run `node build.mjs` first).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const files = walk('site');

test('every inline script and shipped JS file parses (catches broken regex or quoting from build-time edits)', () => {
  for (const f of files.filter((x) => x.endsWith('.html'))) {
    for (const m of fs.readFileSync(f, 'utf8').matchAll(/<script(?![^>]*src=)(?![^>]*type="application\/ld\+json")[^>]*>([\s\S]*?)<\/script>/g)) {
      assert.doesNotThrow(() => new Function(m[1]), f);
    }
  }
  for (const f of files.filter((x) => x.endsWith('.js'))) assert.doesNotThrow(() => new Function(fs.readFileSync(f, 'utf8')), f);
});

test('no email address is published in any page, and every page links to the contact form', () => {
  const pages = files.filter((x) => x.endsWith('.html') && !path.basename(x).startsWith('google'));
  for (const f of pages) {
    const h = fs.readFileSync(f, 'utf8');
    assert.ok(!/mailto:/i.test(h), f);
    assert.ok(!/[\w.+-]+@[\w-]+\.[a-z]{2,}/i.test(h.replace(/<script[\s\S]*?<\/script>/g, '')), f);
    assert.ok(h.includes('/contact/'), f);
  }
});

test('netlify.toml sets the required security headers and the CSP forbids framing and third parties', () => {
  const t = fs.readFileSync('netlify.toml', 'utf8');
  for (const h of ['Content-Security-Policy', 'X-Content-Type-Options', 'X-Frame-Options', 'Referrer-Policy', 'Permissions-Policy']) assert.ok(t.includes(h), h);
  assert.match(t, /frame-ancestors 'none'/);
  assert.match(t, /default-src 'self'/);
  assert.match(t, /connect-src 'self'/);
  assert.ok(!/https?:\/\/(?!fabiomagalhaes)/.test(t.match(/Content-Security-Policy = "([^"]*)"/)[1]), 'CSP must not allow third-party origins');
});

test('the site is self-contained, so the CSP cannot break it: no third-party scripts, styles, fonts or images', () => {
  for (const f of files.filter((x) => x.endsWith('.html'))) {
    const h = fs.readFileSync(f, 'utf8');
    assert.ok(!/<(script|link|img|iframe)[^>]+(src|href)="https?:\/\/(?!fabiomagalhaes\.co\.uk)[^"]*"[^>]*>/i.test(h.replace(/<a [^>]*>/g, '')), f);
  }
});
