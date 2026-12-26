import { test } from "node:test";
import assert from "node:assert/strict";
import {
  avatarEmoji, avatarImage, fromLegacyProfile, initialsFor, legacyProfilePath, rankEntries, readOwnLeaderboardPhoto,
} from "../src/pages/ctf-leaderboard/leaderboardData.ts";

const jpeg = "data:image/jpeg;base64,/9j/AA==";
const jpeg2 = "data:image/jpeg;base64,/9j/AB==";

test("legacy adapter uses document ID, excludes private fields and only safe public avatars", () => {
  const raw = {
    uid: "forged-id",
    firstName: "  Али ",
    lastName: "  Беков  ",
    points: 100,
    email: "must-not-leak@example.com",
    avatarEmoji: "🚀",
    publicAvatarPhoto: jpeg,
    avatarUrl: "https://track.example/pixel",
    role: 2,
  };
  assert.deepEqual(fromLegacyProfile("doc-id", raw), {
    uid: "doc-id", name: "Али Беков", points: 100, avatarEmoji: "🚀", publicAvatarPhoto: jpeg,
  });
  const malformed = fromLegacyProfile("doc2", {
    firstName: "private@example.com",
    points: "999999",
    avatarEmoji: "<script>",
    publicAvatarPhoto: "https://track.example/pixel",
  });
  assert.equal(malformed.name, "Аноним");
  assert.equal(malformed.points, 0);
  assert.equal(malformed.avatarEmoji, undefined);
  assert.equal(malformed.publicAvatarPhoto, undefined);
  assert.equal(legacyProfilePath({ uid: "doc#with?reserved" }), "/ctf/user/doc%23with%3Freserved");
});

test("ranked data always keeps legitimate scores and deterministic tie ordering", () => {
  const entries = [
    { uid: "z", name: "Зарина", points: 100 },
    { uid: "a", name: "Али", points: 100 },
    { uid: "b", name: "Бек", points: 200 },
    { uid: "c", name: "Камилла", points: -20 },
    { uid: "b", name: "Duplicate", points: 900 },
    { uid: "bad@example.com", name: "Bad", points: 9999 },
  ];
  const ranked = rankEntries(entries);
  assert.deepEqual(ranked.map(({ uid, points, rank }) => ({ uid, points, rank })), [
    { uid: "b", points: 200, rank: 1 },
    { uid: "a", points: 100, rank: 2 },
    { uid: "z", points: 100, rank: 3 },
    { uid: "c", points: 0, rank: 4 },
  ]);
  assert.equal(entries[0].uid, "z", "input is not mutated");
});

test("browser-local avatar is read exclusively for the currently authenticated UID", () => {
  const accessed = [];
  const storage = { getItem: (key) => { accessed.push(key); return jpeg; } };
  assert.equal(readOwnLeaderboardPhoto(storage, "owner", "another-user"), null);
  assert.deepEqual(accessed, []);
  assert.equal(readOwnLeaderboardPhoto(storage, "owner", "owner"), jpeg);
  assert.deepEqual(accessed, ["sumi-co:profile-avatar:v1:owner"]);
  const entry = { uid: "another-user", name: "Али", points: 0, avatarEmoji: "🛡️" };
  assert.equal(avatarImage(entry, { uid: "owner", photo: jpeg }), null);
  assert.equal(avatarImage(entry, { uid: "another-user", photo: jpeg }), jpeg);
  assert.equal(avatarImage({ ...entry, publicAvatarPhoto: jpeg2 }, { uid: "owner", photo: jpeg }), jpeg2);
  assert.equal(avatarImage({ ...entry, publicAvatarPhoto: "https://track.example/pixel" }), null);
  assert.equal(avatarEmoji(entry), "🛡️");
  assert.equal(initialsFor("Бинур Касымов"), "БК");
  assert.equal(initialsFor("private@example.com"), "?");
});
