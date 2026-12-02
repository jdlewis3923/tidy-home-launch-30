import { describe, it, expect, vi } from 'vitest';
import { foundingConfirmEmail, convertEmail } from '../../supabase/functions/_shared/reservation-emails';
import { protectEmailAppearance, ensureTidyEmailBranding, lightenEmailHtml, isTidyEmailCompliant, brandHostedTemplate, TIDY_LOGO } from '../../supabase/functions/_shared/email-brand';
import { sendBrevoEmail } from '../../supabase/functions/_shared/brevo-send';
import { scopeCardItems } from '../../supabase/functions/_shared/reservation-email-v2';
import type { LaunchConfig } from '../../supabase/functions/_shared/launch';
const cfg={lawn:{first_visit_date:'2026-12-14',conversion_date:'2026-11-30'}} as LaunchConfig;
const row={first_name:'Justin',lang:'en',founding:true,monthly_cents:4500,custom_quote:false,preferred_day:'Wednesday',preferred_time:'morning',zip:'33156',gift_addons:[],lines:[{service:'lawn',size:1,cadence:'monthly',monthly:45}]};
describe('approved reservation send rules',()=>{
 it('passes the approved design byte-for-byte through every appearance transform',()=>{
  const {html}=foundingConfirmEmail(row,cfg);
  expect(protectEmailAppearance(html)).toBe(html);
  expect(ensureTidyEmailBranding(html)).toBe(html);
  expect(lightenEmailHtml(html)).toBe(html);
  expect(brandHostedTemplate(html,'Different subject')).toEqual({html,changed:false,mode:'unchanged'});
  expect(isTidyEmailCompliant(html)).toBe(true);
  expect(isTidyEmailCompliant(html.split(TIDY_LOGO).join('not-tidy'))).toBe(false);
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