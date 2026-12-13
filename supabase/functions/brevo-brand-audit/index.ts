import '../_shared/http.ts';
import { handleCors, jsonResponse } from '../_shared/cors.ts';
import { requireServiceOrAdmin } from '../_shared/admin-auth.ts';
import { isCronAuthorized } from '../_shared/cron-auth.ts';
import { EMAIL } from '../_shared/emailTemplates.ts';
import { brandHostedTemplate } from '../_shared/email-brand.ts';
import { vendorFetch } from '../_shared/http.ts';
import { memberNaming } from '../_shared/member-naming.ts';
import { CONTRACTOR_SHINE_PAY, TIER_2_UPLIFT } from '../_shared/pricing-canon.ts';

const GATEWAY = 'https://connector-gateway.lovable.dev/brevo/smtp/templates';

type LiveTemplate = { id: number; name?: string; subject?: string; htmlContent?: string };

function headers(): Record<string, string> | null {
  const lovable = Deno.env.get('LOVABLE_API_KEY');
  const brevo = Deno.env.get('BREVO_API_KEY');
  if (!lovable || !brevo) return null;
  return {
    Authorization: `Bearer ${lovable}`,
    'X-Connection-Api-Key': brevo,
    'Content-Type': 'application/json',
    accept: 'application/json',
  };
}

Deno.serve(async (req) => {
  const pre = handleCors(req);
  if (pre) return pre;
  if (!(await isCronAuthorized(req))) {
    const auth = await requireServiceOrAdmin(req);
    if (!auth.ok) return jsonResponse({ error: auth.error }, auth.status);
  }

  const h = headers();
  if (!h) return jsonResponse({ error: 'email_connection_not_configured' }, 503);
  const apply = req.method === 'POST';
  if (!apply && req.method !== 'GET') return jsonResponse({ error: 'method_not_allowed' }, 405);

  // ?ids=68,70 limits the run to named hosted templates, including ones no sender uses yet.
  const only = (new URL(req.url).searchParams.get('ids') ?? '').split(',').map(Number).filter((n) => Number.isInteger(n) && n > 0);
  const ids = only.length ? only : [...new Set(Object.values(EMAIL))].sort((a, b) => a - b);
  const results: Array<Record<string, unknown>> = [];
  for (const id of ids) {
    try {
      const read = await vendorFetch(`${GATEWAY}/${id}`, { headers: h });
      if (!read.ok) {
        results.push({ id, ok: false, stage: 'read', status: read.status });
        continue;
      }
      const template = await read.json() as LiveTemplate;
      const current = template.htmlContent ?? '';
      if (new URL(req.url).searchParams.get('scan') === 'naming') {
        // Member emails only: "Tidy Pro" on first mention, retired words out. Pro and retired templates are never touched.
        if (/CONTRACTOR|RETIRED|\bPRO\b/i.test(template.name ?? '')) { results.push({ id, name: template.name ?? null, skipped: 'not a member email' }); continue; }
        const renamed = memberNaming(current);
        const changed = renamed !== current;
        let ok = true;
        if (apply && changed) {
          const write = await vendorFetch(`${GATEWAY}/${id}`, { method: 'PUT', headers: h, body: JSON.stringify({ htmlContent: renamed }) });
          ok = write.ok;
        }
        const strip = (x: string) => x.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
        const before = strip(current), after = strip(renamed); let at = 0; while (at < after.length && before[at] === after[at]) at++;
        results.push({ id, name: template.name ?? null, ok, changed, applied: apply && changed && ok, now: changed ? after.slice(Math.max(0, at - 30), at + 60) : undefined });
        continue;
      }
      if (new URL(req.url).searchParams.get('scan') === 'car-pay') {
        // Only Car Care pay rows; leave cleaning/lawn tables and unrelated figures alone.
        const tier2 = id === EMAIL.CONTRACTOR_T2_OFFER || id === EMAIL.CONTRACTOR_T2_CONFIRMED;
        const rows: Array<Record<string, unknown>> = [];
        const corrected = current.replace(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi, (row) => {
          const text = row.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ');
          const detail = /Full detail/i.test(text);
          if (!detail && !/Maintenance wash/i.test(text)) return row;
          const amounts = [...row.matchAll(/\$(\d+(?:\.\d+)?)/g)];
          if (amounts.length !== 3) return row;
          const wanted = ([1, 2, 3] as const).map((size) => Math.round((detail ? CONTRACTOR_SHINE_PAY[size].fullDetail : CONTRACTOR_SHINE_PAY[size].maintenanceWash) * (tier2 ? TIER_2_UPLIFT : 1)));
          let i = 0;
          const next = row.replace(/\$(\d+(?:\.\d+)?)/g, () => `$${wanted[i++]}`);
          rows.push({ kind: detail ? 'full_detail' : 'maintenance_wash', before: amounts.map((m) => Number(m[1])), after: wanted, changed: row !== next });
          return next;
        });
        const changed = corrected !== current;
        let ok = true;
        if (apply && changed) {
          const write = await vendorFetch(`${GATEWAY}/${id}`, { method: 'PUT', headers: h, body: JSON.stringify({ htmlContent: corrected }) });
          ok = write.ok;
        }
        results.push({ id, name: template.name ?? null, ok, changed, applied: apply && changed && ok, rows });
        continue;
      }
      if (new URL(req.url).searchParams.get('scan') === 'pay') {
        // Read-only: surface any car-care pay figure that is not canon (16/20/26 · 78/88/115).
        const text = current.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');
        const hits = [...text.matchAll(/.{0,70}\$(?:17|27|51|61|82)\b.{0,70}/g)].map((m) => m[0]);
        results.push({ id, name: template.name ?? null, ok: true, hits });
        continue;
      }
      if (new URL(req.url).searchParams.get('scan') === 'text') {
        // Read-only: surface the first occurrence of a phrase in each template.
        const q = (new URL(req.url).searchParams.get('q') ?? '').toLowerCase();
        const text = current.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');
        const idx = q ? text.toLowerCase().indexOf(q) : -1;
        results.push({ id, name: template.name ?? null, ok: true, found: idx >= 0, excerpt: idx >= 0 ? text.slice(Math.max(0, idx - 60), idx + 140) : null });
        continue;
      }
      if (new URL(req.url).searchParams.get('scan') === 'replace') {
        // Write mode: plain-text replace of an exact phrase in each template's HTML.
        const q = new URL(req.url).searchParams.get('q') ?? '';
        const r = new URL(req.url).searchParams.get('r') ?? '';
        if (q && r && current.includes(q)) {
          const write = await vendorFetch(`${GATEWAY}/${id}`, {
            method: 'PUT', headers: h, body: JSON.stringify({ htmlContent: current.split(q).join(r) }),
          });
          results.push({ id, name: template.name ?? null, ok: write.ok, stage: 'replace', status: write.status, replaced: write.ok });
          continue;
        }
        results.push({ id, name: template.name ?? null, ok: true, replaced: false });
        continue;
      }
      const branded = brandHostedTemplate(current, template.subject ?? template.name ?? 'A Tidy update');
      if (apply && branded.changed) {
        const write = await vendorFetch(`${GATEWAY}/${id}`, {
          method: 'PUT', headers: h, body: JSON.stringify({ htmlContent: branded.html }),
        });
        if (!write.ok) {
          results.push({ id, name: template.name ?? null, ok: false, stage: 'write', status: write.status });
          continue;
        }
      }
      results.push({ id, name: template.name ?? null, ok: true, changed: branded.changed, mode: branded.mode, applied: apply && branded.changed });
    } catch (error) {
      results.push({ id, ok: false, stage: 'network', error: error instanceof Error ? error.message : 'unknown' });
    }
  }

  return jsonResponse({
    ok: results.every((row) => row.ok === true),
    applied: apply,
    total: ids.length,
    changed: results.filter((row) => row.changed === true).length,
    failed: results.filter((row) => row.ok !== true).length,
    results,
  }, 200);
});
