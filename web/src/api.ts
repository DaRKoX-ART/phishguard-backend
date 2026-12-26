declare global { interface Window { __PG_API__?: string } }

const base = () => `${window.__PG_API__ ?? "http://localhost:4000"}/api`;
// No persistent bearer token: refreshing/closing this page requires signing in again.
// Clear tokens left behind by older versions without reading or reusing them.
sessionStorage.removeItem('pg_token');
localStorage.removeItem('pg_token');
let accessToken: string | null = null;
export const session = { get: () => accessToken, set: (token: string | null) => { accessToken=token; } };

export async function request(path: string, method = "GET", body?: unknown, signal?: AbortSignal): Promise<Response> {
  const token = session.get();
  let res: Response;
  try {
    res = await fetch(base() + path, {
      method,
      signal,
      headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    if (signal?.aborted) throw new Error("Stopped waiting for the response. You can try again.");
    throw new Error("Cannot reach the server. It may be waking up; try again in a minute.");
  }
  if (!res.ok) {
    const message = await res.json().then((j) => j.error).catch(() => res.statusText);
    if (res.status === 401 && token) { session.set(null); location.assign("/login"); }
    throw new Error(message);
  }
  return res;
}

export async function api<T = any>(path: string, method = "GET", body?: unknown, signal?: AbortSignal): Promise<T> {
  const res = await request(path, method, body, signal);
  return (res.status === 204 ? undefined : await res.json()) as T;
}

export async function download(path: string, filename: string) {
  const url = URL.createObjectURL(await (await request(path)).blob());
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
