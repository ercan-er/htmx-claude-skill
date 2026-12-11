# Validation Pattern

On validation error:

- Return same form fragment
- Include error messages
- Preserve user input
- Use HTTP 422 status code

Do NOT redirect on validation failure.

# Making 422 Swap

htmx does not swap 4xx and 5xx responses by default, so a 422 form is never shown unless you say so.

htmx 2.x, once for the page:

```html
<meta name="htmx-config" content='{"responseHandling": [{"code": "204", "swap": false}, {"code": "[23]..", "swap": true}, {"code": "422", "swap": true}, {"code": "[45]..", "swap": false, "error": true}]}'>
```

htmx 1.x:

```js
document.body.addEventListener('htmx:beforeSwap', (event) => {
  if (event.detail.xhr.status === 422) {
    event.detail.shouldSwap = true;
    event.detail.isError = false;
  }
});
```

Target the form itself (`hx-target="this"`, `hx-swap="outerHTML"`) so the returned form replaces the old one.
