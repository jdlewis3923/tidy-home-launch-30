// Pure hard rules for customer replies (no Deno/network) — tested in src/test/reply-lint.test.ts.
const BANNED: Array<[RegExp, string]> = [
  [/\b(new|brand-new)\b/i, "banned word: new"],
  [/\blaunch(ing|ed)?\b/i, "banned word: launch"],
  [/\bbest\b/i, "banned word: best"],
  [/\beasy\b/i, "banned word: easy"],
  [/#1\b/, "banned word: #1"],
  [/\bcheaper\b/i, "banned word: cheaper"],
  [/\bvetted\b/i, "banned word: vetted"],
  [/\b(employees?|staff)\b/i, "banned word: employee/staff"],
  [/\b(maids?|laundry)\b/i, "banned word: maid/laundry"],
  [/\breserv(e|ed|ing|ation)\b/i, "say book, not reserve"],
  [/\bc[eé]sped\b/i, "Spanish: use grama"],
  [/\breserv(ar|a|e)\b/i, "Spanish: use contratar"],
];

// "$514 every 2 weeks" / "$514 cada 2 semanas" with no "/month" or "al mes" reads as a per-visit charge.
const PRICE_FREQ_NO_MONTH =
  /\$\s?\d[\d,]*(?!\s*(?:\/\s?mo|\/\s?month|a month|per month|monthly|al mes|mensual|por mes|\/mes))\s*(?:\(|,)?\s*(?:for\s+)?(?:a\s+|one\s+|una\s+)?(?:cleaning\s+|cut\s+|limpieza\s+|corte\s+)?(every\s+(?:2|two|other)\s+weeks?|biweekly|weekly|each week|cada\s+(?:2|dos)\s+semanas|semanal(?:mente)?|cada semana)/i;

// Time promises Tidy can't keep yet.
const TIME_PROMISE =
  /\b(tomorrow|today at|this (?:week|weekend|saturday|sunday|monday|tuesday|wednesday|thursday|friday)|right away|immediately|within \d+ (?:hours?|days?) we (?:will )?(?:come|start|arrive)|ma[ñn]ana (?:mismo|a las)|esta semana|de inmediato)\b/i;

export function lintReply(reply: string, channel: "sms" | "web", lastCustomerMsg = ""): string[] {
  const issues: string[] = [];
  const text = reply || "";
  if (!text.trim()) return ["empty reply"];
  if (PRICE_FREQ_NO_MONTH.test(text)) issues.push("price next to a frequency without /month (reads as per-visit)");
  for (const [re, why] of BANNED) if (re.test(text)) issues.push(why);
  // "first" only allowed as "first visit/month/cleaning/cut/order" (ES primera visita / primer mes)
  const firsts = text.match(/\bfirst\s+\w+/gi) || [];
  if (firsts.some((f) => !/first\s+(visit|month|cleaning|cut|order|wash|tidy)/i.test(f))) issues.push("banned word: first");
  if (TIME_PROMISE.test(text)) issues.push("time promise (never promise dates/times)");
  if (/card number|n[uú]mero de (?:la )?tarjeta|cvv|\bcvc\b/i.test(text)) issues.push("asks for card details by text");
  if (channel === "sms" && text.length > 760) issues.push("too long for SMS");
  // Customer pushed back on price -> reply must not lead with / re-pitch numbers.
  if (isPricePushback(lastCustomerMsg) && /\$\s?\d/.test(text)) {
    issues.push("price objection answered by repeating prices instead of a diagnosing question");
  }
  return issues;
}

export function isPricePushback(msg: string): boolean {
  return /\b(too (?:much|expensive|pricey)|expensive|can'?t afford|out of (?:my )?budget|never ?mind|nevermind|pricey|muy caro|es caro|es mucho|demasiado|no me alcanza|fuera de mi presupuesto|olv[ií]dalo)\b/i
    .test(msg || "");
}


/** Owner-approved diagnosing reply for a price pushback (sent when a draft can't be fixed). */
export function diagnoseReply(lastCustomerMsg: string, name?: string | null): string {
  const n = (name || "").trim().split(/\s+/)[0];
  const es = /[¿¡ñáéíóú]|\b(caro|mucho|dinero|presupuesto|gracias|olv[ií]dalo|demasiado)\b/i.test(lastCustomerMsg || "");
  return es
    ? `Te entendemos${n ? ", " + n : ""}. Encontrar el servicio adecuado a un precio con el que te sientas cómodo es importante. ¿Buscabas una limpieza ocasional o a alguien que cuide tu hogar de forma constante? Con gusto te ayudamos a encontrar la opción adecuada.`
    : `We understand${n ? ", " + n : ""}. Finding the right service at a price you're comfortable with is important. Were you looking for occasional cleaning or someone to consistently take care of your home? We'd be happy to help you find the right fit.`;
}
