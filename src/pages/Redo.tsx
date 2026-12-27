import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import SitePage from "@/components/site/SitePage";
import RedoButton from "@/components/dashboard/RedoButton";
import { useLanguage } from "@/contexts/LanguageContext";

/** /redo?t=<rate_token> — the "Something wasn't right" link in the post-visit email. No login. */
export default function Redo() {
  const { t } = useLanguage();
  const [params] = useSearchParams();
  const token = (params.get("t") ?? "").trim();
  const [info, setInfo] = useState<{ ok: boolean; first_name?: string; completed_at?: string; window_open?: boolean; existing?: unknown } | null>(null);

  useEffect(() => {
    if (!token) { setInfo({ ok: false }); return; }
    const base = import.meta.env.VITE_SUPABASE_URL;
    fetch(`${base}/functions/v1/redo-request?t=${encodeURIComponent(token)}`, { headers: { apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY } })
      .then((r) => r.json()).then(setInfo).catch(() => setInfo({ ok: false }));
  }, [token]);

  return (
    <SitePage seo={{ title: "Something wasn't right? | Tidy", description: "Tell Tidy within 48 hours and your Pro comes back to fix it.", noindex: true }} hero={{ eyebrow: "TIDY® / " + t("48-hour guarantee").toUpperCase(), a: t("Something"), b: t("wasn't right?"), sub: t("Tell us within 48 hours and we'll send your Pro back to fix it at no charge.") }}>
      <div className="sp-card text-center" style={{ maxWidth: 480, margin: "0 auto" }}>
        {!info && <p className="text-sm text-text-light">{t("Loading...")}</p>}
        {info && !info.ok && <p className="text-sm text-text-mid">{t("This link isn't valid. Email hello@jointidy.co and we'll help.")}</p>}
        {info?.ok && (info.existing
          ? <p className="text-sm text-foreground" data-testid="redo-sent">{t("We already have this one — we're on it.")}</p>
          : info.window_open
            ? <RedoButton token={token} className="text-left" />
            : <p className="text-sm text-text-mid">{t("The 48-hour window for this visit has closed. Email hello@jointidy.co and we'll help.")}</p>)}
        <Link to="/" className="mt-8 inline-block text-sm text-primary font-medium">← {t("Back to the site")}</Link>
      </div>
    </SitePage>
  );
}
