# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.2.0] - 2026-12-11

### Added
- Skill Hub (`hub/`, `npm run hub`): browse and search the skill, read what is new in htmx, and add a skill with a
  live Markdown preview that opens a pull request
- `contributions/` for skills people add, with its format in `contributions/README.md`
- Claude Code plugin: install with `/plugin marketplace add ercan-er/htmx-claude-skill` (proposed by hasansezertasan
  in #7)
- CI workflow running the skill tests and the hub tests on every pull request

### Changed
- README rewritten: installation for Claude Code, Cursor and Codex, and an index of the references and patterns
- Tabs pattern: `hx-boost` instead of `hx-get` on the links, so Ctrl and Cmd clicks open a new tab

## [1.1.0] - 2026-12-11

### Added
- Reference: htmx 1.x to 2.x migration (`skill/reference/htmx-2-migration.md`)
- Reference: real-time updates with polling, SSE and WebSockets (`skill/reference/realtime.md`)
- Reference: accessibility for swapped content (`skill/reference/accessibility.md`)
- Reference: testing fragment endpoints and swaps (`skill/reference/testing.md`)
- Validation reference: how to make a 422 response swap in htmx 1.x and 2.x
- Patterns: bulk update with an out-of-band counter, tabs with browser history
- Test: every reference file is linked from the skill, and every link resolves

### Fixed
- `SKILL.md` has the frontmatter Claude needs to load the skill, so `npm test` passes again

## [1.0.0] - 2026-02-17

### Added
- Initial release of HTMX Expert Skill
- Core SKILL.md with comprehensive HTMX guidance
- ENTERPRISE.SKILL.md for advanced/enterprise patterns
- Express.js demo application with full CRUD example
- Pattern examples:
  - Infinite scroll pattern
  - Inline edit pattern
  - Modal dialog pattern
  - Live search pattern
- Test suite for skill validation
- GitHub Actions workflow for automated releases
- Comprehensive documentation and examples

### Features
- HTML-over-the-wire architecture enforcement
- Fragment-based rendering patterns
- Correct swap strategies guidance
- Progressive enhancement best practices
- Security-first approach (CSRF, XSS prevention)
- Browser history management
- Error handling patterns
- Accessibility considerations
- Performance optimization tips
