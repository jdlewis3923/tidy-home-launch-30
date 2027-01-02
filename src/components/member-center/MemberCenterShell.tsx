import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Home, CalendarDays, Layers, Gift, FileText, CreditCard, Settings, MessageSquare, Globe, User, Inbox, Gauge, Calendar as CalIcon, Power, FlaskConical } from 'lucide-react';
import logo from '@/assets/tidy-official-logo-132.webp';
import { supabase } from '@/integrations/supabase/client';
import { useHasRoleState } from '@/hooks/useHasRole';
import { useMc, type Founding } from './mc-data';
import { McFooter, McLegalFooter } from './McFooters';
import '@/styles/member-center.css';
import MdHeader from '@/components/member-dashboard/MdHeader';

export type McView = 'overview' | 'calendar' | 'services' | 'extras' | 'reports' | 'billing' | 'home' | 'care' | 'account';

const NAV: { view: McView; to: string; en: string; es: string; icon: typeof Home }[] = [
  { view: 'overview', to: '/dashboard', en: 'Overview', es: 'Inicio', icon: Home },
  { view: 'calendar', to: '/dashboard/calendar', en: 'Calendar', es: 'Calendario', icon: CalendarDays },
  { view: 'services', to: '/dashboard/services', en: 'My services', es: 'Mis servicios', icon: Layers },
  { view: 'extras', to: '/dashboard/extras', en: 'Extras & upgrades', es: 'Extras y mejoras', icon: Gift },
  { view: 'reports', to: '/dashboard/reports', en: 'Visit reports', es: 'Informes de visitas', icon: FileText },
];
const NAV2: typeof NAV = [
  { view: 'billing', to: '/billing', en: 'Billing', es: 'Facturación', icon: CreditCard },
  { view: 'home', to: '/dashboard/home', en: 'Home preferences', es: 'Mi hogar', icon: Settings },
  { view: 'care', to: '/dashboard/care', en: 'Customer Care', es: 'Atención al cliente', icon: MessageSquare },
];
const ADMIN_NAV = [['KPI Center', '/admin/kpis', Gauge], ['Inbox', '/admin/inbox', Inbox], ['Schedule', '/admin/schedule', CalIcon], ['Site status', '/admin/site-status', Power], ['Test events', '/admin/test-zapier', FlaskConical]] as const;

export default function MemberCenterShell({ view, crumbEn, crumbEs, initials, founding, footer = 'short', children, name }: {
  view: McView; crumbEn: string; crumbEs: string; initials?: string; founding?: Founding | null; footer?: 'full' | 'short'; children: ReactNode; name?: string;
}) {
  const { es, t, setLanguage } = useMc();
  const [menu, setMenu] = useState(false);
  const { hasRole: isAdmin } = useHasRoleState('admin');
  const location = useLocation();
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => { setMenu(false); }, [location.pathname]);
  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !menuRef.current?.contains(e.target as Node)) setMenu(false);
    };
    document.addEventListener('mousedown', close); document.addEventListener('keydown', close);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close); };
  }, [menu]);
  const signOut = async () => { await supabase.auth.signOut(); window.location.href = '/'; };
  const item = (n: (typeof NAV)[number]) => {
    const Icon = n.icon;
    return <Link key={n.view} to={n.to} className={`navitem ${view === n.view ? 'current' : ''}`} aria-current={view === n.view ? 'page' : undefined}><Icon />{es ? n.es : n.en}</Link>;
  };
  const mobile: { view: McView[]; to: string; en: string; es: string; icon: typeof Home }[] = [
    { view: ['overview'], to: '/dashboard', en: 'Home', es: 'Inicio', icon: Home },
    { view: ['calendar'], to: '/dashboard/calendar', en: 'Calendar', es: 'Calendario', icon: CalendarDays },
    { view: ['services', 'extras'], to: '/dashboard/services', en: 'Services', es: 'Servicios', icon: Layers },
    { view: ['account', 'billing', 'home', 'care', 'reports'], to: '/dashboard/account', en: 'Account', es: 'Cuenta', icon: User },
  ];
  void menu; void menuRef; void item; void mobile; void founding; void isAdmin; void signOut; void crumbEn; void crumbEs; void t; void setLanguage;
  // Owner mockups (Jan 2 2027): one member chrome — top header + mobile tab bar — over every member page.
  return (
    <div className={`md md-shell${view === 'overview' ? '' : ' mc'}`} lang={es ? 'es' : 'en'} data-view={view}>
      <MdHeader initials={initials} name={name} />
      <main className="md-page">
        {children}
        {view !== 'overview' && (footer === 'full' ? <McLegalFooter /> : <McFooter />)}
      </main>
    </div>
  );
}
