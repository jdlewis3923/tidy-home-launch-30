/**
 * Real, credited photos (PHOTO-CREDITS.md) for the /founding price and reserve steps.
 * Always lazy: they sit below the first phone screen and must never slow first paint.
 */
import cleanA6 from "@/assets/founding-step-family-clean-home-600.avif.asset.json";
import cleanA12 from "@/assets/founding-step-family-clean-home-1200.avif.asset.json";
import cleanW6 from "@/assets/founding-step-family-clean-home-600.webp.asset.json";
import cleanW12 from "@/assets/founding-step-family-clean-home-1200.webp.asset.json";
import wipeA6 from "@/assets/founding-step-included-cleaning-600.avif.asset.json";
import wipeA12 from "@/assets/founding-step-included-cleaning-1200.avif.asset.json";
import wipeW6 from "@/assets/founding-step-included-cleaning-600.webp.asset.json";
import wipeW12 from "@/assets/founding-step-included-cleaning-1200.webp.asset.json";
import reserveA6 from "@/assets/founding-step-reserve-600.avif";
import reserveA12 from "@/assets/founding-step-reserve-1200.avif";
import reserveW6 from "@/assets/founding-step-reserve-600.webp";
import reserveW12 from "@/assets/founding-step-reserve-1200.webp";
import lawnW6 from "@/assets/founding-step-lawn-600.webp";
import lawnW12 from "@/assets/founding-step-lawn-1200.webp";

type Src = { avif?: [string, string]; webp: [string, string]; w: number; h: number };
const PHOTOS = {
  cleaning: { avif: [cleanA6.url, cleanA12.url], webp: [cleanW6.url, cleanW12.url], w: 1200, h: 900 },
  lawn: { webp: [lawnW6, lawnW12], w: 1200, h: 680 },
  pro: { avif: [wipeA6.url, wipeA12.url], webp: [wipeW6.url, wipeW12.url], w: 1200, h: 800 },
  reserve: { avif: [reserveA6, reserveA12], webp: [reserveW6, reserveW12], w: 1200, h: 900 },
} satisfies Record<string, Src>;
export type StepPhotoName = keyof typeof PHOTOS;

const set = (p: [string, string]) => `${p[0]} 600w, ${p[1]} 1200w`;

export default function StepPhoto({ name, sizes, className = "" }: { name: StepPhotoName; sizes: string; className?: string }) {
  const p: Src = PHOTOS[name];
  return (
    <picture className={`fc-photo ${className}`} data-photo={name}>
      {p.avif && <source type="image/avif" srcSet={set(p.avif)} sizes={sizes} />}
      <source type="image/webp" srcSet={set(p.webp)} sizes={sizes} />
      <img src={p.webp[0]} alt="" width={p.w} height={p.h} loading="lazy" decoding="async" />
    </picture>
  );
}
