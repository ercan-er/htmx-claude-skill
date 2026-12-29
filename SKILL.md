---
name: htmx-expert
description: Strict production-grade HTMX skill enforcing server-driven UI, HTML-over-the-wire architecture, fragment rendering, swap discipline, security best practices and anti-SPA rules. Use when code contains hx- attributes, when building server-rendered CRUD with minimal JavaScript, or when migrating from a SPA to HTMX.
---

# HTMX Skill v2 (Modular)

This repository uses a modular, AI-optimized skill layout.

- **Core skill and rules:** [skill/skills.md](skill/skills.md)
- **Activation:** [skill/activation.md](skill/activation.md)
- **Reference:** [skill/reference/](skill/reference/)

Start with the core rules, then open only the reference file the task needs:

| Task | Reference |
|---|---|
| Choosing attributes (hx-get, hx-post, hx-target, hx-push-url) | [attributes](skill/reference/attributes.md) |
| Debouncing, polling, lazy loading | [triggers](skill/reference/triggers.md) |
| Picking a swap strategy and modifiers | [swap](skill/reference/swap.md) |
| Hooking into the request lifecycle | [events](skill/reference/events.md) |
| Detecting HX-Request and returning fragments | [server-patterns](skill/reference/server-patterns.md) |
| Form errors and 422 responses | [validation](skill/reference/validation.md) |
| CSRF, escaping, trusted input | [security](skill/reference/security.md) |
| Caching and payload size | [performance](skill/reference/performance.md) |
| HX-Trigger, HX-Redirect and other response headers | [headers](skill/reference/headers.md) |
| What to refuse | [anti-patterns](skill/reference/anti-patterns.md) |
| Upgrading from htmx 1.x to 2.x | [htmx-2-migration](skill/reference/htmx-2-migration.md) |
| Live updates with SSE or WebSockets | [realtime](skill/reference/realtime.md) |
| Focus, live regions, keyboard users | [accessibility](skill/reference/accessibility.md) |
| Testing fragment endpoints and swaps | [testing](skill/reference/testing.md) |

Key rules in one line each: the server returns HTML fragments for HTMX requests (`HX-Request`), `hx-swap` and `hx-target` are always deliberate, multi-area updates use out-of-band swaps, and HTML-over-the-wire beats client-side DOM building.

Examples and tests are in `examples/` and `tests/`.
