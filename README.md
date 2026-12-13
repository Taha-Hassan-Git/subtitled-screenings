# Subtitled screenings: data layer spike

Finds subtitled and captioned cinema screenings in London using the Data Thistle API, and maps them to our own `Screening` type.

## Layout

| Path | What it is |
|---|---|
| `src/screening.ts` | Our domain types (`Screening`, `ScreeningsSnapshot`) and the 24h freshness check. The Next.js app imports only this. |
| `src/datathistle/client.ts` | The only code that calls the API. Logs every request to `logs/requests.jsonl` and enforces a per-run request cap. |
| `src/datathistle/adapter.ts` | Maps Data Thistle events to `Screening[]`. Caption detection is **provisional** until the spike shows where the flags live. |
| `src/datathistle/types.ts` | Raw API shapes, written from the docs before seeing a real response. |
| `scripts/spike.ts` | `npm run spike [-- <captionTag>]`: the 2–3 request spike from the brief. Saves raw JSON to `samples/`. |
| `scripts/analyse-samples.ts` | `npm run analyse`: 0 requests. Lists every tag/property at event, schedule and performance level, plus place fields. |
| `scripts/dry-run.ts` | `npm run dry-run [-- <captionTag>]`: one `limit=1` request per candidate query to size a full nightly sync against the ~33/day budget. |
| `scripts/quota.ts` | `npm run quota`: 0 requests. Requests used this month, from the log. |

## Setup

```sh
npm install
cp .env.example .env   # add DATATHISTLE_API_KEY; never commit it
set -a; . ./.env; set +a
npm test
```

`DATATHISTLE_MAX_REQUESTS_PER_RUN` (default 5) caps every script run. The spike and dry-run set their own lower caps.

## ToS rules the code already follows

- `isSnapshotFresh()` rejects data older than 24h, so the UI can show "listings temporarily unavailable".
- No URL from the API is fetched. `bookingUrl` is for rendering a link only.
- Venue data comes only from what is embedded in event records; no Place Data calls.
- Every request is logged with its purpose.

## Open questions: status

Answers go here once the spike has run.

| # | Question | Answer |
|---|---|---|
| 1–2 | Event / schedule / performance shape | pending spike |
| 3–5 | Where captioning and accessibility are flagged | pending spike |
| 6–7 | Venue fields and booking links on the free tier | pending spike |
| 8 | Total count in response | pending spike |
| 9 | Dataset sizes | pending dry-run |
| 10–14 | Quota and sync semantics | need Data Thistle docs/support, or observation over several days |
| 15–17 | Product | for the team to decide |
