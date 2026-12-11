import { describe, it, expect, vi } from 'vitest';
import { foundingConfirmEmail, convertEmail } from '../../supabase/functions/_shared/reservation-emails';
import { protectEmailAppearance, ensureTidyEmailBranding, lightenEmailHtml, isTidyEmailCompliant, brandHostedTemplate, TIDY_LOGO, PHOTO_BASE, EMAIL_ICON_BASE, tidyEmailV2, refreshEmailAssets } from '../../supabase/functions/_shared/email-brand';
import { sendBrevoEmail } from '../../supabase/functions/_shared/brevo-send';
import { scopeCardItems } from '../../supabase/functions/_shared/reservation-email-v2';
import { EMAIL_LOCKUP, EMAIL_YELLOW } from '../../supabase/functions/_shared/email-v2-layout';
import type { LaunchConfig } from '../../supabase/functions/_shared/launch';
const cfg={lawn:{first_visit_date:'2026-12-14',conversion_date:'2026-11-30'}} as LaunchConfig;
const row={first_name:'Justin',lang:'en',founding:true,monthly_cents:4500,custom_quote:false,preferred_day:'Wednesday',preferred_time:'morning',zip:'33156',gift_addons:[],lines:[{service:'lawn',size:1,cadence:'monthly',monthly:45}]};
describe('approved reservation send rules',()=>{
 it.each(['en','es'] as const)('uses the selected living room and English brand header in %s',lang=>{
  const html=foundingConfirmEmail({...row,lang},cfg).html;
  expect(html).toContain(PHOTO_BASE+'cleaning.jpg');
  expect(html).toContain(`alt="${lang==='es'?'Una sala limpia y luminosa':'A bright, clean living room'}"`);
  expect(html).toContain(`src="${EMAIL_LOCKUP}"`);expect(html).toContain('alt="Tidy Home Concierge"');expect(html).not.toContain('>HOME CONCIERGE<');
  expect(html).not.toContain('SERVICIOS PARA EL HOGAR');
  expect(html).not.toContain('visit.jpg');
  expect(html).toContain(EMAIL_ICON_BASE+'mow.png');
  expect(html).not.toContain(PHOTO_BASE+'icons-v2');
 });
 it.each(['en','es'] as const)('uses the same living room and translated alt in visit reminders in %s',lang=>{
  const html=tidyEmailV2({lang,heading:'Your visit',bodyHtml:'Unchanged content'});
  expect(html).toContain(PHOTO_BASE+'cleaning.jpg');
  expect(html).toContain(lang==='es'?'Una sala limpia y luminosa':'A bright, clean living room');
 });
 it('corrects summary and needs icon URLs outside real photos',()=>{
  const html=tidyEmailV2({heading:'Your visit',facts:[{icon:'calendar-days',label:'Day',value:'Wednesday'}],needs:[{icon:'lock',text:'Gate access'}]});
  expect(html).toContain(EMAIL_ICON_BASE+'cal.png');expect(html).toContain(EMAIL_ICON_BASE+'lock.png');
  expect(html).not.toContain(PHOTO_BASE+'icons-v2');
 });
 it('refreshes stored approved email assets without altering merge tokens or layout',()=>{
  const html=foundingConfirmEmail({...row,lang:'es',first_name:'{{ params.first_name }}'},cfg).html;
  const old=html.replace(PHOTO_BASE+'cleaning.jpg',PHOTO_BASE+'visit.jpg').replace('Una sala limpia y luminosa','Old photo').replace('HOME CONCIERGE','SERVICIOS PARA EL HOGAR').split(EMAIL_ICON_BASE).join(PHOTO_BASE+'icons-v2%2F');
  expect(refreshEmailAssets(old)).toBe(html);
  expect(ensureTidyEmailBranding(old)).toBe(html);
  expect(brandHostedTemplate(old,'Unchanged')).toEqual({html,changed:true,mode:'updated'});
 });
 it.each(['en','es'] as const)('draws brand pieces as images that a phone cannot recolor in %s',lang=>{
  const html=foundingConfirmEmail({...row,lang,lines:[{service:'cleaning',size:2,cadence:'biweekly',monthly:348},{service:'lawn',size:2,cadence:'biweekly',monthly:120}]},cfg).html;
  expect(html).toContain(`alt="${lang==='es'?'Sin cargo hoy.':'No charge today.'}"`);expect(html).toContain('data-tidy-pill="1"');
  expect(html).not.toMatch(/bgcolor="#FBD24A"|border-(?:top|bottom):\dpx solid #F5C/i);
  expect(html.split(EMAIL_YELLOW).length).toBeGreaterThan(4);
  expect(html).not.toContain('data-dark-chip');expect(html).not.toContain('icons-v2');expect(html).toContain('icons-v3%2Fcal.png');
  for(const f of ['plan-cleaning','plan-lawn','includes-cleaning','includes-lawn'])expect(html).toContain(`${PHOTO_BASE}${f}-20261211.jpg`);
  expect(html).not.toContain('width="20%"');
  expect(html).toContain(lang==='es'?'<b style="font-weight:800;color:#FFFFFF">Aspirar y trapear</b> pisos':'<b style="font-weight:800;color:#FFFFFF">Vacuum & mop</b> floors');
  expect(html).toContain(`btn-visit-${lang}-20261211.png`);
 });
 it('upgrades the old header, pill, rules and icon chips in stored emails',()=>{
  const old='<html data-tidy-designed="reservation-v2"><a href="https://jointidy.co"><img src="'+TIDY_LOGO+'" width="84" alt="Tidy" style="display:block"></a>\n <div class="f" style="margin-top:10px;font:800 11px Montserrat,Arial,sans-serif;letter-spacing:3px;color:#F5C400">SERVICIOS PARA EL HOGAR</div><tr><td class="pad" style="padding:16px 28px;border-bottom:4px solid #F5C400"><span>More life.</span></td></tr><table role="presentation" cellpadding="0" cellspacing="0"><tr><td bgcolor="#FBD24A" style="background:#FBD24A;border-radius:10px;padding:6px 16px 8px"><span class="f pill" style="x">No charge today.</span></td></tr></table><img src="'+PHOTO_BASE.replace('real%2F','')+'icons-v2%2Fcal.png" data-dark-chip="1" style="background:#FFFFFF;border-radius:8px;padding:3px;display:block"><tr><td class="pad" style="padding:22px 28px 28px;border-top:4px solid #F5C400">x</td></tr></html>';
  const next=refreshEmailAssets(old);
  expect(next).toContain(EMAIL_LOCKUP);expect(next).not.toContain('SERVICIOS');expect(next).toContain('alt="No charge today."');
  expect(next).not.toMatch(/FBD24A|4px solid|dark-chip|icons-v2|background:#FFFFFF/);
  expect(next.split(EMAIL_YELLOW).length).toBe(3);
  expect(refreshEmailAssets(next)).toBe(next);
 });
 it('passes the approved design byte-for-byte through every appearance transform',()=>{
  const {html}=foundingConfirmEmail(row,cfg);
  expect(protectEmailAppearance(html)).toBe(html);
  expect(ensureTidyEmailBranding(html)).toBe(html);
  expect(lightenEmailHtml(html)).toBe(html);
  expect(brandHostedTemplate(html,'Different subject')).toEqual({html,changed:false,mode:'unchanged'});
  expect(isTidyEmailCompliant(html)).toBe(true);
  expect(isTidyEmailCompliant(html.split(EMAIL_LOCKUP).join('not-tidy'))).toBe(false);
 });
 it('sends the exact approved HTML only to the supplied owner recipient',async()=>{
  const {html,subject}=foundingConfirmEmail(row,cfg);
  let sent:Record<string,unknown>={};
  const fetchImpl=vi.fn(async(_url:unknown,init?:RequestInit)=>{sent=JSON.parse(String(init?.body));return new Response(JSON.stringify({messageId:'test-message'}),{status:201});});
  const result=await sendBrevoEmail({to:'jdlewis3923@gmail.com',marketing:false,adminChannel:'test',htmlContent:html,subject,apiKey:'test',lovableApiKey:'test',fetchImpl});
  expect(sent.htmlContent).toBe(html);expect(sent.to).toEqual([{email:'jdlewis3923@gmail.com'}]);expect(result.messageId).toBe('test-message');expect(fetchImpl).toHaveBeenCalledTimes(1);
 });
 it('keeps conversion first visits on the assigned weekday and honors blackouts',()=>{
  const converted=convertEmail({...row,assigned_day:'Wednesday',assigned_window:'9–11 AM',assigned_pro_first_name:'Aleksandar'},'https://jointidy.co',cfg,['2026-12-16']);
  expect(converted.first_visit).toBe('2026-12-23');
 });
 it('limits database-sourced cards to five items of 45 characters',()=>{
  const rows=Array.from({length:8},(_,i)=>({service:'cleaning',section:'included',text_en:`Counter surface ${i}`,text_es:`Superficie ${i}`}));
  expect(scopeCardItems(rows,'cleaning','included',false)).toEqual(['Counter surface 0','Counter surface 1','Counter surface 2','Counter surface 3','Counter surface 4']);
  expect(scopeCardItems([{service:'cleaning',section:'included',text_en:'x'.repeat(46),text_es:'x'.repeat(46)}],'cleaning','included',false)).toEqual([]);
 });
});