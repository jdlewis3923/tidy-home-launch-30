/**
 * Member header + mobile tab bar (owner mockups, Jan 2 2027). One chrome for every member page:
 * desktop: logo · HOME CONCIERGE · Overview / My services / Schedule / Visit reports / Billing · ES · bell · initials + name
 * mobile: logo · MY TIDY. · ES · bell · initials, and the bottom bar Overview / Services / Schedule / Billing / Account.
 */
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import logo from '@/assets/tidy-official-logo-132.webp';
import { supabase } from '@/integrations/supabase/client';
import { useHasRoleState } from '@/hooks/useHasRole';
import { useLanguage } from '@/contexts/LanguageContext';
import { Icon } from './MdParts';
import '@/styles/member-dashboard.css';

export type MdTab = 'overview' | 'services' | 'schedule' | 'reports' | 'billing' | 'account' | null;
const ADMIN_NAV = [['KPI Center', '/admin/kpis'], ['Inbox', '/admin/inbox'], ['Schedule', '/admin/schedule'], ['Site status', '/admin/site-status']] as const;

export function tabFor(path: string): MdTab {
  if (path === '/dashboard') return 'overview';
  if (path.startsWith('/dashboard/services') || path.startsWith('/dashboard/extras')) return 'services';
  if (path.startsWith('/dashboard/calendar') || path.startsWith('/dashboard/schedule')) return 'schedule';
  if (path.startsWith('/dashboard/reports') || path.startsWith('/dashboard/visit')) return 'reports';
  if (path.startsWith('/billing')) return 'billing';
  if (path.startsWith('/dashboard/account') || path.startsWith('/account') || path.startsWith('/dashboard/home') || path.startsWith('/dashboard/care') || path.startsWith('/dashboard/notifications')) return 'account';
  return null;
}

export default function MdHeader({ initials, name }: { initials?: string; name?: string }) {
  const { language, setLanguage } = useLanguage();
  const es = language === 'es';
  const t = (en: string, sp: string) => (es ? sp : en);
  const location = useLocation();
  const tab = tabFor(location.pathname);
  const [menu, setMenu] = useState(false);
  const [unread, setUnread] = useState(false);
  const { hasRole: isAdmin } = useHasRoleState('admin');
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { setMenu(false); }, [location.pathname]);
  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent | KeyboardEvent) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) setMenu(false); };
    document.addEventListener('mousedown', close); document.addEventListener('keydown', close);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close); };
  }, [menu]);
  useEffect(() => {
    let live = true;
    void supabase.auth.getSession().then(async ({ data }) => {
      const uid = data.session?.user.id; if (!uid) return;
      const { count } = await supabase.from('member_notifications').select('id', { count: 'exact', head: true }).eq('user_id', uid).is('read_at', null);
      if (live) setUnread((count ?? 0) > 0);
    });
    return () => { live = false; };
  }, [location.pathname]);
  const signOut = async () => { await supabase.auth.signOut(); window.location.href = '/'; };
  const desk: [MdTab, string, string, string][] = [
    ['overview', '/dashboard', 'Overview', 'Inicio'], ['services', '/dashboard/services', 'My services', 'Mis servicios'], ['schedule', '/dashboard/calendar', 'Schedule', 'Horario'],
    ['reports', '/dashboard/reports', 'Visit reports', 'Informes'], ['billing', '/billing', 'Billing', 'Facturación'],
  ];
  const mobile: [MdTab, string, string, string, () => JSX.Element][] = [
    ['overview', '/dashboard', 'Overview', 'Inicio', Icon.grid], ['services', '/dashboard/services', 'Services', 'Servicios', Icon.home], ['schedule', '/dashboard/calendar', 'Schedule', 'Horario', Icon.calendar],
    ['billing', '/billing', 'Billing', 'Pagos', Icon.card], ['account', '/dashboard/account', 'Account', 'Cuenta', Icon.user],
  ];
  return (
    <>
      <header className="md-header" lang={es ? 'es' : 'en'}>
        <div className="md-header-in">
          <Link to="/dashboard" className="md-brand" aria-label="Tidy Home Concierge">
            <img src={logo} alt="TIDY" width={60} height={53} />
            <span className="md-brand-desk">HOME<br />CONCIERGE</span>
            <span className="md-brand-mob">{t('MY TIDY.', 'MI TIDY.')}</span>
          </Link>
          <nav className="md-tabs" aria-label={t('Member navigation', 'Navegación de miembro')}>
            {desk.map(([k, to, en, sp]) => <Link key={to} to={to} className={tab === k ? 'on' : ''} aria-current={tab === k ? 'page' : undefined}>{es ? sp : en}</Link>)}
          </nav>
          <div className="md-tools" ref={ref}>
            <button type="button" className="md-tool md-lang" onClick={() => setLanguage(es ? 'en' : 'es')} aria-label={t('Cambiar a español', 'Switch to English')}><Icon.globe />{es ? 'EN' : 'ES'}</button>
            <Link to="/dashboard/notifications" className="md-tool md-bell" aria-label={t('Notifications', 'Notificaciones')}><Icon.bell />{unread && <i className="md-dot" aria-label={t('Unread', 'Sin leer')} />}</Link>
            <button type="button" className="md-me" onClick={() => setMenu((m) => !m)} aria-haspopup="menu" aria-expanded={menu} aria-label={t('Account menu', 'Menú de cuenta')}>
              <span className="md-avatar">{initials || 'T'}</span>{name && <span className="md-name">{name}</span>}
            </button>
            {menu && <div className="md-menu" role="menu">
              <Link to="/dashboard/account" role="menuitem">{t('Account', 'Cuenta')}</Link>
              <Link to="/account" role="menuitem">{t('Personal information', 'Información personal')}</Link>
              <Link to="/dashboard/home" role="menuitem">{t('Home preferences', 'Preferencias del hogar')}</Link>
              <Link to="/billing" role="menuitem">{t('Billing', 'Facturación')}</Link>
              <Link to="/dashboard/notifications" role="menuitem">{t('Notifications', 'Notificaciones')}</Link>
              <Link to="/dashboard/care" role="menuitem">{t('Customer Care', 'Atención al Cliente')}</Link>
              <Link to="/refer" role="menuitem">{t('Referral program', 'Programa de referidos')}</Link>
              {isAdmin && <><strong>{t('Admin tools', 'Herramientas de administración')}</strong>{ADMIN_NAV.map(([l, p]) => <Link key={p} to={p} role="menuitem">{l}</Link>)}</>}
              <button type="button" role="menuitem" onClick={signOut}>{t('Sign out', 'Cerrar sesión')}</button>
            </div>}
          </div>
        </div>
      </header>
      <nav className="md-bottom" aria-label={t('Member navigation', 'Navegación de miembro')}>
        {mobile.map(([k, to, en, sp, I]) => <Link key={to} to={to} className={tab === k ? 'on' : ''} aria-current={tab === k ? 'page' : undefined}><I />{es ? sp : en}</Link>)}
      </nav>
    </>
  );
}
