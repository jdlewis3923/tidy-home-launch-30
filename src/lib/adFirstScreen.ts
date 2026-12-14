/**
 * Ad visitors' first screen on /founding (owner brief, Dec 12 2026).
 * One source for the wording, markup and styles: vite.config.ts writes this into index.html so the screen paints
 * and takes a ZIP tap before the app script loads, and `AdFirstScreen` renders the same markup once the page mounts.
 * Pure module (no imports): vite.config.ts loads it at build time.
 */
export type AdLang = "en" | "es";
type Copy = Record<AdLang, string>;

/** Paid links: src starting "meta" or "giveaway-ad". */
export const AD_SRC = /^(giveaway-ad|meta)/i;
/** Facebook / Instagram in-app browsers. */
export const IN_APP_UA = /FBAN|FBAV|Instagram/i;
export const isInAppBrowser = (ua?: string | null) => IN_APP_UA.test(ua ?? "");
export const isAdVisitor = (src?: string | null, ua?: string | null) => AD_SRC.test((src ?? "").trim()) || isInAppBrowser(ua);

/** Smallest-size monthly bill per service; tested against the pricing canon. */
export const AD_FROM = { cleaning: 139, lawn: 45 } as const;
/** Car Care (Shine Complete, sedan) monthly "from" price, shown with the other two in the /founding hero (owner, Dec 13 2026). */
export const CAR_FROM = 149;
/** Owner, Dec 13 2026: ad visitors now land on the same /founding hero as everyone else (the separate ad screen contradicted the ad). Flip to true to bring the instant ad screen back. */
export const AD_FIRST_ENABLED = false;
export const AD_CAP = 25;
export const AD_PHONE = { display: "(786) 829-1141", tel: "+17868291141" } as const;
export const AD_ZIPS = [["33156", "Pinecrest"], ["33183", "Kendall"], ["33186", "Kendall West"]] as const;
export const AD_SHELL_ID = "tidy-ad-first";
export const AD_NO_SPLASH = "tidy-no-splash";
export const FOUNDING_STATE_KEY = "tidy.founding.v1";

export const AD_FIRST = {
  headline: { en: "Your home and lawn, handled.", es: "Tu casa y tu grama, atendidas." } as Copy,
  cleaning: { en: "Cleaning from", es: "Limpieza desde" } as Copy,
  lawn: { en: "Lawn from", es: "Grama desde" } as Copy,
  per: { en: "/mo", es: "/mes" } as Copy,
  car: { en: "Car care coming soon", es: "Cuidado de autos próximamente" } as Copy,
  promise: { en: `No card to reserve. Founding spots are limited to ${AD_CAP} per neighborhood.`, es: `Sin tarjeta para reservar. Los lugares de fundador se limitan a ${AD_CAP} por vecindario.` } as Copy,
  pick: { en: "Choose your ZIP to see your price", es: "Elige tu código postal para ver tu precio" } as Copy,
  other: { en: "Other ZIP", es: "Otro código postal" } as Copy,
  guarantee: { en: "48-hour Service Guarantee: if it's not right, we return and make it right at no charge.", es: "Garantía de Servicio de 48 horas: si algo no queda bien, regresamos y lo corregimos sin costo." } as Copy,
  care: { en: `Tidy Customer Care · ${AD_PHONE.display} · call or text`, es: `Atención al Cliente Tidy · ${AD_PHONE.display} · llama o escribe` } as Copy,
  switchTo: { en: "Español", es: "English" } as Copy,
};
export const adPricesLine = (lang: AdLang) => `${AD_FIRST.cleaning[lang]} $${AD_FROM.cleaning}${AD_FIRST.per[lang]} · ${AD_FIRST.lawn[lang]} $${AD_FROM.lawn}${AD_FIRST.per[lang]} · ${AD_FIRST.car[lang]}`;

/** Markup above and below the slot where the page adds the "Other ZIP" field. `{{logo}}` is replaced with the logo file. */
export function adFirstParts(lang: AdLang): { top: string; bottom: string } {
  const c = AD_FIRST, per = c.per[lang];
  const top =
    `<div class="adv2-top"><span class="adv2-logo"><img src="{{logo}}" alt="Tidy Home Concierge" width="360" height="304"><b>HOME CONCIERGE</b></span>` +
    `<button type="button" class="adv2-lang" data-ad-lang="${lang === "en" ? "es" : "en"}">${c.switchTo[lang]}</button></div>` +
    `<h1 id="adv2-title">${c.headline[lang]}</h1>` +
    `<p class="adv2-prices"><span class="adv2-row"><span>${c.cleaning[lang]} <b>$${AD_FROM.cleaning}${per}</b></span><i aria-hidden="true">·</i><span>${c.lawn[lang]} <b>$${AD_FROM.lawn}${per}</b></span></span><span class="adv2-car">${c.car[lang]}</span></p>` +
    `<p class="adv2-promise">${c.promise[lang]}</p>` +
    `<p class="adv2-pick" id="adv2-pick">${c.pick[lang]}</p>` +
    `<div class="adv2-zips" role="group" aria-labelledby="adv2-pick">` +
    AD_ZIPS.map(([zip, area]) => `<button type="button" data-ad-zip="${zip}" aria-label="${zip} ${area}"><strong>${zip}</strong><span>${area}</span><em aria-hidden="true">→</em></button>`).join("") +
    `</div><button type="button" class="adv2-other" data-ad-other>${c.other[lang]}</button>`;
  const bottom = `<p class="adv2-guarantee">${c.guarantee[lang]}</p><a class="adv2-call" data-ad-call href="tel:${AD_PHONE.tel}">${c.care[lang]}</a>`;
  return { top, bottom };
}
export const adFirstHtml = (lang: AdLang) => { const p = adFirstParts(lang); return `<div class="adv2-in">${p.top}<div data-ad-slot></div>${p.bottom}</div>`; };

/** Inlined in index.html so the screen is styled before the main stylesheet arrives. */
export const AD_FIRST_CSS = `
html.${AD_NO_SPLASH} .tidy-route-loader{display:none}
#${AD_SHELL_ID}{position:absolute;top:0;left:0;right:0;z-index:60;min-height:100vh;min-height:100dvh}
.adv2{background:#0B1F3A;color:#fff;line-height:1.4;font-family:"Inter",system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-text-size-adjust:100%}
.adv2 *{box-sizing:border-box}
.adv2-in,.adv2-in>div[data-ad-slot]{display:block}
.adv2-in{width:min(100% - 40px,520px);margin:0 auto;padding:12px 0 22px}
.adv2-top{display:flex;align-items:center;justify-content:space-between;gap:12px}
.adv2-logo{display:flex;align-items:center;gap:10px}
.adv2-logo img{display:block;width:auto;height:44px}
.adv2-logo b{font-family:"Montserrat","Poppins",system-ui,sans-serif;font-size:10px;font-weight:600;letter-spacing:.32em;white-space:nowrap}
.adv2 button{font:inherit;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
.adv2 .adv2-lang{min-width:44px;min-height:44px;height:44px;line-height:1;margin:0;border:1px solid hsl(0 0% 100%/.5);border-radius:10px;background:#fff;padding:0 12px;color:hsl(var(--navy));font-size:13px;font-weight:600}
.adv2 h1{margin:16px 0 10px;color:#fff;font-family:"Poppins",system-ui,sans-serif;font-size:clamp(1.7rem,8vw,2.4rem);font-weight:700;line-height:1.1;letter-spacing:-.01em;text-wrap:balance}
.adv2 h1::after{content:none}
.adv2 p{margin:0;line-height:1.4;letter-spacing:0}
.adv2 .adv2-prices{font-size:clamp(.78rem,3.6vw,1rem);font-weight:600;line-height:1.5}.adv2-row{display:flex;flex-wrap:nowrap;column-gap:7px}.adv2-row span{white-space:nowrap}.adv2-car{display:block;color:hsl(0 0% 100%/.86);font-weight:500}
.adv2-prices b{color:hsl(var(--gold));font-weight:800;font-variant-numeric:tabular-nums}
.adv2-prices i{font-style:normal;opacity:.6}
.adv2 .adv2-promise{margin-top:8px;color:hsl(0 0% 100%/.86);font-size:.9rem;line-height:1.4}
.adv2 .adv2-pick{margin-top:18px;line-height:1.3;font-size:.8rem;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:hsl(0 0% 100%/.78)}
.adv2-zips{display:grid;gap:10px;margin-top:8px}
.adv2 .adv2-zips button{display:flex;align-items:center;gap:12px;width:100%;min-height:62px;margin:0;border:0;border-radius:14px;background:#fff;padding:0 18px;color:hsl(var(--navy));text-align:left;box-shadow:0 6px 18px hsl(222 79% 6%/.35);transition:transform 150ms,background 150ms,opacity 150ms}
.adv2-zips button strong{line-height:1.2;font-size:1.3rem;font-weight:800;font-variant-numeric:tabular-nums;letter-spacing:.02em}
.adv2-zips button span{flex:1;font-size:1rem;font-weight:600;line-height:1.2}
.adv2-zips button em{display:grid;place-items:center;width:34px;height:34px;border-radius:50%;background:hsl(var(--gold));font-style:normal;font-size:1.1rem;font-weight:800}
.adv2-zips button:active{transform:scale(.98)}
.adv2-zips button:focus-visible,.adv2-other:focus-visible,.adv2-lang:focus-visible,.adv2-call:focus-visible{outline:3px solid hsl(var(--gold));outline-offset:2px}
.adv2-zips.is-busy button{opacity:.45}
.adv2-zips.is-busy button.is-picked{opacity:1;background:hsl(var(--gold))}
.adv2-zips button.is-picked em{background:transparent;border:3px solid hsl(var(--navy)/.25);border-top-color:hsl(var(--navy));font-size:0;animation:tidy-critical-spin .8s linear infinite}
.adv2 .adv2-other{display:block;min-height:44px;line-height:1.3;margin:4px auto 0;border:0;background:none;padding:0 12px;color:#fff;font-size:.9rem;font-weight:600;text-decoration:underline;text-underline-offset:3px}
.adv2-otherzip{display:grid;gap:8px;margin:2px 0 6px}
.adv2-otherzip input{display:block;width:100%;height:52px;border:2px solid hsl(var(--gold));border-radius:12px;background:#fff;padding:0 14px;color:hsl(var(--navy));font-size:1.15rem;font-weight:700}
.adv2-otherzip p,.adv2-otherzip form{display:grid;gap:8px;border-radius:12px;background:hsl(0 0% 100%/.1);padding:12px;font-size:.86rem;font-weight:600}
.adv2-otherzip form button{min-height:46px;border:0;border-radius:12px;background:hsl(var(--gold));color:hsl(var(--navy));font-weight:800}
.adv2 .adv2-guarantee{margin-top:14px;border-top:1px solid hsl(0 0% 100%/.18);padding-top:14px;color:hsl(0 0% 100%/.86);font-size:.82rem;line-height:1.45}
.adv2 .adv2-call{display:flex;align-items:center;min-height:44px;margin-top:4px;border:0;color:#fff;font-size:.86rem;font-weight:700;line-height:1.3;text-decoration:underline;text-decoration-color:currentColor;text-underline-offset:3px}
@media(prefers-reduced-motion:reduce){.adv2 .adv2-zips button{transition:none}.adv2-zips button.is-picked em{animation:none}}
`.replace(/\n/g, "");

/** What index.html needs before the app script: styles plus the data its inline script reads. */
export function adFirstHeadTags(): string {
  const data = { src: AD_SRC.source, ua: IN_APP_UA.source, key: FOUNDING_STATE_KEY, id: AD_SHELL_ID, cls: AD_NO_SPLASH, html: { en: adFirstHtml("en"), es: adFirstHtml("es") } };
  return `<style id="tidy-ad-first-css">${AD_FIRST_CSS}</style><script>window.__tidyAd=${JSON.stringify(data).replace(/</g, "\\u003c")}</script>`;
}
