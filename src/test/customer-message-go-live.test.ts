import { sendBrevoEmail } from '../../supabase/functions/_shared/brevo-send';
import { REFERRAL_CODE_PATTERN } from '@/lib/referralShare';
import { describe,it,expect,vi } from 'vitest';
import { lifecycleHold, customerSmsWindow, unfilledTokens, testAddress } from '../../supabase/functions/_shared/customer-message-guard';
import { referralEmailShare } from '../../supabase/functions/_shared/referral-email-share';
const since='2026-12-21T20:00:00Z', later='2026-12-21T21:00:00Z';
describe('Messaging go-live safety',()=>{
 it('accepts existing member and reservation referral codes without regenerating them',()=>{
  expect(REFERRAL_CODE_PATTERN.test('AB23CD45')).toBe(true); expect(REFERRAL_CODE_PATTERN.test('TIDY-AB12C')).toBe(true);
  expect(REFERRAL_CODE_PATTERN.test('bad/code')).toBe(false); expect(REFERRAL_CODE_PATTERN.test('too-short')).toBe(false);
 });
 it('never sends a pre-cutover queue or an old event even after the Zap is off',()=>{
  expect(lifecycleHold({created:'2026-12-20T00:00:00Z',globalSince:since,liveSince:since})).toContain('no backlog');
  expect(lifecycleHold({created:later,occurred:since,globalSince:since,liveSince:later})).toContain('no backlog');
 });
 it('holds ON Zaps and allows only forward live events',()=>{
  expect(lifecycleHold({created:later,globalSince:since,liveSince:since,zapBlocked:true})).toBe('waiting on Zapier off');
  expect(lifecycleHold({created:later,globalSince:since,liveSince:since})).toBeNull();
 });
 it('central email transport blocks a persisted test contact before the provider',async()=>{
  vi.stubGlobal('Deno',{env:{get:(k:string)=>({SUPABASE_URL:'https://backend.invalid',SUPABASE_SERVICE_ROLE_KEY:'test-only'}[k])}});
  const fetcher=vi.fn(async(_url:unknown)=>new Response(JSON.stringify([{is_test:true}])));
  try {const result=await sendBrevoEmail({to:'sample@member-mail.com',marketing:false,subject:'Visit complete',htmlContent:'<p>Ready</p>',fetchImpl:fetcher});
    expect(result).toMatchObject({sent:false,reason:'test_contact'});expect(fetcher).toHaveBeenCalledTimes(1);expect(String(fetcher.mock.calls[0]?.[0])).toContain('/contacts?');
  } finally {vi.unstubAllGlobals();}
 });
 it('never sends test contacts or sample addresses',()=>{
  expect(lifecycleHold({created:later,globalSince:since,liveSince:since,test:true})).toContain('test');
  expect(testAddress('agent-test+run@example.com')).toBe(true);
  expect(testAddress('maria@customer.com')).toBe(false);
 });
 it('SMS stays Mon–Sat 8–18 Eastern, including DST',()=>{
  expect(customerSmsWindow(new Date('2026-12-21T12:59:00Z'))).toBe(false);
  expect(customerSmsWindow(new Date('2026-12-21T13:00:00Z'))).toBe(true);
  expect(customerSmsWindow(new Date('2026-12-21T23:00:00Z'))).toBe(false);
  expect(customerSmsWindow(new Date('2026-12-20T17:00:00Z'))).toBe(false);
  expect(customerSmsWindow(new Date('2027-06-21T12:00:00Z'))).toBe(true);
 });
 it('blocks single and hosted double placeholders without blocking CSS',()=>{
  expect(unfilledTokens('Hi {first}, {{params.plan}}')).toEqual(['{first}','{{params.plan}}']);
  expect(unfilledTokens('Hi Maria <style>body{color:red}</style>')).toEqual([]);
 });
 for(const lang of ['en','es'] as const) it(`shares personal links and all four actions in ${lang}`,()=>{
  const html=referralEmailShare('TIDY-AB12C',lang);
  expect(html).toContain('https://jointidy.co/r/TIDY-AB12C');expect(html).toContain('sms:');expect(html).toContain('wa.me');expect(html).toContain('nextdoor.com/sharekit');expect(html).toContain('?share=1');
  expect(html).toContain(lang==='en'?'(up to 12 months)':'(hasta 12 meses)');
  expect(html).toContain(lang==='en'?'first paid month':'primer mes pagado');
 });
});
