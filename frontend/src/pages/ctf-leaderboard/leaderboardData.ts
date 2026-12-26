import { isLocalAvatar, normalizeProfile, PROFILE_EMOJI, readLocalAvatar } from "../../utilities/profilePreferences.ts";

/** A deliberately small public projection. No emails, roles, contact fields or hidden scores. */
export interface LeaderboardEntry {
  uid: string;
  name: string;
  points: number;
  avatarEmoji?: string;
  /** Reserved for an explicitly public, validated JPEG data image. Remote URLs are not fetched. */
  publicAvatarPhoto?: string;
}

export interface RankedEntry extends LeaderboardEntry {
  rank: number;
}

export interface LeaderboardViewer {
  uid: string | null;
  photo: string | null;
}

const names = new Intl.Collator("ru", { sensitivity: "base", numeric: true });
const numbers = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });
const privateText = /@/;

export function publicNamePart(value: unknown): string {
  if (typeof value !== "string" || privateText.test(value)) return "";
  return value.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, "").replace(/\s+/g, " ").trim().slice(0, 100);
}

export function publicPoints(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? Math.min(Number.MAX_SAFE_INTEGER, Math.trunc(value)) : 0;
}

export function formatPoints(points: number): string {
  return numbers.format(publicPoints(points));
}

/** Use the Firestore document ID, not an editable UID field inside a profile. */
export function fromLegacyProfile(documentId: string, data: Record<string, unknown>): LeaderboardEntry {
  const profile = normalizeProfile(data);
  const name = [publicNamePart(profile.firstName), publicNamePart(profile.lastName)].filter(Boolean).join(" ") || "Аноним";
  return {
    uid: documentId,
    name,
    points: publicPoints(data.points),
    avatarEmoji: profile.avatarEmoji || undefined,
    publicAvatarPhoto: isLocalAvatar(data.publicAvatarPhoto) ? data.publicAvatarPhoto : undefined,
  };
}

export function rankEntries(entries: readonly LeaderboardEntry[]): RankedEntry[] {
  const unique = new Map<string, LeaderboardEntry>();
  for (const entry of entries) {
    if (typeof entry.uid !== "string" || !entry.uid || privateText.test(entry.uid) || unique.has(entry.uid)) continue;
    unique.set(entry.uid, {
      uid: entry.uid,
      name: publicNamePart(entry.name) || "Аноним",
      points: publicPoints(entry.points),
      avatarEmoji: PROFILE_EMOJI.find(emoji => emoji === entry.avatarEmoji),
      publicAvatarPhoto: isLocalAvatar(entry.publicAvatarPhoto) ? entry.publicAvatarPhoto : undefined,
    });
  }
  return Array.from(unique.values())
    .sort((a, b) => b.points - a.points || names.compare(a.name, b.name) || a.uid.localeCompare(b.uid))
    .map((entry, index) => ({ ...entry, rank: index + 1 }));
}

export function initialsFor(name: string): string {
  const words = publicNamePart(name).split(/\s+/).filter(Boolean);
  const initial = (part: string) => Array.from(part)[0]?.toLocaleUpperCase("ru") || "";
  return words.length
    ? initial(words[0]) + (words.length > 1 ? initial(words[words.length - 1]) : "")
    : "?";
}

export function readOwnLeaderboardPhoto(storage: Pick<Storage, "getItem">, currentUid: string, requestedUid: string): string | null {
  if (!currentUid || requestedUid !== currentUid) return null;
  try { return readLocalAvatar(storage, currentUid); } catch { return null; }
}

export function avatarImage(entry: LeaderboardEntry, viewer?: LeaderboardViewer): string | null {
  if (viewer?.uid === entry.uid && isLocalAvatar(viewer.photo)) return viewer.photo;
  return isLocalAvatar(entry.publicAvatarPhoto) ? entry.publicAvatarPhoto : null;
}

export function avatarEmoji(entry: LeaderboardEntry): string | null {
  return PROFILE_EMOJI.find(emoji => emoji === entry.avatarEmoji) ?? null;
}

export function legacyProfilePath(entry: Pick<LeaderboardEntry, "uid">): string {
  return "/ctf/user/" + encodeURIComponent(entry.uid);
}
