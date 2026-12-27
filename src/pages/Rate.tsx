import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Star } from "lucide-react";
import SitePage from "@/components/site/SitePage";
import RedoButton from "@/components/dashboard/RedoButton";
import { useLanguage } from "@/contexts/LanguageContext";
import { supabase } from "@/integrations/supabase/client";
import { pushEvent } from "@/lib/tracking";
import { RecommendAsk } from "@/components/founding/NextdoorShareBlock";
import { asksRecommend } from "@/lib/referralShare";
import { GOOGLE_REVIEW_URL, ratingLink, thanksView } from "@/lib/rating";

/**
 * /rate — the post-visit rating page. No login.
 *
 * From the email, each star is a link (/rate?v=<visit token>&s=1..5): the rating
 * is recorded as the page opens, once per visit, and the thank-you screen shows.
 * From the text link (/rate?t=<token>) or a walk-up visit, the member picks a star here.
 *
 * Google is offered after EVERY rating (Google forbids review gating): a large
 * button after 4–5 stars, a link under the fix request after 1–3. Never remove either.
 */
const Rate = () => {
  const { t, language } = useLanguage();
  const [params] = useSearchParams();
  const link = useMemo(() => ratingLink(params), [params]);

  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(link.stars > 0);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [already, setAlready] = useState(false);
  const [verified, setVerified] = useState(false);
  const [ratingId, setRatingId] = useState<string | null>(null);
  const [followupToken, setFollowupToken] = useState<string | null>(null);
  // Sent back only after 4–5 stars on a verified visit while the recommend_ask switch is live.
  const [recommendCode, setRecommendCode] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [noteState, setNoteState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const started = useRef(false);

  const record = useCallback(async (stars: number, text: string, source: "email_star" | "page") => {
    setSubmitting(true);
    setError("");
    try {
      const { data, error: fnError } = await supabase.functions.invoke("submit-visit-rating", {
        body: {
          stars,
          comment: text,
          job_id: link.jobId || undefined,
          customer_id: link.customerId || undefined,
          rate_token: link.token || undefined,
          source: source === "email_star" ? "email_star" : undefined,
          lang: document.documentElement.lang === "es" ? "es" : "en",
        },
      });
      if (fnError || !data?.ok) throw new Error(fnError?.message || "failed");
      // One rating per visit: a repeat tap shows the rating that was saved first.
      const saved = Number.isInteger(data?.stars) && data.stars >= 1 && data.stars <= 5 ? data.stars : stars;
      setRating(saved);
      setAlready(!!data?.already_rated);
      setVerified(!!data?.matched);
      setRatingId(typeof data?.rating_id === "string" ? data.rating_id : null);
      setFollowupToken(typeof data?.followup_token === "string" ? data.followup_token : null);
      setRecommendCode(typeof data?.recommend_code === "string" && data.recommend_code ? data.recommend_code : null);
      setDone(true);
      pushEvent("visit_rating", { stars: saved, has_comment: text.trim().length > 0, source });
    } catch {
      setError(t("Couldn't save — try again in a moment."));
    } finally {
      setSubmitting(false);
    }
  }, [link, t]);

  // A star tapped in the email: record it straight away, once.
  useEffect(() => {
    if (!link.stars || started.current) return;
    started.current = true;
    setRating(link.stars);
    void record(link.stars, "", "email_star");
  }, [link.stars, record]);

  const followup = (body: Record<string, unknown>) =>
    supabase.functions.invoke("submit-visit-rating", { body: { rating_id: ratingId, followup_token: followupToken ?? undefined, ...body } });

  const sendNote = async () => {
    const text = note.trim();
    if (!text || noteState === "sending" || !ratingId) return;
    setNoteState("sending");
    const { data, error: fnError } = await followup({ comment: text });
    if (fnError || !data?.ok) { setNoteState("error"); return; }
    setNoteState("sent");
    pushEvent("visit_rating_followup", { stars: rating });
  };

  const googleTap = () => {
    pushEvent("google_review_click", { stars: rating });
    // Remembered so this member is not sent a second review request.
    if (ratingId) void followup({ google_click: true }).catch(() => null);
  };

  const view = thanksView(rating);
  const shown = hover || rating;
  const noteBox = (placeholder: string) => noteState === "sent" ? (
    <p className="text-sm font-medium text-foreground" data-testid="rate-note-sent">{t("Thanks, we got your note.")}</p>
  ) : (
    <>
      <p className="text-sm font-medium text-foreground mb-2">{placeholder}</p>
      <textarea
        id="rate-note" aria-label={placeholder} value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={2000}
        className="w-full rounded-xl border border-border bg-card px-4 py-3 text-sm text-foreground placeholder:text-text-light focus:outline-none focus:ring-2 focus:ring-primary/40 mb-3"
      />
      {noteState === "error" && <p className="text-sm text-destructive mb-3">{t("Couldn't send — try again in a moment.")}</p>}
      <button
        type="button" onClick={sendNote} disabled={!note.trim() || noteState === "sending" || !ratingId}
        className="w-full rounded-xl border border-primary px-4 py-2.5 text-sm font-semibold text-primary hover:bg-primary/5 transition-colors disabled:opacity-50"
      >
        {noteState === "sending" ? t("Sending...") : t("Send")}
      </button>
    </>
  );

  return (
    <SitePage seo={{ title: "Rate your visit | Tidy", description: "Rate your Tidy visit.", noindex: true }} hero={{ eyebrow: "TIDY® / " + t("Your visit").toUpperCase(), a: t("Your visit."), b: t("Your say.") }}>
      <div className="sp-card text-center" style={{ maxWidth: 520, margin: "0 auto" }}>

        {!done && link.stars > 0 && !error ? (
          <p className="text-sm text-text-mid" role="status">{t("Saving your rating...")}</p>
        ) : !done ? (
          <>
            <h1 className="text-2xl md:text-3xl font-bold text-foreground mb-2">{t("How was your visit?")}</h1>

            <div className="flex justify-center gap-2 my-8" role="group" aria-label={t("Star rating")}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n} type="button" onClick={() => setRating(n)}
                  onMouseEnter={() => setHover(n)} onMouseLeave={() => setHover(0)}
                  aria-label={`${n} ${t("stars")}`} aria-pressed={rating === n}
                  className="p-1 transition-transform active:scale-95"
                >
                  <Star fill={n <= shown ? "currentColor" : "none"} className={`h-11 w-11 md:h-12 md:w-12 transition-colors ${n <= shown ? "text-gold" : "text-border"}`} />
                </button>
              ))}
            </div>

            <label htmlFor="rate-comment" className="sr-only">{t("Anything you want us to know?")}</label>
            <textarea
              id="rate-comment" value={comment} onChange={(e) => setComment(e.target.value)} rows={4} maxLength={2000}
              placeholder={t("Anything you want us to know? (optional)")}
              className="w-full rounded-xl border border-border bg-card px-4 py-3 text-sm text-foreground placeholder:text-text-light focus:outline-none focus:ring-2 focus:ring-primary/40 mb-4"
            />

            {error && <p className="text-sm text-destructive mb-4">{error}</p>}

            <button
              type="button" onClick={() => rating && !submitting && void record(rating, comment, "page")} disabled={!rating || submitting}
              className="w-full rounded-xl bg-primary px-6 py-3.5 font-semibold text-primary-foreground transition-colors hover:bg-primary-deep disabled:opacity-50"
            >
              {submitting ? t("Sending...") : t("Send")}
            </button>
          </>
        ) : (
          <div data-testid="rate-thanks" data-view={view}>
            <div className="flex justify-center gap-1 mb-4" aria-label={`${rating} ${t("stars")}`}>
              {[1, 2, 3, 4, 5].map((n) => <Star key={n} fill={n <= rating ? "currentColor" : "none"} className={`h-7 w-7 ${n <= rating ? "text-gold" : "text-border"}`} />)}
            </div>

            {view === "share" ? (
              <>
                <h1 className="text-2xl md:text-3xl font-bold text-foreground mb-2">{t("Thank you!")}</h1>
                {already && <p className="text-sm text-text-mid">{t("Your rating for this visit is already saved.")}</p>}
                <a
                  href={GOOGLE_REVIEW_URL} target="_blank" rel="noopener noreferrer" onClick={googleTap} data-testid="rate-google"
                  className="block w-full rounded-xl bg-gold px-6 py-4 text-lg font-bold text-navy transition-transform hover:scale-[1.01] mt-6 mb-2"
                >
                  {t("Share it on Google")}
                </a>
                <p className="text-sm text-text-mid mb-8">{t("You finish the review on Google.")}</p>

                {recommendCode && asksRecommend(rating) && <RecommendAsk code={recommendCode} lang={language === "es" ? "es" : "en"} />}

                <div className="text-left mb-6">{noteBox(t("Anything you want us to know? (optional)"))}</div>
              </>
            ) : (
              <>
                <h1 className="text-2xl md:text-3xl font-bold text-foreground mb-2">{t("We'll make it right")}</h1>
                <p className="text-sm text-text-mid mb-6">{t("Tell us within 48 hours and we'll send your Pro back, free.")}</p>
                {already && <p className="text-sm text-text-mid mb-4">{t("Your rating for this visit is already saved.")}</p>}

                {/* The 48-hour redo request, already set to this visit. */}
                {verified && link.token
                  ? <RedoButton token={link.token} defaultOpen className="text-left mb-4" />
                  : <div className="rounded-xl border border-border bg-card p-5 text-left mb-4">{noteBox(t("Tell us what happened (optional)"))}</div>}

                {/* Google forbids review gating: this link shows for every low rating. Do not remove. */}
                <a
                  href={GOOGLE_REVIEW_URL} target="_blank" rel="noopener noreferrer" onClick={googleTap} data-testid="rate-google"
                  className="inline-block text-sm text-text-mid underline hover:text-foreground mb-6"
                >
                  {t("or leave a Google review")}
                </a>
              </>
            )}

            <div><Link to="/" className="text-sm text-primary hover:text-primary-deep font-medium">← {t("Back to the site")}</Link></div>
          </div>
        )}
      </div>
    </SitePage>
  );
};

export default Rate;
