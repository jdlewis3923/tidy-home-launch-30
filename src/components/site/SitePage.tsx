import type { ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import Navbar from "@/components/Navbar";
import SeoHead from "@/components/landing/SeoHead";
import SiteFooter from "./SiteFooter";
import { foundingCtaHref } from "@/lib/landing";
import "@/styles/site-page.css";

export type Hero = { eyebrow: string; a: string; b?: string; sub?: string; meta?: ReactNode };

/** Every public content page: the site header, a navy hero band, the pale body and the site footer. */
export default function SitePage({ seo, hero, children, after, nav: navCta }: {
  seo?: { title: string; description: string; canonical?: string; noindex?: boolean };
  nav?: { label: string; onClick: () => void };
  hero: Hero; children: ReactNode; after?: ReactNode;
}) {
  const nav = useNavigate();
  const loc = useLocation();
  return <div className="sp-root">
    {seo && <SeoHead title={seo.title} description={seo.description} canonical={seo.canonical} noindex={seo.noindex} />}
    <Navbar onOpenPopup={navCta ? navCta.onClick : () => nav(foundingCtaHref(loc.pathname, loc.search))} ctaLabel={navCta?.label} />
    <main className="sp">
      <section className="sp-hero">
        <div className="sp-hero-in">
          <span className="sp-spark" aria-hidden="true">✦</span>
          <p className="sp-eyebrow">{hero.eyebrow}</p>
          <h1>{hero.a}{hero.b && <span>{hero.b}</span>}</h1>
          {hero.sub && <p className="sp-sub">{hero.sub}</p>}
          {hero.meta && <p className="sp-meta">{hero.meta}</p>}
        </div>
      </section>
      <div className="sp-wrap">{children}</div>
      {after}
    </main>
    <SiteFooter />
  </div>;
}
