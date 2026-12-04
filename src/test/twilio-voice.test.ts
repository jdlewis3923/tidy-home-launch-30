import { describe, expect, it } from 'vitest';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { validateTwilioSignature, voicePeriod, voiceTwiml } from '../../supabase/functions/_shared/twilio-voice';

const args = { forwardTo: '+17868291141', caller: '+13055550100', voiceUrl: 'https://example.test/functions/v1/twilio-voice' };

describe('date-aware missed-call greeting', () => {
  it('uses the exact founding-weekend message before Monday Dec 7 at 8 AM ET', () => {
    const xml = voiceTwiml({ ...args, now: new Date('2026-12-07T12:59:59Z') });
    expect(voicePeriod(new Date('2026-12-04T15:00:00Z'))).toBe('founding_weekend');
    expect(xml).toContain('Our member team is away this weekend and back Monday at 8 A M.');
    expect(xml).toContain('Nuestro equipo regresa el lunes a las 8 de la mañana.');
    expect(xml).toContain('we&#39;ll call you Monday.');
  });

  it('reverts automatically at the cutoff and promises a same-day callback in normal hours', () => {
    const xml = voiceTwiml({ ...args, now: new Date('2026-12-07T13:00:00Z') });
    expect(voicePeriod(new Date('2026-12-07T13:00:00Z'))).toBe('today');
    expect(xml).toContain('We&#39;re with other members right now.');
    expect(xml).toContain('we&#39;ll call you back today.');
    expect(xml).toContain('le llamaremos hoy.');
  });

  it('uses the next-business-day promise outside Mon-Sat 8 AM-6 PM ET', () => {
    expect(voicePeriod(new Date('2026-12-07T12:00:00Z'))).toBe('founding_weekend');
    expect(voicePeriod(new Date('2026-12-08T12:59:00Z'))).toBe('next_business_day');
    expect(voicePeriod(new Date('2026-12-08T13:00:00Z'))).toBe('today');
    expect(voicePeriod(new Date('2026-12-08T23:00:00Z'))).toBe('next_business_day');
    expect(voicePeriod(new Date('2026-12-13T18:00:00Z'))).toBe('next_business_day');
    const xml = voiceTwiml({ ...args, now: new Date('2026-12-08T23:00:00Z') });
    expect(xml).toContain('we&#39;ll call you back the next business day.');
    expect(xml).toContain('el siguiente día laborable.');
  });

  it('goes straight to the bilingual greeting and recording in every period', () => {
    for (const now of ['2026-12-04T15:00:00Z', '2026-12-08T13:00:00Z', '2026-12-08T23:00:00Z']) {
      const xml = voiceTwiml({ ...args, now: new Date(now) });
      expect(xml).not.toContain('<Dial');
      expect(xml.indexOf('<Say voice="Polly.Joanna"')).toBeLessThan(xml.indexOf('<Say voice="Polly.Lupe"'));
      expect(xml.indexOf('<Say voice="Polly.Lupe"')).toBeLessThan(xml.indexOf('<Record'));
    }
  });

  it('keeps the optional 25-second dial behind one disabled-by-default switch', () => {
    const xml = voiceTwiml({ ...args, ringFirst: true, now: new Date('2026-12-04T15:00:00Z') });
    expect(xml).toContain('<Dial timeout="25" callerId="+13055550100">+17868291141</Dial>');
    expect(xml).toContain('<Record maxLength="120" playBeep="true" transcribe="true"');
    expect(xml).toContain('recordingStatusCallback="https://example.test/functions/v1/twilio-voice?handler=recording"');
    expect(xml).toContain('transcribeCallback="https://example.test/functions/v1/twilio-voice?handler=transcribe"');
    expect(xml).not.toContain('Please text this number');
  });
});

describe('Twilio callback security and delivery rules', () => {
  it('accepts a genuine signature and rejects a forged one', () => {
    const token = 'test-auth-token';
    const url = 'https://example.test/functions/v1/twilio-voice?handler=recording';
    const params = { CallSid: 'CA00000000000000000000000000000000', From: '+13055550100', RecordingStatus: 'completed' };
    const data = url + Object.keys(params).sort().map((key) => key + params[key as keyof typeof params]).join('');
    const signature = createHmac('sha1', token).update(data).digest('base64');
    expect(validateTwilioSignature(token, signature, url, params)).toBe(true);
    expect(validateTwilioSignature(token, `${signature.slice(0, -2)}xx`, url, params)).toBe(false);
    expect(validateTwilioSignature(token, signature, url, { ...params, From: '+13055550199' })).toBe(false);
  });

  it('uses one stable email delivery key and no caller or owner SMS path', () => {
    const voice = readFileSync('supabase/functions/twilio-voice/index.ts', 'utf8');
    const dispatch = readFileSync('supabase/functions/admin-alert-dispatch/index.ts', 'utf8');
    expect(voice).toContain("dedupeKey = `voicemail:${callSid}`");
    expect(voice).not.toContain('send-twilio-sms');
    expect(dispatch).toContain("mode === 'voicemail'");
    expect(dispatch).toContain('idempotencyKey: `voicemail-owner:${a.dedupe_key ?? a.id}`');
    const voicemailSender = dispatch.split('async function sendVoicemail')[1]?.split('const canSendNow')[0] ?? '';
    expect(voicemailSender).toContain('sendBrevoEmail');
    expect(voicemailSender).not.toContain('send-twilio-sms');
  });
});
