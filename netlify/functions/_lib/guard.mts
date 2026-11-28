// Shared protections for the public AI endpoints.
//
// Layers (cheapest first):
//   1. Netlify edge rate limit per IP (`config.rateLimit` in each function): shared across all
//      function instances, returns HTTP 429 before the function runs.
//   2. Origin allowlist. This only stops other *browser* pages from calling the API. It is NOT
//      authentication: any non-browser client can send any Origin header.
//   3. Request size and schema validation.
//   4. A global daily budget kept in Netlify Blobs with compare-and-swap writes (atomic across
//      instances). If the counter cannot be read or written the request is refused (fail closed).
//   5. A per-instance in-flight cap. This is best effort only, because each instance has its own
//      memory; layers 1 and 4 are what bound spend across instances.
//   6. Fixed model allowlist, hard max_tokens and a request timeout on the upstream call.

export const SITE_HOST_ALLOW = ["fabiomagalhaes.co.uk", "www.fabiomagalhaes.co.uk", "localhost", "127.0.0.1"];
const NETLIFY_SITE = "effervescent-figolla-ce6c72";

/** Models the site may ever call. Anything else is refused. */
export const ALLOWED_MODELS = ["claude-sonnet-4-5-20250929"] as const;

export const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff", vary: "Origin", ...extra },
  });

export function originAllowed(req: Request): boolean {
  const origin = req.headers.get("origin") || "";
  if (!origin) return false;
  try {
    const host = new URL(origin).hostname;
    if (SITE_HOST_ALLOW.includes(host)) return true;
    // Deploy previews of this one Netlify site only (not any *.netlify.app).
    return host === `${NETLIFY_SITE}.netlify.app` || host.endsWith(`--${NETLIFY_SITE}.netlify.app`);
  } catch {
    return false;
  }
}

/** Reads the body with a hard size cap, then parses JSON. */
export async function readJson(req: Request, maxBytes: number): Promise<{ ok: true; value: any } | { ok: false; status: number; error: string }> {
  const declared = Number(req.headers.get("content-length") || 0);
  if (declared > maxBytes) return { ok: false, status: 413, error: "payload_too_large" };
  let text = "";
  try {
    text = await req.text();
  } catch {
    return { ok: false, status: 400, error: "invalid_body" };
  }
  if (new TextEncoder().encode(text).length > maxBytes) return { ok: false, status: 413, error: "payload_too_large" };
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false, status: 400, error: "invalid_json" };
  }
}

// ---- global daily budget (atomic) ----

export interface CounterStore {
  getWithMetadata(key: string): Promise<{ data: unknown; etag?: string } | null>;
  set(key: string, value: string, opts?: { onlyIfNew?: boolean; onlyIfMatch?: string }): Promise<{ modified: boolean }>;
}

export const dayKey = (now = new Date()) => now.toISOString().slice(0, 10);

/**
 * Atomically takes one unit from the counter at `key` (compare-and-swap, safe across instances).
 * Returns {ok:false, reason:"limit"} once `limit` units are used. Throws if the store is
 * unavailable, so the caller can fail closed.
 */
export async function takeCounter(store: CounterStore, key: string, limit: number): Promise<{ ok: boolean; used: number; reason?: "limit" }> {
  for (let attempt = 0; attempt < 30; attempt++) {
    const cur = await store.getWithMetadata(key);
    let used = 0;
    let etag: string | undefined;
    if (cur) {
      used = Number(JSON.parse(String(cur.data)).used) || 0;
      etag = cur.etag;
    }
    if (used >= limit) return { ok: false, used, reason: "limit" };
    const next = JSON.stringify({ used: used + 1 });
    const res = cur && etag ? await store.set(key, next, { onlyIfMatch: etag }) : await store.set(key, next, { onlyIfNew: true });
    if (res.modified) return { ok: true, used: used + 1 };
    // Someone else won the race: re-read and retry.
    await new Promise((r) => setTimeout(r, 10 + Math.random() * 40 * Math.min(4, 1 + attempt / 5)));
  }
  throw new Error("counter_contention");
}

/** Global daily budget for an endpoint. */
export const takeDailyBudget = (store: CounterStore, name: string, limit: number, now = new Date()) => takeCounter(store, `budget/${name}/${dayKey(now)}`, limit);

/**
 * Per-client fixed-window limit kept in the shared store, so it holds across function instances
 * (unlike an in-memory Map). The IP is hashed before use so raw addresses are never stored.
 */
export async function takeIpWindow(store: CounterStore, name: string, ip: string, limit: number, windowSec: number, now = Date.now()) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${name}|${ip}`));
  const id = [...new Uint8Array(digest)].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
  const win = Math.floor(now / 1000 / windowSec);
  return takeCounter(store, `ip/${name}/${id}/${win}`, limit);
}

export const clientIp = (req: Request, context: { ip?: string } | undefined): string =>
  context?.ip || req.headers.get("x-nf-client-connection-ip") || (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "unknown";

export async function defaultStore(context?: { deploy?: { context?: string } }): Promise<CounterStore> {
  const { getStore } = await import("@netlify/blobs");
  // Production and previews use separate stores so preview testing never spends the live budget.
  const name = context?.deploy?.context === "production" ? "ai-budget" : "ai-budget-preview";
  return getStore({ name, consistency: "strong" }) as unknown as CounterStore;
}

// ---- per-instance concurrency cap (best effort) ----

const inflight = new Map<string, number>();
export function acquire(name: string, max: number): boolean {
  const n = inflight.get(name) || 0;
  if (n >= max) return false;
  inflight.set(name, n + 1);
  return true;
}
export function release(name: string) {
  inflight.set(name, Math.max(0, (inflight.get(name) || 1) - 1));
}

export const intEnv = (name: string, fallback: number): number => {
  const v = Number((globalThis as any).Netlify?.env?.get?.(name) ?? process.env[name]);
  return Number.isFinite(v) && v > 0 ? Math.floor(v) : fallback;
};

export const killSwitchOn = (): boolean => {
  const v = (globalThis as any).Netlify?.env?.get?.("AI_DISABLED") ?? process.env.AI_DISABLED;
  return v === "1" || v === "true";
};

// ---- upstream call ----

export interface UpstreamOptions {
  apiKey: string;
  model: string;
  system: string;
  messages: { role: "user" | "assistant"; content: string }[];
  maxTokens: number;
  temperature?: number;
  timeoutMs: number;
  fetchImpl?: typeof fetch;
}

export async function callAnthropic(o: UpstreamOptions): Promise<{ ok: true; text: string; usage: { input: number; output: number } } | { ok: false; status: number }> {
  if (!(ALLOWED_MODELS as readonly string[]).includes(o.model)) throw new Error("model_not_allowed");
  const maxTokens = Math.min(o.maxTokens, 2400); // hard ceiling regardless of caller
  const res = await (o.fetchImpl || fetch)("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": o.apiKey, "anthropic-version": "2023-06-01" },
    // No `tools` are ever sent: these endpoints cannot trigger tool use.
    body: JSON.stringify({ model: o.model, max_tokens: maxTokens, temperature: o.temperature ?? 0.3, system: o.system, messages: o.messages }),
    signal: AbortSignal.timeout(o.timeoutMs),
  });
  if (!res.ok) return { ok: false, status: res.status };
  const data: any = await res.json();
  return {
    ok: true,
    text: data?.content?.[0]?.text ?? "",
    usage: { input: data?.usage?.input_tokens ?? 0, output: data?.usage?.output_tokens ?? 0 },
  };
}
