import { CalendarDays, KeyRound, Lock, RefreshCw, CloudRain, ShieldCheck, Receipt, CreditCard, XCircle, ListChecks, Home, Droplets } from 'lucide-react';
import SitePage from '@/components/site/SitePage';
import { useLanguage } from '@/contexts/LanguageContext';
import { MEMBER_GUIDE, MEMBER_GUIDE_INTRO } from '@/lib/memberGuide';

const ICON: Record<string, typeof Home> = { 'water-electricity': Droplets, schedule: CalendarDays, access: KeyRound, lockout: Lock, rescheduling: RefreshCw, weather: CloudRain, guarantee: ShieldCheck, charges: Receipt, billing: CreditCard, cancelling: XCircle, included: ListChecks, care: Home };

export default function MemberGuide() {
  const { language } = useLanguage();
  const lang = language === 'es' ? 'es' : 'en';
  const intro = MEMBER_GUIDE_INTRO[lang].replace(lang === 'en' ? 'TIDY MEMBER GUIDE ' : 'GUÍA PARA MIEMBROS DE TIDY ', '');
  return <SitePage
    seo={{ title: lang === 'es' ? 'Guía para miembros | Tidy' : 'Tidy Member Guide', description: 'Your Tidy membership schedule, access, rescheduling, weather and billing policies in English and Spanish.', canonical: 'https://jointidy.co/member-guide' }}
    hero={{ eyebrow: 'TIDY® / ' + (lang === 'es' ? 'GUÍA DEL MIEMBRO' : 'MEMBER GUIDE'), a: lang === 'es' ? 'Todo sobre' : 'Everything about', b: lang === 'es' ? 'tu membresía.' : 'your membership.', sub: intro }}>
    <nav className="sp-toc" aria-label={lang === 'es' ? 'Secciones' : 'Sections'} style={{ marginBottom: 14 }}>
      <ol>{MEMBER_GUIDE.map(s => <li key={s.id}><a href={`#${s.id}`}>{s[lang].heading.charAt(0) + s[lang].heading.slice(1).toLowerCase()}</a></li>)}</ol>
    </nav>
    <div className="sp-grid c2" lang={lang}>
      {MEMBER_GUIDE.map((s, i) => { const Icon = ICON[s.id] ?? ListChecks; return <section key={s.id} id={s.id} className={`sp-card sp-sec${i % 5 === 1 ? ' navy' : ''}`}>
        <div className="sp-icon"><Icon aria-hidden /></div>
        <h3 style={{ textTransform: 'none' }}>{s[lang].heading.charAt(0) + s[lang].heading.slice(1).toLowerCase()}</h3>
        <ul>{s[lang].items.map(item => <li key={item}>{item}</li>)}</ul>
      </section>; })}
    </div>
  </SitePage>;
}
