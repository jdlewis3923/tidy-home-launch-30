/** Social queue rules shown on the admin card. Mirrors `social_queue_refill()`: top up below 14 queued days, alert below 7. */
export const QUEUE_REFILL_BELOW = 14;
export const QUEUE_ALERT_BELOW = 7;
export const QUEUE_TARGET_DAYS = 30;

export type QueueChannel = {
  channel: "linkedin" | "meta_combined";
  days_ahead: number;
  queued_through: string | null;
  first_empty_day: string;
  posts_today: number;
  future_posts: number;
  reserve: number;
  last_posted_at: string | null;
  last_post_url: string | null;
  unconfirmed: number;
};

export const QUEUE_LABEL: Record<QueueChannel["channel"], string> = { linkedin: "LinkedIn", meta_combined: "Facebook + Instagram" };
export const QUEUE_TIME: Record<QueueChannel["channel"], string> = { linkedin: "8:45 AM ET", meta_combined: "12:30 PM ET" };

export type QueueHealth = "ok" | "low" | "critical";
/** Days queued in a row starting tomorrow: 14+ is healthy, 7–13 is topped up by the daily job, under 7 alerts the owner. */
export function queueHealth(daysAhead: number): QueueHealth {
  return daysAhead < QUEUE_ALERT_BELOW ? "critical" : daysAhead < QUEUE_REFILL_BELOW ? "low" : "ok";
}

/** How many more days the reserve can cover once the queue itself runs out (one post per day). */
export function coveredDays(c: Pick<QueueChannel, "days_ahead" | "reserve">): number {
  return c.days_ahead + c.reserve;
}

export function shortDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso);
  return d.toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" });
}
