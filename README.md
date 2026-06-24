# Where I Stand

Place yourself on a per-trait bell curve (as a percentile), add the traits you care
about, and share a link so a friend can drop their own dots next to yours and send it
back. No accounts, no server — all the data rides inside the link.

## Run locally

Because the page loads `core.js` and `app.js` as plain scripts, you can just open
`index.html` directly in a browser. To serve it instead:

    python3 -m http.server 8000
    # then open http://localhost:8000/

## Test

The pure logic in `core.js` is unit-tested with Node's built-in runner (no installs):

    node --test

## How sharing works

All state is encoded into the URL hash (`#d=...`) as base64 JSON — there is no backend
and no database. **Copy my link** puts the whole sheet (all people, all traits) into the
link; opening a link loads it. The exchange is turn-based: the link accumulates everyone's
data as it bounces between two people, and the most recently opened link wins.

Note: the data is **encoded, not encrypted** — anyone with the link can read it.

## Host on GitHub Pages

1. Push this repo to GitHub.
2. **Settings → Pages** → Source: `main` branch, `/` root.
3. Live at `https://<username>.github.io/trait-curve/` within ~1 minute.
4. Every push to `main` updates the live site.

**When you change `core.js` or `app.js`,** bump the `?v=N` on their `<script>` tags in
`index.html` (e.g. `?v=2` → `?v=3`). Browsers cache JS aggressively; the version bump
forces everyone (you and your friend) to fetch the new code instead of a stale copy.

## Files

- `index.html` — markup shell
- `styles.css` — styling
- `core.js` — pure logic (percentile/σ math, state encode/decode, mutations); no DOM
- `app.js` — rendering, drag input, sharing, persistence
- `test/core.test.js` — unit tests for `core.js`
