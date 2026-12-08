import { CalendarDays, ClipboardCheck, MessageCircle, FileCheck, Megaphone, MapPin, Camera } from "lucide-react";
import type { OrientationAppScreen } from "@/lib/orientation";
import { APP_SCREEN_CAPTION, ORIENTATION_APP_SCREENS, ORIENTATION_APP_SCREENSHOTS, type AppIcon, type AppPart } from "@/lib/orientation-app";

const ICONS: Record<AppIcon, typeof MapPin> = { calendar: CalendarDays, report: ClipboardCheck, chat: MessageCircle, documents: FileCheck, updates: Megaphone, pin: MapPin, camera: Camera };
const Label = ({ en, es }: { en: string; es: string }) => <span className="orientation-phone-label"><b>{en}</b>{es !== en && <i lang="es">{es}</i>}</span>;

function Part({ part }: { part: AppPart }) {
  if (part.kind === "head") return <div className="orientation-phone-head"><Label en={part.en} es={part.es} /></div>;
  if (part.kind === "tiles" || part.kind === "list") return <div className={`orientation-phone-${part.kind}`}>{part.items.map(([icon, en, es]) => { const Icon = ICONS[icon]; return <div key={en}><Icon aria-hidden="true" /><Label en={en} es={es} /></div>; })}</div>;
  if (part.kind === "rows") return <div className="orientation-phone-rows">{part.items.map(([en, es]) => <div key={en}><Label en={en} es={es} /><span className="orientation-phone-bar" aria-hidden="true" /></div>)}</div>;
  if (part.kind === "photos") return <div className="orientation-phone-photos">{part.items.map(([en, es]) => <div key={en}><Camera aria-hidden="true" /><Label en={en} es={es} /></div>)}</div>;
  if (part.kind === "map") return <div className="orientation-phone-map" aria-hidden="true"><MapPin /></div>;
  return <div className={`orientation-phone-button ${part.ghost ? "is-ghost" : ""}`}><Label en={part.en} es={part.es} /></div>;
}

/** A drawn phone screen with a captioned slot: a real screenshot replaces the diagram when one is set. */
export function OrientationPhone({ screen }: { screen: OrientationAppScreen }) {
  const shot = ORIENTATION_APP_SCREENSHOTS[screen];
  const caption = APP_SCREEN_CAPTION[shot ? "screenshot" : "diagram"];
  return <figure className="orientation-phone-figure" data-app-screen={screen}>
    <div className="orientation-phone-wrap"><span className="orientation-phone-back" aria-hidden="true" /><div className="orientation-phone">{shot ? <img src={shot} alt="" className="orientation-phone-shot" /> : ORIENTATION_APP_SCREENS[screen].map((part, i) => <Part part={part} key={i} />)}</div></div>
    <figcaption>{caption[0]}<span lang="es">{caption[1]}</span></figcaption>
  </figure>;
}
