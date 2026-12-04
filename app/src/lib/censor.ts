const LIST_URL =
  "https://raw.githubusercontent.com/Hazzz895/FckCensorData/refs/heads/main/list.json";
const CACHE_KEY = "mashiro.censor.map";
const TTL = 1000 * 60 * 60 * 24;

let map: Record<string, string> = {};
let loaded = false;
let loading: Promise<void> | null = null;

function key(id: string): string {
  return id.split(":")[0];
}

function loadCache(): { at: number; map: Record<string, string> } | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      at: number;
      map: Record<string, string>;
    };
    if (!parsed || typeof parsed.map !== "object" || !parsed.map) return null;
    return parsed;
  } catch {
    return null;
  }
}

function persist(): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), map }));
  } catch {}
}

export async function ensureCensorList(): Promise<void> {
  if (loaded) return;
  if (loading) return loading;
  const cached = loadCache();
  if (cached) {
    map = cached.map;
    if (Date.now() - cached.at < TTL) {
      loaded = true;
      return;
    }
  }
  loading = fetch(LIST_URL, { signal: AbortSignal.timeout(5000) })
    .then((r) =>
      r.ok ? r.json() : Promise.reject(new Error(String(r.status))),
    )
    .then((data: unknown) => {
      const tracks =
        data && typeof data === "object"
          ? ((data as { tracks?: Record<string, unknown> }).tracks ?? {})
          : {};
      const next: Record<string, string> = {};
      for (const [id, url] of Object.entries(tracks)) {
        if (typeof url === "string" && url) next[key(String(id))] = url;
      }
      map = next;
      loaded = true;
      persist();
    })
    .catch(() => {
      loaded = true;
    })
    .finally(() => {
      loading = null;
    });
  return loading;
}

export function isCensored(id: string | null | undefined): boolean {
  if (!id) return false;
  return Boolean(map[key(String(id))]);
}

export function censorUrl(id: string | null | undefined): string | null {
  if (!id) return null;
  return map[key(String(id))] ?? null;
}

const PREFER_KEY = "mashiro.censor.prefer";

type Preference = "clean" | "original";

function readPrefer(): Record<string, Preference> {
  try {
    const raw = localStorage.getItem(PREFER_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, Preference>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

let prefer: Record<string, Preference> = readPrefer();

function persistPrefer(): boolean {
  try {
    localStorage.setItem(PREFER_KEY, JSON.stringify(prefer));
    return true;
  } catch {
    return false;
  }
}

export function prefersOriginal(id: string | null | undefined): boolean {
  if (!id) return false;
  return prefer[key(String(id))] === "original";
}

export function setPrefersOriginal(
  id: string | null | undefined,
  value: boolean,
): boolean {
  if (!id) return false;
  const k = key(String(id));
  if (value) prefer[k] = "original";
  else delete prefer[k];
  return persistPrefer();
}
