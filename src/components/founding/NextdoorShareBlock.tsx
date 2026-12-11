import { useState } from "react";
import { Check, Copy, Share2 } from "lucide-react";
import { track } from "@/lib/foundingTracker";
import { pushEvent } from "@/lib/tracking";
import { useFeatureSwitch } from "@/hooks/useFeatureSwitch";
import { NEXTDOOR, NEXTDOOR_SWITCH, recommendParts, nextdoorPost, nextdoorShareHref, referralPath, referralUrl, type ShareLang } from "@/lib/referralShare";

type Props = { code: string; lang: ShareLang; kind?: "reserved" | "member"; headline?: string; line?: string; /** Admin preview: nothing is recorded. */ preview?: boolean };

/**
 * Nextdoor share: opens Nextdoor's share page with the ready-made post and copies the same post, so it can be pasted
 * if Nextdoor opens without it. The $50 comes from a neighbor joining with the link, never from the post itself.
 */
export default function NextdoorShareBlock({ code, lang, kind = "reserved", headline, line, preview }: Props) {
  const [copied, setCopied] = useState<"post" | "link" | null>(null);
  const url = referralUrl(code);
  const post = nextdoorPost(lang, url, kind);
  const log = (channel: "nextdoor" | "copy") => { if (preview) return; track("referral_share_click", { channel }); pushEvent("referral_share_click", { channel }); };
  const put = async (text: string, what: "post" | "link", message: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what); window.setTimeout(() => setCopied(null), 4000);
      void import("sonner").then(({ toast }) => toast(message)).catch(() => undefined);
    } catch { /* clipboard blocked: the link stays visible to copy by hand */ }
  };
  return (
    <section className="relative z-[2] mx-auto my-5 w-full max-w-[560px] rounded-2xl border-2 border-gold bg-navy p-5 text-center text-white" data-testid="nextdoor-share" aria-label={headline ?? NEXTDOOR.headline[lang]}>
      <h2 className="text-[1.35rem] font-extrabold leading-tight text-white">{headline ?? NEXTDOOR.headline[lang]}</h2>
      <p className="mt-2 text-[.95rem] leading-snug text-white/85">{line ?? NEXTDOOR.line[lang]}</p>
      <a href={nextdoorShareHref(post)} target="_blank" rel="noopener noreferrer" data-testid="nextdoor-share-button"
        onClick={() => { log("nextdoor"); void put(post, "post", NEXTDOOR.toast[lang]); }}
        className="mt-4 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-gold px-4 text-base font-extrabold text-navy no-underline transition-transform active:scale-[.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
        <Share2 aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={1.75} />{NEXTDOOR.share[lang]}
      </a>
      <button type="button" data-testid="nextdoor-copy-link" onClick={() => { log("copy"); void put(url, "link", NEXTDOOR.copied[lang]); }}
        className="mt-2 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border-[1.5px] border-white/50 bg-transparent px-4 text-[.95rem] font-bold text-white transition-transform active:scale-[.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
        {copied === "link" ? <Check aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={1.75} /> : <Copy aria-hidden="true" className="h-[18px] w-[18px]" strokeWidth={1.75} />}{NEXTDOOR.copy[lang]}
      </button>
      <p className="mt-3 min-h-[1.25rem] text-[.82rem] font-semibold text-white/80" role="status" aria-live="polite" style={{ overflowWrap: "anywhere" }}>
        {copied === "post" ? NEXTDOOR.toast[lang] : copied === "link" ? NEXTDOOR.copied[lang] : referralPath(code)}
      </p>
    </section>
  );
}

/** Confirmation screen: renders nothing until the owner turns the `nextdoor_referral` switch on. */
export function NextdoorShareWhenOn(props: Props) {
  return useFeatureSwitch(NEXTDOOR_SWITCH) ? <NextdoorShareBlock {...props} /> : null;
}

/** /rate thank-you after 4–5 stars. The code only arrives from the server while `recommend_ask` is live. */
export function RecommendAsk({ code, lang, preview }: Pick<Props, "code" | "lang" | "preview">) {
  const [headline, line] = recommendParts(lang);
  return <NextdoorShareBlock code={code} lang={lang} kind="member" headline={headline} line={line} preview={preview} />;
}
