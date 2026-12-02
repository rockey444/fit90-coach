# FIT90 Coach

A 90-day lean-body gym coach that runs on your phone. It tells you which workout to do today, the weight and reps for every set, runs the rest timer, and tracks your progress.

Version 1 covers training only. Nutrition comes in version 2.

## What it does

- **Today's workout**: 5 gym days a week. Sunday is always off; pick a second off day each week.
- **Up next card**: the exact exercise, set and target (e.g. `40 kg × 10–12`). Tap *Done this set* and the rest timer starts.
- **Auto progression (double progression)**: hit the top of the rep range on every set and the next session adds weight (2 kg dumbbells, 2.5 kg barbell, 5 kg machines). Miss the bottom of the range and the weight stays.
- **Missed days roll forward**: a skipped workout moves to your next gym day.
- **How to do it**: steps and the common mistake for every exercise, plus a swap when a machine is busy.
- **Exercise library** filtered by muscle, **workout time and volume**, **sets per muscle per week**, personal bests (estimated 1RM).
- **Daily check-in**: weight, waist, sleep, steps, energy, notes, with weight and waist trend charts.
- **History** with search, JSON backup/restore and CSV export of every set.
- Works offline once opened (service worker) and installs to the home screen.

## The 90-day program

| Weeks | Phase | Workouts | Effort |
|---|---|---|---|
| 1–2 | Re-entry | Full Body A / Full Body B / Cardio + Core | 3–4 reps in reserve |
| 3–6 | Build | Upper A / Lower A / Conditioning / Upper B / Lower B | 2–3 RIR |
| 7 | Deload | same, one set fewer, ~10% lighter | 4 RIR |
| 8–12 | Push | +1 set on main lifts, longer intervals | 1–2 RIR |
| 13 | Test | normal volume, beat week-3 numbers | 1–2 RIR |

Based on training-while-dieting research: ~10+ hard sets per muscle per week, compound lifts, progressive overload, Zone 2 cardio plus short intervals, 8–10k daily steps.

## Run it

It's a single static page with no build step.

```bash
npx serve .        # or: python3 -m http.server 8080
```

Open the URL on your phone and use **Add to Home screen**.

To host it: any static host works (Netlify, Vercel, Cloudflare Pages, or GitHub Pages on a public repo / paid plan).

## Data

- Everything is saved in the browser (`localStorage`, key `fit90coach.v1`).
- When the page runs as a claude.ai artifact it also syncs to the artifact database (`days/<YYYY-MM-DD>`, `app/profile`), so Claude can read your logs and adjust the plan.
- Use **History → Back up (JSON)** to move data between devices.

## Project layout

```
index.html             the whole app (HTML + CSS + JS)
manifest.webmanifest   install-to-home-screen settings
sw.js                  offline cache
icons/                 app icons
```

## Roadmap

- v2: Nutrition (calorie and protein targets, Indian meal plans, food log)
- Progress photos
- Optional cloud sync outside claude.ai
