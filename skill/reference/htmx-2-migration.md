# Upgrading from htmx 1.x to 2.x

Pin the version you test against:

```html
<script src="https://unpkg.com/htmx.org@2.0.11"></script>
```

## What changed

- **Extensions left the core.** `hx-sse` and `hx-ws` are gone. Load the `sse` and `ws` extensions
  (`htmx-ext-sse`, `htmx-ext-ws`) and use `hx-ext="sse"` / `hx-ext="ws"`. See [realtime](realtime.md).
- **DELETE sends its parameters in the URL**, not the body (`htmx.config.methodsThatUseUrlParams`).
  A server reading `req.body` on DELETE must read the query string instead.
- **Cross-origin requests are refused by default** (`htmx.config.selfRequestsOnly: true`).
  Turn it off only for a host you control, never for user-supplied URLs.
- **The old `hx-on` syntax is gone.** Write one attribute per event:
  `hx-on:click="..."`, `hx-on:htmx:before-request="..."`, or the short form `hx-on::before-request="..."`.
- **Scrolling after a swap is `instant`**, not `smooth` (`htmx.config.scrollBehavior`).
- **Internet Explorer is no longer supported.**
- **Error responses are configured in one place**: `htmx.config.responseHandling` decides which status
  codes swap. 4xx and 5xx do not swap by default. See [validation](validation.md).

## How to upgrade

1. Bump the script and run the app.
2. Search for `hx-sse`, `hx-ws` and `hx-on=` and rewrite them.
3. Check every `hx-delete` endpoint reads its parameters from the query string.
4. Check any request to another origin; keep `selfRequestsOnly` on unless you must.
5. If too much breaks at once, load the `htmx-1-compat` extension and remove it piece by piece.
   While it is loaded, it undoes two of the changes above:
   - DELETE parameters go in the body again, so the server must read them there, not as in step 3.
   - `htmx.config.selfRequestsOnly` is `false`, so cross-origin requests are allowed. Set it back to `true` after the
     extension loads, unless you need them.

Do not mix 1.x and 2.x extensions: an extension is written for one major version.
