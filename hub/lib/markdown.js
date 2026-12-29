'use strict';

const { Marked } = require('marked');
const sanitizeHtml = require('sanitize-html');

const ALLOWED_TAGS = sanitizeHtml.defaults.allowedTags.concat(['h1', 'h2', 'img', 'details', 'summary']);
const ALLOWED_ATTRIBUTES = {
  a: ['href', 'title'],
  img: ['src', 'alt', 'title'],
  code: ['class'],
  ...Object.fromEntries(['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].map((tag) => [tag, ['id']])),
};

const RELATIVE_MARKDOWN_LINK = /^(?![a-z][a-z0-9+.-]*:|\/)(?:[^?#]*\/)?([^/?#]+)\.md(#.*)?$/i;

/** The references link each other by file name, which works on GitHub; here each one lives at /skills/<slug>. */
function hubLink(tagName, attribs) {
  const match = RELATIVE_MARKDOWN_LINK.exec(attribs.href || '');
  return { tagName, attribs: match ? { ...attribs, href: `/skills/${match[1]}${match[2] || ''}` } : attribs };
}

/** A parser that names each heading the way GitHub does, so `#section` links work in both places. */
function createParser() {
  const used = new Map();
  return new Marked({
    renderer: {
      heading({ tokens, depth }) {
        const html = this.parser.parseInline(tokens);
        const slug = html
          .replace(/<[^>]*>|&#?\w+;/g, '')
          .toLowerCase()
          .replace(/[^\p{L}\p{M}\p{N}_ -]/gu, '')
          .replace(/ /g, '-');
        const count = used.get(slug) || 0;
        used.set(slug, count + 1);
        return `<h${depth} id="${count ? `${slug}-${count}` : slug}">${html}</h${depth}>\n`;
      },
    },
  });
}

/** Markdown to HTML that is safe to put on the page: anything executable is removed. */
function renderMarkdown(source) {
  const html = createParser().parse(String(source || ''), { async: false });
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
