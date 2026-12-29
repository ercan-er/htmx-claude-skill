# Testing HTMX Endpoints

Most of an HTMX app is server code, so most tests are server tests.

## What to assert on the server

For each endpoint, send the request twice: with `HX-Request: true` and without.

- With the header: the response is a fragment. It has no `<html>` or `<body>`.
  The exception is a request that also has `HX-History-Restore-Request: true`, sent on Back when the page is not in
  the history cache: it must get the full page.
- Without it: the response is the full page, or a redirect.
- A validation error returns status 422 and the form again, with the user's values kept.
- A multi-area update contains each `hx-swap-oob` element it should.
- Response headers are what the client relies on (`HX-Trigger`, `HX-Redirect`, `HX-Push-Url`).

```js
const res = await request(app).post('/todos').set('HX-Request', 'true').type('form').send({ title: '' });
assert.equal(res.status, 422);
assert.match(res.text, /Title is required/);
assert.doesNotMatch(res.text, /<html/);
```

## What to assert in the browser

Only the swaps that matter, with a real browser (Playwright, Cypress):

- Wait for the swap, not for time: wait for the new element, or for the `htmx:afterSettle` event.
- Check the URL after `hx-push-url`, and that Back restores the previous state.
- Check focus after swaps that remove the focused element.
- Submit an invalid form and check that the error is visible. htmx does not swap a 422 by default, so the server test
  can pass while the user sees nothing. See [validation](validation.md) for the setting.

## What not to test

htmx itself. Test that your server returns the right HTML and headers; trust htmx to swap them,
once the page is set up to swap the status codes you use.
