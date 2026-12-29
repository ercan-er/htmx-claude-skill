# HTMX Expert

[![CI](https://github.com/ercan-er/htmx-claude-skill/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/ercan-er/htmx-claude-skill/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![htmx 1.9 and 2.x](https://img.shields.io/badge/htmx-1.9%20%7C%202.x-3366cc.svg)](https://htmx.org)

An agent skill that teaches Claude Code, Cursor and Codex to write HTMX the server-first way: the server returns HTML
fragments, swaps are deliberate, and the browser stays thin.

- [Why](#why)
- [Installation](#installation)
- [Usage](#usage)
- [What is inside](#what-is-inside)
- [Skill Hub](#skill-hub)
- [Development](#development)
- [Contributing](#contributing)

## Why

Asked for HTMX, coding agents often fall back on single-page app habits: JSON endpoints, hand-built DOM, a broken Back
button. This skill gives them the rules and the reference material to do it properly.

Without it:

```js
fetch('/todos')
  .then((res) => res.json())
  .then((todos) => renderList(todos));
```

With it:

```html
<div id="todo-list" hx-get="/todos" hx-trigger="load"></div>
```

```js
app.get('/todos', (req, res) => {
  const view = req.get('HX-Request') ? '_todo_list' : 'index';
  res.render(view, { todos });
});
```

The skill holds the agent to these rules:

- Return HTML, not JSON: a fragment for `HX-Request`, a full page otherwise.
- Choose `hx-target` and `hx-swap` on purpose, and update several areas with out-of-band swaps.
- Send form errors back as the form, with a 422 status and the input kept.
- Keep the address, the Back button and reload working.
- Protect every write against CSRF and escape what users typed.
- Manage focus and live regions, so swapped content is accessible.
- Check the htmx major version before writing attributes.

It is a good fit for CRUD apps, admin panels, internal tools and teams moving off a single-page app. It is the wrong
tool for canvas or WebGL work, offline-first apps and interfaces with heavy client-side state.

## Installation

### Claude Code

Install it as a plugin, inside Claude Code:

```
/plugin marketplace add ercan-er/htmx-claude-skill
/plugin install htmx-expert@htmx-claude-skill
```

To update it later, in a terminal:

```bash
claude plugin marketplace update htmx-claude-skill
claude plugin update htmx-expert@htmx-claude-skill
```

Or clone it as a personal skill:

```bash
git clone https://github.com/ercan-er/htmx-claude-skill.git ~/.claude/skills/htmx-expert
```

### Cursor

```bash
git clone https://github.com/ercan-er/htmx-claude-skill.git ~/.cursor/skills/htmx-expert
```

### Codex

```bash
git clone https://github.com/ercan-er/htmx-claude-skill.git ~/.agents/skills/htmx-expert
```

Update a cloned copy with `git pull` in its folder. To share the skill with a team, put it in the project instead:
`.claude/skills/`, `.cursor/skills/` or `.agents/skills/`.

## Usage

The skill activates by itself when the code has `hx-` attributes or when you ask about HTMX, fragments or server-driven
UI. Some prompts to try:

- "Add inline editing to this table with HTMX."
- "This form reloads the page on errors. Return the errors with a 422 instead."
- "Move this React list to HTMX and keep the Back button working."
- "Upgrade this project from htmx 1.9 to 2."

The exact conditions are in [skill/activation.md](skill/activation.md).

## What is inside

The agent reads [SKILL.md](SKILL.md) and the [core rules](skill/skills.md) first, then opens only the reference the task
needs, which keeps the context small.

### References

| Topic | What it covers |
|---|---|
| [Attributes](skill/reference/attributes.md) | Requests, targeting, history and the other core attributes |
| [Triggers](skill/reference/triggers.md) | Debouncing, polling, lazy loading |
| [Swap](skill/reference/swap.md) | Swap strategies and modifiers |
| [Events](skill/reference/events.md) | The request lifecycle |
| [Headers](skill/reference/headers.md) | `HX-Trigger`, `HX-Redirect` and other response headers |
| [Server patterns](skill/reference/server-patterns.md) | Fragments and full pages from one endpoint |
| [Validation](skill/reference/validation.md) | Form errors and 422 responses in htmx 1.x and 2.x |
| [Security](skill/reference/security.md) | CSRF, escaping, trusted input |
| [Performance](skill/reference/performance.md) | Caching and payload size |
| [Accessibility](skill/reference/accessibility.md) | Focus, live regions, keyboard users |
| [Real-time](skill/reference/realtime.md) | Polling, SSE and WebSockets, and how to choose |
| [Testing](skill/reference/testing.md) | Fragment endpoints and swaps |
| [htmx 2 migration](skill/reference/htmx-2-migration.md) | Upgrading from 1.x |
| [Anti-patterns](skill/reference/anti-patterns.md) | What to refuse |

[ENTERPRISE.SKILL.md](ENTERPRISE.SKILL.md) is a separate, stricter guide for large applications: error handling, rate
limiting, monitoring and code organization.

### Examples

- **Patterns**, one self-contained HTML file each:
  [bulk update](examples/patterns/bulk-update.html),
  [infinite scroll](examples/patterns/infinite-scroll.html),
  [inline edit](examples/patterns/inline-edit.html),
  [live search](examples/patterns/live-search.html),
  [modal](examples/patterns/modal.html),
  [tabs with history](examples/patterns/tabs-history.html).
- **Express demo**, a complete todo app: run `npm install && npm start` in
  [examples/express-demo](examples/express-demo), then open http://localhost:3000.

## Skill Hub

A small local web app to browse the skill, read what changed in htmx, and write skills of your own. It is built with
Express and htmx, following the rules it documents.

![The Skill Hub home page: the list of skills with search on the left, the latest htmx changes on the right](docs/skill-hub.png)

```bash
npm run hub
```

Then open http://localhost:3100. It needs Node 22.12 or newer.

- **Browse:** search every reference, pattern and contributed skill, filtered by category.
- **What's new:** the htmx 2.0 and 1.9 changes that affect how you write HTMX, each linked to its reference.
- **Add a skill:** write it in Markdown with a live preview. The hub saves it in `contributions/` and opens GitHub with
  the file filled in, ready for a pull request.

`PORT` changes the port. The hub writes files and has no sign-in, so it only answers on your own computer; set
`HOST=0.0.0.0` only on a network you trust.

## Development

```
SKILL.md              Entry point: which reference to open for which task
ENTERPRISE.SKILL.md   Guide for large applications
.claude-plugin/       Claude Code plugin and marketplace manifests
skill/                Core rules, activation conditions and references
examples/             Patterns and the Express demo
contributions/        Skills added by the community
hub/                  The Skill Hub web app
tests/                Checks for the skill files, examples, links and plugin manifests
```

```bash
npm test               # the skill: no install needed
npm ci --prefix hub    # once, before the hub tests
npm run test:hub       # the hub
```

Both run on every pull request. Changes are listed in the [changelog](CHANGELOG.md), and versions follow
[Semantic Versioning](https://semver.org).

## Contributing

Contributions are welcome.

- **A new skill:** write it in the Skill Hub, or add a file as described in
  [contributions/README.md](contributions/README.md).
- **A fix or a new reference:** link a new reference from both `SKILL.md` and `skill/skills.md`; the tests check this.
- **A question or an idea:** [open an issue](https://github.com/ercan-er/htmx-claude-skill/issues).

Run `npm test` before you open a pull request.

## License

[MIT](LICENSE)

This is a community project. It is not affiliated with [htmx](https://htmx.org), whose
[documentation](https://htmx.org/docs/) is the best place to learn the library itself.
