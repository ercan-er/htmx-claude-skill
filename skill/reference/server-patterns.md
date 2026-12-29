# Server Response Rules

Detect HX-Request header:

if (req.headers['hx-request']) {
    return partial
}

Else:
    return full layout

Never return full HTML layout for HTMX request unless intentional.

The exception is `HX-History-Restore-Request: true`. htmx sends it with `HX-Request` when the user presses Back and the page
is not in its history cache. Return the full layout for it.

# Fragment Architecture

/templates
  layout.html
  index.html
  _partial.html

Fragments should be reusable and isolated.
