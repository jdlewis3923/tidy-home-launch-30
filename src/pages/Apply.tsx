import { Link, useSearchParams } from 'react-router-dom';
import { House, Leaf, Car, ArrowRight, CalendarCheck, MapPin, Wallet, Languages, ClipboardList, PhoneCall, BadgeCheck } from 'lucide-react';
import SitePage from '@/components/site/SitePage';
import { useLanguage } from '@/contexts/LanguageContext';
import { type ApplyService } from '@/lib/connecteamApply';

type C = { en: string; es: string };
const CARDS: { key: ApplyService; icon: typeof House; en: string; es: string; tone: string; pay: C[]; pitch?: C }[] = [
  { key: 'cleaning', icon: House, en: 'House Cleaning Pro', es: 'Pro de Limpieza', tone: 'sky', pay: [{ en: '$56–$112 per home', es: '$56–$112 por casa' }] },
  { key: 'lawn', icon: Leaf, en: 'Lawn Care Pro', es: 'Pro de Grama', tone: '', pay: [{ en: '$18–$40 per yard', es: '$18–$40 por grama' }] },
  { key: 'car', icon: Car, en: 'Car Care Pro', es: 'Pro de Carros', tone: 'navy', pay: [{ en: '$22–$34 per wash', es: '$22–$34 por lavado' }, { en: '$100–$160 per full detail', es: '$100–$160 por detallado completo' }], pitch: { en: 'As your route fills, a full day is 8 maintenance washes in one neighborhood, $175–270 a day, plus full details at $100–160 each. You start part-time while your route builds.', es: 'A medida que se llena tu ruta, un día completo son 8 lavados de mantenimiento en un solo vecindario, $175–270 al día, más detallados completos de $100–160 cada uno. Empiezas a tiempo parcial mientras se forma tu ruta.' } },
];
const WHY: { icon: typeof House; h: C; p: C }[] = [
  { icon: Wallet, h: { en: 'Paid every Friday', es: 'Pago cada viernes' }, p: { en: 'Your visits add up all week and land every Friday.', es: 'Tus visitas se suman toda la semana y se pagan cada viernes.' } },
  { icon: MapPin, h: { en: 'Same customers, close to home', es: 'Los mismos clientes, cerca de casa' }, p: { en: 'Regular customers every month in Pinecrest and Kendall.', es: 'Clientes fijos cada mes en Pinecrest y Kendall.' } },
  { icon: CalendarCheck, h: { en: 'No marketing, no chasing payments', es: 'Sin marketing, sin cobrar pagos' }, p: { en: 'Tidy brings the customers and handles billing. You do the work you are great at.', es: 'Tidy trae los clientes y se encarga de los cobros. Tú haces el trabajo en el que eres excelente.' } },
  { icon: Languages, h: { en: 'Habla español', es: 'Habla español' }, p: { en: 'Apply, train and work in English or Spanish.', es: 'Aplica, entrénate y trabaja en inglés o en español.' } },
];
const STEPS: { icon: typeof House; h: C; p: C }[] = [
  { icon: ClipboardList, h: { en: 'Apply in one pass', es: 'Aplica en un solo paso' }, p: { en: 'A few minutes on your phone. Your answers save as you go.', es: 'Unos minutos en tu teléfono. Tus respuestas se guardan mientras avanzas.' } },
  { icon: PhoneCall, h: { en: 'We call you', es: 'Te llamamos' }, p: { en: 'Tidy calls qualified applicants within 2 business days.', es: 'Tidy llama a los candidatos calificados en 2 días hábiles.' } },
  { icon: BadgeCheck, h: { en: 'Start your route', es: 'Empieza tu ruta' }, p: { en: 'Finish your profile and get your Tidy kit.', es: 'Termina tu perfil y recibe tu kit de Tidy.' } },
];

export default function Apply() {
  const [params] = useSearchParams();
  const { language } = useLanguage();
  const lang = language === 'es' ? 'es' : 'en';
  const t = (c: C) => c[lang];
  const src = params.get('src') ? `?src=${encodeURIComponent(params.get('src')!)}` : '';
  const toRoles = () => document.getElementById('roles')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  return <SitePage
    seo={{ title: 'Apply to Tidy | Pro jobs in Pinecrest & Kendall', description: 'Cleaning, lawn and car care Pro jobs in Pinecrest & Kendall. Paid every Friday. Habla español.', canonical: 'https://jointidy.co/apply' }}
    nav={{ label: lang === 'es' ? 'Aplica ahora' : 'Apply now', onClick: toRoles }}
    hero={{ eyebrow: 'TIDY® / ' + (lang === 'es' ? 'ÚNETE AL EQUIPO' : 'JOIN OUR TEAM'), a: lang === 'es' ? 'Trabaja con Tidy.' : 'Work with Tidy.', b: lang === 'es' ? 'Pago cada viernes.' : 'Paid every Friday.', sub: lang === 'es' ? 'Pros de limpieza, grama y carros en Pinecrest y Kendall. Habla español.' : 'House cleaning, lawn care and car care Pros in Pinecrest and Kendall. Habla español.' }}>
    <p className="sp-eyebrow" id="roles" style={{ scrollMarginTop: 90 }}>{lang === 'es' ? 'Escoge tu puesto' : 'Pick your role'}</p>
    <div className="sp-grid c3">
      {CARDS.map(({ key, icon: Icon, en, es, tone, pay, pitch }) => <section key={key} className={`sp-card ${tone}`} style={{ display: 'flex', flexDirection: 'column' }}>
        <div className="sp-icon"><Icon aria-hidden /></div>
        <h2 style={{ fontSize: 26 }}>{lang === 'es' ? es : en}</h2>
        {pay.map((p) => <p key={p.en} style={{ marginTop: 8, fontWeight: 700, fontSize: 18 }}>{t(p)}</p>)}
        {pitch ? <p style={{ marginTop: 10, fontSize: 14 }}>{t(pitch)}</p> : <p style={{ marginTop: 8, fontSize: 14 }}>{lang === 'es' ? 'Pago cada viernes' : 'Paid every Friday'}</p>}
        <Link to={`/apply/${key}${src}`} className="sp-btn block" style={{ marginTop: 'auto', paddingTop: 14 }}>{lang === 'es' ? 'Aplica ahora' : 'Apply now'} <ArrowRight aria-hidden /></Link>
      </section>)}
    </div>
    <p className="sp-eyebrow" style={{ marginTop: 30 }}>{lang === 'es' ? 'Por qué los Pros escogen Tidy' : 'Why Pros choose Tidy'}</p>
    <div className="sp-grid c2">
      {WHY.map(({ icon: Icon, h, p }) => <div key={h.en} className="sp-card"><div className="sp-icon"><Icon aria-hidden /></div><h3>{t(h)}</h3><p style={{ marginTop: 6 }}>{t(p)}</p></div>)}
    </div>
    <p className="sp-eyebrow" style={{ marginTop: 30 }}>{lang === 'es' ? 'Cómo funciona' : 'How it works'}</p>
    <div className="sp-grid c3">
      {STEPS.map(({ icon: Icon, h, p }, i) => <div key={h.en} className="sp-card sky"><div className="sp-icon" style={{ background: '#fff' }}><Icon aria-hidden /></div><p className="sp-eyebrow">{lang === 'es' ? `Paso ${i + 1}` : `Step ${i + 1}`}</p><h3>{t(h)}</h3><p style={{ marginTop: 6 }}>{t(p)}</p></div>)}
    </div>
    <div className="sp-card yellow sp-center" style={{ marginTop: 22 }}>
      <h2>{lang === 'es' ? '¿Listo para empezar?' : 'Ready to start?'}</h2>
      <button type="button" className="sp-btn dark" onClick={toRoles}>{lang === 'es' ? 'Escoge tu puesto' : 'Pick your role'} <ArrowRight aria-hidden /></button>
    </div>
  </SitePage>;
}
