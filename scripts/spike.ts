/**
 * The first spike from the brief. Makes at most 3 requests and saves raw JSON to samples/.
 *   npm run spike            # steps 1 and 2
 *   npm run spike -- <tag>   # also step 3: tags=[film,<tag>] UK-wide, once you know the caption tag
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { DataThistleClient, configFromEnv } from "../src/datathistle/client.ts";

const SAMPLES = resolve(import.meta.dirname, "../samples");
mkdirSync(SAMPLES, { recursive: true });
const client = new DataThistleClient({ ...configFromEnv("spike"), maxRequestsPerRun: 3 });

async function save(name: string, query: Parameters<DataThistleClient["events"]>[0]) {
  const page = await client.events(query);
  writeFileSync(resolve(SAMPLES, `${name}.json`), JSON.stringify({ query, status: page.status, headers: page.headers, body: page.raw }, null, 2));
  console.log(`${name}: ${page.events.length} events, total=${page.total ?? "not reported"}`);
  return page;
}

// Spike finding: no `fields` param, so `place` keeps its address and lat/lon.
await save("01-london-films-limit1", { tags: ["film"], town: "London", limit: 1 });
await save("02-london-films-limit20", { tags: ["film"], town: "London", limit: 20 });
const captionTag = process.argv[2];
if (captionTag) await save(`03-uk-films-${captionTag}`, { tags: ["film", captionTag], limit: 20 });
console.log(`Requests made: ${client.requestCount}. Next: npm run analyse`);
