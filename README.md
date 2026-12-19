# elattar1.github.io — study site

Static study site served by GitHub Pages at https://elattar1.github.io/ (branch `main`, root).

## What is here

- `index.html` — home page, one card per quiz.
- `gerd.html`, `git1.html` … `git5.html` — the quizzes. Each is a single self-contained HTML file.
- `manifest.webmanifest`, `sw.js`, `icon-*.png`, `apple-touch-icon.png` — makes the site installable and work offline.

## Add a new quiz (e.g. lecture 6)

1. Add the quiz file next to the others, e.g. `git6.html` (name it the same as its URL: `/git6`).
2. In `index.html`, copy one `<a class="card" href="git5">…</a>` block and change the number, title, subtitle and `href="git6"`.
3. In `sw.js`, add `'./git6'` to the `ASSETS` list and bump `VERSION` (e.g. `mcq-v2`) so phones pick up the new cache.
4. Commit. Pages rebuilds in under a minute.

## Add other pages (records, accounts, …)

Drop any `pagename.html` at the root: it is served at `/pagename`. Add a card to `index.html`.
Pages that are not in the service worker's `ASSETS` are always loaded fresh from the network, so they never go stale.
