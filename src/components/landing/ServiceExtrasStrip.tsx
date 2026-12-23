import { Link } from "react-router-dom";
import { Plus, ArrowRight } from "lucide-react";
import { extrasFor, FEATURED } from "@/components/member-center/mc-extras";
import type { AddonService } from "@/lib/addon-catalog";

/** "Make it yours." — three published extras for the page's service and the yellow bundle panel (Dec 22 2026 mockup pack). Starting prices only; quotes stay in the booking flow. */
export default function ServiceExtrasStrip({ service, lang }: { service: string; lang: string }) {
  const es = lang === "es";
  const svc = (["cleaning", "lawn", "detailing"].includes(service) ? service : "cleaning") as AddonService;
  const all = extrasFor(null);
  const picks = (svc === "lawn" ? ["weed_removal", "leaf_debris_cleanup", "bed_edge_reset"] : svc === "detailing" ? ["full_detail", "pet_hair_removal", "interior_protect_condition"] : FEATURED.cleaning)
    .map((k) => all.find((x) => x.key === k)).filter(Boolean) as ReturnType<typeof extrasFor>;
  return (
    <section className="sx" data-testid="service-extras">
      <div className="sx-inner">
        <div className="sx-extras">
          <h2 className="sx-h">{es ? "Hazlo tuyo." : "Make it yours."}</h2>
          <p className="sx-sub">{es ? "Explora extras premium para tu servicio." : "Explore premium extras for your service."}</p>
          <ul className="sx-list">
            {picks.map((x) => <li key={x.key}><span className="sx-plus" aria-hidden="true"><Plus /></span><span className="sx-name">{es ? x.es : x.en}</span><span className="sx-price">{x.from ? (es ? "Desde " : "From ") : ""}${x.price}</span></li>)}
          </ul>
          <p className="sx-fine">{es ? "Precios y extras sujetos a elegibilidad y disponibilidad." : "Prices and extras subject to eligibility and availability."}</p>
        </div>
        <div className="sx-bundle">
          <span className="sx-star" aria-hidden="true">✦</span>
          <p className="sx-bh">{es ? "Combina 2 servicios." : "Bundle 2 services."}<br />{es ? "1 extra GRATIS al mes." : "1 FREE monthly extra."}</p>
          <p className="sx-bsub">{es ? "Elige dos o más servicios elegibles." : "Choose two or more eligible services."}</p>
          <Link to="/bundle" className="sx-bcta">{es ? "Explorar paquetes" : "Explore bundles"} <ArrowRight /></Link>
        </div>
      </div>
    </section>
  );
}
