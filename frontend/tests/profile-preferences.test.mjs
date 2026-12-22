import assert from "node:assert/strict";
import { test } from "node:test";
import {
  normalizeProfile, profileChanges, PROFILE_EMOJI, MAX_AVATAR_LENGTH,
  isLocalAvatar, saveLocalAvatar, readLocalAvatar, profileAvatarKey, validateAvatarFile,
} from "../src/utilities/profilePreferences.ts";

test("legacy profile data is normalized; auth and privileged fields are excluded", () => {
  const profile = normalizeProfile({ firstName: "Бико", points: 42, role: 2, avatarEmoji: "<img>" });
  assert.equal(profile.firstName, "Бико");
  assert.equal(profile.avatarEmoji, "");
  assert.equal(profile.bio, "");
  assert.ok(!("points" in profile));
  assert.ok(!("role" in profile));
});

test("only changed allowed fields are saved; long legacy values are preserved", () => {
  const original = normalizeProfile({ firstName: "a".repeat(150), commandName: "Old" });
  const changed = { ...original, bio: "  Новая цель  ", avatarEmoji: PROFILE_EMOJI[2] };
  assert.deepEqual(profileChanges(original, changed), { bio: "Новая цель", avatarEmoji: PROFILE_EMOJI[2] });
  assert.deepEqual(profileChanges(original, original), {});
  assert.throws(() => profileChanges(original, { ...original, bio: "x".repeat(301) }));
  assert.throws(() => profileChanges(original, { ...original, avatarEmoji: "<script>" }));
});

test("local photos are isolated per UID, replaced explicitly, and can be removed", () => {
  const map = new Map();
  const store = {
    getItem: key => map.get(key) ?? null,
    setItem: (key, value) => map.set(key, value),
    removeItem: key => map.delete(key),
  };
  const avatar = "data:image/jpeg;base64,/9j/AA==";
  saveLocalAvatar(store, "user1", avatar);
  assert.equal(readLocalAvatar(store, "user1"), avatar);
  assert.equal(readLocalAvatar(store, "user2"), null);
  saveLocalAvatar(store, "user1", null);
  assert.equal(readLocalAvatar(store, "user1"), null);
  map.set(profileAvatarKey("user2"), "https://track.example/pixel");
  assert.equal(readLocalAvatar(store, "user2"), null);
  assert.throws(() => saveLocalAvatar(store, "user2", "data:image/svg+xml;base64,abcd"));
  assert.throws(() => profileAvatarKey(""));
});

test("photo validation excludes unsafe formats and prevents oversize storage", () => {
  assert.equal(isLocalAvatar("data:image/jpeg;base64,AA=="), true);
  assert.equal(isLocalAvatar("data:image/jpeg;base64," + "a".repeat(MAX_AVATAR_LENGTH)), false);
  assert.equal(isLocalAvatar("data:image/png;base64,abcd"), false);
  assert.doesNotThrow(() => validateAvatarFile({ type: "image/webp", size: 1024 }));
  assert.throws(() => validateAvatarFile({ type: "image/svg+xml", size: 1024 }));
  assert.throws(() => validateAvatarFile({ type: "image/png", size: 0 }));
  assert.throws(() => validateAvatarFile({ type: "image/jpeg", size: 5 * 1024 * 1024 + 1 }));
});
