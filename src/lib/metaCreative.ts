/** The Meta image set shown at /admin/ad-previews (rendered by scripts/social-v4/ads.py from ads.json). Display only: nothing here creates an ad. */
export type Credit = { subject: string; by: string; url: string };
export type Creative = { id: string; en: string; es: string; composite: string | null; credits: Credit[] };
const px = (id: string, slug: string) => `https://www.pexels.com/photo/${slug}-${id}/`;
export const META_CREATIVE: Creative[] = [
  { id: "01", en: "Home. Lawn. Car. / Handled.", es: "Casa. Grama. Carro. / Resuelto.", composite: null,
    credits: [{ subject: "A Florida home with a green front lawn", by: "Ron Greenberg", url: px("20708166", "view-of-a-modern-family-house-in-the-suburbs") }] },
  { id: "02", en: "Three chores. / One key.", es: "Tres tareas. / Una llave.", composite: "Three round tags added to the key ring (house, leaf, car).",
    credits: [{ subject: "A hand holding a key on a ring", by: "Kindel Media", url: px("7579196", "people-holding-a-key") }] },
  { id: "03", en: "Saturday Reset. / Done before you woke up.", es: "Sábado listo. / Hecho antes de que despiertes.", composite: "The pencil line on the real note was cleared, the paper warmed to yellow and the checked list written on it.",
    credits: [{ subject: "A sticky note on a white refrigerator", by: "Ketut Subiyanto", url: px("4349835", "sticker-with-text-have-a-nice-day") }] },
  { id: "04", en: "Handled. Handled. Handled.", es: "Resuelto. Resuelto. Resuelto.", composite: null,
    credits: [
      { subject: "A marble kitchen counter with flowers and coffee", by: "Derya Nur", url: px("35223192", "elegant-kitchen-counter-with-coffee-and-flowers") },
      { subject: "A striped green lawn in front of a white home", by: "Curtis Adams", url: px("7601185", "view-of-a-house-in-suburbs") },
      { subject: "Water beading on a dark blue car hood", by: "Allan Carvalho", url: px("32081745", "water-droplets-on-car-surface-reflecting-sky") },
    ] },
  { id: "05", en: "This is what / “handled” looks like.", es: "Así se ve / «resuelto».", composite: null,
    credits: [{ subject: "Bare feet crossed on a railing, trees and parked cars beyond", by: "Khairul Onggon", url: px("908304", "person-wearing-blue-denim-jeans-with-feet-on-railings") }] },
  { id: "06", en: "Your home. Your lawn. Your car. / Handled.", es: "Tu casa. Tu grama. Tu carro. / Resuelto.", composite: "The three checked entries were written on the calendar page.",
    credits: [{ subject: "A spiral desk calendar page", by: "Matheus Bertelli", url: px("29509513", "august-calendar-page-with-spiral-binding") }] },
];
