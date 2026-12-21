import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { handleMetaLead } from './handler.ts';
const key='test-only-shared-header';
const request=(body:unknown,secret=key)=>new Request('https://example.invalid',{method:'POST',headers:{'Content-Type':'application/json','x-lead-secret':secret},body:JSON.stringify(body)});
Deno.test('Meta intake refuses missing or incorrect secret before any write',async()=>{
 let writes=0;const save=async()=>{writes++;return {data:{ok:true},error:null};};
 assertEquals((await handleMetaLead(request({},'wrong'),key,save)).status,401);
 assertEquals((await handleMetaLead(request({}),undefined,save)).status,503);assertEquals(writes,0);
});
Deno.test('Meta intake allows phone-only lead and uses one atomic RPC',async()=>{
 let writes=0;let args:Record<string,unknown>={};
 const r=await handleMetaLead(request({full_name:'Maria Rivera',phone:'7865550100',lead_id:'sample-lead',lang:'es',services_answer:'Car care'}),key,async a=>{writes++;args=a;return {data:{ok:true,duplicate:false},error:null};});
 assertEquals(r.status,200);assertEquals(writes,1);assertEquals(args._phone,'+17865550100');assertEquals(args._lang,'es');assertEquals(args._zip,null);
 assertEquals(await r.json(),{ok:true,duplicate:false});
});
Deno.test('Meta intake rejects malformed fields without writes',async()=>{
 const save=async()=>{throw new Error('must not save');};
 assertEquals((await handleMetaLead(request({full_name:'Maria',phone:'abcde123',lead_id:'lead'}),key,save)).status,400);
 assertEquals((await handleMetaLead(request({full_name:'Maria',phone:'7865550100',lead_id:'lead',lang:'xx'}),key,save)).status,400);
});
