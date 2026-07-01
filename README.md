# 🐋 Focus Whale

A calm, minimal PWA for tracking daily study time. Pick a subject, start the timer, and Focus Whale keeps your sessions, stats, tasks, and subjects saved on your device — no account, no server, no internet required after the first load.

## Features

- **Timer** — countdown with a progress ring, subject picker, and a custom duration (default 45 minutes).
- **Stats** — Daily / Weekly / Monthly views with a pie chart by subject, a bar chart by day, and quick stats (top subject, daily average, best day).
- **To-Do** — a simple daily task list.
- **Subjects** — up to 50 subjects, each with a name and a color.
- **Settings** — toggle the end-of-timer notification, or wipe all data and start fresh.
- **Installable (PWA)** — add it to your phone's home screen and use it like a native app, even offline.

## Running it

**Option A — just open it (quickest)**
Double-click `index.html` to open it in your browser. Everything works, though the service worker (offline caching) needs a local server in some browsers to register correctly.

**Option B — local server (recommended, especially for installing as an app)**
From inside the `FocusWhale` folder, run one of:

```bash
# Python 3
python3 -m http.server 8080

# Node.js (if you have it)
npx serve .
```

Then open `http://localhost:8080` in your browser.

**Option C — VS Code Live Server**
Right-click `index.html` → "Open with Live Server".

## Installing on your phone

1. Open the app's URL in Chrome (Android) or Safari (iOS).
2. Chrome: tap the menu → **Install app** / **Add to Home screen**.
   Safari: tap the Share icon → **Add to Home Screen**.
3. Focus Whale now opens full-screen from your home screen, like any other app.

## Where your data lives

Everything is stored in your browser's `localStorage`, on your device only:

- `fw_sessions` — completed/saved study sessions
- `fw_subjects` — your subjects and their colors
- `fw_todos` — your to-do list
- `fw_settings` — app preferences (e.g. notifications on/off)

Clearing your browser's site data, or using **Settings → Reset to Factory**, will erase this. Nothing is sent anywhere — the app works entirely offline after the first load.

## File structure

```
FocusWhale/
├── index.html          # App structure & all pages
├── style.css            # Design system + layout
├── script.js             # App logic (timer, stats, storage, etc.)
├── manifest.json          # PWA metadata
├── service-worker.js       # Offline caching
├── icons/
│   ├── icon-64.png
│   ├── icon-192.png
│   └── icon-512.png
└── README.md
```

## Notes

- Charts are powered by [Chart.js](https://www.chartjs.org/) via CDN.
- Icons are from [Font Awesome](https://fontawesome.com/) via CDN.
- Both CDNs require an internet connection the *first* time you load the app; after that, the service worker caches them for offline use.
