import { config } from "./config";
import { UserError } from "./errors";

const key = "tosder.session";
/** Photos and voice messages opened on this device (src/lib/files.ts). They go when the person signs out. */
export const fileCache = "tosder.files";
type Reply = { data: Record<string, unknown> | null; session?: string; jwt?: string };
type Claims = { sub: string; email: string; exp: number };

export class AuthError extends UserError {
  constructor(public readonly code: string, message: string) {
    super(message);
    this.name = "AuthError";
  }
}

const messages: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "That email and password don't match. Try again or reset your password.",
  USER_ALREADY_EXISTS: "This email already has an account. Sign in instead.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "This email already has an account. Sign in instead.",
  INVALID_OTP: "That code isn't right, or this email has no account yet. Your password was not changed.",
  USER_NOT_FOUND: "That code isn't right, or this email has no account yet. Your password was not changed.",
  OTP_EXPIRED: "That code has expired. Ask for a new one.",
  TOO_MANY_ATTEMPTS: "Too many tries. Ask for a new code.",
  PASSWORD_TOO_SHORT: "Use at least 8 characters for your password.",
  INVALID_PASSWORD: "Your current password isn't right.",
  INVALID_EMAIL: "Enter a valid email address.",
  OFFLINE: "Tosder can't connect. Check your internet and try again.",
};

let jwt: { token: string; claims: Claims } | null = null;
let pending: Promise<string | null> | null = null;
let anonymous: { token: string; claims: Claims } | null = null;
const listeners = new Set<() => void>();

const readSession = () => { try { return localStorage.getItem(key); } catch { return null; } };
const decode = (token: string) => {
  const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
  return { token, claims: JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(payload), (c) => c.charCodeAt(0)))) as Claims };
};
const isFresh = (held: { claims: Claims } | null) => Boolean(held && held.claims.exp * 1000 > Date.now() + 60_000);

function store(session: string | null) {
  jwt = null;
  try {
    if (session) localStorage.setItem(key, session);
    else localStorage.removeItem(key);
  } catch { /* Private browsing: the session lasts until the tab closes. */ }
  if (!session && typeof caches !== "undefined") caches.delete(fileCache).catch(() => {});
}

/** Called when someone signs in or out, in this tab or another. */
export function onSessionChange(listener: () => void) {
  const fromOtherTab = (event: StorageEvent) => { if (event.key === key) { jwt = null; listener(); } };
  listeners.add(listener);
  window.addEventListener("storage", fromOtherTab);
  return () => { listeners.delete(listener); window.removeEventListener("storage", fromOtherTab); };
}
const announce = () => listeners.forEach((listener) => listener());

async function call(path: string, body?: object): Promise<Reply> {
  const session = readSession();
  let response: Response;
  try {
    response = await fetch(config.relay + path, {
      method: body ? "POST" : "GET",
      body: body && JSON.stringify(body),
      headers: { "content-type": "application/json", ...(session && { authorization: `Bearer ${session}` }) },
    });
  } catch {
    throw new AuthError("OFFLINE", messages.OFFLINE);
  }
  const reply = (await response.json().catch(() => ({ data: null }))) as Reply & { code?: string };
  if (!response.ok) {
    const code = String(reply.data?.code ?? reply.code ?? response.status);
    const fallback = response.status === 429 ? "Too many tries. Wait a minute and try again." : "Something went wrong. Please try again.";
    throw new AuthError(code, messages[code] ?? fallback);
  }
  if (reply.session) store(reply.session);
  if (reply.jwt) jwt = decode(reply.jwt);
  return reply;
}

/** A short-lived pass for the signed-in person, or null when signed out. */
async function userToken(): Promise<string | null> {
  if (!readSession()) return null;
  if (isFresh(jwt)) return jwt!.token;
  pending ??= call("/get-session").then((reply) => {
    if (reply.data) return jwt?.token ?? null;
    store(null);
    announce();
    return null;
  }).finally(() => { pending = null; });
  return pending;
}

export async function currentClaims() {
  return (await userToken()) ? jwt!.claims : null;
}

/** The pass sent with each database request. Visitors get one that opens only public data. */
export async function databaseToken(): Promise<string> {
  const token = await userToken();
  if (token) return token;
  if (!isFresh(anonymous)) {
    const reply = await fetch(`${config.auth}/token/anonymous`).then((response) => response.json());
    anonymous = decode(reply.token);
  }
  return anonymous!.token;
}

export const sendResetCode = (email: string) => call("/email-otp/send-verification-otp", { email, type: "forget-password" });
export const sendConfirmationCode = (email: string) => call("/email-otp/send-verification-otp", { email, type: "email-verification" });
export async function confirmEmail(email: string, otp: string) {
  try { await call("/email-otp/verify-email", { email, otp }); }
  catch (error) { throw error instanceof AuthError && error.code === "INVALID_OTP" ? new AuthError(error.code, "That code isn't right. Check it and try again.") : error; }
}
export const changePassword = (currentPassword: string, newPassword: string) => call("/change-password", { currentPassword, newPassword, revokeOtherSessions: true });
export const resetPassword = (email: string, otp: string, password: string) => call("/email-otp/reset-password", { email, otp, password });

export async function signUp(name: string, email: string, password: string) {
  await call("/sign-up/email", { name, email, password });
  announce();
}
export async function signIn(email: string, password: string) {
  await call("/sign-in/email", { email, password });
  announce();
}
/** Things to finish while the person is still signed in. */
export const beforeSignOut = new Set<() => Promise<unknown>>();
export async function signOut() {
  await Promise.allSettled([...beforeSignOut].map((finish) => finish()));
  await call("/sign-out", {}).catch(() => null);
  store(null);
  announce();
}
