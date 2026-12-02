import test from "node:test";
import assert from "node:assert/strict";
import {createFit90Sync, emptySnapshot, mergeSnapshots, validatedPhotos, validatedState} from "../src/supabase-sync.mjs";

function snapshot(profile = {}, days = {}, photos = {}) {
  return {profile, days, photos};
}

test("independent profile and workout changes merge against the common revision", () => {
  const base = snapshot({name: "Test", unit: "cm", u: 5}, {"2026-12-01": {ex: {}}});
  const left = snapshot({...base.profile, name: "Phone", u: 8}, base.days);
  const right = snapshot({...base.profile, unit: "in", u: 7}, {...base.days, "2026-12-02": {ex: {}}});
  assert.deepEqual(mergeSnapshots(base, left, right), {
    snapshot: snapshot({name: "Phone", unit: "in", u: 8}, right.days), conflicts: []
  });
});

test("concurrent edits and deletion of an edited day require a choice", () => {
  const date = "2026-12-01";
  const base = snapshot({unit: "cm"}, {[date]: {note: "Before"}});
  const left = snapshot({unit: "other", goal: "recomp"});
  const right = snapshot({unit: "in"}, {[date]: {note: "Edited"}});
  const result = mergeSnapshots(base, left, right, "cloud");
  assert.deepEqual(result.conflicts, [["profile", "unit"], ["days", date]]);
  assert.deepEqual(result.snapshot, snapshot({unit: "in", goal: "recomp"}, right.days));
  assert.deepEqual(mergeSnapshots(base, left, right, "local").snapshot, left);
});

test("first migration keeps local and remote records and independently captured photos", () => {
  const left = snapshot({name: "Test"}, {"2026-12-01": {}}, {front: "left"});
  const right = snapshot({goal: "recomp"}, {"2026-12-02": {}}, {pc: {back: "right"}});
  const result = mergeSnapshots(emptySnapshot(), left, right);
  assert.deepEqual(result.conflicts, []);
  assert.deepEqual(result.snapshot, snapshot(
    {...left.profile, ...right.profile}, {...left.days, ...right.days}, {...left.photos, ...right.photos}));
});

test("imports accept old sparse records and reject credentials and unsafe photo URLs", () => {
  assert.deepEqual(validatedState({profile: {}, days: {"2026-12-02": {}}, key: "excluded"}),
    {profile: {}, days: {"2026-12-02": {}}});
  assert.throws(() => validatedState({profile: {access_token: "excluded"}, days: {}}));
  assert.throws(() => validatedState({profile: {}, days: {"injected": {}}}));
  assert.throws(() => validatedPhotos({pc: {front: "javascript:alert(0)"}}));
  assert.throws(() => validatedPhotos({front: "data:image/svg+xml;base64,YQ=="}));
});

test("identical start and progress photos share a content-addressed object", async () => {
  const image = "data:image/png;base64,YQ==";
  const storage = {from: () => ({})};
  const sync = createFit90Sync({storage});
  const {state, files} = await sync.prepare(snapshot({}, {}, {front: image, pc: {side: image}}));
  assert.match(state.photos.front, /^[a-f0-9]{64}\.png$/);
  assert.equal(state.photos.front, state.photos.pc.side);
  assert.equal(files.size, 1);
  assert.equal(await files.get(state.photos.front).text(), "a");
});
