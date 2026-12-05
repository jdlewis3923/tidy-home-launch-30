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
  const checks={shift:!!shift?.id, time:start===Math.floor(Date.parse(expected.start_at)/1000), size:notes.includes(`Size ${expected.size}`), pay:expected.pay===expected.expectedPay, addons:expected.names.every(n=>notes.includes(n))};
  return {pass:Object.values(checks).every(Boolean),checks,shift_id:shift?.id,start,pay_cents:expected.pay,expected_pay_cents:expected.expectedPay,notes:shift?.notes??[],services_and_addons:expected.names};
}