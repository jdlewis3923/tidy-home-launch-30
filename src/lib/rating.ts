/** The verified Google review link. Google does not allow a star rating or text to be pre-filled. */
export const GOOGLE_REVIEW_URL = "https://search.google.com/local/writereview?placeid=ChIJnbnfZCB-_kgR3v4jPoehurM";

const TOKEN = /^[0-9a-f]{32}$/i;

export type RatingLink = { token: string; stars: number; jobId: string; customerId: string };

/** Reads a rating link: /rate?v=<visit token>&s=1..5 from the email stars, /rate?t=<token> from the text. */
export function ratingLink(params: URLSearchParams): RatingLink {
  const get = (...keys: string[]) => { for (const k of keys) { const v = (params.get(k) || "").trim(); if (v) return v; } return ""; };
  const v = get("v");
  const s = Number(get("s"));
  return {
    token: get("t", "token") || (TOKEN.test(v) ? v : ""),
    stars: Number.isInteger(s) && s >= 1 && s <= 5 ? s : 0,
    jobId: get("job", "job_id", "visit", "visit_id", "id") || (TOKEN.test(v) ? "" : v),
    customerId: get("customer", "customer_id"),
  };
}

/** 4–5 stars: thank you + Google. 1–3 stars: the fix request, with Google still offered below it. */
export const thanksView = (stars: number): "share" | "fix" => (stars >= 4 ? "share" : "fix");
