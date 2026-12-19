import { useState } from "react";
import { Check, ArrowRight } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { fromPrice } from "@/lib/foundingTrust";
import { CAR_FROM } from "@/lib/adFirstScreen";
import { pushEvent } from "@/lib/tracking";
import houseImg from "@/assets/founding-objects/house.webp";
import lawnImg from "@/assets/founding-objects/lawn.webp";
import carImg from "@/assets/founding-objects/car.webp";
import SkyBirds from "@/components/brand/SkyBirds";
import skyImg from "@/assets/founding-objects/sky.webp";

type Svc = "cleaning" | "lawn" | "car";
const ORDER: Svc[] = ["cleaning", "lawn", "car"];

/**
 * Home page sky band (owner, Dec 19 2026): the Tidy dictionary line and the tappable
 * house/lawn/car set with the "Your Tidy" from-total, the same signature moment as /founding.
 * Display only: the button opens the normal price flow (exact price comes from the wizard).
 */
const HomeMembership = ({ onStart }: { onStart: () => void }) => {
  const { language } = useLanguage();
  const es = language === "es";
  const [picked, setPicked] = useState<Svc[]>([]);  // nothing preselected (owner, Dec 19)
  const toggle = (k: Svc) => setPicked(l => l.includes(k) ? l.filter(x => x !== k) : ORDER.filter(x => x === k || l.includes(x)));
  const price = (k: Svc) => k === "cleaning" ? fromPrice("cleaning") : k === "lawn" ? fromPrice("lawn") : CAR_FROM;
  const names: Record<Svc, string> = es ? { cleaning: "Casa", lawn: "Grama", car: "Carro" } : { cleaning: "House", lawn: "Lawn", car: "Car" };
  const objs = [{ k: "cleaning" as const, img: houseImg }, { k: "lawn" as const, img: lawnImg }, { k: "car" as const, img: carImg }];
  const total = picked.reduce((s, k) => s + price(k), 0);
  return (
    <section className="home2-sky" style={{ ["--home2-sky" as string]: `url(${skyImg})` }} aria-label={es ? "Tu membresía Tidy" : "Your Tidy membership"}>
      <SkyBirds />
      <div className="home2-col">
        <p className="home2-dict"><b>Tidy®</b><i>{es ? "/TÁI-di/ · SUSTANTIVO" : "/TY-dee/ · NOUN"}</i></p>
        <p className="home2-def">{es ? "El equipo propio de tu hogar." : "Your home's own team."}</p>
        <div className="home2-stage" role="group" aria-label={es ? "Elige lo que Tidy cuida" : "Choose what Tidy takes care of"}>
          {objs.map((o, i) => {
            const on = picked.includes(o.k);
            return <button key={o.k} type="button" className={`home2-obj${on ? "" : " is-off"}`} style={{ ["--i" as string]: i }} aria-pressed={on} onClick={() => toggle(o.k)}>
              <img src={o.img} alt={names[o.k]} loading="lazy" decoding="async" />
              <span className="home2-check" aria-hidden="true"><Check /></span>
              <span className="home2-label">{names[o.k]}</span>
            </button>;
          })}
        </div>
        <p className="home2-hint">{es ? "Toca lo que quieres que Tidy cuide" : "Tap what you want Tidy to take care of"}</p>
        <div className="home2-bar" aria-live="polite">
          <span className="home2-bar-k">{es ? "TU TIDY" : "YOUR TIDY"}</span>
          <span className="home2-bar-row">
            <b>{picked.length ? picked.map(k => names[k]).join(" · ") : (es ? "Elige uno, dos o los tres" : "Pick one, two or all three")}</b>
            {picked.length > 0 && <span>{es ? "desde" : "from"} <b>${total}</b>/{es ? "mes" : "mo"}</span>}
          </span>
        </div>
        <button type="button" className="home2-cta is-block" onClick={() => { pushEvent("cta_click", { cta_id: "home_membership", cta_text: "See my price" }); onStart(); }}>{es ? "Ver mi precio exacto" : "See my exact price"}<ArrowRight aria-hidden="true" /></button>
      </div>
    </section>
  );
};

export default HomeMembership;
