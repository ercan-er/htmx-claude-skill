'use strict';

const fs = require('fs');
const path = require('path');
const { parseFrontmatter } = require('./markdown');

const CATEGORIES = ['Reference', 'Pattern', 'Recipe'];
const SUMMARY_MAX = 160;

function slugify(text) {
  return String(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

function firstParagraph(markdown) {
  const line = markdown
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l && !l.startsWith('#') && !l.startsWith('```') && !l.startsWith('|') && !l.startsWith('-'));
  return (line || '').slice(0, SUMMARY_MAX);
}

function titleOf(markdown, fallback) {
  const heading = /^#\s+(.+)$/m.exec(markdown);
  return heading ? heading[1].trim() : fallback;
}

function listFiles(dir, extension) {
  if (!fs.existsSync(dir)) {
    return [];
  }
  return fs.readdirSync(dir).filter((name) => name.endsWith(extension)).sort();
}

function referenceEntries(root) {
  const dir = path.join(root, 'skill', 'reference');
  return listFiles(dir, '.md').map((name) => {
    const body = fs.readFileSync(path.join(dir, name), 'utf-8');
    const slug = name.replace(/\.md$/, '');
    return {
      slug,
      kind: 'markdown',
      category: 'Reference',
      title: titleOf(body, slug),
      summary: firstParagraph(body.replace(/^#.*$/m, '')),
      body,
      source: `skill/reference/${name}`,
    };
  });
}

function patternEntries(root) {
  const dir = path.join(root, 'examples', 'patterns');
  return listFiles(dir, '.html').map((name) => {
    const html = fs.readFileSync(path.join(dir, name), 'utf-8');
    const slug = `pattern-${name.replace(/\.html$/, '')}`;
    const title = (/<h1>([\s\S]*?)<\/h1>/.exec(html) || [])[1] || name;
    const intro = ((/<p>([\s\S]*?)<\/p>/.exec(html) || [])[1] || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    return {
      slug,
      kind: 'pattern',
      category: 'Pattern',
      title: title.trim(),
      summary: intro.slice(0, SUMMARY_MAX),
      body: html,
      source: `examples/patterns/${name}`,
    };
  });
}

function contributionEntries(contributionsDir) {
  return listFiles(contributionsDir, '.md')
    .filter((name) => name.toLowerCase() !== 'readme.md')
    .map((name) => {
      const { data, body } = parseFrontmatter(fs.readFileSync(path.join(contributionsDir, name), 'utf-8'));
      const slug = name.replace(/\.md$/, '');
      return {
        slug,
        kind: 'markdown',
        category: CATEGORIES.includes(data.category) ? data.category : 'Recipe',
        title: data.title || slug,
        summary: (data.summary || firstParagraph(body)).slice(0, SUMMARY_MAX),
        author: data.author || null,
        body,
        source: `contributions/${name}`,
        contributed: true,
      };
    });
}

/** Every entry the hub shows: the skill's references, its patterns, then what people added. */
function loadCatalog({ root, contributionsDir }) {
  return [...referenceEntries(root), ...patternEntries(root), ...contributionEntries(contributionsDir)];
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function countMatches(pattern, text) {
  return (text.match(new RegExp(pattern.source, 'g')) || []).length;
}

/** Entries whose words start with every term, those named in their title first, then the most mentions. */
function searchCatalog(entries, { q, category }) {
  const terms = String(q || '').toLowerCase().split(/\s+/).filter(Boolean)
    .map((term) => new RegExp(`(^|[^a-z0-9])${escapeRegExp(term)}`));
  const ranked = [];
  for (const entry of entries) {
    if (category && entry.category !== category) {
      continue;
    }
    const title = `${entry.title} ${entry.summary}`.toLowerCase();
    const body = entry.body.toLowerCase();
    if (!terms.every((term) => term.test(title) || term.test(body))) {
      continue;
    }
    const inTitle = terms.filter((term) => term.test(entry.title.toLowerCase())).length;
    const mentions = terms.reduce((sum, term) => sum + countMatches(term, title) + countMatches(term, body), 0);
    ranked.push({ entry, inTitle, mentions });
  }
  return ranked.sort((a, b) => b.inTitle - a.inTitle || b.mentions - a.mentions).map((r) => r.entry);
}

module.exports = { CATEGORIES, SUMMARY_MAX, slugify, loadCatalog, searchCatalog };
