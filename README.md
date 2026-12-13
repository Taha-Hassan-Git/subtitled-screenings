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

## Spike findings (13 Dec 2026, 12 requests)

**Headline: the free-tier API does not expose captioned or subtitled screenings.** Across 100 London events, including 80 films and 5,664 showings at Vue, Odeon, Cineworld, Picturehouse and Everyman, **no event, schedule or performance had a single property**. `tags=subtitled` and `tags=captioned` return nothing UK-wide, and so do `name=subtitled` and `name=caption`. No field, including descriptions, contains caption wording. Until Data Thistle says where this data lives, the adapter produces zero screenings from real data.

**Checked against a known captioned showing** (Avengers: Doomsday, Odeon Acton, Wed 16 Dec 2026 10:20, supplied by the team). The API has that showing, but it is identical to the other 40 showings of the film at Odeon Acton that day: `properties: []`, `tickets: []`, `duration: null`, and a booking link in the same format. A London name search for "Avengers: Doomsday" returns one event only, so there is no separate captioned listing either. IMAX, 3D, captioned and standard showings are all merged into one undifferentiated list.

Raw responses are in `samples/` locally. They are gitignored, because the ToS limits caching to 24h.

| # | Question | Answer |
|---|---|---|
| 1 | What is an event? | **One film** (e.g. "Avengers: Doomsday"), not per venue. `town=London` gives that film's London schedules (42 venues for Avengers). |
| 2 | Schedules shape | `schedules[]` has one entry per venue, with `place` embedded. `schedules[].performances[]` has one entry per showing: `ts`, `time_unknown`, `duration`, `tickets`, `properties`, `links`. Other schedule keys: `start_ts`, `end_ts`, `performance_space` and `ticket_summary` (both empty in samples). |
| 3 | Where is captioning flagged? | **Nowhere visible on the free tier.** All `properties` were empty, at every level. Empty properties come back as `[]`, not `{}`. |
| 4 | English captioned vs foreign subtitled? | A `foreign` tag exists on some films (event level). Nothing marks English captions. |
| 5 | Other accessibility (AD, relaxed)? | None found. |
| 6 | Venue data | **Depends on `fields`.** With `fields=...schedules...`, `place` is only `{name, place_id}`. With no `fields` param it includes `address`, `town`, `postal_code`, `lat`, `lon` (and `lng`). That's enough for postcode/radius search. The client now sends no `fields` by default. |
| 7 | Booking links | Yes, per performance: `links[{type:"booking", url}]`. The URL is a `datathistle.com/details/...` redirect. Render it as a link only. |
| 8 | Total count? | **No.** Pagination uses `Link: <...>; rel="next"` and `X-Next` headers. |
| 9 | Dataset sizes | London films: more than 5 pages of 20 (not paged to the end). `npm run dry-run` pages through with `fields=event_id` to measure it. Not run yet. |
| 10 | Do empty pages cost quota? | **Yes**, every request counts. |
| 11 | Quota window / visibility | **Calendar month.** Headers `X-RateLimit-Limit: 1000`, `X-RateLimit-Remaining`, `X-RateLimit-Reset` (1 Jan 2027 00:00 UTC). The client returns `quotaRemaining`. |
| 12–14 | `since` / deleted semantics | Not tested yet; needs observation over several days. |
| 15–17 | Product | For the team to decide. |

Other API quirks:
- `tags=[film]` (the documented bracket form) returns `[]`, while `tags=film` works. The comma-separated multi-tag form is untested.
- Film certificate isn't a field; it only appears in image `alt_text` (e.g. "Primetime 15").
- The default window really is 2 weeks: showings ran from now to +14 days.

## Next step: ask Data Thistle

Their website shows captioned screenings, so the data exists somewhere. Questions for support:
1. Where are subtitled, captioned and audio-described performances flagged in the API: performance `properties`, a tag, or something else?
2. Is that data limited to a paid tier?
3. What syntax filters on more than one tag?

If it's paid-only or not in the API, we need a different source (e.g. venue feeds), and the adapter boundary means only `src/datathistle/` gets replaced.
