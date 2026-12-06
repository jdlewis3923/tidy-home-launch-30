/** Shared, side-effect-free rules for the /founding conversion helpers. */
export const BOT_USER_AGENT_RE = /facebookexternalhit|meta-externalagent|facebot|googlebot|adsbot|bingbot|headlesschrome|headless|phantomjs|lighthouse|pagespeed/i;

export function isBotUserAgent(userAgent: string): boolean {
  return BOT_USER_AGENT_RE.test(userAgent);
}

export function canShowPriceTextPrompt(priceSeen: boolean, alreadyShown: boolean, reservationComplete: boolean): boolean {
  return priceSeen && !alreadyShown && !reservationComplete;
}
