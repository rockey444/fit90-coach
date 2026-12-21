# FIT90 Coach: handoff notes

Read this first if you are an AI assistant (Claude, ChatGPT/Codex, or any other) or a developer picking up this project.
**Update this file in the same commit whenever you change how the app works.**

## Home workouts — 1.19.0, 21 December 2026
The owner left the gym and trains at home with: a pair of adjustable dumbbells (blue "X", XR155; max weight unknown, so `profile.dbMax` is optional and set in Settings), an adjustable bench with a foot/leg pad, a skipping rope and an ab wheel. No barbell, machines, cables or pull-up bar.
- `WO_HOME` has the same keys as `WO` (FBA, FBB, CC, UA, LA, COND, UB, LB, TRV, REC), so phases, `planWeek`, missed-day roll-over and history names work unchanged. `woT(key,k)` picks the template for a date; `woStats` uses it and passes `home` to `rxFor` → `planEx`.
- Where you train is by date: `profile.placeLog=[[YYYY-MM-DD,"home"|"gym"],…]`, read by `placeOf(k)`/`atHome(k)`. Profiles without it are gym before `HOME_FROM` (2026-12-21) and home from then, so old gym logs keep their gym workouts. The Home | Gym switch (`placeSeg`, action `place`, Plan tab `placeCard` and Settings) adds an entry from today (tomorrow if today already has logged sets) and clears untouched pre-filled days from today on.
- Gym-only exercises have `gym:1` in `EX`. At home `planEx` maps them through `HOME_SUB` (body-check swaps, injury rules, old AI swaps) and never returns a gym exercise; the workout Swap list hides them. The AI body-check prompt lists only home exercises and the equipment.
- New EX ids: `db_squat`, `step_up`, `sl_bridge`, `db_calf`, `chest_row`, `bent_row`, `db_pullover`, `rear_fly`, `oh_tri`, `skull_db`, `bench_dip`, `hammer_curl`, `ab_wheel`, `decline_crunch`, `bench_leg_raise`, `rope`, `rope_int` (cardio interval flag `int:1`, also on `bike_int`). Demo photos from free-exercise-db, resized to 520 px like the others.
- `suggest`: at home, for dumbbell exercises, the weight never goes above `dbMax()`; at the max with all sets at the top of the range it returns `cap` (range top + 8) and asks for more reps, then slower reps; `coachTarget` lets reps climb to `cap`.

## Hold timer — 1.18.0, 7 December 2026
Timed exercises (`EX[id].t==="t"`: plank, side plank, dead bug holds…) get "▶ Start N sec hold timer" in the Up next box and a "▶ Timer" button in each not-done set row (today only). `holdStart(k,i,s)` sets the shared timer `T` with `kind:"hold"`, `start` (now + `HOLD_PREP`=3 s get-ready, short `tone()` beeps) and `target` from `holdTarget` (typed seconds, else coach target, else the low end of the range). `tick()` handles holds first: shows "Ready n", then counts UP from `start`, `beep()` once at the target (`T.hit`, timer turns green) and keeps counting. "✓ Done" (`holdDone`) logs the whole seconds into the set's `r`, ticks it and starts the normal rest (same rule as a tick); under 1 s it just cancels. Cancel = `tskip`. Holds are not sent to the service worker (`swRest` skips them), because the screen is on during a hold.

## Gym timer start fix — 1.17.1, 7 December 2026
All gym-time reads go through `gStart(d)` instead of `d.startedAt`. If `startedAt` is missing, not a number, in the future, or more than 2 h before the first done set (`firstSetAt`, from `set.at`), the first done set's time is used; with no done sets a start older than 3 h counts as not started. `fixGymStart()` runs at the top of `render()` and writes the fixed value back to today's unfinished day (and syncs it). Bug it fixes: Start workout tapped early, sets logged hours later, so the 5 h cap hid the timer at 0:00.

## Gym stopwatch — 1.12.0, 3 December 2026
Tapping Start workout on Today (or ▶ Start on the workout screen) sets `day.startedAt`; finishing sets `finishedAt`. `gymOn()` (today, started, not finished, under 5 h) drives a 1-second interval that shows "⏱ h:mm:ss in gym" in the header and the Gym time stat (`data-elapsed`). History shows the saved duration. Cancel workout clears it.

## Cardio timer — 1.11.0, 3 December 2026
Timed cardio (not mobility) gets "▶ Start N min timer" in the coach panel. It reuses the rest timer `T` with `kind:"cardio"` plus `k,i,s` (date, exercise, set). Minutes can be set before start (`CMIN`, − / +) and changed while running (−1 min / +1 min); rest timer has −15s / +15s. `cardioPause` (pause/resume keeps `T.left`), `+1 min`, `cfinish` logs the minutes done so far, Cancel = `stopTimer`. On end `cardioLog` marks the set done with the planned minutes and shows a CARDIO DONE overlay; the service worker message carries `title/body` for the lock-screen notification.

## Auto-update — 1.17.0, 4 December 2026
The service worker registration (in `build_pwa.py`, `sw_reg`) uses `updateViaCache:"none"` and calls `registration.update()` on load, when the app becomes visible again (at most every 5 min) and every 30 min. The worker already does `skipWaiting()` + `clients.claim()`, so a new build takes control at once; on `controllerchange` (only if a worker controlled the page before) the page reloads when `window.fit90CanReload()` says it is safe (no timer `T`, no body/progress check open, not on the Workout screen with a started, unfinished session, unless the app is hidden). Otherwise it retries every 20 s and when the app is hidden. The 1.14.1 place-keeping restores the screen and scroll spot and shows "Updated to x".

## Travel mode — 1.16.0, 3 December 2026
`WO.TRV` is a bodyweight-only workout (new EX ids `bw_squat`, `rev_lunge`, `glute_bridge`, `superman`, `mtn_climber`, `brisk_walk`, plus `pushup` and `plank`; demo photos from free-exercise-db added to `demos/`). A day with `day.travel=true` gets `wo:"TRV"` in `planWeek` without using one of the week's gym slots, so the planned gym workout moves to the next gym day. `travelBtn(k)` (Today hero and Workout coach box, only for today/future days with nothing logged) toggles it via action `travel`, which also clears pre-filled sets. TRV is left out of the AI body-check workout list.

## Coach targets auto-applied — 1.15.0, 3 December 2026
`coachTarget(rx,k)` turns `suggest()` into per-set `{w[], r[]}` from the last log before day k: weighted lifts keep the last session's ramp and shift it by the suggested jump (`sg.w - lastTop`), reps are +1 per set (capped at the top of the range unless already above it), or the bottom of the range after a weight jump/deload. It pre-fills new set records (`exRec`), the weight box fallback, the reps placeholder, the tick fallback and the "Up next" target, and shows a "🎯 Coach target" chip. The Coach note "Next session" lines use the same function with `addDays(k,1)`, so both match. Because it reads the last log, it is applied once and recomputed after each session; typing in a box overrides it.

## Keep place after reload — 1.14.1, 3 December 2026
The open tab was already kept in sessionStorage `fit90coach.view`. A `pagehide` handler (end of the main script) also saves `fit90coach.place` {y, v, ver, at}; on start, if it is under 5 minutes old and the same tab, the scroll spot is restored (a few retries, stopped if the user touches/scrolls) and, if the version changed, a toast says "Updated to x". `history.scrollRestoration` is manual. Settings shows `v${APP_VERSION}` as a chip at the top (`#verTop`).

## Coach review after each session — 1.14.0, 3 December 2026
`sessReview(k)` (rules-based, no AI needed) compares each logged exercise of a finished day with its previous log (`crHist`): weighted = top weight, total reps, volume (w×r), new best weight (PR) vs all earlier logs, "stuck" when top weight and reps have not grown for 3 logs; bodyweight = total reps; timed = best hold; cardio is skipped. Session volume is compared with the last finished day of the same workout. "Next session" targets reuse `suggest(rx, nextDay)`. "Focus going forward" covers consistency this week (`planWeek`), weakest muscle group (`MUSC` map), long sessions (startedAt/finishedAt), deload, and weight trend from the last two check-ins vs the goal. `crHtml(k)` renders it in the Today Coach note (latest finished session in the last 7 days, via `crLatest`; the phase note and tip stay below) and on the finished Workout screen. If `aiMode()` is set, "Ask AI coach" (`crAI`) sends the facts and stores `day.aiReview {summary, tips, model, at}` on the day record (so it syncs).

## Workout photos — 1.10.0, 3 December 2026
Up to 3 optional photos per finished session (1.13.0; `spCard`, `SP_MAX`). Since 1.13.1 the card is a 3-tile square grid: the + tile opens `spSheet(k,"")`, a bottom sheet whose labels point at the hidden Camera/Gallery inputs in the card (`spInputs`); the corner ✕ (`sprm`) removes. Since 1.13.2 tapping a photo opens `spView(k,i)`, a full-screen viewer appended to body with Retake / Gallery labels (same hidden inputs) and Remove. Stored on the device in IndexedDB `fit90-session-photos` (store `p`, key = date, `{k, imgs:[…]}`; older records with a single `img` are read as one photo) and cached in `SPC[k]` as an array; the day record gets `photoAt` and `photos` (count). Shown in History rows and a Progress "Workout photos" card; the progress check can use the latest one (last 14 days) as its Front photo. Not in cloud sync or JSON backups yet.

## Rest-over alert — 1.9.1, 3 December 2026
On rest end the page shows a full-screen REST OVER overlay with a louder alarm and long vibration. If rest alerts are on, `startTimer` also posts `{t:"rest",end}` to the service worker (`swRest`); the worker waits with `event.waitUntil` and shows a `requireInteraction` notification unless a FIT90 window is visible and focused. `stopTimer` sends `restcancel`. Limits: a web app can't guarantee lock-screen timing (Android battery saver can delay or kill the worker; iOS needs the app on the Home Screen). Exact alarms need the planned native Android app (AlarmManager / foreground notification) or server push.

## Google-only sign-in rollout — 2 December 2026

**1.9.0 (Claude), owner decision:** "No Drive sync in this app; Google login only for authentication." `GD.on()` now always returns false, so automatic Drive backups, the Google account & backup card, Drive nudges and the setup Drive sign-in are gone. Nothing was deleted: device data and the files already in Drive stay. A one-time "Import old Google Drive backup" button remains in the signed-in Fit90 Cloud card (uses the old GIS client only on tap). Local backup file export/import is unchanged.

**1.8.2 (Claude):** the Fit90 Cloud card now shows **Continue with Google** first (`signInWithOAuth`, provider `google`, PKCE, `redirectTo` = app URL). Email/password stays inside a "Use email and password instead" disclosure until Google is verified. Before redirecting, the app reads `/auth/v1/settings`; if `external.google` is false it shows "Google sign-in is not switched on in Fit90 Cloud yet" instead of sending the user to an error page. Drive backup controls were not removed (migration still pending). Owner setup still needed: Fit90-only Google OAuth web client (redirect `https://arowefxmfbxnknrijmzh.supabase.co/auth/v1/callback`), Supabase Google provider on, Site URL and redirect URL `https://rockey444.github.io/fit90-coach/`.

The owner requested one Google sign-in button for Fit90 Cloud and removal of the Google Drive backup controls. Existing backups and device data must be preserved. The live Fit90 Auth settings currently report Google disabled. Prepare and test the Google-only release before switching production. A Fit90-specific Google web OAuth client, its callback and the Supabase return URL must be configured by an authorized administrator. Keep the client secret in the provider settings. The old Drive client is shared with another app and must not be changed. Real migration is still pending.

## Current migration status — 1.8.0 review, 2 December 2026

**Hold the owner's migration and retain every Drive backup.** This review supersedes the migration next step in the deployment checkpoint below. The running release is 1.8.0, reviewed at `21d297a`.

| Priority | Finding | Fix and regression check |
|---|---|---|
| High | A PIN reset removes the local records and account link but leaves the previous sync baseline in IndexedDB. Relinking the same account then publishes the empty device as a deletion. The browser test lost its synced workout, profile fields and both photo references. The photo object still existed in Storage. Clearing storage also removed an unrelated same-origin test key. | Scope reset to Fit90 keys, invalidate the baseline as part of reset and restore existing cloud data when relinking an empty device. Verify from a second client that reset preserved all prior records and photo references. |
| High | The legacy Drive restore on an unlinked device skips reading the Drive photo file when any starting photo already exists locally. The scheduled backup then replaced the Drive file with the incomplete local set. The visible JSON backups contain profile and day data only. | Read and reconcile every starting and progress photo slot, resolve overlapping changes and verify the result before resuming automatic writes. Cover failed photo downloads as well as disjoint local and Drive photos. |
| High | When device storage is full, the local write fails but Settings reports success. Reload lost the edit in an offline browser test. Workout completion uses the same unchecked save, and progress-check success can replace a photo-save error. | Propagate write failures, keep unsaved input available and show success only after the required data is durable. Test workouts, settings and photos with offline quota failures. |
| Medium | Manual verification on a fresh account reports a verified revision even when the database has no row. | Require a persisted revision for successful readback. Show a distinct empty-account state and keep personal migration pending until independently compared with the source. |
| Medium | Editing a profile name retried the upload of an existing photo. The sync path uploads all locally available objects referenced in the new state, including those already in the remote manifest. | Transfer only newly required objects on ordinary changes. Retain explicit integrity verification. Include a workout-only edit in the regression test. |

Two further source-review findings need attention. Photo onboarding should describe automatic private cloud sync and name the selected AI provider. Imported progress-check fields need type validation and safe text rendering in the history view.

All five repository tests passed and the PWA rebuilt byte-for-byte. The additional checks used isolated mobile Chromium with synthetic local data and simulated Auth, Storage and Drive responses. A read-only inspection of the live Fit90 project confirmed that state-table RLS is enabled and the photo bucket is private. No owner records or real backup files were used in these checks. This checkpoint changes documentation only. After the high-priority fixes, repeat the regression checks, then verify the owner's records and photos on the original installation and a second device before retiring Drive.

## What it is
A personal gym coach web app for one user (owner: rockey444). Goal: lose belly fat, then get lean with some muscle.
It plans each gym day, prescribes sets/reps/weight with automatic progression, runs a rest timer, tracks a weekly
check-in (weight, waist, energy, notes) and shows progress. An optional AI (Claude or ChatGPT) reads body photos and
measurements to set up and later tune the plan.

- Live app (installable PWA): https://rockey444.github.io/fit90-coach/ (GitHub Pages, branch `main`, folder `/`)
- The same source file is also published as a claude.ai artifact (private to the owner).
- The owner talks in Hindi/Hinglish. Keep the app's own text in short, simple English.

## Files
| Path | What |
|---|---|
| `src/fit90.html` | Main HTML, CSS and vanilla JS (no framework, no build step besides the script below). |
| `src/build_pwa.py` | Builds `index.html`, `sw.js`, `manifest.webmanifest` from the source. Sets `window.__PWA=true` and the Google OAuth client id. |
| `src/fit90-cloud.mjs`, `src/supabase-sync.mjs` | Installed PWA account/sync controller and validated state/photo adapter. |
| `vendor/supabase.mjs` | Pinned SDK browser bundle. Build with `npm ci && npm run build:supabase`. |
| `index.html`, `sw.js`, `manifest.webmanifest` | Generated. Never edit by hand; run the build. |
| `anthropic-sdk.mjs` | Bundled Anthropic JS SDK, loaded only when a Claude API key is used in the installed app. |
| `demos/` | Exercise start/end photos (public domain, free-exercise-db). |
| `icons/` | App icons. |

## Workflow for every change
1. Edit `src/fit90.html`.
2. Bump `APP_VERSION` (and `APP_BUILD`) near the top and add a new first entry to `CHANGELOG` (plain-language items). The owner wants this on **every** release.
3. Update `Current: **x.y.z**` in `README.md`, and this file if behaviour changed.
4. `python3 src/build_pwa.py`
5. Test in a browser (e.g. `python3 -m http.server` in the repo root, then open `/index.html`). No console errors.
6. Commit and push to `main`. GitHub Pages deploys in about a minute; the app shows an Update button when it sees a new version.

## How the code is organised (search for these section headers in `src/fit90.html`)
- `VERSION`: `APP_VERSION`, `CHANGELOG`.
- `EXERCISE LIBRARY`: `EX` (id → name, type w/bw/t/c, cues, alternatives), `MUS` (muscles), `DEMO` (photo names).
- `WORKOUTS`: `WO` templates (Full Body A/B, Cardio+Core, Upper A/B, Lower A/B, Conditioning, Active Recovery).
  `PH_BASE` phases; `buildPhases(days,re,endW)` makes the program for 90 / 120 / ongoing (`programDays` 0).
  After the program (or week 12 when ongoing) `cyclePhase()` repeats 6-week cycles forever: 2 build, 3 push, 1 easy.
- `STATE + STORAGE`: everything lives in `S={profile,days}` in localStorage `fit90coach.v1`. `days[YYYY-MM-DD]` holds the workout log and `ci` (check-in).
- `PROGRAM LOGIC`: `progWeek`, `progDay`, `phaseOf`, `planWeek` (missed workouts roll forward), off days
  (`defaultOff`/`offDays`: 0-5 weekday, -1 none = 6 gym days, -2 decide later = first skipped day is the off day),
  `rxFor` (applies phase, body-check swaps/avoid, volume, cardio and goal `fat`/`recomp`), `suggest` (double progression).
- `UNITS`: lengths are stored in cm; `unitL/toU/toCm` convert for display.
- `BODY CHECK`: `ruleAssess` (rules: BMI, waist-to-height, Navy body fat, injury swaps in `LIMIT_RULES`), `aiPrompt`, `mergeAI` (validates AI JSON; injury swaps can't be overridden). Result in `profile.assess`.
- AI provider: `aiMode`, `aiProv`, `aiText` (installed app: Claude via `anthropic-sdk.mjs` or OpenAI Chat Completions via `fetch`), `SAMPLE` (inside the claude.ai artifact the page uses `window.claude.use("sample")`, no key needed).
- `PROGRESS CHECK`: `PC` overlay, `pcRule` (number-only check), `pcPrompt`/`pcMerge`/`pcAI` (AI compares start vs now photos), `pcApply` (changes the plan, keeps injury rules), `pcSave`, `pcUndo`. History in `profile.checks` (last 24; only the newest keeps `prev` for undo).
- `SETUP / BODY CHECK WIZARD`: `OB` overlay, `obNew/obRead/obHtml/obFinish`.
- `GOOGLE SIGN-IN + DRIVE BACKUP` (installed app only): Google Identity Services token flow; backup JSON in the hidden app folder plus visible copies in a "FIT90 Coach" folder of the owner's Drive. Photos in a separate file.
- `EVENTS`: one click handler and one change handler switch on `data-a`. Android back button: any tab → Today → exit; overlays step back.

## Local-only data (never synced to the shared artifact database)
- Photos: localStorage `fit90coach.photos` = `{front,side,back,at, pc:{...}}` (start set + latest progress set; the one before it is kept only on this phone in `fit90coach.photosPrev`, 1000px JPEG). The progress check AI compares NOW with LAST (pc) and START. Backed up to the owner's own Drive.
- API keys: `fit90coach.apiKey` (Claude), `fit90coach.oaKey` (OpenAI); models `fit90coach.model`, `fit90coach.oaModel`; provider `fit90coach.provider`.
- **Never commit keys or personal data.** The Google OAuth client id in `build_pwa.py` is public by design.

## Planned / ideas not built yet
- v2: nutrition (calories, protein tracking).
- Native Android app (Capacitor + Health Connect) to read steps from the watch/phone automatically. A web app can't read Health Connect.
- Own OAuth consent-screen name for FIT90 (it currently shares the owner's other app's client).

## Rules the owner cares about
- Version bump + changelog on every change.
- Small inline toggles (e.g. cm | in) instead of big buttons.
- Back button: anywhere → Today → exit.
- Weekly check-in, not daily. No sleep/steps logging.
- Required fields marked with *; setup never blocks silently.

## AI work log — 2026-12-02
- Owner requires every AI assistant (ChatGPT, Claude, Codex or others) to persist work and handoff notes in GitHub, not only in chat. Read this file and AGENTS.md before work; update this log after each meaningful milestone, including partial work, changed files, commits, tests, blockers and next steps. Distinguish verified results from plans. Never commit personal records, tokens or secrets (public repository).
- Supabase migration requested: replace Google Drive backup with Supabase only after existing data migration and sync are verified. Keep offline functionality and current workout engine/UI. Use a separate Fit90 project, never modify kharcha-book.
- Completed: Supabase project fit90-coach created in Mumbai (ap-south-1); creation cost quoted USD 0/month; returned ACTIVE_HEALTHY. No schema, auth, storage, or application code changes yet.
- Pending: inspect current source, implement authenticated per-user storage with RLS and private photo storage, offline-safe sync/conflict handling, migration from existing local/Drive data, test with real device and verify records/photos, then remove Drive integration and rebuild PWA. Preserve export/recovery path. Do not claim migration is complete before verification.
- Blocker: existing browser-local records and photos cannot be verified through GitHub alone; owner/device participation may be needed. Do not delete backups prematurely. Free tier only; ask before any paid resource.

### Data classification — owner decision (2026-12-02)
Public GitHub holds source code, non-sensitive development logs and handoff instructions. Sensitive non-secret project notes and personal app records may be stored in the dedicated Fit90 Supabase project, with authenticated access, least privilege, RLS and private storage as appropriate. Do not put API keys in handoff notes or ordinary database tables; use dedicated server-side secret management if needed and authorized. Never copy private notes into public commits. Private handoff storage is planned, not implemented; verify access controls before writing sensitive content. Other AI assistants need authorized Supabase access to read private notes.

### Backend foundation milestone — 2026-12-02
Applied Supabase migration `fit90_private_backend_foundation` successfully. SQL saved at `supabase/schema/fit90_private_backend_foundation.sql` (schema reference, already applied; do not blindly rerun). Created public.fit90_state (one JSON state per auth user, revision for future optimistic concurrency), fit90_private.project_notes (admin-only schema, no app-user policies or grants), and private fit90-photos bucket (5 MiB/image, user-ID folder ownership policies). Verified RLS flags, anon read denied for both tables, authenticated read denied for notes, private bucket and eight ownership policies. Security advisor reported one intentional informational no-policy finding for admin-only notes. No real user data stored; end-to-end two-user tests still pending. No frontend code or app release changed. Next: authentication UI, safe revision-checked sync, private photo uploads, local/Drive migration with explicit verification, then remove Drive backup. Supabase changelog markdown unavailable in this session; consulted connector docs. Keep current backup intact.

### Frontend staging milestone
Created branch `feature/supabase-sync` and `src/supabase-sync.mjs` (commit f42fd641e8b8697bf733905d697b489f93e657c8). Adapter accepts an authenticated Supabase client, reads owner state and uses conditional revision updates or first insert; refuses account changes and stale writes. Not wired into app, not tested, not deployed. Next: pin client dependency, login UI, explicit local account binding and migration preview, nested data validation, conflict resolution, offline queue, photo migration, browser and two-user tests, build/version bump and release. Existing Drive backup remains intact.

### Work Mode checkpoint — repository and migration plan
- Read the live main-branch app, build, handoff and agent instructions, plus the staged revision adapter on `feature/supabase-sync`. GitHub Pages serves the generated app from `main`.
- Rechecked the Mumbai Fit90 backend before making changes. The private photo bucket exists, and there were zero Auth users, state rows and photo objects. The earlier backend schema is applied. No other Supabase project is in scope.
- Keep Google Drive and local data available during the rollout. The production migration must be initiated on the original browser or by the owner from a Drive backup, then verified by reading back the cloud state and photo checksums. Synthetic verification is a separate release test.
- The implementation uses an explicit account link, revision checks, a saved common ancestor for merges, and immutable per-account photo objects. Conflicts require a choice, and independent edits merge automatically.

### Work Mode checkpoint — cloud rollout implementation
- Connected the installed PWA to the existing Fit90 project. Implemented email/password Auth with PKCE, an explicit account-to-device link, account-bound offline data, automatic reconnect, three-way merges, conflict choices with JSON export, read-only Drive preview/import, and byte-level readback checks for private photos. The Claude artifact retains its existing account sync.
- Applied `fit90_sync_revision_and_config`. The database now controls the revision and timestamp. A separate, public configuration bucket exposes only the browser publishable key. The user photos bucket remains private. Committed SQL references contain no keys. The temporary config upload authorization was removed.
- Rebuilt version 1.8.0 with an offline app shell that includes cloud modules and deletes only Fit90's own stale caches. JSON export includes photos. Removed two older, unreferenced screenshots with personal details from the current release tree. Existing Git history was preserved.
- Verified five unit tests and password login for two synthetic accounts. Continue end-to-end testing before publishing. The Dashboard requires an authenticated administrator to verify the Auth Site URL. Email delivery and redirects require a real inbox test. No owner's profile, workouts or photos have been migrated. Retain the Google Drive integration and every existing backup until the owner verifies migration.

### Work Mode checkpoint — release validation
- Live Supabase checks used two synthetic accounts and verified password sign-in, owner-only state and photo reads/writes, denial for anonymous/cross-account callers, and one winner from two concurrent writes at the same revision. The database increments revisions and clients cannot set or delete the revision row directly. The follow-up migration `fit90_immutable_photo_objects` removes in-place photo updates.
- Five unit tests passed. A 393 px Android-emulated Chromium workflow with controlled Auth, Drive and Storage fixtures passed sign-in/link, import and checksum readback, mobile layout and standalone manifest/service-worker checks, offline save/reload/reconnect, a concurrent edit conflict, new-browser restore, sign-out isolation, and the PKCE reset callback with a second app tab open. The sandbox could not finish the fully networked browser run because its Supabase network requests failed. Physical Android installation and real email delivery were outside those checks.
- An accessible Google Drive folder named FIT90 Coach had no visible files at inspection time. The hidden appDataFolder has to be accessed from the app through the owner's Google sign-in. Existing browser-local data and Drive were left in place. The real migration requires the owner's account and original device. Record only verification counts and outcomes here, never records, photos, emails, or credentials.
- To finish the owner rollout, verify the Site URL in the Fit90 Supabase Auth dashboard, confirm the email flow, link the original installation, reconcile any Drive copy, and compare the verified cloud copy with the original and a second browser. Remove the backup integration in a later version only after that verification. Keep backup files as recovery copies.
- Release 1.8.0 is prepared for GitHub Pages from `main`. Confirm the deployed version and service-worker assets after the ref update.

### Work Mode checkpoint — GitHub release
- Released the tested Fit90 1.8.0 source and generated PWA as commit `b71d3fdbf46009298cde3f598caee0d620a3fc58` on `main`. This checkpoint triggers the Pages build. Check that the public app and its service worker match the release.
- Live follow-up checks verified session ownership, rejection of an invalid password, and denial of in-place private photo replacement. Deleted only the temporary synthetic Auth accounts, state and photo fixtures, then confirmed all three were gone. The read-only public browser configuration remains present.
- Keep the Google Drive recovery path until the owner's original data and photos are confirmed from the new account. Use Settings → Fit90 Cloud → Verify cloud copy and compare History and Progress on a second device.

### Work Mode checkpoint — deployment verified
- GitHub Pages serves version 1.8.0 at https://rockey444.github.io/fit90-coach/. The live HTML, manifest, service worker, both cloud modules and browser SDK matched the tested build byte for byte. A fresh Chrome session rendered Fit90 Cloud sign-in and the existing Drive recovery option.
- Next required owner milestone: verify the Auth Site URL from an authenticated Supabase dashboard, then link and verify the original device with the real account. Personal migration, a real confirmation/reset email, and installation on the owner's Android phone are pending. Google Drive backup remains available.
