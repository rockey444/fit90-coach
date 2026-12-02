import {createClient} from "../vendor/supabase.mjs";
import {
  createFit90Sync, emptySnapshot, equal, mergeSnapshots, RevisionConflict, validatedPhotos, validatedState
} from "./supabase-sync.mjs";

const URL = "https://arowefxmfbxnknrijmzh.supabase.co";
const CONFIG = URL + "/storage/v1/object/public/fit90-client-config/browser.json";
const OWNER = "fit90coach.cloudOwner";
const SESSION = "fit90coach.cloudSession";
const KEY = "fit90coach.cloudBrowserKey";

function cloudDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("fit90-cloud", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("sync");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function stored(db, key, value) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("sync", value === undefined ? "readonly" : "readwrite");
    const store = tx.objectStore("sync");
    const request = value === undefined ? store.get(key) : store.put(value, key);
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error);
    tx.onerror = () => reject(tx.error);
  });
}

async function browserKey() {
  const cached = localStorage.getItem(KEY);
  if (/^sb_publishable_[\w-]+$/.test(cached || "")) return cached;
  const response = await fetch(CONFIG, {signal: AbortSignal.timeout(10000), cache: "no-store"});
  if (!response.ok) throw new Error("Fit90 Cloud is unavailable.");
  const {publishableKey} = await response.json();
  if (!/^sb_publishable_[\w-]+$/.test(publishableKey || "")) throw new Error("Invalid Fit90 Cloud setup.");
  localStorage.setItem(KEY, publishableKey);
  return publishableKey;
}

export function attachCloud(app) {
  let owner = localStorage.getItem(OWNER);
  let session = null, client, db, api, connection, working = false, busy = false, recovery = false;
  let timer, notice = "", fault = false, conflict, drivePreview, checked, lastRevision, paused = false;
  const prefix = "fit90-cloud-";
  const blocked = () => !!owner && session?.user.id !== owner;
  const linked = () => !paused && !!owner && session?.user.id === owner;
  const panel = text => '<section class="card"><h3>Fit90 Cloud</h3>' + text + '</section>';
  const button = (action, title) => '<button class="btn sm" type="button" data-a="' + prefix + action + '">' + title + '</button>';
  const err = value => app.escape(value);
  const msg = () => '<p class="small' + (fault ? ' warn' : ' muted') + '" aria-live="polite">' + err(notice) + '</p>';

  function show(text, isError = false) {
    notice = text;
    fault = isError;
    app.label();
    app.repaint();
  }

  function label() {
    if (!owner) return false;
    app.status(fault ? "err" : checked && !busy ? "ok" : "local",
      blocked() ? "Sign in to Fit90 Cloud" : notice || "Saved on this device");
    return true;
  }

  function card() {
    if (recovery) return panel('<form data-fit90-auth="password"><label class="f">New password' +
      '<input name="password" type="password" autocomplete="new-password" minlength="12" required></label>' +
      '<button class="btn primary">Save new password</button></form>' + msg());
    if (!session) return panel('<p class="small muted">Sign in to sync your workouts, profile and private photos.</p>' +
      '<button class="btn primary block" type="button" data-a="' + prefix + 'google">Continue with Google</button>' + msg() +
      '<details><summary>Use email and password instead</summary><div class="in">' +
      '<form data-fit90-auth="signin"><label class="f">Email<input name="email" type="email" autocomplete="email" required></label>' +
      '<label class="f">Password<input name="password" type="password" autocomplete="current-password" required></label>' +
      '<div class="row"><button class="btn sm primary" value="signin">Sign in</button>' +
      (owner ? '' : '<button class="btn sm" value="signup">Create account</button>') +
      '<button class="btn sm ghost" value="reset" formnovalidate>Reset password</button></div></form></div></details>');
    if (!linked()) return panel('<p class="small">Signed in as <b>' + err(session.user.email) + '</b>.</p>' +
      '<p class="small muted">' + (owner
        ? 'This browser is linked to another Fit90 account. Sign out and use the original account.'
        : 'Link this device to reconcile its local Fit90 data with this account. Check the email above before continuing.') +
      '</p><div class="row">' + (owner ? '' : button("link", "Link this device")) +
      button("signout", "Sign out") + '</div>' + msg());
    const incoming = conflict || drivePreview;
    const decisions = incoming ? '<div class="confirm"><b>' +
      (conflict ? 'Sync needs your choice' : 'Review Drive import') +
      '</b><p class="small">' + (incoming.conflicts.length
        ? 'Changes overlap in ' + incoming.conflicts.length + ' field(s). Independent changes are kept whichever version you choose.'
        : 'Fit90 can merge this backup into the data on your device.') + '</p>' +
      (incoming.conflicts.length ? '<ul class="small">' + incoming.conflicts.slice(0, 8)
        .map(path => '<li>' + err(path.join(" › ")) + '</li>').join("") + '</ul>' : '') +
      '<div class="row">' +
      (incoming.conflicts.length
        ? button("keep-local", "Keep device changes") + button("keep-incoming", conflict ? "Keep cloud changes" : "Keep Drive changes")
        : button("keep-local", "Import and verify")) +
      button("export-incoming", "Save incoming copy") + button("export-device", "Save this device's copy") +
      (drivePreview && !conflict ? button("cancel-drive", "Cancel import") : '') + '</div></div>' : '';
    const verified = checked
      ? '<p class="small muted">Verified cloud revision ' + checked.revision + ' · ' + checked.days +
        ' workout/check-in date(s) · ' + checked.photos + ' photo file(s).</p>'
      : '';
    return panel('<p class="small">Signed in as <b>' + err(session.user.email) + '</b>.</p>' + msg() + verified + decisions +
      '<div class="row">' + button("sync", "Sync now") + button("verify", "Verify cloud copy") +
      (app.canDrive() ? button("drive", "Import old Google Drive backup") : '') +
      button("signout", "Sign out") + '</div>');
  }

  async function connect() {
    if (api) return;
    if (connection) return connection;
    connection = (async () => {
      const key = await browserKey();
      db = await cloudDB();
      client = createClient(URL, key, {auth: {storageKey: SESSION, flowType: "pkce"}});
      client.auth.onAuthStateChange((event, next) => {
        session = next;
        if (event === "SIGNED_OUT") {
          conflict = drivePreview = checked = undefined;
          notice = "";
          fault = recovery = false;
          app.hideDrafts();
        }
        if (event === "PASSWORD_RECOVERY") recovery = true;
        if (["SIGNED_IN", "SIGNED_OUT", "PASSWORD_RECOVERY"].includes(event)) {
          setTimeout(() => {
            app.label();
            app.repaint();
            if (!recovery) schedule(100);
          }, 0);
        }
      });
      const current = await client.auth.getSession();
      session = current.data.session;
      if (!session && !navigator.onLine && owner) {
        try {
          const cached = JSON.parse(localStorage.getItem(SESSION));
          if (cached?.user?.id === owner) session = cached;
        } catch {}
      }
      api = createFit90Sync(client);
    })().finally(() => { connection = undefined; });
    return connection;
  }

  function schedule(delay = 900) {
    if (!linked() || recovery) return;
    clearTimeout(timer);
    timer = setTimeout(() => sync(), delay);
  }

  function changed() {
    checked = undefined;
    if (!linked()) return;
    notice = "Saved on this device · sync pending";
    fault = false;
    app.label();
    schedule();
  }

  async function sync({verify = false, choice, expected} = {}) {
    if (!linked() || recovery || busy || (drivePreview && !conflict)) return;
    const userId = owner;
    const sameOwner = () => linked() && owner === userId && !recovery;
    if (!navigator.onLine) {
      show("Offline · saved on this device");
      return;
    }
    busy = true;
    try {
      await api.verifyOwner(userId);
      const baseRow = await stored(db, userId);
      for (let attempt = 0; attempt < 3; attempt++) {
        if (!sameOwner()) return;
        const here = app.snapshot();
        const prepared = await api.prepare(here);
        const remote = await api.read(userId);
        const remoteState = remote?.state || emptySnapshot();
        const merge = mergeSnapshots(baseRow?.state || emptySnapshot(), prepared.state, remoteState, choice);
        if (merge.conflicts.length && (!choice || !expected || !equal(expected.here, prepared.state) ||
            expected.revision !== (remote?.revision ?? null))) {
          conflict = {here: prepared.state, revision: remote?.revision ?? null, remote: remoteState, conflicts: merge.conflicts};
          show("Sync paused · review overlapping changes", true);
          return;
        }
        conflict = undefined;
        const candidate = merge.snapshot;
        const changedInCloud = !equal(candidate, remoteState);
        const reconciled = equal(candidate, prepared.state) ? null : {
          ...validatedState(candidate),
          photos: await api.restorePhotos(userId, candidate.photos || {}, prepared.files)
        };
        if (!sameOwner()) return;
        if (!equal(here, app.snapshot())) continue;
        let revision = remote?.revision ?? null;
        if (changedInCloud) {
          const objects = new Set(["front", "side", "back"].flatMap(slot =>
            [candidate.photos?.[slot], candidate.photos?.pc?.[slot]]).filter(Boolean));
          await Promise.all([...prepared.files].filter(([name]) => objects.has(name))
            .map(([name, blob]) => api.upload(userId, name, blob)));
          if (!sameOwner()) return;
          if (!equal(here, app.snapshot())) continue;
          try {
            revision = await api.write(candidate, revision, userId);
          } catch (error) {
            if (error instanceof RevisionConflict) continue;
            throw error;
          }
        }
        const firstUpload = (!baseRow || baseRow.revision == null) && revision !== null;
        if (checked && checked.revision !== revision) checked = undefined;
        if (verify || firstUpload) {
          const confirmed = await api.read(userId);
          if ((confirmed?.revision ?? null) !== revision ||
              !equal(confirmed?.state || emptySnapshot(), candidate)) {
            throw new Error("Cloud data changed during verification. Sync and verify again.");
          }
          const photos = await api.verifyPhotos(userId, candidate.photos || {});
          checked = {revision: revision ?? "—", days: Object.keys(candidate.days).length, photos};
        }
        if (!sameOwner()) return;
        if (!equal(here, app.snapshot())) {
          checked = undefined;
          continue;
        }
        if (reconciled) app.apply(reconciled);
        await stored(db, userId, {revision, state: candidate});
        const update = changedInCloud || reconciled || verify || firstUpload || revision !== lastRevision;
        lastRevision = revision;
        if (update || fault || !notice || notice.includes("pending") || notice.startsWith("Offline")) {
          show(checked ? "Cloud copy verified" : revision !== null ? "Synced to Fit90 Cloud" : "Ready to sync");
        }
        return;
      }
      schedule(1000);
      show("Sync will retry · saved on this device");
    } catch (error) {
      if (sameOwner()) show(navigator.onLine
        ? (error.message || "Sync paused. Your device copy is still here.")
        : "Offline · saved on this device", navigator.onLine);
    } finally {
      busy = false;
      app.label();
    }
  }

  const redirectTo = () => location.origin + location.pathname.replace(/index\.html$/, "");

  document.addEventListener("submit", async event => {
    const form = event.target;
    if (!form.dataset.fit90Auth || paused) return;
    event.preventDefault();
    if (working) return;
    const fields = new FormData(form);
    const email = String(fields.get("email") || "").trim();
    const password = String(fields.get("password") || "");
    const action = form.dataset.fit90Auth === "password" ? "password" : event.submitter?.value || "signin";
    working = true;
    try {
      await connect();
      let result, message;
      if (action === "password") {
        if (!recovery || !session) throw new Error("Open the password reset link first.");
        result = await client.auth.updateUser({password});
        message = "Password updated.";
      } else if (action === "reset") {
        if (!email || !form.elements.email.checkValidity()) throw new Error("Enter your Fit90 account email.");
        result = await client.auth.resetPasswordForEmail(email, {redirectTo: redirectTo()});
        message = "If that account exists, open the reset link in this browser.";
      } else if (action === "signup") {
        if (password.length < 12) throw new Error("Use at least 12 characters for your password.");
        result = await client.auth.signUp({email, password, options: {emailRedirectTo: redirectTo()}});
        message = result.data.session ? "Account created." : "Open the confirmation link in this browser, or sign in if already confirmed.";
      } else {
        result = await client.auth.signInWithPassword({email, password});
        message = "Signed in.";
      }
      if (result.error) throw result.error;
      if (action === "password") {
        recovery = false;
        schedule();
      }
      form.reset();
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      show(message);
    } catch (error) {
      show(error.message || "Fit90 couldn't sign you in.", true);
      const status = form.parentElement?.querySelector("[aria-live]");
      if (status) status.textContent = notice;
    } finally {
      working = false;
    }
  });

  async function action(name) {
    if (working || paused) return;
    working = true;
    try {
      await connect();
      if (name === "google") {
        if (session) return;
        // Google must be switched on in the Fit90 Supabase project (Authentication → Providers → Google)
        const key = await browserKey();
        const settings = await fetch(URL + "/auth/v1/settings", {headers: {apikey: key}, signal: AbortSignal.timeout(10000)})
          .then(r => r.ok ? r.json() : null).catch(() => null);
        if (settings && !settings.external?.google)
          throw new Error("Google sign-in is not switched on in Fit90 Cloud yet. Use email and password for now.");
        show("Opening Google…");
        const {error} = await client.auth.signInWithOAuth({provider: "google", options: {redirectTo: redirectTo()}});
        if (error) throw error;
        return;
      } else if (name === "signout") {
        const {error} = await client.auth.signOut({scope: "local"});
        if (error) throw error;
        session = null;
        clearTimeout(timer);
        show("Signed out. Your saved device copy is here when you sign back in.");
      } else if (name === "link") {
        if (!session || owner) return;
        const id = session.user.id;
        await api.verifyOwner(id);
        if (session?.user.id !== id || localStorage.getItem(OWNER)) return;
        localStorage.setItem(OWNER, id);
        owner = id;
        app.hideDrafts();
        show("Device linked. Checking cloud data…");
        await sync({verify: true});
      } else if (name === "sync" || name === "verify") {
        await sync({verify: name === "verify"});
      } else if (name === "export-device" && linked()) {
        await app.exportSnapshot(app.snapshot(), "device");
      } else if (name === "drive" && linked()) {
        if (conflict) throw new Error("Resolve the cloud sync conflict before importing from Drive.");
        const incoming = await app.readDrive();
        if (!linked()) return;
        const source = {...validatedState(incoming), photos: validatedPhotos(incoming.photos)};
        const here = app.snapshot();
        drivePreview = {here, source, ...mergeSnapshots(emptySnapshot(), here, source)};
        show("Review the Drive backup before importing.");
      } else if (name === "cancel-drive") {
        drivePreview = undefined;
        changed();
        app.repaint();
      } else if (name === "export-incoming" && linked()) {
        if (conflict) {
          const remote = conflict.remote;
          const photos = await api.restorePhotos(owner, remote.photos || {});
          if (linked()) await app.exportSnapshot({...validatedState(remote), photos}, "cloud");
        } else if (drivePreview) await app.exportSnapshot(drivePreview.source, "drive");
      } else if ((name === "keep-local" || name === "keep-incoming") && linked()) {
        const choice = name === "keep-local" ? "local" : "cloud";
        if (conflict) await sync({verify: true, choice, expected: conflict});
        else if (drivePreview) {
          const here = app.snapshot();
          if (!equal(here, drivePreview.here)) {
            const {source} = drivePreview;
            drivePreview = {here, source, ...mergeSnapshots(emptySnapshot(), here, source)};
            show("Device data changed. Review the import again.", true);
            return;
          }
          app.apply(mergeSnapshots(emptySnapshot(), here, drivePreview.source, choice).snapshot);
          drivePreview = undefined;
          app.driveImported();
          changed();
          await sync({verify: true});
        }
      }
    } catch (error) {
      show(error.message || "Fit90 couldn't complete that action.", true);
    } finally {
      working = false;
    }
  }

  window.addEventListener("online", () => schedule(100));
  window.addEventListener("offline", () => {
    if (linked()) show("Offline · saved on this device");
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") schedule(100);
  });
  setInterval(() => {
    if (document.visibilityState === "visible") schedule(100);
  }, 45000);
  connect().then(() => {
    app.label();
    app.repaint();
    schedule(100);
  }).catch(() => {
    if (owner) show("Connect to the internet to access this Fit90 account.", true);
  });
  const pause = () => {
    paused = true;
    clearTimeout(timer);
  };
  return {action, blocked, card, changed, label, linked, pause, recovery: () => recovery};
}
