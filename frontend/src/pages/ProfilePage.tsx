import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc, updateDoc } from "firebase/firestore";
import { useSetRecoilState } from "recoil";
import { auth, db } from "../firebase";
import { userRecoilState } from "../recoils/user";
import { UserRole } from "../types/user";
import {
  PROFILE_EMOJI, PROFILE_FIELDS, PROFILE_AVATAR_CHANGED, makeLocalAvatar, normalizeProfile,
  profileChanges, readLocalAvatar, saveLocalAvatar, type StudentProfile,
} from "../utilities/profilePreferences";
import "./ProfilePage.css";

const fields: Array<{ name: Exclude<keyof StudentProfile, "bio" | "avatarEmoji">; label: string; placeholder?: string }> = [
  { name: "firstName", label: "Имя", placeholder: "Ваше имя" },
  { name: "lastName", label: "Фамилия", placeholder: "Ваша фамилия" },
  { name: "commandName", label: "Название команды", placeholder: "Например, Bastion" },
  { name: "telegramUsername", label: "Telegram", placeholder: "@username" },
  { name: "discordUsername", label: "Discord", placeholder: "username" },
];

function roleLabel(value: unknown): string {
  switch (value) {
    case UserRole.Admin: case "Admin": return "Администратор";
    case UserRole.Mentor: case "Mentor": return "Ментор";
    case UserRole.Student: case "Student": return "Студент";
    default: return "Участник";
  }
}

export default function ProfilePage() {
  const [uid, setUid] = useState<string | null>(null);
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [original, setOriginal] = useState<StudentProfile | null>(null);
  const [role, setRole] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [savedPhoto, setSavedPhoto] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const sequence = useRef(0);
  const setUser = useSetRecoilState(userRecoilState);

  useEffect(() => {
    const clear = () => {
      setUid(null); setProfile(null); setOriginal(null); setRole("");
      setPhoto(null); setSavedPhoto(null); setEditing(false);
      setSaving(false); setProcessingPhoto(false); setSuccess(""); setError("");
    };
    const unsubscribe = onAuthStateChanged(auth, async user => {
      const request = ++sequence.current;
      clear();
      setLoading(true);
      try {
        if (!user) { setError("Войдите, чтобы открыть свой профиль."); return; }
        const snapshot = await getDoc(doc(db, "users", user.uid));
        if (request !== sequence.current || auth.currentUser?.uid !== user.uid) return;
        if (!snapshot.exists()) {
          setError("Профиль ещё не создан. Обратитесь в поддержку.");
          return;
        }
        const data = snapshot.data();
        const value = normalizeProfile(data);
        let storedPhoto: string | null = null;
        try { storedPhoto = readLocalAvatar(window.localStorage, user.uid); }
        catch { /* A blocked browser store must never block profile loading. */ }
        setUid(user.uid); setProfile(value); setOriginal(value); setRole(roleLabel(data.role));
        setPhoto(storedPhoto); setSavedPhoto(storedPhoto);
      } catch {
        if (request === sequence.current) setError("Не удалось загрузить профиль. Проверьте подключение и повторите попытку.");
      } finally {
        if (request === sequence.current) setLoading(false);
      }
    }, () => {
      ++sequence.current;
      clear(); setLoading(false);
      setError("Не удалось проверить вход. Попробуйте ещё раз.");
    });
    return () => { ++sequence.current; unsubscribe(); };
  }, [retry]);

  const update = (field: keyof StudentProfile, value: string) => {
    setProfile(previous => previous ? { ...previous, [field]: value } : previous);
    setError(""); setSuccess("");
  };

  const chooseEmoji = (emoji: string) => { update("avatarEmoji", emoji); setPhoto(null); };

  const selectPhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !uid || !editing || saving || processingPhoto) return;
    const request = sequence.current;
    setProcessingPhoto(true); setError(""); setSuccess("");
    try {
      const resized = await makeLocalAvatar(file);
      if (request === sequence.current && auth.currentUser?.uid === uid) setPhoto(resized);
    } catch (err) {
      if (request === sequence.current) setError(err instanceof Error ? err.message : "Не удалось подготовить фото.");
    } finally {
      if (request === sequence.current) setProcessingPhoto(false);
    }
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (saving || processingPhoto || !editing || !profile || !original || !uid) return;
    if (auth.currentUser?.uid !== uid) { setError("Сеанс изменился. Откройте профиль снова."); return; }
    const request = sequence.current;
    const current = () => request === sequence.current && auth.currentUser?.uid === uid;
    setSaving(true); setSuccess(""); setError("");
    try {
      const changes = profileChanges(original, profile);
      const updated = { ...original, ...changes };
      if (Object.keys(changes).length) {
        await updateDoc(doc(db, "users", uid), changes);
      }
      if (!current()) return;
      // Reflect saved existing name/contact fields in the portal header without
      // touching auth identity, points or roles.
      setUser(previous => previous ? {
        ...previous,
        firstName: updated.firstName, lastName: updated.lastName,
        telegramUsername: updated.telegramUsername,
        discordUsername: updated.discordUsername, commandName: updated.commandName,
      } : previous);
      setOriginal(updated);
      setProfile(updated);

      if (photo !== savedPhoto) {
        try { saveLocalAvatar(window.localStorage, uid, photo); }
        catch {
          window.dispatchEvent(new CustomEvent(PROFILE_AVATAR_CHANGED, { detail: uid }));
          setError("Текстовые данные проверены и сохранены, но браузер не сохранил фото. Повторите попытку или отмените только изменение фото.");
          return;
        }
      }
      setSavedPhoto(photo);
      window.dispatchEvent(new CustomEvent(PROFILE_AVATAR_CHANGED, { detail: uid }));
      setEditing(false);
      setSuccess("Профиль сохранён.");
    } catch {
      if (current()) setError("Не удалось сохранить профиль. Проверьте поля, соединение и права доступа. Изменения остались в форме.");
    } finally {
      if (current()) setSaving(false);
    }
  };

  const cancel = () => {
    if (saving || processingPhoto) return;
    setProfile(original); setPhoto(savedPhoto); setEditing(false); setSuccess(""); setError("");
  };

  const name = [profile?.firstName, profile?.lastName].filter(Boolean).join(" ").trim() || "Мой профиль";
  const avatarFallback = profile?.avatarEmoji || (profile?.firstName?.trim()?.[0]?.toUpperCase() || "🙂");

  if (loading) return <section className="sc-profile-page"><p role="status">Загружаем профиль…</p></section>;
  if (!profile) return (
    <section className="sc-profile-page">
      <article className="sc-profile-card sc-profile-message">
        <h1>Личный кабинет</h1>
        <p role="alert">{error || "Профиль недоступен."}</p>
        <button className="sc-profile-primary" type="button" onClick={() => setRetry(value => value + 1)}>Повторить</button>
      </article>
    </section>
  );

  return (
    <section className="sc-profile-page" aria-labelledby="sc-profile-title">
      <article className="sc-profile-card">
        <header className="sc-profile-hero">
          <p className="sc-profile-eyebrow">Sumi-co · Личный кабинет</p>
          <div className="sc-profile-heading">
            <div className="sc-profile-avatar" role="img" aria-label="Аватар профиля">
              {photo ? <img src={photo} alt="" /> : <span aria-hidden="true">{avatarFallback}</span>}
            </div>
            <div>
              <h1 id="sc-profile-title">{name}</h1>
              <span className="sc-profile-role">{role}</span>
            </div>
            {!editing && <button className="sc-profile-primary sc-profile-edit" type="button"
              onClick={() => { setEditing(true); setSuccess(""); setError(""); }}>
              <span aria-hidden="true">✎ </span>Редактировать
            </button>}
          </div>
        </header>

        <form className="sc-profile-form" onSubmit={save}>
          {editing && <fieldset className="sc-profile-avatar-picker" disabled={saving || processingPhoto}>
            <legend>Персонализация аватара</legend>
            <p>Выберите эмодзи или загрузите свою фотографию.</p>
            <div className="sc-profile-emoji-row">
              {PROFILE_EMOJI.map((emoji, index) => (
                <button key={emoji} type="button" className="sc-profile-emoji"
                  aria-label={`Аватар ${index + 1}: ${emoji}`}
                  aria-pressed={!photo && profile.avatarEmoji === emoji}
                  onClick={() => chooseEmoji(emoji)}>{emoji}</button>
              ))}
            </div>
            <div className="sc-profile-image-controls">
              <label className="sc-profile-upload">
                <span>Загрузить фото</span>
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={selectPhoto}
                  aria-label="Выбрать фото аватара" disabled={saving || processingPhoto} />
              </label>
              <button type="button" className="sc-profile-secondary" onClick={() => chooseEmoji("")}>
                Сбросить аватар
              </button>
            </div>
            <p className="sc-profile-note">JPG, PNG или WebP, до 5 МБ. Фото хранится только в этом браузере и не передаётся в Firebase. Эмодзи сохраняется в профиле.</p>
            {processingPhoto && <p role="status">Готовим фото…</p>}
          </fieldset>}

          <section className="sc-profile-about" aria-labelledby="sc-profile-about-title">
            <h2 id="sc-profile-about-title">О себе</h2>
            {editing ?
              <><textarea id="sc-profile-bio" aria-labelledby="sc-profile-about-title" name="bio" rows={4}
                maxLength={Math.max(PROFILE_FIELDS.bio, profile.bio.length)} value={profile.bio} disabled={saving}
                placeholder="Ваши интересы, цели или любимые технологии"
                onChange={event => update("bio", event.target.value)} />
                <small className="sc-profile-note">{profile.bio.length}/{PROFILE_FIELDS.bio}</small></> :
              <p className="sc-profile-value sc-profile-bio">{profile.bio || "Добавьте пару слов о себе."}</p>}
          </section>

          <section aria-labelledby="sc-profile-contact-title">
            <h2 id="sc-profile-contact-title">Личные данные и контакты</h2>
            <div className="sc-profile-grid">
              {fields.map(({ name: field, label, placeholder }) => (
                <div key={field} className="sc-profile-field">
                  <label htmlFor={editing ? `sc-profile-${field}` : undefined}>{label}</label>
                  {editing ?
                    <input id={`sc-profile-${field}`} name={field} value={profile[field]}
                      autoComplete="off" disabled={saving} placeholder={placeholder}
                      maxLength={Math.max(PROFILE_FIELDS[field], profile[field].length)}
                      onChange={event => update(field, event.target.value)} /> :
                    <div className="sc-profile-value">{profile[field] || "Не указано"}</div>}
                </div>
              ))}
            </div>
          </section>

          {editing && <div className="sc-profile-actions">
            <button type="submit" className="sc-profile-primary" disabled={saving || processingPhoto}>
              {saving ? "Сохраняем…" : "Сохранить изменения"}
            </button>
            <button type="button" className="sc-profile-secondary" onClick={cancel} disabled={saving || processingPhoto}>
              Отмена
            </button>
          </div>}
          {success && <p className="sc-profile-success" role="status">{success}</p>}
          {error && <p className="sc-profile-error" role="alert">{error}</p>}
        </form>
      </article>
    </section>
  );
}
