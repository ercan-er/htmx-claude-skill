# Accessibility

HTMX changes the page without a navigation, so screen readers and keyboard users are not told
about it unless you say so.

## Announce what changed

Put results that update in place inside a live region:

```html
<div id="results" aria-live="polite"></div>
```

Use `aria-live="assertive"` only for errors that need attention now.

## Keep focus where the user is

- Keep the `id` of an input stable across swaps. htmx restores focus and the cursor position to an
  element with the same `id`.
- After a swap that removes the focused element (deleting a row, closing a modal), move focus somewhere
  sensible. Put `autofocus` on the element in the returned fragment; htmx focuses it after the swap.
- Use `hx-swap="outerHTML focus-scroll:true"` when the swapped element should scroll into view with focus.

## Show that something is happening

- `hx-indicator` for a visible spinner, with text such as "Saving" for screen readers.
- `hx-disabled-elt="this"` on buttons, so a request cannot be sent twice.

## Forms and errors

Return the form with each error tied to its field:

```html
<input id="email" name="email" aria-invalid="true" aria-describedby="email-error" value="ada@">
<p id="email-error">Enter a full email address.</p>
```

## Progressive enhancement

Keep a real `href` and `action` on links and forms, so the page works without JavaScript.
`hx-boost="true"` upgrades them to HTMX requests without changing the markup.

## Modals

Use the native `<dialog>` element. Return focus to the button that opened it when it closes.
