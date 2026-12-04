// One review request per member after visit 2. Never gated on rating (Google policy).
export const GOOGLE_REVIEW_URL = 'https://search.google.com/local/writereview?placeid=ChIJnbnfZCB-_kgR3v4jPoehurM';
export function reviewRequestCopy(es: boolean, proFirst: string | null) {
  return es
    ? { title: '¿Nos deja una reseña en Google?', body: `Ya van dos visitas. Si tiene un minuto, cuente cómo le fue${proFirst ? ` y mencione a ${proFirst}, su Pro` : ''}. Toda opinión ayuda, buena o mala.` }
    : { title: 'Would you leave us a Google review?', body: `That's two visits done. If you have a minute, tell neighbors how it went${proFirst ? ` and mention ${proFirst}, your Pro` : ''}. Every honest review helps, good or bad.` };
}
