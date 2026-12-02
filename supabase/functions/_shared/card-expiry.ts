export interface CardExpirySubscription {
  status: string;
  is_test?: boolean | null;
  stripe_customer_id?: string | null;
  card_brand?: string | null;
  card_last4?: string | null;
  card_exp_month?: number | null;
  card_exp_year?: number | null;
}

export function cardExpiryFacts(card: CardExpirySubscription, at = new Date(), lang: 'en' | 'es' = 'en') {
  const month = card.card_exp_month;
  const year = card.card_exp_year;
  if (card.is_test || card.status !== 'active' || !card.stripe_customer_id || !card.card_brand || !/^\d{4}$/.test(card.card_last4 ?? '')) return null;
  if (typeof month !== 'number' || !Number.isInteger(month) || month < 1 || month > 12 || typeof year !== 'number' || !Number.isInteger(year) || year < 2000 || year > 9999) return null;
  const expiry = new Date(Date.UTC(year, month, 0, 23, 59, 59));
  const days = Math.ceil((expiry.getTime() - at.getTime()) / 86_400_000);
  if (days < 0 || days > 31) return null;
  const label = new Intl.DateTimeFormat(lang === 'es' ? 'es-US' : 'en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(expiry);
  return { EXPIRY_DATE: label, CARD_LAST4: card.card_last4, expiry_month: label, deadline: expiry.toISOString().slice(0, 10) };
}

/** Fail closed: recipient identity and expiry are read from saved paid-plan facts, never caller tokens. */
export async function savedCardExpiry(email: string, backendUrl: string, serviceKey: string, fetchImpl: typeof fetch, at = new Date(), lang: 'en' | 'es' = 'en') {
  const headers = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` };
  const contactUrl = new URL(`${backendUrl}/rest/v1/contacts`);
  contactUrl.searchParams.set('select', 'user_id');
  contactUrl.searchParams.set('email', `eq.${email.trim().toLowerCase()}`);
  contactUrl.searchParams.set('is_test', 'eq.false');
  const contactResponse = await fetchImpl(contactUrl.toString(), { headers });
  if (!contactResponse.ok) throw new Error('Card recipient lookup unavailable');
  const contacts = await contactResponse.json() as Array<{ user_id?: string | null }>;
  const ids = [...new Set(contacts.map(c => c.user_id).filter((id): id is string => typeof id === 'string' && /^[0-9a-f-]{36}$/i.test(id)))];
  if (!ids.length) return null;
  const subscriptionUrl = new URL(`${backendUrl}/rest/v1/subscriptions`);
  subscriptionUrl.searchParams.set('select', 'status,is_test,stripe_customer_id,card_brand,card_last4,card_exp_month,card_exp_year');
  subscriptionUrl.searchParams.set('user_id', `in.(${ids.join(',')})`);
  subscriptionUrl.searchParams.set('status', 'eq.active');
  const response = await fetchImpl(subscriptionUrl.toString(), { headers });
  if (!response.ok) throw new Error('Card expiry lookup unavailable');
  const cards = await response.json() as CardExpirySubscription[];
  for (const card of cards) {
    const facts = cardExpiryFacts(card, at, lang);
    if (facts) return facts;
  }
  return null;
}