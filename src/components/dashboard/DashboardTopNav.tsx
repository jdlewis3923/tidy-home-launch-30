import { Link, useLocation } from 'react-router-dom';
import { useEffect, useRef, useState } from 'react';
import { Bell, ChevronDown, Menu, X, Power, Inbox, Calendar, Gauge, FlaskConical } from 'lucide-react';
import tidyLogo from '@/assets/tidy-official-logo-132.webp';
import { supabase } from '@/integrations/supabase/client';
import { useHasRoleState } from '@/hooks/useHasRole';
import { useLanguage } from '@/contexts/LanguageContext';
import { Button } from '@/components/ui/button';
import '@/styles/member-mockups.css';
const NAV=[['Dashboard','Mi cuenta','/dashboard'],['Services','Servicios','/dashboard/services'],['Billing','Facturación','/billing'],['Notifications','Notificaciones','/dashboard/notifications'],['Account','Cuenta','/account'],['Help','Ayuda','/help']];
const ADMIN_NAV=[['KPI Center','/admin/kpis',Gauge],['Inbox','/admin/inbox',Inbox],['Schedule','/admin/schedule',Calendar],['Site status','/admin/site-status',Power],['Test events','/admin/test-zapier',FlaskConical]] as const;
import MdHeader from '@/components/member-dashboard/MdHeader';
// Owner mockups (Jan 2 2027): every member page shares the member dashboard header.
export default function DashboardTopNav({initials=''}:{initials?:string}){return <MdHeader initials={initials}/>;}
export function LegacyDashboardTopNav({initials=''}:{initials?:string}){
 const location=useLocation();const {language,setLanguage}=useLanguage();const es=language==='es';const [open,setOpen]=useState(false);const [mobile,setMobile]=useState(false);const [hasUnread,setHasUnread]=useState(false);const [compact,setCompact]=useState(false);const sentinel=useRef<HTMLDivElement>(null);const {hasRole:isAdmin}=useHasRoleState('admin');
 useEffect(()=>{setOpen(false);setMobile(false);},[location.pathname]);
 useEffect(()=>{const el=sentinel.current;if(!el)return;const io=new IntersectionObserver(([entry])=>setCompact(!entry.isIntersecting));io.observe(el);return()=>io.disconnect();},[]);
 useEffect(()=>{let cancelled=false;void supabase.auth.getSession().then(async({data})=>{const uid=data.session?.user.id;if(!uid)return;const {count}=await supabase.from('member_notifications').select('id',{count:'exact',head:true}).eq('user_id',uid).is('read_at',null);if(!cancelled)setHasUnread((count??0)>0);});return()=>{cancelled=true;};},[location.pathname]);
 const signOut=async()=>{await supabase.auth.signOut();window.location.href='/';};
 return <><div ref={sentinel} aria-hidden="true" className="mockup-nav-sentinel"/><header className={`mockup-nav ${compact?'is-compact':''}`}><div className="mockup-nav-inner"><Link to="/dashboard" className="mockup-brand"><img src={tidyLogo} alt="TIDY" width={66} height={54}/><sup>®</sup><span>Home Concierge</span></Link><nav className="mockup-nav-links" aria-label={es?'Navegación de miembro':'Member navigation'}>{NAV.map(([en,spanish,path])=><Link key={path} to={path} className={location.pathname===path?'active':''}>{es?spanish:en}{path.includes('notifications')&&hasUnread&&<span className="mockup-unread"/>}</Link>)}</nav><div className="mockup-nav-tools"><Button variant="ghost" size="sm" className="language-button" onClick={()=>setLanguage(es?'en':'es')}>{es?'EN':'ES'}</Button><Button asChild variant="ghost" size="icon"><Link to="/dashboard/notifications" aria-label={es?'Notificaciones':'Notifications'}><Bell size={21}/>{hasUnread&&<span className="mockup-unread"/>}</Link></Button><Button variant="ghost" size="sm" aria-expanded={open} aria-label={es?'Menú de cuenta':'Account menu'} onClick={()=>setOpen(v=>!v)}><span className="mockup-avatar">{initials||'T'}</span><ChevronDown size={14}/></Button><Button variant="ghost" size="icon" className="mockup-mobile-toggle" aria-label={es?'Abrir menú':'Open menu'} aria-expanded={mobile} onClick={()=>setMobile(v=>!v)}>{mobile?<X size={20}/>:<Menu size={20}/>}</Button></div></div>
 {(open||mobile)&&<div className="mockup-menu">{mobile&&NAV.map(([en,spanish,path])=><Link key={path} to={path}>{es?spanish:en}</Link>)}{!mobile&&<><Link to="/account">{es?'Cuenta':'Account'}</Link><Link to="/billing">{es?'Facturación':'Billing'}</Link></>}{isAdmin&&<><strong>{es?'Herramientas de administración':'Admin tools'}</strong>{ADMIN_NAV.map(([label,path,Icon])=><Link key={path} to={path}><Icon size={14} className="inline mr-2"/>{label}</Link>)}</>}<Button variant="ghost" onClick={()=>setLanguage(es?'en':'es')}>{es?'English':'Español'}</Button><Button variant="ghost" onClick={signOut}>{es?'Cerrar sesión':'Sign out'}</Button></div>}</header></>;
}
