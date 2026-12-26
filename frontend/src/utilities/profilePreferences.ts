export const PROFILE_EMOJI = ["🙂", "😎", "🤓", "🥷", "👻", "🤖", "🐱", "🦊", "🐱‍💻", "🚀", "🎮", "🌟", "💻", "🛡️", "⚡", "🔥"] as const;

export const PROFILE_FIELDS = {
  firstName: 100,
  lastName: 100,
  telegramUsername: 100,
  discordUsername: 100,
  commandName: 100,
  bio: 300,
  avatarEmoji: 0,
} as const;

export type StudentProfile = { -readonly [K in keyof typeof PROFILE_FIELDS]: string };
export const PROFILE_AVATAR_CHANGED = "sumi-co:profile-avatar-changed";
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
export const MAX_AVATAR_LENGTH = 200_000;

const avatarMimeTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

export function normalizeProfile(data: Record<string, unknown>): StudentProfile {
  const text = (field: keyof StudentProfile) => typeof data[field] === "string" ? data[field] as string : "";
  return {
    firstName: text("firstName"),
    lastName: text("lastName"),
    telegramUsername: text("telegramUsername"),
    discordUsername: text("discordUsername"),
    commandName: text("commandName"),
    bio: text("bio"),
    avatarEmoji: PROFILE_EMOJI.some(emoji => emoji === data.avatarEmoji) ? text("avatarEmoji") : "",
  };
}

// Return only fields actually changed; never overwrite role, points or unrelated
// profile data, even if another client has updated them since this page loaded.
export function profileChanges(original: StudentProfile, next: StudentProfile): Partial<StudentProfile> {
  const changes: Partial<StudentProfile> = {};
  for (const key of Object.keys(PROFILE_FIELDS) as (keyof StudentProfile)[]) {
    if (next[key] === original[key]) continue;
    const value = next[key].trim();
    if (key === "avatarEmoji") {
      if (value !== "" && !PROFILE_EMOJI.some(emoji => emoji === value)) {
        throw new Error("Выберите эмодзи из списка.");
      }
    } else if (value.length > PROFILE_FIELDS[key]) {
      throw new Error("Проверьте длину полей профиля.");
    }
    if (value !== original[key]) changes[key] = value;
  }
  return changes;
}

export function profileAvatarKey(uid: string): string {
  if (!uid) throw new Error("Нет авторизованного пользователя.");
  return `sumi-co:profile-avatar:v1:${encodeURIComponent(uid)}`;
}

export function isLocalAvatar(value: unknown): value is string {
  return typeof value === "string" && value.length <= MAX_AVATAR_LENGTH &&
    /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value);
}

export function readLocalAvatar(storage: Pick<Storage, "getItem">, uid: string): string | null {
  const value = storage.getItem(profileAvatarKey(uid));
  return isLocalAvatar(value) ? value : null;
}

export function saveLocalAvatar(storage: Pick<Storage, "setItem" | "removeItem">, uid: string, photo: string | null): void {
  const key = profileAvatarKey(uid);
  if (photo === null) storage.removeItem(key);
  else if (isLocalAvatar(photo)) storage.setItem(key, photo);
  else throw new Error("Неподдерживаемый формат фото.");
}

export function validateAvatarFile(file: Pick<File, "size" | "type">): void {
  if (!avatarMimeTypes.has(file.type)) throw new Error("Выберите изображение JPG, PNG или WebP.");
  if (file.size <= 0 || file.size > MAX_PHOTO_BYTES) throw new Error("Фото должно быть не больше 5 МБ.");
}

// Resize and re-encode rather than storing the original file or EXIF metadata.
// Object URLs are always revoked and never persisted.
export async function makeLocalAvatar(file: File): Promise<string> {
  validateAvatarFile(file);
  const image = new Image();
  const url = URL.createObjectURL(file);
  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("Не удалось открыть изображение."));
      image.src = url;
    });
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    if (!side) throw new Error("Не удалось открыть изображение.");
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = Math.min(side, 256);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Этот браузер не поддерживает обработку фото.");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2,
      side, side, 0, 0, canvas.width, canvas.height);
    const avatar = canvas.toDataURL("image/jpeg", 0.82);
    if (!isLocalAvatar(avatar)) throw new Error("Не удалось подготовить фото.");
    return avatar;
  } finally {
    URL.revokeObjectURL(url);
  }
}
