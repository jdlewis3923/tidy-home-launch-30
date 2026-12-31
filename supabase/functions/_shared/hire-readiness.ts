export type HireService='cleaning'|'lawn'|'car';
export const readinessService=(service:HireService)=>service==='car'?'car_care':service;
/** One database transaction: readiness record, archived pipeline row and pay-profile link. No sender or stage advance. */
export async function ensureReadinessRecord(db:any,app:any,userId:number,phone:string){
 if(app.is_test)return {skipped:'is_test'};
 const a={...app.prefill,...app.answers};
 const {data,error}=await db.rpc('ensure_hire_readiness',{_connecteam_user_id:userId,_first_name:String(a.first_name??''),_last_name:String(a.last_name??''),_email:String(a.email??'').trim(),_phone:phone,_service:readinessService(app.service)});
 if(error)throw error;
 return {applicant_id:data};
}
