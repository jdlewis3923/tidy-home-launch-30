import { useLanguage } from "@/contexts/LanguageContext";
import { useCountUp } from "@/hooks/useCountUp";
import { FOUNDING_CAP } from "@/lib/launch";

type Copy = { en: string; es: string };
/** Stat strip under the home hero. Every figure is an existing, confirmed fact. "Satisfaction Guaranteed" stays retired. */
const STATS: { to: number; prefix?: string; suffix?: string; label: Copy }[] = [
  { to: 48, suffix: "h", label: { en: "Service Guarantee, in writing", es: "Garantía de Servicio, por escrito" } },
  { to: 1, prefix: "$", suffix: "M", label: { en: "Liability coverage, every Pro", es: "Cobertura de responsabilidad, cada Pro" } },
  { to: FOUNDING_CAP, label: { en: "Founding homes per ZIP", es: "Hogares fundadores por código postal" } },
  { to: 1, label: { en: "Membership, one monthly bill", es: "Membresía, una factura mensual" } },
];

function Stat({ to, prefix = "", suffix = "", label }: { to: number; prefix?: string; suffix?: string; label: string }) {
  const { ref, n } = useCountUp(to);
  return <li><strong ref={ref as never} aria-label={`${prefix}${to}${suffix}`}>{prefix}{n}{suffix}</strong><span>{label}</span></li>;
}

const ProofBar = () => {
  const { language, t } = useLanguage();
  const lang = language === "es" ? "es" : "en";
  return (
    <section className="art-stats" data-testid="stat-strip">
      <ul>{STATS.map(s => <Stat key={s.label.en} to={s.to} prefix={s.prefix} suffix={s.suffix} label={s.label[lang]} />)}</ul>
      <p>{t("Serving Pinecrest, Kendall and Kendall West.")}</p>
    </section>
  );
};

export default ProofBar;
