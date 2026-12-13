/**
 * The only code that talks to the Data Thistle HTTP API.
 *
 * Every request is appended to logs/requests.jsonl (key redacted) so quota use
 * is always visible: `npm run quota`. Each process also has a hard cap
 * (DATATHISTLE_MAX_REQUESTS_PER_RUN) so a bug can't burn the monthly allowance.
 */
import { appendFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import type { DTEvent } from "./types.ts";

/**
 * Spike finding: passing `fields=...schedules...` strips `place` down to
 * {name, place_id}. With no `fields` param, `place` includes address, town,
 * postal_code, lat and lon. So the default is to send no `fields`. Use
 * ID_FIELDS only when the venue doesn't matter.
 */
export const ID_FIELDS = ["event_id"] as const;
export const MAX_PAGE_SIZE = 20;
export const MONTHLY_QUOTA = 1000;

export const REQUEST_LOG = resolve(import.meta.dirname, "../../logs/requests.jsonl");

export interface EventsQuery {
  tags?: string[];
  town?: string;
  lat?: number;
  lon?: number;
  distance?: number;
  since?: string;
  min_date?: string;
  max_date?: string;
  status?: "live" | "deleted";
  order?: "modified_ts" | "ts" | "name";
  place_id?: string;
  name?: string;
  fields?: readonly string[];
  page?: number;
  limit?: number;
}

export interface EventsPage {
  events: DTEvent[];
  /** Total matching events, if the API told us. Spike: Data Thistle never does. */
  total?: number;
  /** Spike: pagination is via `Link: rel="next"` / `X-Next` headers. */
  hasNext: boolean;
  /** From X-RateLimit-Remaining: requests left this calendar month. */
  quotaRemaining?: number;
  status: number;
  headers: Record<string, string>;
  /** The parsed body, untouched, for saving as a sample. */
  raw: unknown;
}

export interface ClientConfig {
  apiKey: string;
  baseUrl: string;
  auth: "bearer" | "query";
  maxRequestsPerRun: number;
  /** Free-text reason, written to the log with each request. */
  purpose?: string;
}

export function configFromEnv(purpose?: string): ClientConfig {
  const apiKey = process.env.DATATHISTLE_API_KEY ?? "";
  const auth = (process.env.DATATHISTLE_AUTH ?? "bearer") as ClientConfig["auth"];
  if (!apiKey && auth === "query") {
    throw new Error("DATATHISTLE_API_KEY is not set (needed for DATATHISTLE_AUTH=query).");
  }
  return {
    // With bearer auth the key may be injected by an outbound proxy instead of
    // living in this process; a placeholder is sent and replaced in transit.
    apiKey: apiKey || "injected-by-proxy",
    baseUrl: (process.env.DATATHISTLE_BASE_URL ?? "https://api.datathistle.com/v1").replace(/\/$/, ""),
    auth,
    maxRequestsPerRun: Number(process.env.DATATHISTLE_MAX_REQUESTS_PER_RUN ?? 5),
    purpose,
  };
}

/**
 * Spike finding: `tags=[film]` returns nothing, `tags=film` works. Multiple tags
 * are sent comma-separated; that form is UNTESTED.
 */
function encodeQuery(q: EventsQuery): URLSearchParams {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) {
    if (v === undefined) continue;
    if (k === "fields") p.set(k, (v as string[]).join(","));
    else if (Array.isArray(v)) p.set(k, v.join(","));
    else p.set(k, String(v));
  }
  return p;
}

const TOTAL_HEADERS = ["x-total-count", "x-total", "total-count", "x-pagination-total"];

function extractTotal(body: unknown, headers: Record<string, string>): number | undefined {
  for (const h of TOTAL_HEADERS) {
    const n = Number(headers[h]);
    if (headers[h] !== undefined && Number.isFinite(n)) return n;
  }
  if (body && typeof body === "object" && !Array.isArray(body)) {
    const b = body as Record<string, unknown>;
    for (const k of ["total", "count", "total_count", "hits"]) {
      if (typeof b[k] === "number") return b[k] as number;
    }
    const meta = (b.meta ?? b.pagination) as Record<string, unknown> | undefined;
    if (meta) for (const k of ["total", "count", "total_count"]) if (typeof meta[k] === "number") return meta[k] as number;
  }
  return undefined;
}

function extractEvents(body: unknown): DTEvent[] {
  if (Array.isArray(body)) return body as DTEvent[];
  if (body && typeof body === "object") {
    const b = body as Record<string, unknown>;
    for (const k of ["events", "data", "results", "items"]) if (Array.isArray(b[k])) return b[k] as DTEvent[];
  }
  return [];
}

export class QuotaGuardError extends Error {}

export class DataThistleClient {
  private requestsThisRun = 0;
  constructor(private readonly cfg: ClientConfig) {}

  get requestCount(): number {
    return this.requestsThisRun;
  }

  async events(query: EventsQuery): Promise<EventsPage> {
    if (this.requestsThisRun >= this.cfg.maxRequestsPerRun) {
      throw new QuotaGuardError(
        `Refusing request ${this.requestsThisRun + 1}: DATATHISTLE_MAX_REQUESTS_PER_RUN=${this.cfg.maxRequestsPerRun}`,
      );
    }
    const q: EventsQuery = { ...query };
    if (q.limit !== undefined && q.limit > MAX_PAGE_SIZE) q.limit = MAX_PAGE_SIZE;
    const params = encodeQuery(q);
    const headers: Record<string, string> = { Accept: "application/json" };
    if (this.cfg.auth === "bearer") headers.Authorization = `Bearer ${this.cfg.apiKey}`;
    else params.set("key", this.cfg.apiKey);

    const url = `${this.cfg.baseUrl}/events?${params}`;
    this.requestsThisRun++;
    const started = Date.now();
    let status = 0;
    let resHeaders: Record<string, string> = {};
    let body: unknown;
    let bytes = 0;
    let error: string | undefined;
    try {
      const res = await fetch(url, { headers });
      status = res.status;
      resHeaders = Object.fromEntries(res.headers.entries());
      const text = await res.text();
      bytes = text.length;
      try {
        body = JSON.parse(text);
      } catch {
        body = text;
      }
      if (!res.ok) error = `HTTP ${res.status}: ${text.slice(0, 300)}`;
    } catch (e) {
      error = String(e);
    } finally {
      logRequest({
        at: new Date().toISOString(),
        purpose: this.cfg.purpose,
        url: url.replace(/([?&]key=)[^&]+/, "$1REDACTED"),
        status,
        ms: Date.now() - started,
        bytes,
        // Headers worth keeping an eye on: pagination totals and any rate-limit hints.
        headers: Object.fromEntries(
          Object.entries(resHeaders).filter(([k]) => /total|count|page|link|rate|limit|quota|remaining/i.test(k)),
        ),
        error,
      });
    }
    if (error) throw new Error(error);
    const remaining = Number(resHeaders["x-ratelimit-remaining"]);
    return {
      events: extractEvents(body),
      total: extractTotal(body, resHeaders),
      hasNext: !!resHeaders["x-next"] || /rel="next"/.test(resHeaders["link"] ?? ""),
      quotaRemaining: Number.isFinite(remaining) ? remaining : undefined,
      status,
      headers: resHeaders,
      raw: body,
    };
  }
}

export interface RequestLogEntry {
  at: string;
  purpose?: string;
  url: string;
  status: number;
  ms: number;
  bytes: number;
  headers: Record<string, string>;
  error?: string;
}

function logRequest(entry: RequestLogEntry): void {
  mkdirSync(dirname(REQUEST_LOG), { recursive: true });
  appendFileSync(REQUEST_LOG, JSON.stringify(entry) + "\n");
  console.error(`[datathistle] ${entry.status || "ERR"} ${entry.url} (${entry.ms}ms, ${entry.bytes}B)`);
}
