import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Home, CalendarDays, Layers, Gift, FileText, CreditCard, Settings, MessageSquare, Globe, User, Inbox, Gauge, Calendar as CalIcon, Power, FlaskConical } from 'lucide-react';
import logo from '@/assets/tidy-official-logo-132.webp';
import { supabase } from '@/integrations/supabase/client';
import { useHasRoleState } from '@/hooks/useHasRole';
import { useMc, type Founding } from './mc-data';
import { McFooter, McLegalFooter } from './McFooters';
import '@/styles/member-center.css';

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

export default function MemberCenterShell({ view, crumbEn, crumbEs, initials, founding, footer = 'short', children }: {
  view: McView; crumbEn: string; crumbEs: string; initials?: string; founding?: Founding | null; footer?: 'full' | 'short'; children: ReactNode;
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
  return (
    <div className="mc" lang={es ? 'es' : 'en'}>
      <div className="mc-layout">
        <aside className="mc-side" aria-label={t('Customer Center', 'Centro de clientes')}>
          <Link className="mc-brand" to="/dashboard"><img src={logo} alt="Tidy" width={60} height={53} /><span>HOME<br />CONCIERGE</span></Link>
          <div className="mc-navlabel">{t('Your Tidy', 'Tu Tidy')}</div>
          <nav>{NAV.map(item)}</nav>
          <div className="mc-navlabel">{t('Membership', 'Membresía')}</div>
          <nav>{NAV2.map(item)}</nav>
          {founding && <div className="mc-side-bottom"><div className="mc-member"><p className="eyebrow">{t('Founding Home', 'Hogar fundador')}</p><p className="id">Nº {String(founding.number).padStart(3, '0')}</p><p>{t('Your founding rate is locked.', 'Tu tarifa fundadora está asegurada.')}</p></div></div>}
        </aside>
        <main className="mc-main">
          <header className="mc-top">
            <div className="mc-crumb"><span>{t('Customer Center', 'Centro de clientes')}</span> / <strong>{es ? crumbEs : crumbEn}</strong></div>
            <Link className="mc-mbrand" to="/dashboard"><img src={logo} alt="Tidy" width={50} height={45} /><span>HOME CONCIERGE</span></Link>
            <div className="mc-tools" ref={menuRef}>
              <button className="mc-topbtn" onClick={() => setLanguage(es ? 'en' : 'es')} aria-label={t('Cambiar a español', 'Switch to English')}><Globe />{es ? 'EN' : 'ES'}</button>
              <Link className="mc-topbtn" to="/dashboard/care" aria-label={t('Customer Care', 'Atención al cliente')}><MessageSquare /></Link>
              <button className="mc-topbtn profile" onClick={() => setMenu((m) => !m)} aria-haspopup="menu" aria-expanded={menu} aria-label={t('Account menu', 'Menú de cuenta')}>{initials || <User />}</button>
              {menu && <div className="mc-menu" role="menu">
                <Link to="/account" role="menuitem">{t('Account', 'Cuenta')}</Link>
                <Link to="/billing" role="menuitem">{t('Billing', 'Facturación')}</Link>
                <Link to="/dashboard/notifications" role="menuitem">{t('Notifications', 'Notificaciones')}</Link>
                <Link to="/refer" role="menuitem">{t('Referral program', 'Programa de referidos')}</Link>
                {isAdmin && <><strong>{t('Admin tools', 'Herramientas de administración')}</strong>{ADMIN_NAV.map(([label, path]) => <Link key={path} to={path} role="menuitem">{label}</Link>)}</>}
                <button role="menuitem" onClick={signOut}>{t('Sign out', 'Cerrar sesión')}</button>
              </div>}
            </div>
          </header>
          <div className="mc-fade">{children}</div>
          {footer === 'full' ? <McLegalFooter /> : <McFooter />}
        </main>
      </div>
      <nav className="mc-mobilebar" aria-label={t('Customer Center', 'Centro de clientes')}>
        {mobile.map((m) => { const Icon = m.icon; const cur = m.view.includes(view); return <Link key={m.to} to={m.to} className={cur ? 'current' : ''} aria-current={cur ? 'page' : undefined}><span className="ic"><Icon /></span>{es ? m.es : m.en}</Link>; })}
      </nav>
    </div>
  );
}
