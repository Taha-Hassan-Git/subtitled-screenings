/** Offline. Summarises logs/requests.jsonl: requests this calendar month and last 30 days. */
import { existsSync, readFileSync } from "node:fs";
import { MONTHLY_QUOTA, REQUEST_LOG, type RequestLogEntry } from "../src/datathistle/client.ts";

if (!existsSync(REQUEST_LOG)) { console.log("No requests logged yet."); process.exit(0); }
const entries: RequestLogEntry[] = readFileSync(REQUEST_LOG, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
const now = new Date();
const month = entries.filter((e) => e.at.slice(0, 7) === now.toISOString().slice(0, 7)).length;
const rolling = entries.filter((e) => now.getTime() - new Date(e.at).getTime() < 30 * 864e5).length;
console.log(`Logged requests: ${entries.length} total, ${month} this calendar month, ${rolling} in last 30 days (quota ${MONTHLY_QUOTA}).`);
const byPurpose = new Map<string, number>();
for (const e of entries) byPurpose.set(e.purpose ?? "?", (byPurpose.get(e.purpose ?? "?") ?? 0) + 1);
for (const [p, n] of byPurpose) console.log(`  ${p}: ${n}`);
