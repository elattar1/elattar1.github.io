# elattar1.github.io — study site

Static study site served by GitHub Pages at https://elattar1.github.io/ (branch `main`, root).

## What is here

- `index.html` — home page, one card per quiz.
- `gerd.html`, `git1.html` … `git5.html` — the quizzes. Each is a single self-contained HTML file.
- `manifest.webmanifest`, `sw.js`, `icon-*.png`, `apple-touch-icon.png` — makes the site installable and work offline.

Every page has a light/dark theme: it follows the device setting and a small button in the header switches it, remembering the choice in `localStorage` under `mcq-theme`.

## Add a new quiz (e.g. lecture 6)

1. Add the quiz file next to the others, e.g. `git6.html` (name it the same as its URL: `/git6`).
2. In `index.html`, copy one `<a class="card" href="git5">…</a>` block and change the number, title, subtitle and `href="git6"`.
3. In `sw.js`, add `'./git6'` to the `ASSETS` list and bump `VERSION` (e.g. `mcq-v5`) so phones pick up the new cache.
4. Commit. Pages rebuilds in under a minute.

## Give a new quiz dark mode

Paste these three pieces into the new quiz file (they are what the existing quizzes use):

1. In `<head>`, right before `</style>`, the dark rules:

```css
html[data-theme="dark"]{--ink:#e6eef2;--bg:#0e1519;--muted:#9fb0b9;--teal:#7fd1e0;--teal2:#57b8cb;--ok:#4ade80;--okbg:#12301f;--bad:#ff8a80;--badbg:#3a1512;color-scheme:dark}
html[data-theme="dark"] .card{background:#16242c;border:1px solid #26383f;box-shadow:none}
html[data-theme="dark"] .opt{background:#1b2b34;border-color:#2d414c;color:var(--ink)}
html[data-theme="dark"] .opt.ok{background:#12301f;border-color:#2f8f57}
html[data-theme="dark"] .opt.bad{background:#3a1512;border-color:#c0504a}
html[data-theme="dark"] .exp{background:#16242c;border-left-color:var(--teal2)}
html[data-theme="dark"] button.ghost{background:#1b2b34;border-color:#2d414c;color:var(--teal)}
header{position:relative}
header h1{padding-right:104px}
.tt{position:absolute;top:14px;right:14px;background:rgba(255,255,255,.18);color:#fff;border:0;border-radius:20px;padding:8px 13px;font-size:13px;font-weight:600;line-height:1;cursor:pointer;font-family:inherit}
```

2. A button inside `<header>`:

```html
<button id="themeBtn" class="tt" type="button">Dark</button>
```

3. The switcher, right before `</head>` (the same script the other pages use: reads `mcq-theme` from `localStorage`, otherwise follows `prefers-color-scheme`).

The simplest way to get this right is to copy it from `git5.html` — search for `themeBtn`.

## Add other pages (records, accounts, …)

Drop any `pagename.html` at the root: it is served at `/pagename`. Add a card to `index.html`.
Pages that are not in the service worker's `ASSETS` are always loaded fresh from the network, so they never go stale.

## Accounts, saved progress, and the daily set (added 2026-12-25)

- `backend.js` — Supabase client and every write: email/password accounts, saved answers, spaced repetition, "lecture done" flags, exam results. It fails soft: no account, no connection, or no backend leaves the rest of the site working exactly as before.
- `supabase.min.js` — supabase-js v2 (UMD), vendored so the offline cache still works.
- New routes in `app.js`: `#/account` (sign up / sign in / sign out / reset), `#/today` (20 questions), `#/progress` (stats, per-branch accuracy, exam history).
- Tables: `attempts`, `srs`, `lectures_done`, `exams`. Row level security is on for all four: `auth.uid() = user_id`, so one account can never read another's rows. Schema SQL lives in the Supabase project's SQL editor history.
- **Question ids** are computed in the browser from branch + lecture + question text (`qidFor` in `app.js`). Editing a question's wording changes its id, so that question's saved history starts over — fine for typos, worth knowing before rewording many.
- **Spaced repetition**: a wrong answer comes back after 1 day; each correct answer on a review moves it to 3 days, then 7, 14, 30. `#/today` shows due reviews first (max 12), then fills to 20 with questions from lectures marked done.

The free Supabase project pauses after a week with no activity; opening the site counts as activity, and the dashboard restores a paused project in one click.

Bump `VERSION` in `sw.js` whenever you change `app.js`, `backend.js`, `supabase.min.js`, `style.css`, `index.html` or a precached data file, or phones will keep the old copy.
