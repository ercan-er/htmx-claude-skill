'use strict';

const fs = require('fs');
const path = require('path');
const express = require('express');
const { CATEGORIES, SUMMARY_MAX, slugify, loadCatalog, searchCatalog } = require('./lib/catalog');
const { renderMarkdown } = require('./lib/markdown');
const { issueToken, requireToken, CSRF_FIELD } = require('./lib/csrf');

const PORT = Number(process.env.PORT) || 3100;
const HOST = process.env.HOST || '127.0.0.1';
const REPOSITORY_URL = 'https://github.com/ercan-er/htmx-claude-skill';
const TITLE_MIN = 4;
const TITLE_MAX = 80;
const BODY_MIN = 40;
const BODY_MAX = 20000;
const AUTHOR_MAX = 60;
// GitHub answers with an error page when the address is longer than about 7000 characters.
const PULL_REQUEST_URL_MAX = 6000;
const RESERVED_SLUGS = new Set(['readme']);
const TITLE_TAKEN = 'A skill with this title already exists. Choose another title.';
const TITLE_RESERVED = 'This title is reserved. Choose another title.';
const SAVE_FAILED = 'The skill could not be saved. Your text is still here: check that the contributions folder is writable, then try again.';
const FORM_EXPIRED = 'This page had expired, so nothing was saved. Your text is still here: save again.';
const SITE_TITLE = 'HTMX Skill Hub';
const LEADING_HEADING = /^\s*#[ \t]+(.+?)(?:[ \t]+#+)?[ \t]*(?:\r?\n|$)/;

function isHtmx(req) {
  return req.get('HX-Request') === 'true' && req.get('HX-History-Restore-Request') !== 'true';
}

/** The text without its first heading when that repeats the title, which the page already shows. */
function withoutRepeatedTitle({ title, body }) {
  const heading = LEADING_HEADING.exec(body);
  const repeats = heading && heading[1].trim().toLowerCase() === title.trim().toLowerCase();
  return repeats ? body.slice(heading[0].length) : body;
}

function contributionValues(input) {
  return {
    title: String(input.title || '').trim(),
    category: String(input.category || ''),
    summary: String(input.summary || '').trim(),
    author: String(input.author || '').trim(),
    body: String(input.body || '').replace(/\r\n/g, '\n').trim(),
  };
}

function validateContribution(input, existingSlugs) {
  const values = contributionValues(input);
  const errors = {};
  if (values.title.length < TITLE_MIN || values.title.length > TITLE_MAX) {
    errors.title = `Use ${TITLE_MIN} to ${TITLE_MAX} characters.`;
  } else if (/[\r\n]/.test(values.title)) {
    errors.title = 'Keep the title on one line.';
  } else if (slugify(values.title) === '') {
    errors.title = 'Use at least one Latin letter or digit, so the skill gets an address.';
  } else if (RESERVED_SLUGS.has(slugify(values.title))) {
    errors.title = TITLE_RESERVED;
  } else if (existingSlugs.has(slugify(values.title))) {
    errors.title = TITLE_TAKEN;
  }
  if (!CATEGORIES.includes(values.category)) {
    errors.category = 'Choose a category.';
  }
  if (values.summary.length === 0 || values.summary.length > SUMMARY_MAX) {
    errors.summary = `Write one sentence of up to ${SUMMARY_MAX} characters.`;
  } else if (/[\r\n]/.test(values.summary)) {
    errors.summary = 'Keep the summary on one line.';
  }
  if (values.author.length > AUTHOR_MAX || /[\r\n]/.test(values.author)) {
    errors.author = `Use up to ${AUTHOR_MAX} characters on one line.`;
  }
  if (values.body.length < BODY_MIN || values.body.length > BODY_MAX) {
    errors.body = `Write ${BODY_MIN} to ${BODY_MAX} characters of Markdown.`;
  }
  return { values, errors };
}

function contributionFile(values) {
  const lines = ['---', `title: ${values.title}`, `category: ${values.category}`, `summary: ${values.summary}`];
  if (values.author) {
    lines.push(`author: ${values.author}`);
  }
  lines.push('---', '', values.body, '');
  return lines.join('\n');
}

/** Writes a new file and never replaces one. A write that fails halfway leaves nothing behind. */
function saveNewFile(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const descriptor = fs.openSync(file, 'wx');
  try {
    fs.writeFileSync(descriptor, content);
  } catch (error) {
    fs.rmSync(file, { force: true });
    throw error;
  } finally {
    fs.closeSync(descriptor);
  }
}

/** GitHub's new-file page with the file filled in, or with only its name when the content is too long for a link. */
function pullRequestLink(slug, content) {
  const page = `${REPOSITORY_URL}/new/main?filename=${encodeURIComponent(`contributions/${slug}.md`)}`;
  const filled = `${page}&value=${encodeURIComponent(content)}`;
  return filled.length <= PULL_REQUEST_URL_MAX ? { url: filled, prefilled: true } : { url: page, prefilled: false };
}

function createApp({ root = path.join(__dirname, '..'), contributionsDir = path.join(root, 'contributions') } = {}) {
  const app = express();
  const whatsNew = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'whats-new.json'), 'utf-8'));
  const catalog = () => loadCatalog({ root, contributionsDir });

  app.disable('x-powered-by');
  app.set('view engine', 'ejs');
  app.set('views', path.join(__dirname, 'views'));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));
  app.use(express.static(path.join(__dirname, 'public')));
  app.use(issueToken);
  app.use((req, res, next) => {
    res.locals.categories = CATEGORIES;
    res.locals.repositoryUrl = REPOSITORY_URL;
    res.locals.csrfField = CSRF_FIELD;
    res.set('Vary', 'HX-Request, HX-History-Restore-Request');
    next();
  });

  /** A fragment for htmx, else the full page around it. Both carry the title, which htmx puts on the tab. */
  function respond(req, res, view, { title, ...locals }, status = 200) {
    const pageTitle = title ? `${title} · ${SITE_TITLE}` : SITE_TITLE;
    res.status(status);
    if (isHtmx(req)) {
      res.render('_fragment', { ...locals, pageTitle, view });
      return;
    }
    const entries = catalog();
    res.render('layout', { ...locals, pageTitle, oob: false, view, entries, q: '', category: '', total: entries.length });
  }

  function respondForm(req, res, values, errors, status) {
    respond(req, res, '_contribute_form', { title: 'Add a skill', values, errors }, status);
  }

  app.get('/', (req, res) => {
    respond(req, res, '_home', { whatsNew: whatsNew.slice(0, 3) });
  });

  app.get('/search', (req, res) => {
    const q = String(req.query.q || '').slice(0, 100);
    const category = CATEGORIES.includes(req.query.category) ? req.query.category : '';
    const all = catalog();
    const entries = searchCatalog(all, { q, category });
    if (isHtmx(req)) {
      res.render('_catalog', { entries, q, total: all.length });
      return;
    }
    const pageTitle = q ? `Search: ${q} · ${SITE_TITLE}` : SITE_TITLE;
    res.render('layout', { pageTitle, view: '_home', whatsNew: whatsNew.slice(0, 3), entries, q, category, total: all.length });
  });

  app.get('/skills/:slug', (req, res) => {
    const entry = catalog().find((e) => e.slug === req.params.slug);
    if (!entry) {
      respond(req, res, '_not_found', { title: 'Not found' }, 404);
      return;
    }
    const html = entry.kind === 'markdown' ? renderMarkdown(withoutRepeatedTitle(entry)) : null;
    respond(req, res, '_entry', { title: entry.title, entry, html });
  });

  app.get('/whats-new', (req, res) => {
    respond(req, res, '_whats_new', { title: "What's new", whatsNew });
  });

  app.get('/contribute', (req, res) => {
    respondForm(req, res, { category: 'Recipe' }, {});
  });

  const previewExpired = (req, res) => {
    res.status(403).send('<p class="error">The preview stopped because this page expired. Save to continue: your text is kept.</p>');
  };
  app.post('/contribute/preview', requireToken(previewExpired), (req, res) => {
    const body = String(req.body.body || '').slice(0, BODY_MAX);
    res.render('_preview', { html: body.trim() ? renderMarkdown(body) : '' });
  });

  const formExpired = (req, res) => respondForm(req, res, contributionValues(req.body), { form: FORM_EXPIRED }, 403);
  app.post('/contribute', requireToken(formExpired), (req, res) => {
    const existing = new Set(catalog().flatMap((e) => [e.slug, slugify(e.title)]));
    const { values, errors } = validateContribution(req.body, existing);
    if (Object.keys(errors).length > 0) {
      respondForm(req, res, values, errors, 422);
      return;
    }
    const slug = slugify(values.title);
    const content = contributionFile(values);
    try {
      saveNewFile(path.join(contributionsDir, `${slug}.md`), content);
    } catch (error) {
      if (error.code === 'EEXIST') {
        respondForm(req, res, values, { title: TITLE_TAKEN }, 422);
        return;
      }
      console.error(error);
      respondForm(req, res, values, { form: SAVE_FAILED }, 503);
      return;
    }
    const pullRequest = pullRequestLink(slug, content);
    const entries = catalog();
    respond(req, res, '_contribute_done', { title: `Saved: ${values.title}`, slug, name: values.title, content, pullRequest, entries, total: entries.length, oob: true }, 201);
  });

  app.use((req, res) => {
    respond(req, res, '_not_found', { title: 'Not found' }, 404);
  });

  // Express reads the four parameters as an error handler; its default one shows the stack trace.
  app.use((error, req, res, next) => {
    if (res.headersSent) {
      next(error);
      return;
    }
    const status = error.status >= 400 && error.status < 500 ? error.status : 500;
    if (status === 500) {
      console.error(error);
    }
    res.status(status).send('<p class="error">The hub could not answer this request. Go back and try again.</p>');
  });

  return app;
}

if (require.main === module) {
  createApp().listen(PORT, HOST, () => {
    console.log(`HTMX Skill Hub on http://localhost:${PORT}`);
  });
}

module.exports = { createApp, validateContribution };
