import { useLanguage } from "@/contexts/LanguageContext";

/** Home page: the 48-hour guarantee in full, as an editorial split with the figure as the image. */
const GuaranteeSection = () => {
  const { language, t } = useLanguage();
  return (
    <section id="guarantee" className="art-guarantee">
      <div className="art-guarantee-inner">
        <p className="art-guarantee-figure" aria-hidden="true"><span>48</span><small>{language === "es" ? "horas" : "hours"}</small></p>
        <div>
          <p className="art-eyebrow">{language === "es" ? "Garantía de Servicio" : "Service Guarantee"}</p>
          <h2><span className="art-swash">{t("The 48-hour guarantee")}</span></h2>
          <p className="art-lead">{t("If anything about your visit isn't right, tell us within 48 hours and we'll send your pro back to fix it at no charge. No forms, no argument.")}</p>
        </div>
      </div>
    </section>
  );
};

export default GuaranteeSection;
