/**
 * Our own domain model. Nothing in here knows about Data Thistle.
 * The Next.js app should import only from this file (and the storage layer),
 * never from src/datathistle/.
 */

/** What kind of on-screen text a screening has. */
export type TextTrack =
  /** English-language film with English captions/subtitles for deaf & hard-of-hearing audiences (HoH / SDH / CC). */
  | "captioned"
  /** Foreign-language film with English subtitles. */
  | "subtitled-foreign"
  /** Source says "subtitled" but doesn't let us tell which of the above it is. */
  | "subtitled-unknown";

export type AccessibilityFeature =
  | "audio-described"
  | "relaxed"
  | "dementia-friendly"
  | "parent-and-baby"
  | "wheelchair-accessible";

export interface Venue {
  /** Stable id from the source; only used for grouping, never to fetch Place Data. */
  sourceId: string;
  name: string;
  address?: string;
  town?: string;
  postcode?: string;
  lat?: number;
  lon?: number;
}

export interface Screening {
  /** Stable id: `${source}:${eventId}:${venueId}:${startsAt}`. */
  id: string;
  source: "datathistle";
  sourceEventId: string;

  film: {
    title: string;
    /** e.g. "15", "PG". */
    certificate?: string;
    runtimeMinutes?: number;
  };

  venue: Venue;

  /** ISO 8601 with offset, as given by the source. */
  startsAt: string;
  /** True when the source only knows the date, not the time. */
  timeUnknown: boolean;

  textTrack: TextTrack;
  accessibility: AccessibilityFeature[];

  /** Shown to users as links only. Never fetched server-side (ToS). */
  bookingUrl?: string;
  /** The raw flags that made us classify this screening, kept for debugging the classifier. */
  matchedFlags: string[];
}

/** What gets written to storage and read by the Next.js app. */
export interface ScreeningsSnapshot {
  /** When the data was fetched from the source. The UI must refuse to show it if older than 24h (ToS). */
  fetchedAt: string;
  source: "datathistle";
  screenings: Screening[];
}

export const MAX_SNAPSHOT_AGE_MS = 24 * 60 * 60 * 1000;

/** The UI shows "listings temporarily unavailable" when this returns false. */
export function isSnapshotFresh(snapshot: Pick<ScreeningsSnapshot, "fetchedAt">, now = new Date()): boolean {
  const age = now.getTime() - new Date(snapshot.fetchedAt).getTime();
  return Number.isFinite(age) && age >= 0 && age <= MAX_SNAPSHOT_AGE_MS;
}
