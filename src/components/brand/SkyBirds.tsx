import sprite from "@/assets/founding-objects/bird-sprite.webp";
import "@/styles/sky-birds.css";

/**
 * Two small birds crossing the sky, cut frame by frame from the bird in the home page hero video
 * (owner, Dec 19 2026: "the same birds"). Decorative only; still under reduced motion.
 */
export default function SkyBirds() {
  return (
    <div className="sky-birds" aria-hidden="true" style={{ ["--bird" as string]: `url(${sprite})` }}>
      <span className="sky-bird b1" />
      <span className="sky-bird b2" />
    </div>
  );
}
