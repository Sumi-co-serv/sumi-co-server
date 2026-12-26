import assert from "node:assert/strict";
import { test } from "node:test";
import {
  HISTORICAL_SESSIONS, addDays, startOfWeek, kazakhstanToday,
  weeklySessions, isDraftable, resolveDraft, readDrafts, storeDrafts,
  draftStorageKey, filterSessions, isCalendarDate,
} from "../src/pages/students/mentor-schedule/scheduleData.ts";

test("original historical dates, mentors, modes, addresses and counts retained", () => {
  assert.equal(HISTORICAL_SESSIONS.length, 5);
  assert.deepEqual(HISTORICAL_SESSIONS.map(({ title, mentor, address, mode, participants, date, start }) => [title, mentor, address, mode, participants, date, start]), [
    ["Java Online Courses", "Adil", "ГУГ 1024", "onsite", 15, "2025-09-25", "14:10"],
    ["React base for 1 hour", "Binur", "-", "online", 10000, "2025-09-25", "14:10"],
    ["Kotlin", "Adil", "ГУГ 1024", "onsite", 90, "2025-09-25", "14:10"],
    ["Design", "Kadir", "-", "online", 13, "2025-09-25", "14:10"],
    ["Frontend", "Sherkhan", "-", "online", 9, "2025-09-25", "14:10"],
  ]);
  assert(HISTORICAL_SESSIONS.every(session => !isDraftable(session, new Date("2024-01-01T00:00:00Z"))));
});

test("week template reproduces original Monday, two Wednesday and Saturday slots", () => {
  assert.equal(startOfWeek("2026-12-27"), "2026-12-21");
  assert.equal(startOfWeek("2026-12-21"), "2026-12-21");
  const week = weeklySessions("2026-12-27");
  assert.deepEqual(week.map(({ date, title, mentor, address, start, end }) => [date,title,mentor,address,start,end]), [
    ["2026-12-21", "Web", "Kantaev Sherhan", "ГУК 1001", "08:00", "10:00"],
    ["2026-12-23", "Web", "Kantaev Sherhan", "ГУК 1001", "08:00", "13:00"],
    ["2026-12-23", "Web", "Kantaev Sherhan", "ГУК 1001", "15:00", "19:00"],
    ["2026-12-26", "Web", "Kantaev Sherhan", "ГУК 1001", "10:00", "15:00"],
  ]);
  const next = weeklySessions(addDays("2026-12-27", 7));
  assert.equal(next[0].date, "2026-12-28");
  assert.notEqual(week[0].id, next[0].id);
  assert.deepEqual(resolveDraft(week[0].id), week[0]);
  assert.equal(resolveDraft("weekly:mon:2026-12-23"), undefined);
  assert.equal(resolveDraft("weekly:mon:2026-02-29"), undefined);
});

test("calendar dates and availability use Kazakhstan's clock", () => {
  assert.equal(kazakhstanToday(new Date("2026-12-26T19:00:00Z")), "2026-12-27");
  assert.equal(kazakhstanToday(new Date("2026-12-26T18:59:00Z")), "2026-12-26");
  assert.equal(isCalendarDate("2028-02-29"), true);
  assert.equal(isCalendarDate("2027-02-29"), false);
  const monday = weeklySessions("2026-12-28")[0];
  assert.equal(isDraftable(monday, new Date("2026-12-28T02:59:00Z")), true);
  assert.equal(isDraftable(monday, new Date("2026-12-28T03:00:00Z")), false);
});

test("filters compose and reset without mutating records", () => {
  const all = { query: "", mentor: "", mode: "all", day: null };
  assert.equal(filterSessions(HISTORICAL_SESSIONS, all).length, 5);
  assert.equal(filterSessions(HISTORICAL_SESSIONS, { ...all, query: " da " }).length, 0);
  assert.equal(filterSessions(HISTORICAL_SESSIONS, { ...all, mentor: "Adil", mode: "onsite" }).length, 2);
  assert.equal(filterSessions(HISTORICAL_SESSIONS, { ...all, query: "react", mode: "online" })[0].mentor, "Binur");
  assert.equal(filterSessions(weeklySessions("2026-12-21"), { ...all, day: "2026-12-23" }).length, 2);
});

test("personal local drafts are UID-scoped, validated, deduplicated, removable", () => {
  const cache = new Map();
  const store = { getItem: (key) => cache.get(key) ?? null, setItem: (key, value) => cache.set(key, value) };
  const id = weeklySessions("2026-12-28")[0].id;
  storeDrafts(store, "alice", [id, id, "archive:1", "evil"]);
  assert.deepEqual(readDrafts(store, "alice"), [id]);
  assert.deepEqual(readDrafts(store, "bob"), []);
  storeDrafts(store, "alice", []);
  assert.deepEqual(readDrafts(store, "alice"), []);
  cache.set(draftStorageKey("bob"), "{bad");
  assert.deepEqual(readDrafts(store, "bob"), []);
  assert.throws(() => draftStorageKey(""));
});
