import { test } from "node:test";
import assert from "node:assert/strict";
import { toScreenings } from "./adapter.ts";
import { isSnapshotFresh } from "../screening.ts";
import type { DTEvent } from "./types.ts";

// Hand-written fixture in the shape the spike observed (Dec 2026). Not real API
// data: raw responses can't be kept beyond 24h under the ToS. The caption/subtitle
// properties are HYPOTHETICAL; no such flags were found on the free tier.
const event: DTEvent = {
  event_id: "e1",
  name: "Some Film",
  tags: ["film"],
  properties: { "film.rating": "15", "film.runtime": "112" },
  schedules: [
    {
      place_id: "p1",
      place: { place_id: "p1", name: "Picturehouse", address: "1 Example St", town: "London", postal_code: "E8 1EJ", lat: 51.5, lon: -0.06, lng: -0.06 },
      performances: [
        { ts: "2026-12-14T18:00:00+00:00", time_unknown: null, duration: null, tickets: [], properties: { "performance.subtitled": true }, links: [{ url: "https://example.com/b", type: "booking" }] },
        { ts: "2026-12-14T21:00:00+00:00", time_unknown: null, duration: null, tickets: [], properties: [], links: [] },
        { ts: "2026-12-15T14:00:00+00:00", properties: { "performance.audio_described": true, "performance.captioned": true } },
      ],
    },
  ],
};

test("one screening per flagged performance; unflagged showings dropped", () => {
  const s = toScreenings(event);
  assert.equal(s.length, 2);
  assert.equal(s[0]!.textTrack, "subtitled-unknown");
  assert.equal(s[0]!.bookingUrl, "https://example.com/b");
  assert.equal(s[0]!.venue.postcode, "E8 1EJ");
  assert.equal(s[0]!.film.runtimeMinutes, 112);
  assert.equal(s[1]!.textTrack, "captioned");
  assert.deepEqual(s[1]!.accessibility, ["audio-described"]);
});

test("event-level flag applies to all performances when none are flagged individually", () => {
  const e: DTEvent = {
    ...event,
    tags: ["film", "foreign", "subtitled"],
    properties: [],
    schedules: [{ place_id: "p1", properties: [], performances: [{ ts: "2026-12-14T18:00:00Z", properties: [] }, { ts: "2026-12-14T20:00:00Z", properties: [] }] }],
  };
  const s = toScreenings(e);
  assert.equal(s.length, 2);
  assert.ok(s.every((x) => x.textTrack === "subtitled-foreign"));
});

test("freshness: 24h limit", () => {
  const now = new Date("2026-12-14T12:00:00Z");
  assert.equal(isSnapshotFresh({ fetchedAt: "2026-12-13T12:30:00Z" }, now), true);
  assert.equal(isSnapshotFresh({ fetchedAt: "2026-12-13T11:30:00Z" }, now), false);
});

test("real-shaped event with no flags yields no screenings", () => {
  const e: DTEvent = { ...event, properties: [], schedules: [{ ...event.schedules![0]!, properties: [], performances: [{ ts: "2026-12-14T18:00:00Z", properties: [], links: [] }] }] };
  assert.deepEqual(toScreenings(e), []);
});
