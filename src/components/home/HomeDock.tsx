import { useEffect, useState } from "react";
import { useLanguage } from "@/contexts/LanguageContext";
import { PHONE_TEL } from "@/lib/landing";
import { pushEvent } from "@/lib/tracking";

/** Home page floating pill bar on phones (same look as /founding): See my price + Call. */
const HomeDock = ({ onStart }: { onStart: () => void }) => {
  const { language } = useLanguage();
  const es = language === "es";
  const [on, setOn] = useState(false);
  useEffect(() => {
    const f = () => setOn(window.scrollY > 520);
    f(); window.addEventListener("scroll", f, { passive: true });
    return () => window.removeEventListener("scroll", f);
  }, []);
  return (
    <div className={`home2-dock${on ? " is-on" : ""}`} aria-hidden={!on}>
      <button type="button" tabIndex={on ? 0 : -1} onClick={() => { pushEvent("cta_click", { cta_id: "home_dock", cta_text: "See my price" }); onStart(); }}>{es ? "Ver mi precio" : "See my price"}</button>
      <a href={`tel:${PHONE_TEL}`} tabIndex={on ? 0 : -1}>{es ? "Llamar" : "Call"}</a>
    </div>
  );
};

export default HomeDock;
