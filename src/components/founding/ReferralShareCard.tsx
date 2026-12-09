import { useState } from "react";
import { Check, Copy, Gift, MessageCircle, MessageSquareText } from "lucide-react";
import { track } from "@/lib/foundingTracker";
import { SHARE_TITLE, referralPath, referralUrl, shareMessage, smsShareHref, whatsappShareHref, type ShareChannel, type ShareLang } from "@/lib/referralShare";

/** Give $50 / Get $50 at the top of the reservation confirmation: one tap to text, WhatsApp or copy the member's link. */
export default function ReferralShareCard({ code, lang }: { code: string; lang: ShareLang }) {
  const es = lang === "es";
  const [copied, setCopied] = useState(false);
  const url = referralUrl(code);
  const message = shareMessage(lang, url);
  const log = (channel: ShareChannel) => track("referral_share_click", { channel });
  const copy = async () => {
    log("copy");
    try { await navigator.clipboard.writeText(url); setCopied(true); window.setTimeout(() => setCopied(false), 2500); } catch { /* clipboard blocked: the link stays visible to copy by hand */ }
  };
  return (
    <section className="founding-referral-share" data-testid="founding-referral-share" aria-label={SHARE_TITLE[lang]}>
      <p className="founding-referral-title"><Gift aria-hidden="true" /><strong>{SHARE_TITLE[lang]}</strong></p>
      <p className="founding-referral-sub">{es ? "Comparte tu enlace con un vecino. Cada uno recibe $50." : "Share your link with a neighbor. You each get $50."}</p>
      <div className="founding-referral-actions">
        <a className="founding-referral-action is-primary" href={smsShareHref(message)} onClick={() => log("text")} data-testid="referral-share-text"><MessageSquareText aria-hidden="true" />{es ? "Mensaje" : "Text"}</a>
        <a className="founding-referral-action" href={whatsappShareHref(message)} target="_blank" rel="noopener noreferrer" onClick={() => log("whatsapp")} data-testid="referral-share-whatsapp"><MessageCircle aria-hidden="true" />WhatsApp</a>
        <button type="button" className="founding-referral-action" onClick={copy} data-testid="referral-share-copy" aria-live="polite">{copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}{copied ? (es ? "Copiado" : "Copied") : (es ? "Copiar enlace" : "Copy link")}</button>
      </div>
      <span className="founding-referral-link">{referralPath(code)}</span>
    </section>
  );
}
