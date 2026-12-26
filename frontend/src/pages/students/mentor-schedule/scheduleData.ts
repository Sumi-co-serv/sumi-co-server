/**
 * Existing schedule values are preserved verbatim.
 * The historical single-course listings are not current appointments.
 * Week rows reproduce the old rolling calendar as an unconfirmed template.
 */
export type MeetingMode = "online" | "onsite";
export type ScheduleSource = "template" | "archive";
export interface MentorSession {
  id: string;
  title: string;
  mentor: string;
  address: string;
  mode: MeetingMode;
  date: string;
  start: string;
  end?: string;
  participants?: number;
  source: ScheduleSource;
}

export const HISTORICAL_SESSIONS: readonly MentorSession[] = [
  { id: "archive:1", title: "Java Online Courses", mentor: "Adil", participants: 15, address: "ГУГ 1024", mode: "onsite", date: "2025-09-25", start: "14:10", source: "archive" },
  { id: "archive:2", title: "React base for 1 hour", mentor: "Binur", participants: 10000, address: "-", mode: "online", date: "2025-09-25", start: "14:10", source: "archive" },
  { id: "archive:3", title: "Kotlin", mentor: "Adil", participants: 90, address: "ГУГ 1024", mode: "onsite", date: "2025-09-25", start: "14:10", source: "archive" },
  { id: "archive:4", title: "Design", mentor: "Kadir", participants: 13, address: "-", mode: "online", date: "2025-09-25", start: "14:10", source: "archive" },
  { id: "archive:5", title: "Frontend", mentor: "Sherkhan", participants: 9, address: "-", mode: "online", date: "2025-09-25", start: "14:10", source: "archive" },
];

const WEEKLY_TEMPLATE = [
  { key: "mon", day: 0, start: "08:00", end: "10:00" },
  { key: "wed-am", day: 2, start: "08:00", end: "13:00" },
  { key: "wed-pm", day: 2, start: "15:00", end: "19:00" },
  { key: "sat", day: 5, start: "10:00", end: "15:00" },
] as const;

const dateParts = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Almaty",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Dates are calendar days in Kazakhstan, not the browser's timezone. */
export function kazakhstanToday(now = new Date()): string {
  const parts = dateParts.formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function isCalendarDate(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < "1900-01-01" || date > "2199-12-31") return false;
  const utc = new Date(`${date}T00:00:00Z`);
  return Number.isFinite(utc.valueOf()) && utc.toISOString().slice(0, 10) === date;
}

export function addDays(date: string, days: number): string {
  const utc = new Date(`${date}T00:00:00Z`);
  utc.setUTCDate(utc.getUTCDate() + days);
  return utc.toISOString().slice(0, 10);
}

export function startOfWeek(date: string): string {
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  return addDays(date, -((weekday + 6) % 7));
}

export function formatDay(date: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat("ru-RU", { ...options, timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));
}

export function weeklySessions(date: string): MentorSession[] {
  const week = startOfWeek(date);
  return WEEKLY_TEMPLATE.map((slot) => {
    const day = addDays(week, slot.day);
    return {
      id: `weekly:${slot.key}:${day}`,
      title: "Web",
      mentor: "Kantaev Sherhan",
      address: "ГУК 1001",
      mode: "onsite",
      date: day,
      start: slot.start,
      end: slot.end,
      source: "template",
    };
  });
}

export function isDraftable(session: MentorSession, now = new Date()): boolean {
  return session.source === "template" && new Date(`${session.date}T${session.start}:00+05:00`).getTime() > now.getTime();
}

export function resolveDraft(id: string): MentorSession | undefined {
  const match = /^weekly:[a-z-]+:(\d{4}-\d{2}-\d{2})$/.exec(id);
  if (!match || !isCalendarDate(match[1])) return undefined;
  return weeklySessions(match[1]).find((session) => session.id === id);
}

export interface SessionFilters {
  query: string;
  mentor: string;
  mode: MeetingMode | "all";
  day: string | null;
}

export function filterSessions(sessions: readonly MentorSession[], filters: SessionFilters): MentorSession[] {
  const query = filters.query.trim().toLowerCase();
  return sessions.filter((session) => (
    (!query || [session.title, session.mentor, session.address].join(" ").toLowerCase().includes(query)) &&
    (!filters.mentor || filters.mentor === session.mentor) &&
    (filters.mode === "all" || filters.mode === session.mode) &&
    (!filters.day || filters.day === session.date)
  ));
}

type DraftStorage = Pick<Storage, "getItem" | "setItem">;
export function draftStorageKey(uid: string): string {
  if (!uid) throw new Error("Не удалось определить пользователя.");
  return `sumi.mentor.drafts.v1:${encodeURIComponent(uid)}`;
}

const normalizeDrafts = (data: unknown): string[] => {
  if (!Array.isArray(data)) return [];
  return [...new Set(data.filter((id): id is string => typeof id === "string" && Boolean(resolveDraft(id))))].slice(0, 100);
};

export function readDrafts(storage: DraftStorage, uid: string): string[] {
  const raw = storage.getItem(draftStorageKey(uid));
  if (raw === null) return [];
  try {
    return normalizeDrafts(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function storeDrafts(storage: DraftStorage, uid: string, ids: string[]): void {
  storage.setItem(draftStorageKey(uid), JSON.stringify(normalizeDrafts(ids)));
}
