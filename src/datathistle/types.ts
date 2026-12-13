/**
 * Raw Data Thistle shapes, checked against real responses in the spike (Dec 2026).
 * Quirks: empty `properties` is `[]`, not `{}`. `place` has only name and
 * place_id when a `fields` param is sent. Place has both `lat`/`lon` and `lng`.
 */

export type DTProperties = Record<string, unknown> | unknown[];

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
  time_unknown?: boolean | null;
  duration?: number | null;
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
  performance_space?: string;
  ticket_summary?: string;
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
