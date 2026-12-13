/**
 * Sizes a full nightly sync. Data Thistle reports no total count, so this pages
 * through with fields=event_id (small payloads) until there is no next page or
 * the cap is hit. Each page is one request against the monthly quota.
 *   DRYRUN_MAX_PAGES=40 npm run dry-run -- [extraTag]
 * Default: London films over the default 2-week window. With extraTag, also
 * the London films carrying that tag (e.g. a caption tag, once one is found).
 */
import { DataThistleClient, ID_FIELDS, MAX_PAGE_SIZE, MONTHLY_QUOTA, configFromEnv, type EventsQuery } from "../src/datathistle/client.ts";

const DAILY_BUDGET = Math.floor(MONTHLY_QUOTA / 31);
const maxPages = Number(process.env.DRYRUN_MAX_PAGES ?? 40);
const extraTag = process.argv[2];
const queries: Array<[string, EventsQuery]> = [["London films, 2 weeks", { tags: ["film"], town: "London" }]];
if (extraTag) queries.push([`London films tagged ${extraTag}`, { tags: ["film", extraTag], town: "London" }]);

const client = new DataThistleClient({ ...configFromEnv("dry-run"), maxRequestsPerRun: maxPages * queries.length });
console.log(`Daily budget ≈ ${DAILY_BUDGET} requests (${MONTHLY_QUOTA}/month). Page cap per query: ${maxPages}\n`);
for (const [label, q] of queries) {
  let page = 1, events = 0, more = true, remaining: number | undefined;
  while (more && page <= maxPages) {
    const res = await client.events({ ...q, fields: ID_FIELDS, limit: MAX_PAGE_SIZE, page });
    events += res.events.length; more = res.hasNext; remaining = res.quotaRemaining; page++;
  }
  const pages = page - 1;
  const size = more ? `>${events} events (stopped at cap)` : `${events} events`;
  const verdict = more || pages > DAILY_BUDGET ? "too big for a nightly full replace → Option B" : "fits Option A (full nightly replace)";
  console.log(`${label}: ${size}, ${pages} requests. ${verdict}. Quota left: ${remaining ?? "?"}`);
}
console.log(`\nRequests made: ${client.requestCount}`);
