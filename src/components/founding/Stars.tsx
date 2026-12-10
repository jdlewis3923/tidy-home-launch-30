import { Star } from "lucide-react";

/** Five stars from the same icon set as the rest of the funnel (styled by `.ft-stars` in route-surfaces.css). */
export default function Stars({ lang }: { lang: "en" | "es" }) {
  return <span className="ft-stars" role="img" aria-label={lang === "es" ? "5 de 5 estrellas" : "5 out of 5 stars"}>{[0, 1, 2, 3, 4].map(n => <Star key={n} aria-hidden="true" />)}</span>;
}
