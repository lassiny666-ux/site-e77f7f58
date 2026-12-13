// Small client helpers shared by the group workspace components: the device
// claim token lives in localStorage and rides along on every API call as
// x-member-token; the backend resolves it to the acting user.

export const TOKEN_KEY = "ght_token";

export function getToken(): string {
  try {
    return window.localStorage.getItem(TOKEN_KEY) ?? "";
  } catch {
    return "";
  }
}

export function saveToken(token: string): void {
  try {
    window.localStorage.setItem(TOKEN_KEY, token);
  } catch {
    /* storage off — the session cookie still carries the identity */
  }
}

async function request(path: string, init?: RequestInit): Promise<{ status: number; body: Record<string, unknown> }> {
  const token = getToken();
  const headers: Record<string, string> = {
    "content-type": "application/json",
    ...(token ? { "x-member-token": token } : {}),
  };
  const res = await fetch(path, { ...init, headers: { ...headers, ...((init?.headers as Record<string, string>) ?? {}) } });
  let body: Record<string, unknown> = {};
  try {
    body = (await res.json()) as Record<string, unknown>;
  } catch {
    /* empty body (e.g. CSV) */
  }
  return { status: res.status, body };
}

export function apiGet(path: string): Promise<{ status: number; body: Record<string, unknown> }> {
  return request(path);
}

export function apiSend(path: string, init: RequestInit): Promise<{ status: number; body: Record<string, unknown> }> {
  return request(path, init);
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}
