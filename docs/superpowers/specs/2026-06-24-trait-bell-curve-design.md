# Personal Trait Bell-Curve — Design Spec

**Date:** 2026-06-24
**Status:** Approved (design); pending implementation plan

## Summary

A single web page where a person lists traits (Courage, Self-discipline, …), places
themselves on a bell curve for each trait — *relative to people in general* — and shares
a link so a friend can drop their own dots next to theirs and send it back. The exchange
is a turn-based loop: the link carries everyone's data and accumulates as it bounces
between two people.

## Goals

- Plot yourself on a normal-distribution ("bell") curve per trait, as a **percentile**.
- Add and remove traits freely.
- Show multiple people on the same curves for comparison.
- Share results by **link**, with the friend able to interact and send a link back.
- Lowest possible friction: friend clicks a URL, no install, works on a phone.
- Simple, calm, good-looking.

## Non-Goals (explicitly cut for v1)

- Encryption / privacy of link contents (links are base64-**encoded, not secret** — accepted).
- Copy-paste "code" sharing mode (link-only for v1).
- Alternate single-shared-curve view (stacked mini-curves only).
- Real-time multiplayer / conflict merge (turn-based; latest link wins).
- Accounts / authentication.

## Architecture

- **Vanilla HTML/CSS/JS. Zero dependencies, no framework, no backend, no build step.**
- Hosted as static files on **GitHub Pages** (or Netlify Drop). Friend receives a URL.
- **State lives in the URL hash** (`#d=<url-safe base64 of JSON>`). The hash is never sent
  to a server and does not reload the page, which is what lets a static page be stateful
  and shareable.
- State is also mirrored to `localStorage` so a refresh never loses work.
- Code is split into small files (hosting makes single-file unnecessary; the friend-facing
  experience is still one link):
  - `index.html` — markup + script tags
  - `styles.css` — styling
  - `core.js` — pure logic (no DOM): encode/decode state, σ↔percentile math, add/remove
    trait, add person, set rating
  - `app.js` — DOM rendering, drag handling, event wiring
- No file exceeds ~800 lines.

## Data Model

```js
{
  v: 1,                                  // schema version, for forward-compat
  traits: ["Courage", "Self-discipline", "Honesty"],   // ordered master list = rows
  people: [
    { name: "Morgan", color: "#ef4444", ratings: { "Courage": 16, "Self-discipline": 84 } },
    { name: "Sam",    color: "#3b82f6", ratings: { "Courage": 84 } }
  ]
}
```

- A **trait** is shared across people. Adding one adds a row for everyone.
- A **person** is a named, colored column of ratings.
- **Ratings are percentiles, 0–100** (stored), keyed by trait name. A missing key = "not
  rated" (rendered faint, no dot).
- Supports 2+ people at no extra cost; designed and tested around two.

## Screen Layout (stacked mini-curves)

- **Top bar:** title · people legend (colored name chips) · **+ Add me / Add person** ·
  **+ Add trait** (text field) · **Copy my link** button · **Editing: [person ▾]** selector.
- **Body:** one row per trait:
  `[ trait name ] [ mini bell curve with a colored dot per person ] [ e.g. "84% / 50%" readout ]`
- Percentile axis labels (2 · 16 · 50 · 84 · 98%) under the curve for easy reading.

## Interactions

- **Add trait:** type a name, Enter → new row for everyone.
- **Remove trait:** small × on the row → removes it for everyone.
- **Place a dot:** click or **drag** along a row's curve. Works with mouse and touch
  (phone-friendly). Live percentile readout while dragging. The "Editing: [person]"
  selector determines whose dot moves (trust-based; no auth between friends).
- **Add person:** name + auto-assigned color from a fixed palette (distinct colors
  guaranteed). The first person you add on a device is remembered as **you** (local
  identity), and preselects the "Editing" selector.

### Placement math

- Horizontal position on a row maps to **standard deviations (σ)** over a fixed drawn
  range (≈ −3.2σ … +3.2σ).
- The percentile readout is the **normal CDF** of that position (−1σ ≈ 16%, +1σ ≈ 84%),
  matching the axis labels. Implemented via an `erf` approximation.
- Stored value is the percentile; converted back to a draw position via the inverse CDF.
- Dots are clamped to the drawn curve range (≈ 0.1%–99.9%) so they never leave the curve.
- These conversions live in `core.js` as pure, unit-tested functions.

## Sharing & Hosting

- **Copy my link** serializes the whole sheet into the URL hash and copies `location.href`.
- Friend opens the link → page decodes the hash and **adopts that state** (latest-link-wins;
  it replaces the working state and is saved to `localStorage`) → friend adds themselves,
  rates, copies a link back → original person opens it and sees both.
- The app remembers your identity locally, so reopening an accumulated link re-selects you
  as the editing person. Editing out of turn risks loss (documented limitation).
- **Hosting (one-time):** create repo → push files → Settings ▸ Pages ▸ `main`/root → live
  at `https://<user>.github.io/<repo>/` within ~1 minute. Each push updates the live site.

## Edge Cases

- Blank start (no hash) → friendly empty state with one starter trait.
- Unrated trait for a person → faint "—", no dot.
- Duplicate trait names → blocked (case-insensitive).
- Long trait names → wrap/truncate gracefully.
- Color collisions → distinct palette assignment.
- Dots clamped to drawn curve range.
- Oversized/garbled hash → fail safe to empty state, never crash.

## Testing

- `core.js` pure functions (encode/decode round-trip, σ↔percentile, add/remove trait,
  add person, set rating, merge incoming state) → unit-tested with **Node's built-in test
  runner** (`node:test`), zero installs.
- Drag/DOM layer → manual visual verification in a real browser (driven + screenshotted
  during build).

## Look & Feel

Calm and personal: generous whitespace, a clean indigo curve, clear typography, soft
colored dots. Final visual polished interactively in the browser during the build.
