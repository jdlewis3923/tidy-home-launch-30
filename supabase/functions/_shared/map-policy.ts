import { BILLED_MONTHLY, CLEANING_BANDS, CLEANING_MONTHLY, VISITS_PER_MONTH, cleaningBand, cleaningSizeFromRange, type CanonCadence, type CanonSize, type CleaningSize, type SizeSelection } from './pricing-canon.ts';

export const MAP_CATEGORIES = ['SIGNUP','RESERVE','CONVERT','RESCHEDULE','BILLING','CANCEL','COMPLAINT','PRO','SPAM','URGENT','UNKNOWN'] as const;
export type MapCategory = typeof MAP_CATEGORIES[number];
/** What the operator collected for a reservation. Only labelled answers land here; nothing is inferred. */
export type MapPlan = { sqft?: number; bedrooms?: number; bathrooms?: number; lawn_size?: CanonSize; cadence?: CanonCadence; day?: string; time?: 'morning'|'afternoon'; reserve_yes?: boolean };
export const MAP_AREA_ZIPS = ['33156','33183','33186'];
export type MapParsed = { services?: ('cleaning'|'lawn'|'detailing')[]; plan?: MapPlan; caller: string; phone: string; email: string; address: string; zip: string; reason: string; message: string; category: MapCategory; service: string; language: 'en'|'es'; confidence: number };
export type MapAction = { key: string; channel: 'sms'|'email'|'owner'|'issue'; kind: string; delay_hours: number; marketing: boolean };
const alias: Record<string,MapCategory> = { SIGNUP:'SIGNUP',RESERVE:'RESERVE',RESERVAR:'RESERVE',RESERVA:'RESERVE','SAVE SPOT':'RESERVE',FAQ:'SIGNUP','FAQ NOT ANSWERED':'SIGNUP',QUESTION:'SIGNUP',PREGUNTA:'SIGNUP',LINK:'SIGNUP','WANTS LINK':'SIGNUP','WANTS THE LINK':'SIGNUP',ENLACE:'SIGNUP',INTERESTED:'SIGNUP',PRICING:'SIGNUP',INTERESADO:'SIGNUP',PRECIO:'SIGNUP',PRECIOS:'SIGNUP',RESERVED:'CONVERT',CONVERT:'CONVERT','WANTS TO PAY':'CONVERT',PAGO:'CONVERT',RESERVADO:'CONVERT',RESCHEDULE:'RESCHEDULE',SKIP:'RESCHEDULE',REPROGRAMAR:'RESCHEDULE',OMITIR:'RESCHEDULE',BILLING:'BILLING',CARD:'BILLING',TARJETA:'BILLING',FACTURACION:'BILLING',CANCEL:'CANCEL',CANCELAR:'CANCEL',COMPLAINT:'COMPLAINT',REDO:'COMPLAINT',DAMAGE:'COMPLAINT',QUEJA:'COMPLAINT',DANO:'COMPLAINT',PRO:'PRO','JOB APPLICANT':'PRO',APPLICANT:'PRO',EMPLEO:'PRO',VENDOR:'SPAM',SALES:'SPAM',SPAM:'SPAM',VENTAS:'SPAM',URGENT:'URGENT',URGENTE:'URGENT',UNKNOWN:'UNKNOWN' };
export function mapCategory(value: string): MapCategory {
 return alias[value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toUpperCase()] ?? 'UNKNOWN';
}
export function normalizeMapPhone(value: string): string {
 const digits=value.replace(/\D/g,'');
 if(digits.length===10) return `+1${digits}`;
 if(digits.length===11&&digits.startsWith('1')) return `+${digits}`;
 return value.startsWith('+')&&digits.length>=7&&digits.length<=15?`+${digits}`:'';
}
const plain=(v:string)=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const DAY:Record<string,string>={monday:'Monday',lunes:'Monday',tuesday:'Tuesday',martes:'Tuesday',wednesday:'Wednesday',miercoles:'Wednesday',thursday:'Thursday',jueves:'Thursday',friday:'Friday',viernes:'Friday',saturday:'Saturday',sabado:'Saturday'};
/** The operator's reservation answers. A value that is not clearly stated stays undefined. */
export function planFromLabels(f:Record<string,string>):MapPlan {
 const plan:MapPlan={},home=plain(f.home??''),beds=plain(f.bedrooms??''),baths=plain(f.bathrooms??''),lawn=plain(f.lawn??''),often=plain(f.often??''),when=plain(`${f.day??''} ${f.tod??''}`),yes=plain(f.reserve??'');
 const sq=/(\d[\d,]{2,})\s*(?:sq|sf|ft|pies)/.exec(home)??/^\s*(\d[\d,]{2,})\s*$/.exec(home);
 if(sq){const n=Number(sq[1].replace(/,/g,''));if(n>=300&&n<=20000)plan.sqft=n;}
 const bed=/(\d+)\s*(?:bed|br\b|hab|cuarto|recamara)/.exec(home)??/(\d+)/.exec(beds)??(sq?null:/^\s*(\d)\s*$/.exec(home));
 if(bed&&Number(bed[1])>=1&&Number(bed[1])<=10)plan.bedrooms=Number(bed[1]);
 const bath=/(\d+(?:\.5)?)\s*(?:ba)/.exec(home)??/(\d+(?:\.5)?)/.exec(baths);
 if(bath&&Number(bath[1])<=30)plan.bathrooms=Number(bath[1]);
 if(/small|pequen/.test(lawn))plan.lawn_size=1;else if(/standard|estandar|medium|median/.test(lawn))plan.lawn_size=2;else if(/large|grande/.test(lawn))plan.lawn_size=3;
 if(/every (2|two|other)|bi-?week|cada (2|dos)|quincenal|twice a month|dos veces al mes/.test(often))plan.cadence='biweekly';else if(/week|seman/.test(often))plan.cadence='weekly';else if(/month|mes|mensual/.test(often))plan.cadence='monthly';
 const day=Object.keys(DAY).find(d=>when.includes(d));if(day)plan.day=DAY[day];
 if(/morning|manana/.test(when))plan.time='morning';else if(/afternoon|tarde/.test(when))plan.time='afternoon';
 if(/^\s*(yes|si)\b/.test(yes))plan.reserve_yes=true;
 return plan;
}
/** The home-size band the caller described, before bathrooms are counted. Null when no size was given. */
export function mapCleaningRange(plan:MapPlan):SizeSelection|null {
 if(plan.sqft==null&&plan.bedrooms==null)return null;
 return plan.sqft!=null?(CLEANING_BANDS.find(b=>plan.sqft!<=b.maxSqFt)?.size??'quote'):plan.bedrooms!>=5?'quote':plan.bedrooms!<=2?1:plan.bedrooms===3?2:3;
}
export type MapPlanLine={service:'cleaning'|'lawn';size:number;cadence:CanonCadence;monthly:number;visits_per_month:number};
export type MapPlanResult={ok:true;payload:Record<string,unknown>;lines:MapPlanLine[];monthly:number;first:string}|{ok:false;missing:string[]};
/**
 * The phone sign-up payload for a caller, priced from the pricing canon exactly as /admin/quote does.
 * Anything the reservation door needs that the caller did not give is listed, never guessed.
 * Email is not listed: the caller adds it on their confirmation page.
 */
export function buildMapPlan(p:MapParsed,requireYes=true):MapPlanResult {
 const plan=p.plan??{},missing:string[]=[],names=p.caller.trim().split(/\s+/).filter(Boolean),first=names[0]??'';
 const street=p.address.replace(/\b\d{5}(-\d{4})?\b/g,'').replace(/[\s,]+$/,'').trim();
 const services=(p.services??[]).filter((s):s is 'cleaning'|'lawn'=>s==='cleaning'||s==='lawn');
 if(!first)missing.push('name');
 if(!p.phone)missing.push('mobile number');
 if(street.length<5||!/\d/.test(street))missing.push('street address');
 if(!MAP_AREA_ZIPS.includes(p.zip))missing.push('ZIP');
 if(!services.length)missing.push('service (cleaning or lawn)');
 if(!plan.cadence)missing.push('how often');
 let range:SizeSelection|null=null,size:SizeSelection|null=null;
 if(services.includes('cleaning')){
  if(plan.sqft==null&&plan.bedrooms==null)missing.push('home size');
  else range=mapCleaningRange(plan);
  if(plan.bathrooms==null)missing.push('bathrooms');
  if(range!==null&&plan.bathrooms!=null){size=cleaningSizeFromRange(range,plan.bathrooms);if(size==='quote')missing.push('custom quote (walkthrough needed)');}
 }
 if(services.includes('lawn')&&!plan.lawn_size)missing.push('lawn size');
 if(requireYes&&!plan.reserve_yes)missing.push('caller YES to saving the spot');
 if(missing.length)return {ok:false,missing};
 const cadence=plan.cadence!,lines:MapPlanLine[]=services.map(service=>service==='cleaning'
  ?{service,size:size as CleaningSize,cadence,monthly:CLEANING_MONTHLY[size as CleaningSize][cadence],visits_per_month:VISITS_PER_MONTH[cadence]}
  :{service,size:plan.lawn_size!,cadence,monthly:BILLED_MONTHLY.lawn[plan.lawn_size!][cadence],visits_per_month:VISITS_PER_MONTH[cadence]});
 const monthly=lines.reduce((n,l)=>n+l.monthly,0),band=range&&range!=='quote'?cleaningBand(range):undefined;
 const payload={page:'founding',first_name:first,last_name:names.slice(1).join(' ').slice(0,60),email:p.email,phone:p.phone,services,street,city:'Miami',zip:p.zip,preferred_day:plan.day??'No preference',preferred_time:plan.time??'morning',lang:p.language,gift_addons:[],lines,
  quote:{total:monthly,src:'map',frequencies:{cleaning:cadence,lawn:cadence},cleaningRange:range??2,bathrooms:plan.bathrooms??null,homeSqFt:plan.sqft??band?.maxSqFt??null,lawnChoice:['small','standard','large'][(plan.lawn_size??2)-1],billing_period:'monthly'},
  ...(band?{cleaning_selected_size:String(range),cleaning_selected_range:band.range,cleaning_bathrooms:plan.bathrooms}:{})};
 return {ok:true,payload,lines,monthly,first};
}
export function parseMapLabels(text: string): MapParsed {
 const fields: Record<string,string>={};let current='';
 const keys: Record<string,string>={caller:'caller',nombre:'caller',phone:'phone',telefono:'phone',email:'email',correo:'email',address:'address',direccion:'address','address/zip':'address',zip:'zip',reason:'reason',motivo:'reason',message:'message',mensaje:'message',category:'category',categoria:'category',service:'service',servicio:'service',services:'service',servicios:'service',street:'address',calle:'address','home size':'home','tamano de casa':'home','sq ft':'home','square feet':'home','pies cuadrados':'home',bedrooms:'bedrooms',habitaciones:'bedrooms',cuartos:'bedrooms',bathrooms:'bathrooms',banos:'bathrooms','lawn size':'lawn','tamano de grama':'lawn',grama:'lawn','how often':'often',frequency:'often',frecuencia:'often','preferred day':'day','dia preferido':'day','time of day':'tod','best time':'tod',horario:'tod',language:'lang',idioma:'lang',reserve:'reserve',reservar:'reserve','save spot':'reserve','founding spot':'reserve','guardar lugar':'reserve'};
 for(const line of text.split(/\r?\n/)) {
  const match=/^\s*([A-Za-zÁÉÍÓÚáéíóúñÑ /]+)\s*:\s*(.*)$/.exec(line);
  const label=match?.[1].normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
  if(match&&label&&keys[label]) {current=keys[label];fields[current]=match[2].trim();}
  else if(current) fields[current]+=`\n${line.trim()}`;
 }
 const category=mapCategory(fields.category??'');
 const email=(fields.email??'').trim().toLowerCase();
 const svc=(fields.service??'').toLowerCase();
 const services=[.../clean|limpieza/.test(svc)?['cleaning' as const]:[],.../lawn|grama|cesped|jardin|yard/.test(svc)?['lawn' as const]:[],.../\bcar\b|auto|detail/.test(svc)?['detailing' as const]:[]];
 const service=services.includes('lawn')?'lawn':services[0]??'';
 const spanish=fields.lang?/^\s*(es|span|esp)/i.test(fields.lang):/Nombre:|Tel[eé]fono:|Mensaje:|Categor[ií]a:/i.test(text);
 return {caller:(fields.caller??'').slice(0,120),phone:normalizeMapPhone(fields.phone??''),email:/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)?email:'',address:(fields.address??'').slice(0,300),zip:(fields.zip?/\b\d{5}\b/.exec(fields.zip)?.[0]:(fields.address??'').match(/\b\d{5}\b/g)?.pop())??'',reason:(fields.reason??'').slice(0,500),message:(fields.message??text).slice(0,8000),category,service,services,plan:planFromLabels(fields),language:spanish?'es':'en',confidence:category!=='UNKNOWN'&&Object.keys(fields).length>=3?.95:.5};
}
export function mapActionPlan(p: MapParsed, consent=false): MapAction[] {
 const action=(channel:MapAction['channel'],kind:string,delay_hours=0,marketing=false):MapAction=>({key:`${channel}:${kind}`,channel,kind,delay_hours,marketing});
 // Candidate/spam categories never accidentally become a signup SMS through a fallback.
 if(p.category==='SPAM') return [action('owner','digest')];
 if(p.category==='PRO') return [...(p.email?[action('email','apply')]:[]),action('owner',p.confidence<.8||(!p.email&&!p.phone)?'urgent':'digest_pro')];
 if(p.category==='URGENT'||p.category==='UNKNOWN'||p.confidence<.8||(!p.email&&!p.phone)) return [action('owner','urgent')];
 const channels=(kind:string)=>[...(p.phone?[action('sms',kind)]:[]),...(p.email?[action('email',kind)]:[])];
 if(p.category==='SIGNUP'||p.category==='RESERVE') {
  // A ZIP outside the service area is the waitlist; a missing ZIP is not treated as outside.
  if(p.zip&&!MAP_AREA_ZIPS.includes(p.zip)) return [...channels('waitlist'),action('owner','digest')];
  if(p.category==='RESERVE') {
   // Enough for the reservation door: save the spot. Otherwise the plan link, and the owner is flagged.
   if(p.phone&&buildMapPlan(p).ok) return [action('sms','reserve'),action('owner','digest')];
   return [...(p.phone?[action('sms','plan_link')]:[]),...(p.email?[action('email','signup')]:[]),action('owner','urgent')];
  }
  const plan=[...(p.phone?[action('sms','followup')]:[]),...(p.email?[action('email','signup')]:[]),action('owner','digest')];
  if(consent) {if(p.phone)plan.push(action('sms','reminder',24,true));if(p.email)plan.push(action('email','reminder',72,true));}
  return plan;
 }
 if(p.category==='COMPLAINT') return [action('issue','complaint'),...channels('complaint'),action('owner','urgent')];
 const kind={CONVERT:'convert',RESCHEDULE:'reschedule',BILLING:'billing',CANCEL:'cancel'}[p.category];
 return [...channels(kind),action('owner',p.category==='CANCEL'?'urgent':'digest')];
}
export function mapReply(kind: string, url: string, es: boolean): { subject: string; text: string; label: string } {
 const messages:Record<string,[string,string]>={signup:['Your Tidy plan starts here.','Tu plan de Tidy comienza aquí.'],waitlist:['Thank you for calling Tidy Home Concierge. We do not serve your ZIP yet. You are on our list and will hear first when we open there.','Gracias por llamar a Tidy Home Concierge. Todavía no atendemos tu código postal. Ya estás en nuestra lista y serás de los primeros en saber cuando abramos allí.'],convert:['Your existing reservation is ready to review and confirm.','Tu reserva está lista para revisar y confirmar.'],reschedule:['Review your visits and reschedule or skip from your account.','Revisa tus visitas y cambia la fecha u omite una desde tu cuenta.'],billing:['Review your billing and update your card securely.','Revisa tu facturación y actualiza tu tarjeta de forma segura.'],cancel:['Review your pause or cancellation options. Our team has been notified.','Revisa tus opciones de pausa o cancelación. Nuestro equipo ya fue notificado.'],complaint:["We're on it. A member of our team will call you within 1 hour.",'Ya estamos atendiendo tu mensaje. Un miembro de nuestro equipo te llamará dentro de 1 hora.'],apply:['Apply to work with Tidy here.','Solicita trabajar con Tidy aquí.'],reminder:['Your Tidy plan link is here when you’re ready.','Aquí está el enlace de tu plan de Tidy cuando estés listo.']};
 const text=messages[kind]?.[es?1:0]??(es?'Tu mensaje a Tidy':'Your message to Tidy');
 return {subject:es?'Tu llamada a Tidy':'Your call to Tidy',text:`${text}${url?' '+url:''}`,label:es?'Abrir enlace':'Open link'};
}