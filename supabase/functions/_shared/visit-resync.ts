// Ask jobber-sync to re-push one Jobber visit (line items + Connecteam shift notes). Best-effort, never blocks the caller.
export async function resyncJobberVisit(jobberVisitId: string | null | undefined): Promise<void> {
  if (!jobberVisitId) return;
  try {
    await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/jobber-sync`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'sync_visit', jobber_visit_id: jobberVisitId }),
    });
  } catch (e) { console.error('[visit-resync]', e); }
}
