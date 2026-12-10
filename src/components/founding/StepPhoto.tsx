/**
 * Real, credited photos (PHOTO-CREDITS.md) for the /founding price and reserve steps.
 * Always lazy: they sit below the first phone screen and must never slow first paint.
 */
import wipeA6 from "@/assets/founding-step-included-cleaning-600.avif.asset.json";
import wipeA12 from "@/assets/founding-step-included-cleaning-1200.avif.asset.json";
import wipeW6 from "@/assets/founding-step-included-cleaning-600.webp.asset.json";
import wipeW12 from "@/assets/founding-step-included-cleaning-1200.webp.asset.json";
// People at home (Dec 10 2026): real Pexels photos, one shared grade, never presented as Tidy staff.
import home6 from "@/assets/founding-faces/founding-face-home-600.webp.asset.json";
import home12 from "@/assets/founding-faces/founding-face-home-1200.webp.asset.json";
// Lawn stays a real front lawn with clear grass (owner, Dec 10): no props or toys in frame.
import yard6Url from "@/assets/founding-step-lawn-600.webp";
import yard12Url from "@/assets/founding-step-lawn-1200.webp";
import reserve6 from "@/assets/founding-faces/founding-face-reserve-600.webp.asset.json";
import reserve12 from "@/assets/founding-faces/founding-face-reserve-1200.webp.asset.json";
import first6 from "@/assets/founding-faces/founding-face-firstvisit-600.webp.asset.json";
import first12 from "@/assets/founding-faces/founding-face-firstvisit-1200.webp.asset.json";

type Src = { avif?: [string, string]; webp: [string, string]; w: number; h: number };
const PHOTOS = {
  cleaning: { webp: [home6.url, home12.url], w: 1200, h: 800 },
  lawn: { webp: [yard6Url, yard12Url], w: 1200, h: 680 },
  pro: { avif: [wipeA6.url, wipeA12.url], webp: [wipeW6.url, wipeW12.url], w: 1200, h: 800 },
  reserve: { webp: [reserve6.url, reserve12.url], w: 1200, h: 800 },
  firstVisit: { webp: [first6.url, first12.url], w: 1200, h: 800 },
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
