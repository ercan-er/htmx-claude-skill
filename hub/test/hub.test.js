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
    assert.equal(res.headers.get('vary'), 'HX-Request, HX-History-Restore-Request');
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
    assert.match(entry, /<h2 id="server-sent-events">Server-Sent Events<\/h2>/);
    assert.match(entry, /<title>Real-time Updates · HTMX Skill Hub<\/title>/);
    assert.equal(entry.match(/Real-time Updates<\/h1>/g).length, 1);
    const full = await (await fetch(`${hub.base}/skills/realtime`)).text();
    assert.equal(full.match(/<title>/g).length, 1);
    assert.match(full, /<title>Real-time Updates · HTMX Skill Hub<\/title>/);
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
    assert.match(html, /<div id="catalog"[^>]* hx-swap-oob="true"/);
    assert.match(html, /<form id="search"[^>]* hx-swap-oob="true"/);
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
  assert.match(html, /<h1 id="hi">Hi<\/h1>/);
  assert.doesNotMatch(html, /<script|javascript:|onerror/);
});

/** Posts a contribution that is valid apart from the fields given. */
async function contribute(hub, fields, headers = {}) {
  const { cookie, token } = await session(hub.base);
  return fetch(`${hub.base}/contribute`, {
    method: 'POST',
    headers: { ...HTMX, Cookie: cookie, 'X-CSRF-Token': token, 'Content-Type': 'application/x-www-form-urlencoded', ...headers },
    body: form({ title: 'A valid title', category: 'Recipe', summary: 'One line', body: 'x'.repeat(50), ...fields }),
  });
}

test('a title cannot add frontmatter lines or take the README name', async () => {
  const hub = await startHub();
  try {
    const injected = await contribute(hub, { title: 'Abcd\nauthor: Mallory' });
    assert.equal(injected.status, 422);
    assert.match(await injected.text(), /Keep the title on one line/);
    const reserved = await contribute(hub, { title: 'README' });
    assert.equal(reserved.status, 422);
    assert.match(await reserved.text(), /reserved/);
    assert.deepEqual(fs.readdirSync(hub.contributionsDir), []);
  } finally {
    await hub.close();
  }
});

test('a failed save comes back as the form with the input kept, and leaves no file', async (t) => {
  const hub = await startHub();
  try {
    t.mock.method(console, 'error', () => {});
    const original = fs.writeFileSync;
    t.mock.method(fs, 'writeFileSync', (file, ...rest) => {
      if (typeof file === 'number') {
        original(file, 'half of the');
        throw Object.assign(new Error('no space left on device'), { code: 'ENOSPC' });
      }
      return original(file, ...rest);
    });
    const res = await contribute(hub, { title: 'Disk is full' });
    assert.equal(res.status, 503);
    const html = await res.text();
    assert.match(html, /could not be saved/);
    assert.match(html, /value="Disk is full"/);
    assert.doesNotMatch(html, /no space left/);
    assert.deepEqual(fs.readdirSync(hub.contributionsDir), []);
  } finally {
    await hub.close();
  }
});

test('a long skill in any alphabet is saved, and its text is shown to copy', async () => {
  const hub = await startHub();
  try {
    const res = await contribute(hub, { title: 'Long skill', body: 'ğ'.repeat(20000) });
    assert.equal(res.status, 201);
    const html = await res.text();
    const url = /href="(https:[^"]*new\/main[^"]*)"/.exec(html)[1];
    assert.ok(url.length < 6000);
    assert.doesNotMatch(url, /value=/);
    assert.match(html, /<pre[^>]*><code>---\ntitle: Long skill/);
  } finally {
    await hub.close();
  }
});

test('a malformed cookie or token is handled, without a stack trace', async () => {
  const hub = await startHub();
  try {
    const page = await fetch(`${hub.base}/`, { headers: { Cookie: 'hub_csrf=%' } });
    assert.equal(page.status, 200);
    const token = await contribute(hub, {}, { 'X-CSRF-Token': '\u00e9'.repeat(64) });
    assert.equal(token.status, 403);
    const address = await fetch(`${hub.base}/skills/%`);
    assert.equal(address.status, 400);
    assert.doesNotMatch(await address.text(), /URIError|node_modules/);
  } finally {
    await hub.close();
  }
});

test('links between references open in the hub, other links stay', async () => {
  const hub = await startHub();
  try {
    const entry = await (await fetch(`${hub.base}/skills/htmx-2-migration`, { headers: HTMX })).text();
    const links = [...entry.matchAll(/href="(\/skills\/[^"]+)"/g)].map((m) => m[1]);
    assert.ok(links.includes('/skills/realtime') && links.includes('/skills/validation'));
    for (const link of links) {
      assert.equal((await fetch(hub.base + link)).status, 200);
    }
  } finally {
    await hub.close();
  }
  assert.match(renderMarkdown('[a](../skill/reference/realtime.md#sse)'), /href="\/skills\/realtime#sse"/);
  assert.match(renderMarkdown('[a](https://example.com/x.md)'), /href="https:\/\/example\.com\/x\.md"/);
});

test('a contribution saved with Windows line endings keeps its details, and is not linked to GitHub', async () => {
  const hub = await startHub();
  try {
    fs.writeFileSync(path.join(hub.contributionsDir, 'windows.md'), '---\r\ntitle: From Windows\r\nauthor: Ada\r\n---\r\nText');
    const entry = await (await fetch(`${hub.base}/skills/windows`, { headers: HTMX })).text();
    assert.match(entry, /<h1[^>]*>From Windows<\/h1>/);
    assert.match(entry, /by Ada/);
    assert.doesNotMatch(entry, /blob\/main/);
  } finally {
    await hub.close();
  }
});

test('an empty category says so', async () => {
  const hub = await startHub();
  try {
    const html = await (await fetch(`${hub.base}/search?category=Recipe`, { headers: HTMX })).text();
    assert.match(html, /No skills in this category yet/);
  } finally {
    await hub.close();
  }
});

test('an expired token returns the form with the input kept, and saving again works', async () => {
  const hub = await startHub();
  try {
    const fields = { title: 'Kept after expiry', category: 'Pattern', summary: 'One line', body: 'x'.repeat(50) };
    const post = (headers) => fetch(`${hub.base}/contribute`, {
      method: 'POST',
      headers: { ...HTMX, 'Content-Type': 'application/x-www-form-urlencoded', ...headers },
      body: form(fields),
    });
    const expired = await post({ 'X-CSRF-Token': 'a'.repeat(64) });
    assert.equal(expired.status, 403);
    const html = await expired.text();
    assert.match(html, /value="Kept after expiry"/);
    assert.match(html, /Your text is still here/);
    assert.deepEqual(fs.readdirSync(hub.contributionsDir), []);
    const cookie = expired.headers.get('set-cookie').split(';')[0];
    const token = /"X-CSRF-Token": "([a-f0-9]{64})"/.exec(html)[1];
    assert.equal((await post({ Cookie: cookie, 'X-CSRF-Token': token })).status, 201);
  } finally {
    await hub.close();
  }
});

test('a pattern page shows its whole intro', async () => {
  const hub = await startHub();
  try {
    const entry = await (await fetch(`${hub.base}/skills/pattern-bulk-update`, { headers: HTMX })).text();
    assert.match(entry, /with no client-side state\.<\/p>/);
  } finally {
    await hub.close();
  }
});

test('headings get the ids GitHub gives them, and nothing else slips in', () => {
  const html = renderMarkdown('## Ayrıntılar ve `hx-swap`\n\n## Ayrıntılar ve `hx-swap`\n\n## Q & A: `<div>`\n\n<h2 onclick="x()">Raw</h2>');
  assert.match(html, /<h2 id="ayrıntılar-ve-hx-swap">/);
  assert.match(html, /<h2 id="ayrıntılar-ve-hx-swap-1">/);
  assert.match(html, /<h2 id="q--a-div">/);
  assert.match(html, /<h2>Raw<\/h2>/);
  assert.match(renderMarkdown('## Again'), /<h2 id="again">/);
});

test('links inside the hub are boosted, so Ctrl and Cmd clicks open a new tab', async () => {
  const hub = await startHub();
  try {
    for (const address of ['/', '/whats-new', '/skills/realtime', '/skills/nope', '/search?q=zzzz']) {
      const html = await (await fetch(hub.base + address)).text();
      assert.doesNotMatch(html, /<a[^>]*\shx-get=/, address);
      assert.match(html, /<header[^>]* hx-boost="true"/);
      assert.match(html, /id="catalog"[^>]* hx-boost="true"/);
    }
  } finally {
    await hub.close();
  }
});

test('a first heading stays on the page unless it repeats the title', async () => {
  const hub = await startHub();
  try {
    await contribute(hub, { title: 'Own heading', body: `# Step one: prepare\n\n${'x'.repeat(50)}` });
    const own = await (await fetch(`${hub.base}/skills/own-heading`, { headers: HTMX })).text();
    assert.match(own, /<h1 id="step-one-prepare">Step one: prepare<\/h1>/);
    await contribute(hub, { title: 'Same heading', body: `# Same Heading #\n\n${'x'.repeat(50)}` });
    const same = await (await fetch(`${hub.base}/skills/same-heading`, { headers: HTMX })).text();
    assert.equal(same.match(/<h1/g).length, 1);
  } finally {
    await hub.close();
  }
});
