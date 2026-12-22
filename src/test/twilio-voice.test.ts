import { describe, expect, it } from 'vitest';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dialStatusTwiml, forwardConfig, validateTwilioSignature, voicePeriod, voiceTwiml } from '../../supabase/functions/_shared/twilio-voice';

const voiceUrl = 'https://example.test/functions/v1/twilio-voice';
const args = { forwardTo: '+18002536492', forwardEnabled: true, caller: '+13055550100', voiceUrl };

describe('answering-service forwarding', () => {
  it('forwards every inbound call to MAP with the caller as caller ID, no weekend message', () => {
    for (const now of ['2026-12-05T15:00:00Z', '2026-12-08T13:00:00Z', '2026-12-08T23:00:00Z']) {
      const xml = voiceTwiml({ ...args, now: new Date(now) });
      expect(xml).toContain('<Dial timeout="25" callerId="+13055550100" action="https://example.test/functions/v1/twilio-voice?handler=dial_status" method="POST">+18002536492</Dial>');
      expect(xml).not.toContain('<Record');
      expect(xml).not.toContain('weekend');
    }
  });

  it('is config-driven and can be switched off instantly', () => {
    expect(forwardConfig(() => undefined)).toEqual({ enabled: true, to: '+18002536492' });
    expect(forwardConfig((k) => (k === 'FORWARD_ENABLED' ? 'false' : undefined)).enabled).toBe(false);
    expect(forwardConfig((k) => (k === 'FORWARD_TO_NUMBER' ? '+13055550111' : undefined)).to).toBe('+13055550111');
    const off = voiceTwiml({ ...args, forwardEnabled: false });
    expect(off).not.toContain('<Dial');
    expect(off).toContain('<Record');
  });

  it('falls back to the bilingual voicemail when nobody answers', () => {
    for (const status of ['no-answer', 'busy', 'failed', 'canceled']) {
      const xml = dialStatusTwiml({ dialCallStatus: status, voiceUrl, now: new Date('2026-12-08T13:00:00Z') });
      expect(xml.indexOf('<Say voice="Polly.Joanna"')).toBeLessThan(xml.indexOf('<Say voice="Polly.Lupe"'));
      expect(xml.indexOf('<Say voice="Polly.Lupe"')).toBeLessThan(xml.indexOf('<Record'));
      expect(xml).toContain('recordingStatusCallback="https://example.test/functions/v1/twilio-voice?handler=recording"');
      expect(xml).toContain('transcribeCallback="https://example.test/functions/v1/twilio-voice?handler=transcribe"');
    }
    expect(dialStatusTwiml({ dialCallStatus: 'completed', voiceUrl })).toContain('<Hangup/>');
  });

  it('keeps period routing; voicemail promises a text, never a callback', () => {
    expect(voicePeriod(new Date('2026-12-08T13:00:00Z'))).toBe('today');
    expect(voicePeriod(new Date('2026-12-08T23:00:00Z'))).toBe('next_business_day');
    expect(voicePeriod(new Date('2026-12-13T18:00:00Z'))).toBe('next_business_day');
    expect(dialStatusTwiml({ dialCallStatus: 'failed', voiceUrl, now: new Date('2026-12-08T23:00:00Z') })).toContain('text you your next steps');
    expect(dialStatusTwiml({ dialCallStatus: 'failed', voiceUrl, now: new Date('2026-12-08T23:00:00Z') })).not.toContain('call you back');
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

  it('signs the dial-status callback and keeps one email, no SMS', () => {
    const voice = readFileSync('supabase/functions/twilio-voice/index.ts', 'utf8');
    const dispatch = readFileSync('supabase/functions/admin-alert-dispatch/index.ts', 'utf8');
    expect(voice).toContain("handler === 'dial_status') {");
    expect(voice).toContain("dedupeKey = `voicemail:${callSid}`");
    expect(voice).toContain('is_test: callSid === TEST_CALL_SID');
    expect(voice).not.toContain('send-twilio-sms');
    expect(dispatch).toContain('idempotencyKey: `voicemail-owner:${a.dedupe_key ?? a.id}`');
    expect(dispatch).toContain('if (a.context?.is_test === true)');
    expect(dispatch).toContain("email: 'suppressed'");
  });
});
