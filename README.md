# ORBIT: a live space tracker in plain JavaScript

No frameworks, no build step, no API keys. Just HTML, CSS and vanilla JS.

## What it does
1. **Live ISS tracker.** Fetches the International Space Station's position every few seconds and draws it on a dot-matrix world map, with its trail and a predicted 95-minute ground track.
2. **Rocket launch countdowns.** Fetches upcoming launches and runs a live T-minus countdown for each one, with a debounced search box.
3. **Behind the scenes, live.** A log that tags everything the page does as it happens: SYNC, EVENT, WEB API, MICROTASK, MACROTASK, ERROR.
4. **API health dashboard.** Shows latency, success rate, retries with exponential backoff, a 10-minute localStorage cache, and fallbacks. A "Simulate network failure" switch shows every error state on demand.
5. **Accessible dropdown.** The "Update every" picker is a custom ARIA listbox (`js/dropdown.js`).
6. **JS Lab (`lab.html`).** Hands-on demos: language patterns, the map vs for benchmark, queued tasks, an event loop playground with a freeze test, and the accessible dropdown with a live ARIA inspector.
7. **Visualizer (`visualizer.html`).** Step through 5 scenarios built from the app's own code. It shows the call stack, Web APIs, microtask and macrotask queues, the event loop, the console and memory (scopes and closures), and explains every step.

## Your presentation checklist → where to demo it
Every JS Lab demo runs ORBIT's own functions (from `js/core.js`, `js/api.js` and `js/dropdown.js`). Nothing there is a separate toy example.

| Topic | Open | ORBIT code it runs | What to do on stage |
|---|---|---|---|
| JavaScript event loop | `lab.html#event-loop`, `visualizer.html` | `loadAll()`, `predictTrack()` | Press **Run startup** and point out that "returned a pending Promise" prints before the data. Then press **Predict 120 days at once**: the ISS freezes. Then try **in chunks**: it stays smooth |
| Language patterns | `lab.html#patterns` | `makeCountdown`, `debounce`, `normalizeLaunch`, `fetchJSON`, `fetchWithRetry`, `loadAll`, `readCache`, `simulateISS`… | Pick 3–4 and press **Run**. Each one shows which file it lives in |
| Benchmark map vs for | `lab.html#benchmark` | ground track → pixels (`predictTrack`, `toX`/`toY`), map dots (`landDots`) | Compare 1 orbit vs 1 week. Point out the app keeps the readable version because its real data is small |
| Queued tasks | `lab.html#queue` | `runPool()`, `backfillTrail()`, `getPastPosition()` | Run with max 1, then 2, then 10, and compare the timeline and results table. The tracker uses 2 at startup |
| Accessible dropdown | `lab.html#dropdown` | `createDropdown()` | Use only the keyboard. Point at the inspector and the narration |
| API dashboard | `index.html#health` | `fetchWithRetry`, cache, fallbacks | Turn on **Simulate network failure** and click **Refresh launches** |

## How to run
- Easiest: double-click `index.html`.
- Better (recommended for the demo): from this folder, run
  `npx serve .` or `python -m http.server 8000`, then open http://localhost:8000
- No internet? The app still works. The ISS switches to a built-in orbit model and the launches switch to sample data. The status pill tells you which one you're seeing.

## APIs used (free, no key)
| Data | URL |
|---|---|
| ISS position | `https://api.wheretheiss.at/v1/satellites/25544` |
| Upcoming launches | `https://ll.thespacedevs.com/2.2.0/launch/upcoming/?limit=6` (about 15 requests per hour on the free tier, so the app fetches it only once per page load) |

## File map
```
index.html          the app
visualizer.html     the step-by-step runtime visualizer
css/style.css       shared styles
js/api.js           fetch, async/await, AbortController timeout, try/catch/finally, fallbacks
lab.html            JS Lab: patterns, benchmark, queue, event loop playground, dropdown
js/lab.js           the Lab: runs and displays the app's real functions (code shown via fn.toString())
js/dropdown.js      reusable accessible dropdown (ARIA listbox + keyboard)
js/core.js          shared app functions (map projection, countdown closures, debounce, launch filtering/cards)
js/app.js           DOM, events, setInterval, requestAnimationFrame, closures, debounce, Promise.all
js/scenarios.js     the 5 visualizer stories (snapshot per step)
js/visualizer.js    plays the snapshots, highlights changes, keyboard controls
js/worldmap.js      120×59 land mask used to draw the map
```

## JavaScript concepts you can point at
| Concept | Where |
|---|---|
| fetch + async/await | `api.js` → `fetchJSON()` |
| Timeouts with AbortController | `api.js` → `fetchJSON()` |
| try / catch / finally | `api.js` → `fetchJSON()`, `getISS()` |
| Checking `res.ok` (fetch doesn't reject on 404) | `api.js` |
| Promise.all (parallel requests) | `app.js` → `init()` |
| setInterval / clearInterval | `app.js` → `startPolling()`, Pause button |
| requestAnimationFrame | `app.js` → `animate()` |
| Closures | `app.js` → `makeCountdown()`, `debounce()` |
| Higher-order functions | `debounce()` returns a function |
| Array methods: map / filter / forEach / sort | `getLaunches()`, `renderLaunches()` |
| Optional chaining `?.` and `??` | `getLaunches()` |
| Template literals | every render function |
| DOM + events + XSS-safe rendering (`textContent`, `esc()`) | `app.js` |
| Block scope / IIFE-style `{ }` | wraps `app.js` and `visualizer.js` |

## Suggested 8–10 minute presentation flow
1. **Hook (30 s).** Open the app. "This dot is a real space station moving at 27,600 km/h. Let's see what JavaScript does to put it there."
2. **The app (1.5 min).** Show the map, the dashed predicted path, the countdowns and the search box.
3. **Behind the scenes (1.5 min).** Scroll to the live log. Click *Fetch now* and watch EVENT → WEB API → MICROTASK → SYNC appear. Point at the log line "init() hit its first await and returned — this line runs BEFORE any data arrives".
4. **Visualizer (4–5 min).** Click *See visualization*:
   - *Event loop showdown*: ask the audience to vote with the quiz, then step through. This always gets a reaction.
   - *Fetching the ISS*: the real click → fetch → await → render flow.
   - *Countdown closures*: how each card remembers its own rocket.
5. **Error handling (1 min).** *Polling + errors*: then turn off Wi-Fi live and show the app falling back to the orbit model instead of crashing.
6. **Wrap-up (30 s).** One thread, no blocking. Web APIs do the waiting, queues hold the callbacks, and the event loop decides what runs next.

Keyboard in the visualizer: ← → to step, Space to play or pause.

## Deploy to Render (free static site)
1. Create a new GitHub repository and push the contents of this folder, so `index.html` is at the top level of the repo.
   ```
   git init
   git add .
   git commit -m "ORBIT"
   git branch -M main
   git remote add origin https://github.com/<your-username>/orbit.git
   git push -u origin main
   ```
2. In the Render dashboard choose **New → Blueprint**, pick the repo, and click **Apply**. Render reads `render.yaml` and fills in the settings.
   - Or choose **New → Static Site** and enter by hand: Branch `main`, Build Command `echo done`, Publish Directory `./`.
3. Wait about a minute for the deploy, then open your `onrender.com` link.
4. Every later `git push` to `main` redeploys the site.

On Render the browser can reach the real APIs, so the live ISS position and real launches appear (not the fallback data).
