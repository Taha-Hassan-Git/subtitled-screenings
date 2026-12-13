/**
 * Sizes a full nightly sync. For each candidate query, makes ONE limit=1 request
 * to read the total, then reports pages needed vs the ~33/day budget.
 *   npm run dry-run -- [captionTag]
 * Cost: 1 request per query below (3 without a caption tag, 4 with).
 * If the API doesn't report totals, it says so and you'll need to page instead.
 */
import { DataThistleClient, MAX_PAGE_SIZE, MONTHLY_QUOTA, configFromEnv, type EventsQuery } from "../src/datathistle/client.ts";

const DAILY_BUDGET = Math.floor(MONTHLY_QUOTA / 31);
const captionTag = process.argv[2];
const queries: Array<[string, EventsQuery]> = [
  ["UK films, 2 weeks", { tags: ["film"] }],
  ["London films, 2 weeks", { tags: ["film"], town: "London" }],
  ["London films, 4 weeks", { tags: ["film"], town: "London", max_date: new Date(Date.now() + 28 * 864e5).toISOString().slice(0, 10) }],
];
if (captionTag) {
  queries.push([`UK films tagged ${captionTag}`, { tags: ["film", captionTag] }]);
  queries.push([`London films tagged ${captionTag}`, { tags: ["film", captionTag], town: "London" }]);
}

const client = new DataThistleClient({ ...configFromEnv("dry-run"), maxRequestsPerRun: queries.length });
console.log(`Daily budget ≈ ${DAILY_BUDGET} requests (${MONTHLY_QUOTA}/month)\n`);
for (const [label, q] of queries) {
  const page = await client.events({ ...q, limit: 1, fields: ["event_id"] });
  if (page.total === undefined) { console.log(`${label}: total not reported by API`); continue; }
  const pages = Math.ceil(page.total / MAX_PAGE_SIZE);
  const verdict = pages <= DAILY_BUDGET ? "fits Option A (full nightly replace)" : "too big for nightly replace → Option B";
  console.log(`${label}: ${page.total} events → ${pages} requests/full sync. ${verdict}`);
}
console.log(`\nRequests made: ${client.requestCount}`);
