import {describe,it,expect} from 'vitest';
import {acceptanceDue,acceptancePass,cleanupShiftPhase,connecteamReadback,SCHEDULE_ACCEPTANCE_STEPS,SIZE_ACCEPTANCE_STEPS} from '../../supabase/functions/_shared/acceptance-checks';
describe('isolated acceptance queue',()=>{
  const now=Date.parse('2026-12-05T01:32:00Z');
  it('picks up the reset-time waiting run',()=>expect(acceptanceDue({status:'waiting',next_run_at:'2026-12-05T00:00:00Z'},now)).toBe(true));
  it('recovers an expired running lease',()=>expect(acceptanceDue({status:'running',next_run_at:'2026-12-05T00:00:00Z',lease_expires_at:'2026-12-05T00:02:00Z'},now)).toBe(true));
  it('never steals a live lease',()=>expect(acceptanceDue({status:'running',next_run_at:'2026-12-05T00:00:00Z',lease_expires_at:'2026-12-05T01:34:00Z'},now)).toBe(false));
  it('respects provider future retry deadlines',()=>expect(acceptanceDue({status:'waiting',next_run_at:'2026-12-06T00:00:00Z'},now)).toBe(false));
  const expected={start_at:'2026-12-21T14:00:00Z',size:2,pay:7600,expectedPay:7600,names:['House Cleaning — Size 2','Oven & Fridge']};
  const data={shifts:[{id:'test-shift',startTime:Date.parse(expected.start_at)/1000,notes:[{html:'House Cleaning — Size 2; Oven &amp; Fridge'}]}]};
  it('verifies time, size, $76 pay and the booked addon',()=>expect(connecteamReadback(data,expected).pass).toBe(true));
  it('refuses missing addon notes',()=>expect(connecteamReadback(data,{...expected,names:['Deep Clean']}).pass).toBe(false));
  it('matches the live shift-note format (service line items covered by size, lawn size names, add-on names)',()=>{
    const live={shifts:[{id:'s',startTime:Date.parse(expected.start_at)/1000,notes:[{html:'<p>Lawn Care · Standard · Every month</p><p>BOOKED ADD-ONS<br>• Leaf &amp; Debris Cleanup</p>'}]}]};
    expect(connecteamReadback(live,{...expected,size:2,names:['Lawn Care — Size 2','Add-on: Leaf & Debris Cleanup']}).pass).toBe(true);
    expect(connecteamReadback(live,{...expected,size:2,names:['Lawn Care — Size 2','Add-on: Bed Edge Reset']}).pass).toBe(false);
    expect(connecteamReadback(live,{...expected,size:3,names:['Lawn Care — Size 3']}).pass).toBe(false);
  });
  it('refuses wrong pay',()=>expect(connecteamReadback(data,{...expected,pay:5600}).pass).toBe(false));
  it('refuses wrong shift time',()=>expect(connecteamReadback(data,{...expected,start_at:'2026-12-22T14:00:00Z'}).pass).toBe(false));
  it('requires verified evidence before state.pass',()=>{
    expect(acceptancePass([{pass:true}],true,false)).toBe(true);
    expect(acceptancePass([{pass:false}],true,false)).toBe(false);
    expect(acceptancePass([{pass:true,deferred:true}],true,false)).toBe(false);
    expect(acceptancePass([{pass:true}],false,false)).toBe(false);
    expect(acceptancePass([],true,false)).toBe(false);
  });
  it('keeps a timeout unverified until that exact step succeeds later',()=>{
    const timeout={step:'apply_size',pass:false,retryable:true};
    expect(acceptancePass([timeout],true,false)).toBe(false);
    expect(acceptancePass([timeout,{step:'other',pass:true}],true,false)).toBe(false);
    expect(acceptancePass([timeout,{step:'apply_size',pass:true}],true,false)).toBe(true);
  });
  it('verifies automatic Connecteam results without test-side shift mutations',()=>{
    for(const step of ['connecteam_pause_remove','connecteam_hold_remove','connecteam_resume','connecteam_release','connecteam_move','connecteam_after_size']){
      expect(SCHEDULE_ACCEPTANCE_STEPS).not.toContain(step);
      expect(SIZE_ACCEPTANCE_STEPS).not.toContain(step);
    }
    expect(SCHEDULE_ACCEPTANCE_STEPS.indexOf('verify_pause_connecteam')).toBeGreaterThan(SCHEDULE_ACCEPTANCE_STEPS.indexOf('pause'));
    expect(SCHEDULE_ACCEPTANCE_STEPS.indexOf('verify_resume_connecteam')).toBeGreaterThan(SCHEDULE_ACCEPTANCE_STEPS.indexOf('resume'));
    expect(SCHEDULE_ACCEPTANCE_STEPS.indexOf('verify_move_connecteam')).toBeGreaterThan(SCHEDULE_ACCEPTANCE_STEPS.indexOf('move_visit'));
    expect(SIZE_ACCEPTANCE_STEPS.indexOf('verify_connecteam')).toBeGreaterThan(SIZE_ACCEPTANCE_STEPS.indexOf('apply_size'));
  });
  it('deletes and reads back exactly six leftover shifts in separate phases',()=>{
    expect(Array.from({length:12},(_,i)=>cleanupShiftPhase(i))).toEqual(Array.from({length:6},(_,index)=>[{index,verify:false},{index,verify:true}]).flat());
    expect(cleanupShiftPhase(1)).toEqual({index:0,verify:true});
  });
});