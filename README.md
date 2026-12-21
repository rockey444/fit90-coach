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
- Works offline once opened and opens instantly from cache; shows an **Update** button when a new version is out.
- **Install app** button, Android back button moves between tabs, home-screen shortcuts (Workout, Check-in).
- **Exercise photos** (start/end, animated) for every exercise plus a **Watch on YouTube** button
- **Settings**: theme, **app lock** (PIN + fingerprint), backup/restore, version, check for update, reset
- **Undo** last set, skip an exercise, cancel a workout, delete a day with undo, untick a set
- **First-time setup** and **share weekly summary** to WhatsApp
- Optional **rest-over alert** notification when you switch apps during rest (Plan → settings).
- Backup reminder if you haven't saved a backup file in 7 days.

## Versions

The app version lives in `src/fit90.html` (`APP_VERSION`, `APP_BUILD`, `CHANGELOG`). For every release: bump the version, add a changelog entry, run the build, commit. Users see **What's new** on the Today screen once, and **Settings → Check for update** pulls the newest version.

Current: **1.19.0**. 1.19.0: Home workouts (dumbbells, bench, skipping rope, ab wheel only), Home | Gym switch, dumbbell max weight. 1.18.0: Hold timer for plank and other timed exercises (3-second get-ready, counts up, beeps at target, ✓ Done logs the seconds and starts rest). 1.17.1: Gym time timer no longer stuck at 0:00; it counts from your first set if the saved start is wrong. 1.17.0: Auto-update: new versions install by themselves (never mid-workout). 1.16.0: Travel mode: no-equipment workout for any gym day. 1.15.0: Coach targets auto-filled on the next session (per-set weight and reps, 🎯 tag, override any box). 1.14.1: Update reload keeps your screen and scroll spot; version shown at top of Settings. 1.14.0: Coach note reviews every finished session (vs last time, PRs, stuck lifts, next-session targets, focus going forward; optional AI review). 1.13.2: Tap a workout photo to view it full screen (Retake / Gallery / Remove there). 1.13.1: Cleaner workout photos card (square slots, tap to replace, Camera/Gallery menu). 1.13.0: Up to 3 workout photos per session. 1.12.1: Camera and Gallery buttons for photos. 1.12.0: Gym session stopwatch. 1.11.1: Cardio timer: change minutes before and during. 1.11.0: Cardio timer with pause and lock-screen alert. 1.10.0: Optional workout photo after each session. 1.9.1: Big REST OVER alert, also on the lock screen. 1.9.0: Google Drive sync removed; Google sign-in is only for Fit90 Cloud. 1.8.2: Fit90 Cloud: Continue with Google. 1.8.1: Progress check compares with the last check and the start. 1.8.0: Adds optional Fit90 Cloud sign-in, offline sync, private photos and a migration verification screen.

## AI body check

- In the claude.ai link the page asks Claude on the viewer's own account (`sample` capability with images).
- In the installed app (GitHub Pages) it uses the person's own Anthropic API key (Settings → Claude AI), stored only on the phone, through the bundled `anthropic-sdk.mjs`.
- Without either, the app's own rules (`ruleAssess`) still set the plan: re-entry length, accessory volume, extra cardio, steps goal, and injury swaps. Claude's answer is validated (`mergeAI`): only known exercise ids, injury swaps can't be undone, cardio can't be swapped for lifts.

## Fit90 Cloud and migration

1. On the original phone and browser, open **Settings → Backup & restore → Save backup (JSON)**. This includes workout and check-in dates, profile, and starting and progress photos.
2. In **Settings → Fit90 Cloud**, sign in with your confirmed Fit90 account. **Link this device** only after checking the email displayed. The first link compares the device and cloud copies.
3. If there is a Drive backup, use **Review Google Drive backup**. Preview overlapping changes and save either copy as JSON. Independent records and fields merge automatically. Overlapping data requires a choice.
4. Use **Verify cloud copy** and check the reported revision, workout/check-in dates and photo file count. Open History and Progress on a second browser with the same account and confirm the expected records and photos before retiring Drive backup. Identical photo bytes count as one stored file.

Offline changes are saved on the device and sync when the app next opens or reconnects. If two devices edit the same field, the app pauses upload for a choice. Sign-out hides the linked device copy until the same account signs back in. Use the app lock for added privacy on a shared device.

The existing Google Drive integration remains available during migration, including its existing automatic backup. Any JSON backup includes sensitive fitness data and photos. Keep the backup in a private location.

### Hosting

GitHub Pages serves the built root from `main`. The Fit90 Supabase project exposes a browser publishable key in a dedicated, public read-only configuration object. The photos bucket is private. User credentials, personal data and service credentials stay out of the repository.

For confirmation and reset emails, set Supabase **Authentication → URL Configuration → Site URL** to `https://rockey444.github.io/fit90-coach/`. Use that same exact URL for the allowed redirect if needed. With Supabase's default email provider, use an email belonging to the project organization. Open the email link in the browser that initiated the request.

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

The checked-in build is static. To rebuild the cloud SDK and PWA from source, use Node 22 or newer and Python 3.

```bash
npm ci
npm run build:supabase
npm test
python3 src/build_pwa.py
```

```bash
npx serve .        # or: python3 -m http.server 8080
```

Open the URL on your phone and use **Add to Home screen**.

Live: https://rockey444.github.io/fit90-coach/ (GitHub Pages from `main`, root). Any static host also works.

## Data

- Everything is saved in the browser (`localStorage`, key `fit90coach.v1`).
- When the page runs as a claude.ai artifact it also syncs to the artifact database (`days/<YYYY-MM-DD>`, `app/profile`), so Claude can read your logs and adjust the plan.
- Use **History → Back up (JSON)** to move data between devices.

## Project layout

```
src/fit90.html         THE SOURCE: edit this (also published as the claude.ai artifact)
src/fit90-cloud.mjs    account, sync and migration UI
src/supabase-sync.mjs  merge logic, revision checks and photo checksums
vendor/supabase.mjs    pinned browser SDK; rebuilt by npm run build:supabase
src/build_pwa.py       builds index.html, manifest.webmanifest and sw.js from the source
index.html             generated app page served by GitHub Pages
manifest.webmanifest   generated install settings
sw.js                  generated offline cache (versioned per build)
icons/                 app icons
demos/                 exercise photos (free-exercise-db, public domain)
```

After editing `src/fit90.html`, run `python3 src/build_pwa.py` and commit the generated files.

## Roadmap

- v2: Nutrition (calorie and protein targets, Indian meal plans, food log)
- Progress photos

## Working on this project (people or AI)
See [HANDOFF.md](HANDOFF.md): how the app is built, released and what is planned. Claude, ChatGPT/Codex or a developer can continue from there.
