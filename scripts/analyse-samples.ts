/**
 * Offline (0 requests). Inventories every tag and property key across samples/,
 * at each level, so we can see where caption flags live. Then runs the adapter.
 */
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { flagsOf, toScreeningsAll } from "../src/datathistle/adapter.ts";
import type { DTEvent } from "../src/datathistle/types.ts";

const SAMPLES = resolve(import.meta.dirname, "../samples");
const files = readdirSync(SAMPLES).filter((f) => f.endsWith(".json"));
if (!files.length) { console.log("No samples yet. Run npm run spike first."); process.exit(0); }

const counts = new Map<string, number>();
const bump = (k: string) => counts.set(k, (counts.get(k) ?? 0) + 1);
const placeKeys = new Set<string>(); const perfKeys = new Set<string>(); const scheduleKeys = new Set<string>();
const events = new Map<string, DTEvent>();

for (const f of files) {
  const { body, headers } = JSON.parse(readFileSync(resolve(SAMPLES, f), "utf8"));
  console.log(`\n== ${f}\n  body type: ${Array.isArray(body) ? "array" : typeof body}${body && !Array.isArray(body) && typeof body === "object" ? ` keys=${Object.keys(body).join(",")}` : ""}`);
  console.log(`  headers: ${Object.keys(headers ?? {}).join(", ")}`);
  const list: DTEvent[] = Array.isArray(body) ? body : body?.events ?? body?.data ?? body?.results ?? [];
  for (const e of list) events.set(e.event_id, e);
}

for (const e of events.values()) {
  flagsOf(e.tags, e.properties, "event").forEach((f) => bump(f.replace(/=.*/, "=…")));
  for (const s of e.schedules ?? []) {
    Object.keys(s).forEach((k) => scheduleKeys.add(k));
    Object.keys(s.place ?? {}).forEach((k) => placeKeys.add(k));
    flagsOf(s.tags, s.properties, "schedule").forEach((f) => bump(f.replace(/=.*/, "=…")));
    for (const p of s.performances ?? []) {
      Object.keys(p).forEach((k) => perfKeys.add(k));
      flagsOf(undefined, p.properties, "perf").forEach(bump);
    }
  }
}

console.log(`\nUnique events: ${events.size}`);
console.log(`schedule keys: ${[...scheduleKeys].join(", ")}`);
console.log(`place keys (free tier): ${[...placeKeys].join(", ")}`);
console.log(`performance keys: ${[...perfKeys].join(", ")}`);
console.log("\nFlags by frequency (caption/subtitle/access-ish marked *):");
for (const [k, n] of [...counts].sort((a, b) => b[1] - a[1])) {
  const star = /subtit|caption|hoh|sdh|deaf|audio|descri|relaxed|autism|dementia|access/i.test(k) ? "*" : " ";
  console.log(` ${star} ${String(n).padStart(4)}  ${k}`);
}
const screenings = toScreeningsAll([...events.values()]);
console.log(`\nAdapter output: ${screenings.length} screenings with on-screen text`);
for (const s of screenings.slice(0, 10)) console.log(`  ${s.startsAt}  ${s.film.title} @ ${s.venue.name} [${s.textTrack}] ${s.matchedFlags.join(" ")}`);
