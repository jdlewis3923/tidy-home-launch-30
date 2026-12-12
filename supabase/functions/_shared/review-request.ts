// One review request per member after visit 2. Never gated on rating (Google policy).
export const GOOGLE_REVIEW_URL = 'https://search.google.com/local/writereview?placeid=ChIJnbnfZCB-_kgR3v4jPoehurM';
/** True once the member tapped the Google button on the rating thank-you page: no second review request then. */
// deno-lint-ignore no-explicit-any
export async function tappedGoogle(db: any, userId: string): Promise<boolean> {
  const { count } = await db.from('visit_ratings').select('id', { count: 'exact', head: true }).eq('user_id', userId).not('google_clicked_at', 'is', null);
  return (count ?? 0) > 0;
}
export function reviewRequestCopy(es: boolean, proFirst: string | null) {
  return es
    ? { title: '¿Nos dejas una reseña en Google?', body: `Ya van dos visitas. Si tienes un minuto, cuenta cómo te fue${proFirst ? ` y menciona a ${proFirst}, tu Pro de Tidy` : ''}. Toda opinión ayuda, buena o mala.` }
    : { title: 'Would you leave us a Google review?', body: `That's two visits done. If you have a minute, tell neighbors how it went${proFirst ? ` and mention ${proFirst}, your Tidy Pro` : ''}. Every honest review helps, good or bad.` };
}
