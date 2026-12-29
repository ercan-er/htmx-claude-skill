'use strict';

const { marked } = require('marked');
const sanitizeHtml = require('sanitize-html');

const ALLOWED_TAGS = sanitizeHtml.defaults.allowedTags.concat(['h1', 'h2', 'img', 'details', 'summary']);
const ALLOWED_ATTRIBUTES = {
  a: ['href', 'title'],
  img: ['src', 'alt', 'title'],
  code: ['class'],
};

const RELATIVE_MARKDOWN_LINK = /^(?![a-z][a-z0-9+.-]*:|\/)(?:[^?#]*\/)?([^/?#]+)\.md(#.*)?$/i;

/** The references link each other by file name, which works on GitHub; here each one lives at /skills/<slug>. */
function hubLink(tagName, attribs) {
  const match = RELATIVE_MARKDOWN_LINK.exec(attribs.href || '');
  return { tagName, attribs: match ? { ...attribs, href: `/skills/${match[1]}${match[2] || ''}` } : attribs };
}

/** Markdown to HTML that is safe to put on the page: anything executable is removed. */
function renderMarkdown(source) {
  const html = marked.parse(String(source || ''), { async: false });
  return sanitizeHtml(html, {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: ALLOWED_ATTRIBUTES,
    allowedSchemes: ['http', 'https', 'mailto'],
    transformTags: { a: hubLink },
  });
}

/** Splits `---` frontmatter of `key: value` lines from the body. */
function parseFrontmatter(source) {
  const content = source.replace(/\r\n/g, '\n');
  const match = /^---\n([\s\S]*?)\n---\n?/.exec(content);
  if (!match) {
    return { data: {}, body: content };
  }
  const data = {};
  for (const line of match[1].split('\n')) {
    const colon = line.indexOf(':');
    if (colon === -1) {
      continue;
    }
    data[line.slice(0, colon).trim()] = line.slice(colon + 1).trim();
  }
  return { data, body: content.slice(match[0].length) };
}

module.exports = { renderMarkdown, parseFrontmatter };
