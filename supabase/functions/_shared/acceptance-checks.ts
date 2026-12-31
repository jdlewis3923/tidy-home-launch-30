export const SIZE_ACCEPTANCE_STEPS = ['account','customer','price','trial','local_plan','stripe_metadata','jobber_setup','connecteam_setup','propose','consent_guard','apply_size','collect_after_size','verify_stripe','verify_jobber','verify_connecteam','verify_proration','verify_no_orphans','verify_no_charges'];
// Only initial setup may synchronize visits manually. Every member action must
// prove its own automatic Connecteam result before cleanup begins.
export const SCHEDULE_ACCEPTANCE_STEPS = ['account','customer','price','trial','local_plan','stripe_metadata','jobber_setup','connecteam_setup','pause','verify_pause_stripe','verify_pause_jobber','verify_pause_connecteam','resume','collect_resume','verify_resume_stripe','verify_resume_jobber','verify_resume_connecteam','payment_hold','payment_hold_sync','verify_hold_stripe','verify_hold_jobber','verify_hold_connecteam','payment_release','payment_release_sync','collect_release','verify_release_stripe','verify_release_connecteam','prepare_move','move_visit','verify_move_stripe','verify_move_jobber','verify_move_connecteam','verify_no_orphans','verify_no_charges'];

/** Queue claims use server time and recover abandoned leases, never active ones. */
export function acceptanceDue(run: {status:string; next_run_at:string; lease_expires_at?:string|null}, now=Date.now()) {
  if (!['queued','waiting','running'].includes(run.status) || Date.parse(run.next_run_at)>now) return false;
  return run.status!=='running' || !run.lease_expires_at || Date.parse(run.lease_expires_at)<=now;
}

export function acceptancePass(evidence:{pass:boolean;deferred?:boolean;retryable?:boolean;step?:string}[],cleaned:boolean,deferred:boolean) {
  return evidence.length>0 && evidence.every((e,i)=>e.deferred!==true&&(e.pass===true||(e.retryable===true&&!!e.step&&evidence.slice(i+1).some(later=>later.step===e.step&&later.pass===true&&later.deferred!==true)))) && cleaned===true && deferred!==true;
}

export function cleanupShiftPhase(cursor:number) {
  return {index:Math.floor(cursor/2),verify:cursor%2===1};
}

export function connecteamReadback(data:any, expected:{start_at:string; size:number; pay:number; expectedPay:number; names:string[]}) {
  const shift=data?.shifts?.[0] ?? data?.shift ?? data;
  const notes=JSON.stringify(shift?.notes??'').replace(/&amp;/g,'&').replace(/&#39;/g,"'").replace(/&quot;/g,'"');
  const start=Number(shift?.startTime);
  // Shift notes print the service as "House Cleaning · Size 2" / "Lawn Care · Standard" and list add-ons by name under BOOKED ADD-ONS.
  // Base service line items ("<Service> — Size N") are covered by the size check; add-on lines ("Add-on: X") must show X.
  const sizeLabel=['Small','Standard','Large'][Number(expected.size)-1];
  const addonNames=expected.names.filter(n=>!/^\s*(house cleaning|lawn care|car care|car wash|shine|detail)[^:]*\s[—-]\s/i.test(n)).map(n=>n.replace(/^Add-on:\s*/i,'').replace(/\s*\(gift\)\s*$/i,''));
  const checks={shift:!!shift?.id, time:start===Math.floor(Date.parse(expected.start_at)/1000), size:notes.includes(`Size ${expected.size}`)||(!!sizeLabel&&notes.includes(`· ${sizeLabel}`)), pay:expected.pay===expected.expectedPay, addons:addonNames.every(n=>notes.includes(n))};
  return {pass:Object.values(checks).every(Boolean),checks,shift_id:shift?.id,start,pay_cents:expected.pay,expected_pay_cents:expected.expectedPay,notes:shift?.notes??[],services_and_addons:expected.names};
}