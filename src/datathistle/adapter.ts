/**
 * Maps Data Thistle events to our Screening type. The rest of the app depends
 * on this module's output only, so the source can be swapped.
 *
 * Shape (confirmed in the spike): event = one film; event.schedules = one per
 * venue; schedule.performances = individual showings.
 *
 * Classification is UNPROVEN: on the free tier the spike found no caption or
 * subtitle flags anywhere (0 properties across 5,664 London showings; no
 * `subtitled`/`captioned` tags; no matching names). The patterns below are
 * guesses that will match if flags ever appear in tags or properties at event,
 * schedule or performance level. Performance-level flags win when present.
 */
import type { AccessibilityFeature, Screening, TextTrack, Venue } from "../screening.ts";
import type { DTEvent, DTPerformance, DTProperties, DTSchedule, DTTicket } from "./types.ts";

const CAPTION_RE = /caption|\bcc\b|\bhoh\b|hard.of.hearing|\bsdh\b|deaf/i;
const SUBTITLE_RE = /subtit/i;
const FOREIGN_RE = /foreign|world.cinema|non.english/i;

const ACCESSIBILITY: Array<[AccessibilityFeature, RegExp]> = [
  ["audio-described", /audio.?descri|\bad\b/i],
  ["relaxed", /relaxed|autism|sensory/i],
  ["dementia-friendly", /dementia/i],
  ["parent-and-baby", /parent.*bab|carers?.(and|&).bab|baby/i],
  ["wheelchair-accessible", /wheelchair/i],
];

/** Flatten tags and properties into strings like "tag:subtitled" or "prop:performance.subtitled". */
export function flagsOf(tags: string[] | undefined, props: DTProperties | undefined, level: string): string[] {
  const out: string[] = [];
  for (const t of tags ?? []) out.push(`${level}.tag:${t}`);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === false || v === null || v === undefined || v === "") continue;
    if (v === true) out.push(`${level}.prop:${k}`);
    else out.push(`${level}.prop:${k}=${typeof v === "object" ? JSON.stringify(v) : String(v)}`);
  }
  return out;
}

const isTextFlag = (f: string) => CAPTION_RE.test(f) || SUBTITLE_RE.test(f);

export function classify(flags: string[]): { textTrack?: TextTrack; accessibility: AccessibilityFeature[]; matched: string[] } {
  const captionFlags = flags.filter((f) => CAPTION_RE.test(f));
  const subtitleFlags = flags.filter((f) => SUBTITLE_RE.test(f));
  const foreign = flags.some((f) => FOREIGN_RE.test(f)) || flags.some(isNonEnglishLanguageFlag);

  let textTrack: TextTrack | undefined;
  if (captionFlags.length) textTrack = "captioned";
  else if (subtitleFlags.length) textTrack = foreign ? "subtitled-foreign" : "subtitled-unknown";

  const accessibility = ACCESSIBILITY.filter(([, re]) => flags.some((f) => re.test(f))).map(([a]) => a);
  const matched = flags.filter((f) => isTextFlag(f) || ACCESSIBILITY.some(([, re]) => re.test(f)));
  return { textTrack, accessibility, matched };
}

function isNonEnglishLanguageFlag(f: string): boolean {
  const m = /language=(.+)$/i.exec(f);
  return !!m && !/english|^en$/i.test(m[1]!);
}

function venueOf(s: DTSchedule): Venue {
  const p = s.place ?? {};
  return {
    sourceId: String(p.place_id ?? s.place_id ?? "unknown"),
    name: p.name ?? "Unknown venue",
    address: p.address,
    town: p.town,
    postcode: p.postal_code,
    lat: typeof p.lat === "number" ? p.lat : undefined,
    lon: typeof p.lng === "number" ? p.lng : typeof p.lon === "number" ? p.lon : undefined,
  };
}

function firstTicketUrl(...lists: Array<DTTicket[] | undefined>): string | undefined {
  for (const l of lists) for (const t of l ?? []) if (t.url) return t.url;
  return undefined;
}

/** Spike: booking URLs live in performance.links with type "booking" (a datathistle.com redirect). */
function bookingLink(links: DTPerformance["links"]): string | undefined {
  return links?.find((l) => l.type === "booking" && l.url)?.url;
}

function num(v: unknown): number | undefined {
  const n = typeof v === "number" ? v : typeof v === "string" ? parseInt(v, 10) : NaN;
  return Number.isFinite(n) ? n : undefined;
}

function filmOf(e: DTEvent): Screening["film"] {
  const props = e.properties ?? {};
  const find = (re: RegExp) => Object.entries(props).find(([k]) => re.test(k))?.[1];
  const cert = find(/rating|certificate|cert$/i);
  return {
    title: e.name ?? "Untitled",
    certificate: cert === undefined ? undefined : String(cert),
    runtimeMinutes: num(find(/runtime|duration/i)),
  };
}

/** One Screening per (event, schedule, performance) that has on-screen text. */
export function toScreenings(event: DTEvent): Screening[] {
  const eventFlags = flagsOf(event.tags, event.properties, "event");
  const out: Screening[] = [];
  for (const schedule of event.schedules ?? []) {
    const scheduleFlags = flagsOf(schedule.tags, schedule.properties, "schedule");
    const perfs: DTPerformance[] = schedule.performances ?? [];
    const anyPerfTextFlag = perfs.some((p) => flagsOf(undefined, p.properties, "perf").some(isTextFlag));
    const venue = venueOf(schedule);
    for (const perf of perfs) {
      if (!perf.ts) continue;
      const perfFlags = flagsOf(undefined, perf.properties, "perf");
      // If any performance in this schedule carries its own text flag, trust
      // performance-level flags only (event-level "subtitled" would otherwise
      // mark every showing).
      const flags = anyPerfTextFlag
        ? [...perfFlags, ...[...eventFlags, ...scheduleFlags].filter((f) => !isTextFlag(f))]
        : [...eventFlags, ...scheduleFlags, ...perfFlags];
      const c = classify(flags);
      if (!c.textTrack) continue;
      out.push({
        id: `datathistle:${event.event_id}:${venue.sourceId}:${perf.ts}`,
        source: "datathistle",
        sourceEventId: event.event_id,
        film: filmOf(event),
        venue,
        startsAt: perf.ts,
        timeUnknown: perf.time_unknown === true,
        textTrack: c.textTrack,
        accessibility: c.accessibility,
        bookingUrl: bookingLink(perf.links) ?? firstTicketUrl(perf.tickets, schedule.tickets),
        matchedFlags: c.matched,
      });
    }
  }
  return out;
}

export function toScreeningsAll(events: DTEvent[]): Screening[] {
  return events.flatMap(toScreenings);
}
