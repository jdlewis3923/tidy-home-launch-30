import {describe,it,expect} from 'vitest';
import {brandHostedTemplate,tidyEmailV2,tidyEmailShell,ensureTidyEmailBranding,TIDY_LOGO} from '../../supabase/functions/_shared/email-brand';
import {templateMergeTokens} from '../../supabase/functions/_shared/email-html';
import {buildPaperworkEmail} from '../../supabase/functions/_shared/paperwork-email';
import {ownerEmail} from '../../supabase/functions/_shared/owner-email';
import {EMAIL_GALLERY,EMAIL_GALLERY_META} from '../../supabase/functions/email-gallery/catalog';
describe('all-email migration safeguards',()=>{
 it('retains provider conditions, links, parameters and opt-out syntax',()=>{
  const html=`<html><body><table><tr><td><h1>Hello {{ params.first_name }}</h1><p>{% if params.service_type == "lawn" %}Lawn {% endif %}{{ params.amount }}</p><p><a href="{{ params.checkout_url }}?src=receipt">Confirm</a></p></td></tr><tr><td><img src="${TIDY_LOGO}">Tidy Home Concierge LLC · 2121 Biscayne Blvd<p><a href="{{ unsubscribe }}">Unsubscribe</a></p></td></tr></table></body></html>`;
  const result=brandHostedTemplate(html,'Receipt {{ params.amount }}');
  expect(templateMergeTokens(result.html)).toEqual(templateMergeTokens(html));
  expect(result.html).toContain('href="{{ params.checkout_url }}?src=receipt"');
 });
 it('leaves approved paperwork byte-for-byte unchanged',()=>{
  const {html}=buildPaperworkEmail({first:'Justin',phone:'7868291141',service:'lawn',status:{},signed:false,coiValid:false},'welcome');
  expect(ensureTidyEmailBranding(html)).toBe(html);
  expect(brandHostedTemplate(html,'Unchanged')).toEqual({html,changed:false,mode:'unchanged'});
 });
 it('uses no hero for password/magic-link transactional messages',()=>{
  const html=tidyEmailShell({heading:'Reset your password',bodyHtml:'<a href="{{ ConfirmationURL }}">Reset password</a>'});
  expect(html).not.toContain('Hero banner:');expect(html).toContain('{{ ConfirmationURL }}');
 });
 it('makes repeated V2 migration a no-op',()=>{
  const html=tidyEmailV2({heading:'Visit reminder',bodyHtml:'<p>Wednesday mornings.</p>'});
  expect(ensureTidyEmailBranding(html)).toBe(html);expect(brandHostedTemplate(html,'Visit reminder').changed).toBe(false);
 });
 it('does not escape provider default-filter quotes in the title or preview',()=>{
  const token='{{ params.first_name | default:"neighbor" }}';
  const html=brandHostedTemplate(`<p>Hello ${token}</p>`,`Hello ${token}`).html;
  expect(html).toContain(`<title>Hello ${token}</title>`);
  expect(html).not.toContain('default:&quot;neighbor&quot;');
 });
 it('preserves owner report values and all decision links',()=>{
  const html=ownerEmail({date:'December 2',edition:'Tonight',sections:[{title:'Customers',items:[{text:'Six homes',url:'/admin/reservations'}]}],pulse:{revenue:4500,bookings:1,households:6,pros:2},attention:[{text:'Review paperwork',url:'/admin/paperwork'}]});
  expect(html).toContain('$45');expect(html).toContain('Six homes');expect(html).toContain('https://jointidy.co/admin/paperwork');
 });
 it('offers exactly the four approved real templates for owner samples',()=>{
  const ids=['brevo-41','brevo-42','brevo-44','brevo-64'];
  expect(ids.map(id=>EMAIL_GALLERY.find(t=>t.id===id)?.source)).toEqual(['Brevo #41','Brevo #42','Brevo #44','Brevo #64']);
  expect(EMAIL_GALLERY_META.hosted).toBe(58);
 });
});