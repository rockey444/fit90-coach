// Only app data belongs in this snapshot. The auth session and AI keys use separate storage.
const record = value => value !== null && typeof value === "object" && !Array.isArray(value);
const PHOTO_KEYS = new Set(["front", "side", "back", "at", "pc"]);
const MIME = {jpeg: "jpg", png: "png", webp: "webp"};
const objectName = /^[a-f0-9]{64}\.(jpg|png|webp)$/;

export function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (!record(value)) return value;
  return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
}

export const equal = (a, b) => JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));

function safeJSON(value) {
  if (!value || typeof value !== "object") return true;
  return Object.entries(value).every(([key, child]) =>
    !["__proto__", "prototype", "constructor"].includes(key) &&
    !/^(apiKey|oaKey|service_role|access_token|refresh_token)$/i.test(key) && safeJSON(child));
}

export function validatedState(snapshot) {
  if (!record(snapshot?.profile) || !record(snapshot.days) || !safeJSON(snapshot.profile) ||
      !safeJSON(snapshot.days) || Object.entries(snapshot.days).some(([key, day]) =>
        !/^\d{4}-\d{2}-\d{2}$/.test(key) || !record(day) || (day.ex != null &&
          (!record(day.ex) || Object.entries(day.ex).some(([index, ex]) =>
            !/^\d+$/.test(index) || !record(ex) || !Array.isArray(ex.sets) || !ex.sets.every(record))))) ||
      (snapshot.profile.start != null && !/^\d{4}-\d{2}-\d{2}$/.test(snapshot.profile.start)) ||
      (snapshot.profile.offDays != null && !record(snapshot.profile.offDays))) {
    throw new Error("Fit90 couldn't read that profile or workout log.");
  }
  return {profile: snapshot.profile, days: snapshot.days};
}

function mapPhotos(photos, project, depth = 0) {
  if (!record(photos)) throw new Error("Fit90 couldn't read that photo collection.");
  return Object.fromEntries(Object.entries(photos).map(([key, value]) => {
    if (!PHOTO_KEYS.has(key) || (depth && key === "pc")) throw new Error("Unknown Fit90 photo field.");
    if (key === "pc") return [key, mapPhotos(value, project, depth + 1)];
    if (key === "at" && Number.isFinite(value)) return [key, value];
    if (key === "at" || typeof value !== "string") throw new Error("Invalid Fit90 photo.");
    return [key, project(value)];
  }));
}

export function validatedPhotos(photos) {
  return mapPhotos(photos, value => {
    if (!/^data:image\/(jpeg|png|webp);base64,[a-z0-9+/]+={0,2}$/i.test(value)) {
      throw new Error("Fit90 can import JPEG, PNG, or WebP photos.");
    }
    return value;
  });
}

export const emptySnapshot = () => ({profile: {}, days: {}, photos: {}});

// Merge independent edits. Deleting an edited item or changing the same field on both
// devices requires a decision. Treat arrays as one field to preserve their order.
export function mergeSnapshots(base, local, cloud, choice) {
  const conflicts = [];
  function merge(before, here, there, path) {
    if (equal(here, there)) return here;
    if (equal(before, here)) return there;
    if (equal(before, there)) return here;
    if (record(here) && record(there) && (record(before) || before === undefined)) {
      const keys = new Set([...Object.keys(here), ...Object.keys(there), ...Object.keys(before || {})]);
      return Object.fromEntries([...keys].flatMap(key => {
        const next = merge(before?.[key], here[key], there[key], [...path, key]);
        return next === undefined ? [] : [[key, next]];
      }));
    }
    const key = path.at(-1);
    if ((key === "u" || (path[0] === "photos" && key === "at")) &&
        Number.isFinite(here) && Number.isFinite(there)) return Math.max(here, there);
    conflicts.push(path);
    return choice === "cloud" ? there : here;
  }
  return {snapshot: merge(base, local, cloud, []), conflicts};
}

async function photoHash(blob) {
  const hash = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
}

function dataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Fit90 couldn't read a downloaded photo."));
    reader.readAsDataURL(blob);
  });
}

export class RevisionConflict extends Error {}

export function createFit90Sync(client) {
  async function verifyOwner(expectedUserId) {
    const {data, error} = await client.auth.getUser();
    if (error) throw error;
    if (data.user?.id !== expectedUserId || !data.user?.email_confirmed_at) {
      throw new Error("Sign in to your verified Fit90 account.");
    }
  }

  async function read(userId) {
    const {data, error} = await client.from("fit90_state").select("state,revision")
      .eq("user_id", userId).maybeSingle();
    if (error) throw error;
    return data;
  }

  async function write(snapshot, expectedRevision, userId) {
    const state = {...validatedState(snapshot), photos: mapPhotos(snapshot.photos, name => {
      if (!objectName.test(name)) throw new Error("Invalid Fit90 photo reference.");
      return name;
    })};
    const table = client.from("fit90_state");
    const result = expectedRevision === null
      ? await table.insert({state, user_id: userId}).select("revision").single()
      : await table.update({state}).eq("user_id", userId)
        .eq("revision", expectedRevision).select("revision").maybeSingle();
    if (result.error?.code === "23505") throw new RevisionConflict("Cloud data changed.");
    if (result.error) throw result.error;
    if (!result.data) throw new RevisionConflict("Cloud data changed.");
    return result.data.revision;
  }

  const bucket = client.storage.from("fit90-photos");

  async function prepare(snapshot) {
    const files = new Map();
    const names = new Map();
    const pending = [];
    mapPhotos(validatedPhotos(snapshot.photos), value => {
      if (!names.has(value)) {
        const subtype = value.slice(11, value.indexOf(";")).toLowerCase();
        const blob = photoBlob(value, subtype);
        pending.push(photoHash(blob).then(hash => {
          const name = hash + "." + MIME[subtype];
          files.set(name, blob);
          names.set(value, name);
        }));
        names.set(value, null);
      }
      return value;
    });
    await Promise.all(pending);
    return {state: {...validatedState(snapshot), photos: mapPhotos(snapshot.photos, value => names.get(value))}, files};
  }

  async function upload(userId, name, blob) {
    const {error} = await bucket.upload(userId + "/" + name, blob, {contentType: blob.type, upsert: false});
    // A prior sync may have uploaded the same immutable photo before it committed.
    if (error && ![error.status, error.statusCode].some(code => String(code) === "409") &&
        !["Duplicate", "ResourceAlreadyExists", "KeyAlreadyExists"].includes(error.error)) throw error;
  }

  async function download(userId, name) {
    if (!objectName.test(name)) throw new Error("Invalid Fit90 photo reference.");
    const {data, error} = await bucket.download(userId + "/" + name, {}, {cache: "no-store"});
    if (error) throw error;
    if (await photoHash(data) !== name.split(".")[0]) throw new Error("A Fit90 photo failed its cloud checksum.");
    return dataUrl(data);
  }

  async function restorePhotos(userId, manifest, known = new Map()) {
    const values = new Map();
    mapPhotos(manifest, name => {
      if (!objectName.test(name)) throw new Error("Invalid Fit90 photo reference.");
      if (!values.has(name)) values.set(name,
        known.has(name) ? dataUrl(known.get(name)) : download(userId, name));
    });
    for (const [name, value] of await Promise.all([...values].map(async ([name, value]) => [name, await value]))) {
      values.set(name, value);
    }
    return mapPhotos(manifest, name => values.get(name));
  }

  async function verifyPhotos(userId, manifest) {
    const names = new Set();
    mapPhotos(manifest, name => names.add(name));
    await Promise.all([...names].map(name => download(userId, name)));
    return names.size;
  }

  return {verifyOwner, read, write, prepare, upload, restorePhotos, verifyPhotos};
}

function photoBlob(value, subtype) {
  const bytes = Uint8Array.from(atob(value.slice(value.indexOf(",") + 1)), letter => letter.charCodeAt(0));
  if (bytes.length > 5 * 1024 * 1024) throw new Error("A Fit90 photo is larger than 5 MB.");
  return new Blob([bytes], {type: "image/" + subtype});
}
