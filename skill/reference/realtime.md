# Real-time Updates

Pick the lightest tool that meets the need:

| Need | Use |
|---|---|
| A value that changes every few minutes | Polling: `hx-trigger="every 30s"` |
| A long job that finishes once | Load polling that stops itself |
| Server pushes to the browser (feeds, notifications, progress) | Server-Sent Events |
| Both sides talk (chat, collaboration) | WebSockets |

## Polling that stops

```html
<div hx-get="/jobs/42/status" hx-trigger="load delay:2s" hx-swap="outerHTML">
  Processing...
</div>
```

The server returns the same element again while the job runs. When it is done it returns the final HTML
without `hx-trigger`, and polling ends. For `every` polling, respond with status `286` to stop it.

## Server-Sent Events

```html
<script src="https://unpkg.com/htmx-ext-sse@2.2.4/sse.js"></script>

<ul hx-ext="sse" sse-connect="/notifications" sse-swap="notification" hx-swap="afterbegin"></ul>
```

The server sends HTML, not JSON:

```
event: notification
data: <li>Invoice #1042 was paid</li>

```

- One `data:` line per line of HTML, then a blank line.
- `sse-swap` names the event to swap. Use `hx-trigger="sse:notification"` on a child to make a request instead.
- `sse-close="done"` closes the connection when that event arrives.
- Keep events small: send the changed fragment, not the whole list.

## WebSockets

```html
<script src="https://unpkg.com/htmx-ext-ws@2.0.4/ws.js"></script>

<div hx-ext="ws" ws-connect="/chat">
  <div id="messages"></div>
  <form ws-send>
    <input name="message">
  </form>
</div>
```

Messages from the server are HTML. Each top-level element is swapped by its `id`, out of band:
`<div id="messages" hx-swap-oob="beforeend"><p>Hi</p></div>`.

## Rules

- Authenticate the stream like any other request; a stream outlives a page view.
- Escape every value you put into a pushed fragment.
- Never push the whole page. Push the fragment that changed.
