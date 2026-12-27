import { auth } from "../firebase";

export type Difficulty = "easy" | "medium" | "hard";
export type Challenge = {
  id: string;
  title: string;
  category: string;
  difficulty: Difficulty;
  points: number;
  description: string;
  artifact?: string;
  hints?: string[];
  solved?: boolean;
  legacyLevel?: number;
};
export type CTFProgress = { points: number; solvedCount: number; completed: string[] };
export type CTFRank = { uid: string; displayName: string; points: number; solvedCount: number };
export type SubmitResult = { status: "correct" | "wrong" | "already"; points: number; totalPoints: number; };
const env = import.meta.env ?? {};
export const getCTFApiBase = (config: string | undefined, dev = false): string | null => {
  if (!config?.trim()) return null;
  try {
    const u = new URL(config);
    if (u.username || u.password || u.search || u.hash || (u.protocol !== "https:" && !(dev && u.protocol === "http:" && ["localhost", "127.0.0.1"].includes(u.hostname)))) return null;
    return u.origin + u.pathname.replace(/\/+$/, "") + "/api/ctf";
  } catch { return null; }
};
// This production endpoint belongs to the Sumi-co Cloudflare account.
// An explicit empty VITE_CTF_API_URL disables online CTF for rollback/preview.
const PRODUCTION_CTF_ORIGIN = "https://sumi-co-ctf.sumi-co-ctf-worker.workers.dev";
export const CTF_API_BASE = getCTFApiBase(env.VITE_CTF_API_URL ?? (env.PROD ? PRODUCTION_CTF_ORIGIN : undefined), Boolean(env.DEV));

export class CTFError extends Error {
  constructor(public readonly code: "unconfigured" | "auth" | "network" | "rate" | "server" | "invalid") {
    super({unconfigured:"Сервер учебных заданий ещё не подключён.",auth:"Войдите заново, чтобы продолжить.",network:"Не удаётся связаться с сервером. Проверьте интернет и повторите.",rate:"Слишком много попыток. Подождите немного.",server:"Сервер временно недоступен.",invalid:"Некорректный ответ сервера."}[code]);
  }
}
type Dependencies={base:string|null;getToken:()=>Promise<string|null>;fetcher:typeof fetch};
const dependencies: Dependencies = {base: CTF_API_BASE, getToken: async () => auth.currentUser ? auth.currentUser.getIdToken() : null, fetcher: (...args) => fetch(...args)};
async function request<T>(path: string, method: "GET"|"POST", body?: unknown, deps = dependencies): Promise<T> {
  if (!deps.base) throw new CTFError("unconfigured");
  let token: string | null;
  try { token = await deps.getToken(); } catch { throw new CTFError("auth"); }
  if (!token) throw new CTFError("auth");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  let response: Response;
  try {
    response = await deps.fetcher(deps.base + path, {
      method, headers: {"Authorization":`Bearer ${token}`, "Accept":"application/json", ...(method === "POST" ? {"Content-Type":"application/json"} : {})},
      body: method === "POST" ? JSON.stringify(body) : undefined,
      signal: controller.signal, redirect: "error", credentials: "omit", cache: "no-store",
    });
    if (response.status === 401 || response.status === 403) throw new CTFError("auth");
    if (response.status === 429) throw new CTFError("rate");
    if (!response.ok) throw new CTFError("server");
    try { return await response.json() as T; }
    catch { throw new CTFError("invalid"); }
  } catch (error) { if (error instanceof CTFError) throw error; throw new CTFError("network"); }
  finally { clearTimeout(timeout); }
}
const validChallenge = (c: unknown): c is Challenge => {
  if (!c || typeof c !== "object") return false;
  const x = c as Partial<Challenge>;
  return typeof x.id === "string" && /^v2-\d{3}$/.test(x.id) && typeof x.title === "string" && typeof x.category === "string" && ["easy","medium","hard"].includes(x.difficulty || "") && typeof x.points === "number" && Number.isSafeInteger(x.points) && x.points > 0 && typeof x.description === "string" && (x.legacyLevel === undefined || (Number.isSafeInteger(x.legacyLevel) && x.legacyLevel >= 1 && x.legacyLevel <= 24)) && (x.artifact === undefined || typeof x.artifact === "string") && (x.hints === undefined || (Array.isArray(x.hints) && x.hints.every(h=>typeof h === "string")));
};
function validScore(n: unknown): n is number { return typeof n === "number" && Number.isSafeInteger(n) && n >= 0; }
export const ctfApi = {
  async list(deps?: Dependencies) {
    const data = await request<{challenges: unknown[]}>("/challenges","GET",undefined,deps);
    if (!Array.isArray(data.challenges) || !data.challenges.every(validChallenge)) throw new CTFError("invalid");
    return data.challenges;
  },
  async detail(id:string,deps?: Dependencies) {
    if (!/^v2-\d{3}$/.test(id)) throw new CTFError("invalid");
    const data = await request<{challenge: unknown}>("/challenges/" + encodeURIComponent(id),"GET",undefined,deps);
    if (!validChallenge(data.challenge)) throw new CTFError("invalid");
    return data.challenge;
  },
  async submit(id:string,answer:string,deps?: Dependencies) {
    if (!/^v2-\d{3}$/.test(id) || !answer.trim() || answer.length > 200) throw new CTFError("invalid");
    const data = await request<SubmitResult>("/challenges/" + encodeURIComponent(id) + "/submit","POST",{answer:answer.trim()},deps);
    if (!["correct","wrong","already"].includes(data.status) || !validScore(data.points) || !validScore(data.totalPoints)) throw new CTFError("invalid");
    return data;
  },
  async me(deps?: Dependencies) {
    const data = await request<CTFProgress>("/me","GET",undefined,deps);
    if (!validScore(data.points) || !validScore(data.solvedCount) || !Array.isArray(data.completed) || !data.completed.every(id=>typeof id==="string"&&/^v2-\d{3}$/.test(id))) throw new CTFError("invalid");
    return data;
  },
  async leaderboard(deps?: Dependencies) {
    const data = await request<{users: CTFRank[]}>("/leaderboard","GET",undefined,deps);
    if (!Array.isArray(data.users) || !data.users.every(u=>u && typeof u.uid === "string" && typeof u.displayName === "string" && validScore(u.points) && validScore(u.solvedCount))) throw new CTFError("invalid");
    return data.users;
  },
};
