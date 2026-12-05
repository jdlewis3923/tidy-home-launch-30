import {describe,it,expect} from 'vitest';
import {acceptanceDue,acceptancePass,cleanupShiftPhase,connecteamReadback} from '../../supabase/functions/_shared/acceptance-checks';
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
  it('deletes and reads back exactly six leftover shifts in separate phases',()=>{
    expect(Array.from({length:12},(_,i)=>cleanupShiftPhase(i))).toEqual(Array.from({length:6},(_,index)=>[{index,verify:false},{index,verify:true}]).flat());
    expect(cleanupShiftPhase(1)).toEqual({index:0,verify:true});
  });
});