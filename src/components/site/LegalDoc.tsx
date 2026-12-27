import { ScopeFull } from "@/components/scope/ServiceScope";
import { MEMBER_GUIDE } from "@/lib/memberGuide";
import { GROUP_NAME } from "@/lib/serviceScope";
import type { LegalSection } from "@/lib/legal";

/** Numbered legal sections with a contents list (sticky on desktop, a scroll row on phones). */
export default function LegalDoc({ sections, lang }: { sections: LegalSection[]; lang: "en" | "es" }) {
  const utilities = MEMBER_GUIDE.find(s => s.id === "water-electricity")?.[lang];
  return <div className="sp-doc">
    <nav className="sp-toc" aria-label={lang === "es" ? "En esta página" : "On this page"}>
      <p>{lang === "es" ? "En esta página" : "On this page"}</p>
      <ol>{sections.map((s, i) => <li key={s.id}><a href={`#${s.id}`}>{i + 1}. {s.h[lang]}</a></li>)}</ol>
    </nav>
    <div>
      {sections.map((s, i) => <section key={s.id} id={s.id} className="sp-card sp-sec" style={i === 0 ? { marginTop: 0 } : undefined}>
        <h2><i>{String(i + 1).padStart(2, "0")}</i>{s.h[lang]}</h2>
        {s.p.map((p, k) => <p key={k} style={{ marginTop: 10 }}>{p[lang]}</p>)}
        {s.list && <ul>{s.list.map((l, k) => <li key={k}>{l[lang]}</li>)}</ul>}
        {s.utilities && utilities && <><h3>{utilities.heading}</h3><ul>{utilities.items.map(it => <li key={it}>{it}</li>)}</ul></>}
        {s.scope && <div id="whats-included">{(["cleaning", "lawn", "car_care"] as const).map(g => <div key={g}><h3>{GROUP_NAME[g][lang === "es" ? 1 : 0]}</h3><ScopeFull group={g} /></div>)}</div>}
        {s.callout && <div className="sp-callout"><b>{s.callout.h[lang]}</b><p>{s.callout.p[lang]}</p></div>}
      </section>)}
    </div>
  </div>;
}
