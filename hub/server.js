'use strict';

const fs = require('fs');
const path = require('path');
const express = require('express');
const { CATEGORIES, SUMMARY_MAX, slugify, loadCatalog, searchCatalog } = require('./lib/catalog');
const { renderMarkdown } = require('./lib/markdown');
const { issueToken, requireToken, CSRF_FIELD } = require('./lib/csrf');

const PORT = Number(process.env.PORT) || 3100;
const REPOSITORY_URL = 'https://github.com/ercan-er/htmx-claude-skill';
const TITLE_MIN = 4;
const TITLE_MAX = 80;
const BODY_MIN = 40;
const BODY_MAX = 20000;
const AUTHOR_MAX = 60;
const TITLE_TAKEN = 'A skill with this title already exists. Choose another title.';
const LEADING_HEADING = /^\s*#\s+.*\n/;

function isHtmx(req) {
  return req.get('HX-Request') === 'true' && req.get('HX-History-Restore-Request') !== 'true';
}

function validateContribution(input, existingSlugs) {
  const values = {
    title: String(input.title || '').trim(),
    category: String(input.category || ''),
    summary: String(input.summary || '').trim(),
    author: String(input.author || '').trim(),
    body: String(input.body || '').replace(/\r\n/g, '\n').trim(),
  };
  const errors = {};
  if (values.title.length < TITLE_MIN || values.title.length > TITLE_MAX) {
    errors.title = `Use ${TITLE_MIN} to ${TITLE_MAX} characters.`;
  } else if (slugify(values.title) === '') {
    errors.title = 'Use at least one Latin letter or digit, so the skill gets an address.';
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

function createApp({ root = path.join(__dirname, '..'), contributionsDir = path.join(root, 'contributions') } = {}) {
  const app = express();
  const whatsNew = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'whats-new.json'), 'utf-8'));
  const catalog = () => loadCatalog({ root, contributionsDir });

  app.disable('x-powered-by');
  app.set('view engine', 'ejs');
  app.set('views', path.join(__dirname, 'views'));
  app.use(express.urlencoded({ extended: false, limit: '64kb' }));
  app.use(express.static(path.join(__dirname, 'public')));
  app.use(issueToken);
  app.use((req, res, next) => {
    res.locals.categories = CATEGORIES;
    res.locals.repositoryUrl = REPOSITORY_URL;
    res.locals.csrfField = CSRF_FIELD;
    res.set('Vary', 'HX-Request');
    next();
  });

  /** A fragment for htmx, else the full page around it. */
  function respond(req, res, view, locals, status = 200) {
    res.status(status);
    if (isHtmx(req)) {
      res.render(view, locals);
      return;
    }
    const entries = catalog();
    res.render('layout', { ...locals, oob: false, view, entries, q: '', category: '', total: entries.length });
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
    res.render('layout', { view: '_home', whatsNew: whatsNew.slice(0, 3), entries, q, category, total: all.length });
  });

  app.get('/skills/:slug', (req, res) => {
    const entry = catalog().find((e) => e.slug === req.params.slug);
    if (!entry) {
      respond(req, res, '_not_found', {}, 404);
      return;
    }
    const html = entry.kind === 'markdown' ? renderMarkdown(entry.body.replace(LEADING_HEADING, '')) : null;
    respond(req, res, '_entry', { entry, html });
  });

  app.get('/whats-new', (req, res) => {
    respond(req, res, '_whats_new', { whatsNew });
  });

  app.get('/contribute', (req, res) => {
    respond(req, res, '_contribute_form', { values: { category: 'Recipe' }, errors: {} });
  });

  app.post('/contribute/preview', requireToken, (req, res) => {
    const body = String(req.body.body || '').slice(0, BODY_MAX);
    res.render('_preview', { html: body.trim() ? renderMarkdown(body) : '' });
  });

  app.post('/contribute', requireToken, (req, res) => {
    const existing = new Set(catalog().flatMap((e) => [e.slug, slugify(e.title)]));
    const { values, errors } = validateContribution(req.body, existing);
    if (Object.keys(errors).length > 0) {
      respond(req, res, '_contribute_form', { values, errors }, 422);
      return;
    }
    const slug = slugify(values.title);
    const content = contributionFile(values);
    fs.mkdirSync(contributionsDir, { recursive: true });
    try {
      fs.writeFileSync(path.join(contributionsDir, `${slug}.md`), content, { flag: 'wx' });
    } catch (error) {
      if (error.code !== 'EEXIST') {
        throw error;
      }
      respond(req, res, '_contribute_form', { values, errors: { title: TITLE_TAKEN } }, 422);
      return;
    }
    const pullRequestUrl = `${REPOSITORY_URL}/new/main?filename=${encodeURIComponent(`contributions/${slug}.md`)}&value=${encodeURIComponent(content)}`;
    const entries = catalog();
    respond(req, res, '_contribute_done', { slug, title: values.title, pullRequestUrl, entries, total: entries.length, oob: true }, 201);
  });

  app.use((req, res) => {
    respond(req, res, '_not_found', {}, 404);
  });

  return app;
}

if (require.main === module) {
  createApp().listen(PORT, () => {
    console.log(`HTMX Skill Hub on http://localhost:${PORT}`);
  });
}

module.exports = { createApp, validateContribution };
