/**
 * Raw Data Thistle shapes. PROVISIONAL: written from the public docs before we
 * had a real response. Every field is optional and the adapter is defensive.
 * Tighten these once samples/ holds real responses (see scripts/analyse-samples.ts).
 */

export type DTProperties = Record<string, unknown>;

export interface DTTicket {
  url?: string;
  type?: string;
  min_price?: number;
  max_price?: number;
  currency?: string;
  [k: string]: unknown;
}

export interface DTPerformance {
  ts?: string;
  time_unknown?: boolean;
  properties?: DTProperties;
  tickets?: DTTicket[];
  links?: Array<{ url?: string; type?: string }>;
  [k: string]: unknown;
}

export interface DTPlace {
  place_id?: string;
  name?: string;
  address?: string;
  town?: string;
  postal_code?: string;
  lat?: number;
  lng?: number;
  lon?: number;
  [k: string]: unknown;
}

export interface DTSchedule {
  place_id?: string;
  place?: DTPlace;
  start_ts?: string;
  end_ts?: string;
  performances?: DTPerformance[];
  tickets?: DTTicket[];
  properties?: DTProperties;
  tags?: string[];
  [k: string]: unknown;
}

export interface DTEvent {
  event_id: string;
  name?: string;
  tags?: string[];
  properties?: DTProperties;
  schedules?: DTSchedule[];
  links?: Array<{ url?: string; type?: string }>;
  modified_ts?: string;
  status?: string;
  [k: string]: unknown;
}
