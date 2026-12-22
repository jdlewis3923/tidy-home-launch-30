// Owner-only "Daily Signal" email. Navy layout copied from Justin's reference:
// every surface is a navy raster fill + bgcolor so phone dark modes leave it alone.
import { tidyEmailV2 } from './email-brand.ts';
export const OWNER_EMAIL_MARKER = 'data-tidy-owner-email="20261020b"';
const SITE = 'https://jointidy.co';
const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c] ?? c));
export interface OwnerItem { text: string; url?: string; label?: string; copyReady?: boolean }
export interface OwnerSection { title: string; red?: boolean; items: OwnerItem[] }
export interface OwnerEmailData {
  date: string;
  edition: string;
  sections: OwnerSection[];
  attention?: OwnerItem[];
  unresolved?: OwnerItem[];
  pulse?: { revenue: number; bookings: number; households: number; pros: number };
  operations?: { service: string; completed: number; total: number }[];
}
const link = (url: string) => (url.startsWith(`${SITE}/`) ? url : url.startsWith('/') ? `${SITE}${url}` : `${SITE}/admin/alerts`);
export function ownerEmail(data: OwnerEmailData): string {
  return tidyEmailV2({heading:'The Daily Signal',eyebrow:`CEO UPDATE · ${esc(data.edition)} · ${esc(data.date)}`,artTopic:'Owner daily digest report',summaryTitle:'THE PULSE',facts:data.pulse?[{icon:'credit-card',label:'Revenue',value:`$${Math.round(data.pulse.revenue/100).toLocaleString('en-US')}`},{icon:'calendar-days',label:'Bookings',value:String(data.pulse.bookings)},{icon:'house',label:'Active households',value:String(data.pulse.households)},{icon:'sparkles',label:'Pros on job',value:String(data.pulse.pros)}]:[],bodyHtml:ownerReportBody(data),ctaUrl:`${SITE}/admin/alerts`,ctaLabel:'Open alerts'});
}
function ownerReportBody(data:OwnerEmailData):string {
 const row=(i:OwnerItem)=>`<li style="margin-bottom:10px">${esc(i.text).replace(/\n/g,'<br>')}${i.url?` · <a href="${esc(link(i.url))}" style="color:#1E6FE8">${esc(i.label??'Review')}</a>`:''}</li>`;
 const section=(title:string,items:OwnerItem[],color='#EEF3FA')=>`<div style="margin:18px 0;padding:18px 20px;background:${color};border-radius:12px"><h2 style="margin:0 0 10px;font:800 18px Montserrat,Arial,sans-serif;color:#0B1F3A">${title}</h2><ul style="margin:0;padding-left:18px">${items.map(row).join('')}</ul></div>`;
 const attention=(data.attention??[]).slice(0,6),unresolved=data.unresolved??[];
 const priorities=[...attention,...unresolved].filter((i,n,a)=>i.url&&a.findIndex(x=>x.text===i.text)===n).slice(0,3);
 return section('YOUR ATTENTION',attention.length?attention:[{text:'No decisions waiting on you.'}],'#FEF7D9')+(data.operations?.length?section('TODAY’S OPERATIONS',data.operations.map(op=>({text:`${op.service}: ${op.completed} / ${op.total} jobs complete`}))) :'')+section(`UNRESOLVED ITEMS · ${unresolved.length}`,unresolved.length?unresolved.slice(0,12):[{text:'No unresolved alerts.'}])+data.sections.filter(s=>s.items.length).map(s=>section(esc(s.title.toUpperCase()),s.items)).join('')+section('THE CEO CALL',priorities.length?priorities:[{text:'Nothing needs a decision right now.'}]);
}
export function isOwnerEmail(html:string):boolean {return (html.includes('data-tidy-designed="reservation-v2"')||html.includes('data-tidy-email-v3='))&&html.includes('The Daily Signal');}
