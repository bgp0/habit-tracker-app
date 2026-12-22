# Streakly — Habit Tracker

A friendly, front-end-only habit tracker with daily check-ins, streaks, a weekly grid and a canvas chart — no account, no build step, no dependencies.

![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=flat&logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=flat&logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=flat&logo=javascript&logoColor=black)
![GitHub Pages](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-222222?style=flat&logo=github&logoColor=white)

![Streakly screenshot](screenshot.png)

## Overview

Streakly helps you build consistency one day at a time. You define habits with a category, colour, icon and a weekly target (for example "read 20 minutes, 5 days a week"), check in each day you do them, and the app tracks your current streak, best streak and weekly progress for you.

It is built for anyone who wants a lightweight personal tracker that just works in the browser: open the page, tap **Mark done today**, done. There is no sign-up and no server — everything is stored locally in your own browser, so it also works offline from a plain file. On first launch it seeds six example habits with two weeks of sample history so the streaks and chart are alive immediately; you can edit or delete them, or reset back to the demo data at any time.

## Features

- **Six seeded example habits** on first run only (morning run, reading, water, meditation, journaling, coding) with sample history, so the UI is meaningful straight away.
- **Full habit management** — add, edit and delete habits with a name, category (Health, Fitness, Mind, Learning, Work, Personal, Other), icon, colour, target days per week (1–7) and an optional reminder time.
- **Daily check-in** — a prominent "Mark done today" toggle on every habit card (tap again to undo).
- **7-day week grid** per habit (Monday–Sunday) — click today or any past day in the current week to log or un-log it, so a forgotten check-in can be fixed; future days are disabled.
- **Streaks** — current streak (🔥) and best streak per habit, plus the overall best streak in the header stats. A streak stays alive until a full day is missed: if today is not checked in yet, the streak counts back from yesterday.
- **Stats header** — active habits, done today, best streak and today's completion percentage.
- **Progress panels** — completion % for today, and completion % for the current week measured against your weekly targets (extra check-ins beyond a habit's target don't inflate the percentage).
- **Weekly bar chart** drawn by hand on a `<canvas>` — completions per day for the last 7 days, with today highlighted in amber. No chart library.
- **Search and category filter** — filter chips are generated from the categories you actually use; search matches habit name and category.
- **localStorage persistence** — habits and a date-keyed completion history survive reloads; deleting every habit stays deleted (the demo data does not come back on its own).
- **Reset demo data** button to restore the six example habits and their sample history.
- **Empty states** for "no habits yet" and "nothing matches your filter", plus toast feedback for every add, edit, delete, check-in and reset.
- **Responsive and accessible** — two-column cards collapse to one column on mobile; labelled controls, visible focus rings, `aria-pressed` on all toggles, progress bars with ARIA values, a text summary of the chart for screen readers, and `prefers-reduced-motion` support.
- **Zero external dependencies** — no frameworks, fonts, images or CDN links; it runs from `file://` as well as from GitHub Pages.

## Live Demo

**https://bgp0.github.io/habit-tracker-app/**

## Tech Stack & How It Was Built

- **HTML5** — semantic landmarks (`header`, `main`, `aside`, `article`), a native `<form>` inside an accessible modal dialog, and a `<canvas>` for the chart.
- **CSS3** — custom properties for the warm cream / violet / amber palette, CSS Grid for the habit cards and layout, Flexbox for card internals, per-habit colour theming via a `--habit` custom property set inline from JS, and media queries at 1020px and 720px.
- **Vanilla JavaScript (ES5-compatible style, no modules)** — a single `js/main.js` with no build step, so the same files work from `file://` and GitHub Pages.

### Architecture

The app follows a simple render-from-state model:

1. A single `state` object holds all data.
2. Every user action (check-in, add, edit, delete, filter, reset) mutates `state`, persists it, then calls `render()`.
3. `render()` recomputes derived numbers (streaks, percentages, last-7-days counts) from `state` and repaints the stats, chips, habit cards, progress bars and chart. There is no incremental DOM bookkeeping to drift out of sync.
4. Clicks are handled with event delegation on the habit grid and filter chips, so re-rendered cards need no re-binding.

Pure date/streak helpers (`dateKey`, `addDays`, `startOfWeek`, `calcStreaks`) are kept free of DOM access and exported when running under Node (`module.exports` guard), which makes the streak logic unit-testable outside the browser. The browser-only code is wrapped in a `typeof document !== "undefined"` check.

### State & localStorage schema

Everything is stored under one key, `streakly.v1`:

```json
{
  "habits": [
    {
      "id": "habit-2",
      "name": "Read 20 minutes",
      "category": "Learning",
      "icon": "📚",
      "color": "violet",
      "target": 5,
      "reminder": "21:00",
      "createdAt": "2026-12-09"
    }
  ],
  "completions": {
    "habit-2": { "2026-12-20": true, "2026-12-21": true, "2026-12-22": true }
  }
}
```

- `completions` is a **date-keyed history**: habit id → map of local `YYYY-MM-DD` dates to `true`. Un-checking a day deletes its key, so the map only ever contains completed days.
- Dates use **local time**, not UTC (`dateKey()` builds the key from `getFullYear/getMonth/getDate`), so "today" matches the user's calendar day in any timezone.
- Seeding happens only when the storage key is absent. That distinction is deliberate: a user who deletes all habits gets an empty tracker on the next visit, not the demo data again. The **Reset demo data** button explicitly re-seeds.
- Corrupt or unexpected stored data falls back to an empty state instead of crashing; storage write failures (private mode, quota) are caught so the app stays usable in memory.

### Streak algorithm

`calcStreaks(days, todayKey)` returns `{ current, best }`:

- **Current** — start from today; if today is not completed, step back to yesterday first (the day is still open, so the streak is not broken yet). Then walk backwards one day at a time while completed days continue.
- **Best** — sort all completed date keys and scan once, tracking the longest run of consecutive days. This is O(n log n) in the number of logged days and needs no stored counters, so editing past days in the week grid always produces correct streaks.

Weekly progress is target-based: for each habit, `min(check-ins this week, target)` is summed and divided by the sum of all targets, so over-achieving on one habit cannot mask a neglected one.

### Canvas chart

The last-7-days chart is drawn manually with the Canvas 2D API: gradient-filled rounded bars, value labels, weekday labels, faint gridlines and an amber highlight for today. The canvas is scaled by `window.devicePixelRatio` for crisp rendering on retina displays, redrawn on window resize (debounced) and on every state change, and given an `aria-label` that reads out each day's count for screen-reader users.

### Responsive & accessibility decisions

- Compact sticky header and a stats strip keep the app itself visible above the fold at desktop sizes; habit cards sit in a two-column grid beside a sticky overview sidebar, collapsing to a single column below 1020px and stacking the stats 2×2 on phones.
- The week grid uses real `<button>` elements with `aria-pressed`, descriptive `aria-label`s ("Read 20 minutes, Tue 22, completed (today)") and `disabled` future days, so it is fully keyboard operable.
- Colour is never the only signal: completed days also expose their state to assistive tech, and today is marked with a ring plus the word "Today" in the chart.
- Focus is moved into the modal on open and returned to the triggering button on close; `Escape` and backdrop clicks dismiss it.

### Design decisions

- **Warm cream + violet + amber** instead of the usual blue/grey dashboard look — habits are a personal, encouraging product, and the amber "today / streak" accents read as warmth rather than a warning.
- **No framework, no build step** — the whole app is three files. That keeps it instant to load, trivial to host on GitHub Pages, and easy to read as a learning project.
- **Reminder time is stored and displayed, not fired** — a static page cannot reliably notify when closed, so the app is honest about it rather than pretending; the field is there for planning and for a future Notification API integration.

## Project Structure

```
habit-tracker-app/
├── index.html        # Page structure: header, stats, filters, habit grid, sidebar, modal
├── css/
│   └── style.css     # Palette, layout, habit cards, week grid, modal, responsive rules
├── js/
│   └── main.js       # State, seeding, streak logic, rendering, canvas chart, events
├── screenshot.png    # App screenshot used in this README
└── README.md
```

## Getting Started

No installation or build step is required.

**Option 1 — just open it:**

```bash
git clone https://github.com/bgp0/habit-tracker-app.git
cd habit-tracker-app
# then open index.html in your browser (double-click works too)
```

**Option 2 — serve it locally** (any static server):

```bash
npx serve .
# or
python -m http.server 8000
```

Then visit `http://localhost:8000` (or the port your server prints).

## Usage Guide

1. **Check in** — tap **Mark done today** on a habit card. Tap again to undo. The streak flame, stats header, progress bars and chart update instantly.
2. **Fix a missed day** — in a habit's Mon–Sun grid, tap any past day this week to log or un-log it. Future days are greyed out.
3. **Add a habit** — click **+ New habit**, give it a name, then pick a category, icon, colour, target days per week and an optional reminder time.
4. **Edit or delete** — use the **Edit** / **Delete** buttons on a card. Deleting asks for confirmation and removes the habit's history too.
5. **Find habits** — type in the search box or tap a category chip to filter the grid.
6. **Start over** — **Reset demo data** (top right) restores the six example habits with their sample history, replacing whatever you have.

Your data never leaves the browser: it lives in `localStorage` under the `streakly.v1` key for the site's origin.

## Roadmap

- Month / year heatmap view (GitHub-contributions style) per habit.
- Real reminders via the Notification API and a service worker, plus PWA installability for offline use.
- Export / import habits and history as JSON or CSV.
- Drag-to-reorder habits and archived habits (pause without deleting history).
- Notes per check-in ("ran 5k, felt great") and a weekly review summary.
- Dark mode following the system preference.

## License

Released under the [MIT License](https://opensource.org/licenses/MIT) — free to use, copy and modify.

The six example habits and their history are fictional demo data generated relative to the current date on first launch; no real personal data is included or collected.
