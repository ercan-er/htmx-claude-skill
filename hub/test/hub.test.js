'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createApp } = require('../server');
const { renderMarkdown } = require('../lib/markdown');

const HTMX = { 'HX-Request': 'true' };

async function startHub() {
  const contributionsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-contributions-'));
  const server = createApp({ contributionsDir }).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  return {
    base,
    contributionsDir,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

async function session(base) {
  const res = await fetch(`${base}/`);
  const cookie = res.headers.get('set-cookie').split(';')[0];
  const token = cookie.split('=')[1];
  return { cookie, token };
}

function form(fields) {
  return new URLSearchParams(fields).toString();
}

test('a full page for a browser, a fragment for htmx', async () => {
  const hub = await startHub();
  try {
    const res = await fetch(`${hub.base}/whats-new`);
    assert.equal(res.headers.get('x-powered-by'), null);
    assert.equal(res.headers.get('vary'), 'HX-Request');
    const full = await res.text();
    assert.match(full, /<html/);
    assert.match(full, /id="catalog"/);
    const fragment = await (await fetch(`${hub.base}/whats-new`, { headers: HTMX })).text();
    assert.doesNotMatch(fragment, /<html/);
    assert.match(fragment, /What's new in htmx/);
  } finally {
    await hub.close();
  }
});

test('search narrows the catalog and keeps the query on a full page', async () => {
  const hub = await startHub();
  try {
    const fragment = await (await fetch(`${hub.base}/search?q=sse`, { headers: HTMX })).text();
    assert.match(fragment, /Real-time Updates/);
    assert.doesNotMatch(fragment, /Swap Strategies/);
    const patterns = await (await fetch(`${hub.base}/search?category=Pattern`, { headers: HTMX })).text();
    assert.match(patterns, /Bulk Update Pattern/);
    assert.doesNotMatch(patterns, /Real-time Updates/);
    const full = await (await fetch(`${hub.base}/search?q=sse`)).text();
    assert.match(full, /value="sse"/);
  } finally {
    await hub.close();
  }
});

test('a reference renders as HTML and an unknown slug is a 404', async () => {
  const hub = await startHub();
  try {
    const entry = await (await fetch(`${hub.base}/skills/realtime`, { headers: HTMX })).text();
    assert.match(entry, /<h2>Server-Sent Events<\/h2>/);
    assert.equal(entry.match(/Real-time Updates/g).length, 1);
    const missing = await fetch(`${hub.base}/skills/nope`, { headers: HTMX });
    assert.equal(missing.status, 404);
  } finally {
    await hub.close();
  }
});

test('a contribution without the CSRF token is refused', async () => {
  const hub = await startHub();
  try {
    const res = await fetch(`${hub.base}/contribute`, {
      method: 'POST',
      headers: { ...HTMX, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form({ title: 'Anything at all', category: 'Recipe', summary: 'One line', body: 'x'.repeat(50) }),
    });
    assert.equal(res.status, 403);
    assert.equal(fs.readdirSync(hub.contributionsDir).length, 0);
  } finally {
    await hub.close();
  }
});

test('an invalid contribution comes back as the form with 422, the input kept', async () => {
  const hub = await startHub();
  try {
    const { cookie, token } = await session(hub.base);
    const res = await fetch(`${hub.base}/contribute`, {
      method: 'POST',
      headers: { ...HTMX, Cookie: cookie, 'X-CSRF-Token': token, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form({ title: 'Swap Strategies', category: 'Recipe', summary: '', body: 'short' }),
    });
    assert.equal(res.status, 422);
    const html = await res.text();
    assert.match(html, /already exists/);
    assert.match(html, /id="summary-error"/);
    assert.match(html, /id="body-error"/);
    assert.match(html, /value="Swap Strategies"/);
  } finally {
    await hub.close();
  }
});

test('a valid contribution is saved, listed out of band and offered as a pull request', async () => {
  const hub = await startHub();
  try {
    const { cookie, token } = await session(hub.base);
    const res = await fetch(`${hub.base}/contribute`, {
      method: 'POST',
      headers: { ...HTMX, Cookie: cookie, 'X-CSRF-Token': token, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form({
        title: 'Optimistic row delete',
        category: 'Pattern',
        summary: 'Remove a row at once and put it back if the server refuses.',
        author: 'Ada',
        body: '# Optimistic row delete\n\nUse `hx-swap="delete"` with a confirm step.',
      }),
    });
    assert.equal(res.status, 201);
    const html = await res.text();
    assert.match(html, /hx-swap-oob="true"/);
    assert.match(html, /Optimistic row delete/);
    assert.match(html, /new\/main\?filename=contributions%2Foptimistic-row-delete\.md/);
    const saved = fs.readFileSync(path.join(hub.contributionsDir, 'optimistic-row-delete.md'), 'utf-8');
    assert.match(saved, /^---\ntitle: Optimistic row delete\ncategory: Pattern\n/);
    const entry = await (await fetch(`${hub.base}/skills/optimistic-row-delete`, { headers: HTMX })).text();
    assert.match(entry, /by Ada/);
  } finally {
    await hub.close();
  }
});

test('a title saved in the meantime comes back as the form, not an error', async () => {
  const hub = await startHub();
  try {
    const { cookie, token } = await session(hub.base);
    fs.writeFileSync(path.join(hub.contributionsDir, 'race-condition.md'), 'saved by someone else');
    const fields = { title: 'Race condition', category: 'Recipe', summary: 'One line', body: 'x'.repeat(50) };
    const original = fs.readdirSync;
    fs.readdirSync = (dir, ...rest) => (dir === hub.contributionsDir ? [] : original(dir, ...rest));
    let res;
    try {
      res = await fetch(`${hub.base}/contribute`, {
        method: 'POST',
        headers: { ...HTMX, Cookie: cookie, 'X-CSRF-Token': token, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form(fields),
      });
    } finally {
      fs.readdirSync = original;
    }
    assert.equal(res.status, 422);
    assert.match(await res.text(), /already exists/);
    assert.equal(fs.readFileSync(path.join(hub.contributionsDir, 'race-condition.md'), 'utf-8'), 'saved by someone else');
  } finally {
    await hub.close();
  }
});

test('the Markdown preview drops anything executable', () => {
  const html = renderMarkdown('# Hi\n\n<script>alert(1)</script>\n\n[x](javascript:alert(1)) <img src=x onerror=alert(1)>');
  assert.match(html, /<h1>Hi<\/h1>/);
  assert.doesNotMatch(html, /<script|javascript:|onerror/);
});
