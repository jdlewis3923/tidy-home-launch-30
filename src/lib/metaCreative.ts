/** The Meta image set shown at /admin/ad-previews (rendered by scripts/social-v4/ads.py from ads.json). Display only: nothing here creates an ad. */
/** No url = an owner-supplied photo (the file is in src/assets/meta-creative/source/). */
export type Credit = { subject: string; by: string; url?: string };
export type Creative = { id: string; rev?: string; en: string; es: string; composite: string | null; credits: Credit[] };
const px = (id: string, slug: string) => `https://www.pexels.com/photo/${slug}-${id}/`;
export const META_CREATIVE: Creative[] = [
  { id: "01", en: "Home. Lawn. Car. / Handled.", es: "Casa. Grama. Carro. / Resuelto.", composite: null,
    credits: [{ subject: "A Florida home with a green front lawn", by: "Ron Greenberg", url: px("20708166", "view-of-a-modern-family-house-in-the-suburbs") }] },
  { id: "02", rev: "b", en: "Three chores. / Off your list.", es: "Tres tareas. / Fuera de tu lista.", composite: null,
    credits: [{ subject: "A woman on a white sofa holding a mug", by: "Andrea Piacquadio", url: px("3960023", "woman-in-orange-long-sleeve-shirt-sitting-on-white-sofa-chair") }] },
  { id: "03", en: "Saturday Reset. / Done before you woke up.", es: "Sábado listo. / Hecho antes de que despiertes.", composite: "The pencil line on the real note was cleared, the paper warmed to yellow and the checked list written on it.",
    credits: [{ subject: "A sticky note on a white refrigerator", by: "Ketut Subiyanto", url: px("4349835", "sticker-with-text-have-a-nice-day") }] },
  { id: "04", rev: "c", en: "Handled. Handled. Handled.", es: "Resuelto. Resuelto. Resuelto.", composite: null,
    credits: [
      { subject: "A bright white kitchen with a marble floor", by: "Güneş", url: px("18078647", "view-of-a-kitchen-interior") },
      { subject: "A striped green lawn in front of a white home", by: "Curtis Adams", url: px("7601185", "view-of-a-house-in-suburbs") },
      { subject: "Water beading on a dark blue car hood", by: "Allan Carvalho", url: px("32081745", "water-droplets-on-car-surface-reflecting-sky") },
    ] },
  { id: "05", rev: "d", en: "This is what / “handled” looks like.", es: "Así se ve / «resuelto».", composite: null,
    credits: [{ subject: "A family in their backyard: mom and dad on loungers, their son with a soccer ball, the house and palms behind", by: "Supplied by the owner (13 Dec 2026)" }] },
  { id: "06", en: "Your home. Your lawn. Your car. / Handled.", es: "Tu casa. Tu grama. Tu carro. / Resuelto.", composite: "The three checked entries were written on the calendar page.",
    credits: [{ subject: "A spiral desk calendar page", by: "Matheus Bertelli", url: px("29509513", "august-calendar-page-with-spiral-binding") }] },
];
