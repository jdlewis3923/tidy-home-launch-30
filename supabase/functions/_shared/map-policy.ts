export const MAP_CATEGORIES = ['SIGNUP','CONVERT','RESCHEDULE','BILLING','CANCEL','COMPLAINT','PRO','SPAM','URGENT','UNKNOWN'] as const;
export type MapCategory = typeof MAP_CATEGORIES[number];
export type MapParsed = { caller: string; phone: string; email: string; address: string; zip: string; reason: string; message: string; category: MapCategory; service: string; language: 'en'|'es'; confidence: number };
export type MapAction = { key: string; channel: 'sms'|'email'|'owner'|'issue'; kind: string; delay_hours: number; marketing: boolean };
const alias: Record<string,MapCategory> = { SIGNUP:'SIGNUP',INTERESTED:'SIGNUP',PRICING:'SIGNUP',INTERESADO:'SIGNUP',PRECIO:'SIGNUP',PRECIOS:'SIGNUP',RESERVED:'CONVERT',CONVERT:'CONVERT','WANTS TO PAY':'CONVERT',PAGO:'CONVERT',RESERVADO:'CONVERT',RESCHEDULE:'RESCHEDULE',SKIP:'RESCHEDULE',REPROGRAMAR:'RESCHEDULE',OMITIR:'RESCHEDULE',BILLING:'BILLING',CARD:'BILLING',TARJETA:'BILLING',FACTURACION:'BILLING',CANCEL:'CANCEL',CANCELAR:'CANCEL',COMPLAINT:'COMPLAINT',REDO:'COMPLAINT',DAMAGE:'COMPLAINT',QUEJA:'COMPLAINT',DANO:'COMPLAINT',PRO:'PRO','JOB APPLICANT':'PRO',APPLICANT:'PRO',EMPLEO:'PRO',VENDOR:'SPAM',SALES:'SPAM',SPAM:'SPAM',VENTAS:'SPAM',URGENT:'URGENT',URGENTE:'URGENT',UNKNOWN:'UNKNOWN' };
export function mapCategory(value: string): MapCategory {
 return alias[value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toUpperCase()] ?? 'UNKNOWN';
}
export function normalizeMapPhone(value: string): string {
 const digits=value.replace(/\D/g,'');
 if(digits.length===10) return `+1${digits}`;
 if(digits.length===11&&digits.startsWith('1')) return `+${digits}`;
 return value.startsWith('+')&&digits.length>=7&&digits.length<=15?`+${digits}`:'';
}
export function parseMapLabels(text: string): MapParsed {
 const fields: Record<string,string>={};let current='';
 const keys: Record<string,string>={caller:'caller',nombre:'caller',phone:'phone',telefono:'phone',email:'email',correo:'email',address:'address',direccion:'address','address/zip':'address',zip:'zip',reason:'reason',motivo:'reason',message:'message',mensaje:'message',category:'category',categoria:'category',service:'service',servicio:'service'};
 for(const line of text.split(/\r?\n/)) {
  const match=/^\s*([A-Za-zÁÉÍÓÚáéíóúñÑ /]+)\s*:\s*(.*)$/.exec(line);
  const label=match?.[1].normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
  if(match&&label&&keys[label]) {current=keys[label];fields[current]=match[2].trim();}
  else if(current) fields[current]+=`\n${line.trim()}`;
 }
 const category=mapCategory(fields.category??'');
 const email=(fields.email??'').trim().toLowerCase();
 const svc=(fields.service??'').toLowerCase();
 const service=/lawn|cesped|jardin/.test(svc)?'lawn':/clean|limpieza/.test(svc)?'cleaning':/car|auto|detail/.test(svc)?'detailing':'';
 return {caller:(fields.caller??'').slice(0,120),phone:normalizeMapPhone(fields.phone??''),email:/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)?email:'',address:(fields.address??'').slice(0,300),zip:/\b\d{5}\b/.exec(fields.zip??fields.address??'')?.[0]??'',reason:(fields.reason??'').slice(0,500),message:(fields.message??text).slice(0,8000),category,service,language:/Nombre:|Tel[eé]fono:|Mensaje:|Categor[ií]a:/i.test(text)?'es':'en',confidence:category!=='UNKNOWN'&&Object.keys(fields).length>=3?.95:.5};
}
export function mapActionPlan(p: MapParsed, consent=false): MapAction[] {
 const action=(channel:MapAction['channel'],kind:string,delay_hours=0,marketing=false):MapAction=>({key:`${channel}:${kind}`,channel,kind,delay_hours,marketing});
 // Candidate/spam categories never accidentally become a signup SMS through a fallback.
 if(p.category==='SPAM') return [action('owner','digest')];
 if(p.category==='PRO') return [...(p.email?[action('email','apply')]:[]),action('owner',p.confidence<.8||(!p.email&&!p.phone)?'urgent':'digest_pro')];
 if(p.category==='URGENT'||p.category==='UNKNOWN'||p.confidence<.8||(!p.email&&!p.phone)) return [action('owner','urgent')];
 const channels=(kind:string)=>[...(p.phone?[action('sms',kind)]:[]),...(p.email?[action('email',kind)]:[])];
 if(p.category==='SIGNUP') {
  const inArea=['33156','33183','33186'].includes(p.zip);
  const plan=[...channels(inArea?'signup':'waitlist'),action('owner','digest')];
  if(inArea&&consent) {if(p.phone)plan.push(action('sms','reminder',24,true));if(p.email)plan.push(action('email','reminder',72,true));}
  return plan;
 }
 if(p.category==='COMPLAINT') return [action('issue','complaint'),...channels('complaint'),action('owner','urgent')];
 const kind={CONVERT:'convert',RESCHEDULE:'reschedule',BILLING:'billing',CANCEL:'cancel'}[p.category];
 return [...channels(kind),action('owner',p.category==='CANCEL'?'urgent':'digest')];
}
export function mapReply(kind: string, url: string, es: boolean): { subject: string; text: string; label: string } {
 const messages:Record<string,[string,string]>={signup:['Your Tidy plan starts here.','Tu plan de Tidy comienza aquí.'],waitlist:['Thanks for calling Tidy. Your ZIP is outside our current service area; join the waitlist for updates.','Gracias por llamar a Tidy. Tu código postal está fuera de nuestra zona actual; únete a la lista de espera.'],convert:['Your existing reservation is ready to review and confirm.','Tu reserva está lista para revisar y confirmar.'],reschedule:['Review your visits and reschedule or skip from your account.','Revisa tus visitas y cambia la fecha u omite una desde tu cuenta.'],billing:['Review your billing and update your card securely.','Revisa tu facturación y actualiza tu tarjeta de forma segura.'],cancel:['Review your pause or cancellation options. Justin has been notified.','Revisa tus opciones de pausa o cancelación. Justin ya fue notificado.'],complaint:["We're on it, Justin will call you within 1 hour",'Ya estamos atendiendo tu mensaje. Justin te llamará dentro de 1 hora.'],apply:['Apply to work with Tidy here.','Solicita trabajar con Tidy aquí.'],reminder:['Your Tidy plan link is here when you’re ready.','Aquí está el enlace de tu plan de Tidy cuando estés listo.']};
 const text=messages[kind]?.[es?1:0]??(es?'Tu mensaje a Tidy':'Your message to Tidy');
 return {subject:es?'Tu llamada a Tidy':'Your call to Tidy',text:`${text}${url?' '+url:''}`,label:es?'Abrir enlace':'Open link'};
}