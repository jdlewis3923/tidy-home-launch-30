import { tidyEmailV2, emailPill, EMAIL_ICON_BASE, PHOTO_BASE, visitEmailArt, TIDY_SITE } from './email-brand.ts';
import { emailRule } from './email-v2-layout.ts';
export const RESERVATION_ICON_BASE = EMAIL_ICON_BASE;
export const escapeEmail = (s: string) => s.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c] ?? c));
export interface ReservationEmailPlan {
 first_name: string; lang?: string; founding?: boolean; monthly_cents?: number; custom_quote?: boolean;
 preferred_day?: string; preferred_time?: string; zip?: string; gift_addons?: string[];
 lines?: Array<{service:string; size?:unknown; cadence:string|null; monthly:number}>;
}
export interface EmailScopeRow { service:string; section:string; text_en:string; text_es:string }
const icon = (name:string, size:number, style='display:block;border:0') => `<img src="${RESERVATION_ICON_BASE}${name}.png" width="${size}" height="${size}" alt="" style="${style}">`;
/** Credited real photographs (PHOTO-CREDITS.md): a square per service in the plan card and a banner above "plan includes". */
const servicePhotos: Record<string, { plan: string; banner: string; planAlt: [string, string]; bannerAlt: [string, string] }> = {
 cleaning: { plan: 'plan-cleaning-20261211.jpg', banner: 'includes-cleaning-20261211.jpg', planAlt: ['A clean white kitchen counter', 'Una encimera de cocina blanca y limpia'], bannerAlt: ['A bright, clean kitchen', 'Una cocina limpia y luminosa'] },
 lawn: { plan: 'plan-lawn-20261211.jpg', banner: 'includes-lawn-20261211.jpg', planAlt: ['A freshly cut lawn beside a home', 'Grama recién cortada junto a una casa'], bannerAlt: ['A freshly cut lawn in front of a white home', 'Grama recién cortada frente a una casa blanca'] },
};
const names: Record<string,[string,string]> = {lawn:['Lawn Care','Cuidado de la grama'],cleaning:['House Cleaning','Limpieza de casa'],detailing:['Car Care','Cuidado del auto'],car:['Car Care','Cuidado del auto'],car_care:['Car Care','Cuidado del auto']};
const days:Record<string,string> = {Monday:'lunes',Tuesday:'martes',Wednesday:'miércoles',Thursday:'jueves',Friday:'viernes',Saturday:'sábado','Any day':'cualquier día'};
const cadence:Record<string,[string,string]> = {monthly:['Once a month','Una vez al mes'],biweekly:['Every 2 weeks','Cada 2 semanas'],weekly:['Weekly','Cada semana']};
export function emailServiceName(service:string,es:boolean){ return names[service]?.[es?1:0] ?? service; }
export function emailPreferredDay(r:ReservationEmailPlan){const es=r.lang==='es';return `${es?(days[r.preferred_day??'']??r.preferred_day??''):r.preferred_day??''}${r.preferred_time ? (es?(r.preferred_time==='morning'?' por la mañana':' por la tarde'):(r.preferred_time==='morning'?' mornings':' afternoons')):''}`;}
export function emailPlanLines(r:ReservationEmailPlan){const es=r.lang==='es';return (r.lines??[]).map(l=>{
 const car=!['lawn','cleaning'].includes(l.service);const ph=servicePhotos[l.service];
 return `<tr><td style="padding:16px 20px"><table role="presentation" cellpadding="0" cellspacing="0"><tr>
 <td width="64" valign="middle" style="width:64px">${ph?`<img data-tidy-photo="1" data-brand-edit="true" src="${PHOTO_BASE}${ph.plan}" width="64" height="64" alt="${ph.planAlt[es?1:0]}" style="display:block;width:64px;height:64px;border:0;border-radius:12px">`:icon('car',56)}</td>
 <td style="padding-left:16px;font-family:Montserrat,Arial,sans-serif"><div style="font:800 19px Montserrat,Arial,sans-serif;color:#0B1F3A">${escapeEmail(emailServiceName(l.service,es))}</div><div style="margin-top:2px;font:500 15px Montserrat,Arial,sans-serif;color:#334155">${escapeEmail(car?(es?'2 lavados al mes':'2 washes a month'):(cadence[l.cadence??'monthly']?.[es?1:0]??l.cadence??''))}</div></td></tr></table></td></tr>`;
 }).join('');}
// Short summaries remain tied to the live scope rows, never an independent inclusion list.
const shortRules:Array<[RegExp,string,string]> = [
 [/^Kitchen:/,'Kitchen surfaces, sink and appliance fronts','Superficies, fregadero y frentes de cocina'],
 [/^Bathrooms:/,'Toilets, tubs, showers, sinks and mirrors','Inodoros, tinas, duchas, lavabos y espejos'],
 [/^Every room:/,'Dust, vacuum, mop, make beds, empty trash','Polvo, aspirar, trapear, camas y basura'],
 [/^Inside the oven/,'Inside appliances/cabinets, windows, baseboards','Interiores, ventanas y zócalos (adicionales)'],
 [/^Decluttering/,'Decluttering or picking up belongings','Ordenar o recoger pertenencias'],
 [/^Moving furniture/,'Moving furniture or unsafe heavy items','Mover muebles u objetos pesados'],
 [/^Ceilings/,'Ceilings or work beyond standing reach','Techos o trabajo fuera del alcance de pie'],
 [/^Upholstery/,'Upholstery or carpet shampooing','Champú de tapicería o alfombras'],
 [/^Balcony/,'Balcony, pool area or outdoor spaces','Balcón, piscina o espacios exteriores'],
 [/^Mold/,'Mold, waste, bodily fluids or biohazards','Moho, desechos, fluidos o riesgos biológicos'],
 [/^Irrigation/,'Irrigation or sprinkler repair','Reparar riego o aspersores'],
 [/^Mow all turf/, 'Mow all turf, front and back','Corte de grama, frente y atrás'],
 [/^Edge driveways/,'Edge driveways, walkways and curbs','Bordes de entradas, caminos y bordillos'],
 [/^Line-trim around/,'Line-trim fences, trees, beds and A/C pads','Recorte: cercas, árboles, camas y A/C'],
 [/^Blow clippings/,'Blow clippings off hard surfaces','Soplar recortes de superficies duras'],
 [/^Pick up small debris/,'Pick up small debris (sticks, litter)','Recoger ramitas y basura pequeña'],
 [/^Clippings are mulched/,'Clippings mulched back into lawn','Recortes triturados sobre la grama'],
 [/^Close and latch/,'Close and latch every gate used','Cerrar y asegurar cada portón usado'],
 [/^Hedge, bush/,'Hedge, bush or shrub trimming','Poda de setos y arbustos'],
 [/^Tree work/,'Tree work or palm frond removal','Trabajo en árboles o retiro de pencas'],
 [/^Fertilizing/,'Fertilizing, weed killer or pest treatment','Fertilizantes, herbicidas o plagas'],
 [/^Hauling away/,'Hauling away yard waste or storm debris','Retiro de desechos o escombros'],
 [/^Carpets and mats/,'Carpets and mats shampooed and extracted','Champú y extracción: alfombras y tapetes'],
 [/^Cloth seats/,'Cloth extracted / leather cleaned','Tela extraída / cuero limpiado'],
 [/^Vents, crevices/,'Vents, crevices, seams and trim cleaned','Rejillas, rendijas, costuras y molduras'],
 [/^Wheel faces/,'Wheels and tires cleaned, tires dressed','Rines y llantas limpios y abrillantados'],
 [/^Seats, carpets/,'Vacuum seats, carpets and floors in reach','Aspirar asientos, alfombras y pisos'],
 [/^Dashboard, steering/,'Wipe dash, wheel, console and door panels','Limpiar tablero, volante y paneles'],
 [/^Floor mats/,'Mats removed, shaken and vacuumed','Tapetes sacados, sacudidos y aspirados'],
 [/^Engine bay/,'Engine bay and odor treatment','Motor y tratamiento de olores'],
 [/^Paint correction/,'Paint correction, polish or dent removal','Corrección, pulido o abolladuras'],
 [/^Bodily fluids/,'Bodily fluids, mold or biohazards','Fluidos, moho o riesgos biológicos'],
 [/^Removing or reinstalling/,'Remove or reinstall child car seats','Quitar o reinstalar sillas infantiles'],
 [/^Moving or bagging/,'Move or bag personal belongings','Mover o embolsar pertenencias'],
 [/^Guaranteed removal/,'Guaranteed removal of set-in stains','Garantizar quitar manchas viejas'],
];
export function compactScope(row:EmailScopeRow,es:boolean):string {
 const rule=shortRules.find(([re])=>re.test(row.text_en));
 if(rule)return rule[es?2:1];
 return (es?row.text_es:row.text_en).replace(/\s*[—(].*$/,'').trim();
}
export function scopeCardItems(rows:EmailScopeRow[],service:string,section:string,es:boolean):string[]{
 const mine=rows.filter(r=>r.service===service&&r.section===section);
 if(service==='lawn'&&section==='included'){
  const ops=[/^Mow all turf/,/^Edge driveways/,/^Line-trim around/,/^Blow clippings/];
  const all=ops.every(re=>mine.some(r=>re.test(r.text_en)));
  const rest=mine.filter(r=>!ops.some(re=>re.test(r.text_en))).map(r=>compactScope(r,es));
  return (all?[es?'Cortar, perfilar, recortar y soplar':'Mow, edge, line-trim and blow',...rest]:mine.map(r=>compactScope(r,es))).filter(t=>t.length<=45).slice(0,5);
 }
 return mine.map(r=>compactScope(r,es)).filter(t=>t.length<=45).slice(0,5);
}
export async function reservationScopeRows(admin:any,services:string[]):Promise<EmailScopeRow[]>{
 const scopes=[...new Set(services.flatMap(s=>s==='cleaning'?['cleaning']:s==='lawn'?['lawn']:['car_wash','car_detail']))];
 if(!scopes.length)return [];
 const {data,error}=await admin.from('service_scope').select('service,section,text_en,text_es').in('service',scopes).eq('active',true).in('section',['included','not_included']).order('sort_order');
 if(error)throw new Error(`Reservation scope unavailable: ${error.message}`);
 return data??[];
}
export async function reservationEmailGifts(admin:any,r:ReservationEmailPlan):Promise<ReservationEmailPlan>{
 if(!r.gift_addons?.length)return r;
 const {data,error}=await admin.from('addon_catalog').select('addon_key,display_name,display_name_es').in('addon_key',r.gift_addons);
 if(error)throw new Error(`Reservation gifts unavailable: ${error.message}`);
 return {...r,gift_addons:r.gift_addons.map(key=>{const item=(data??[]).find((a:{addon_key:string})=>a.addon_key===key);return item?(r.lang==='es'?item.display_name_es||item.display_name:item.display_name):key;})};
}
const features:Record<string,Array<[string,string,string,string,string]>>={
 lawn:[['mow','Mow','all turf','Cortar','toda la grama'],['edge','Edge','driveways & curbs','Perfilar','entradas y bordillos'],['trim','Line-trim','around beds & trees','Recortar','jardineras y árboles'],['blow','Blow','clippings','Soplar','recortes'],['gate','Close & latch','gates','Cerrar y asegurar','portones']],
 cleaning:[['spray','Clean','kitchen surfaces','Limpiar','superficies de cocina'],['droplets','Clean','bathrooms','Limpiar','baños'],['vacuum','Vacuum & mop','floors','Aspirar y trapear','pisos'],['sparkles','Dust','reachable surfaces','Quitar polvo','superficies al alcance'],['bed','Make','beds','Tender','camas']],
 car_wash:[['droplets','Hand wash','and dry','Lavar a mano','y secar'],['car','Clean','wheels & tires','Limpiar','rines y llantas'],['sparkles','Wipe','door jambs','Limpiar','marcos de puertas'],['sun','Clean','glass & mirrors','Limpiar','vidrios y espejos'],['vacuum','Vacuum','mats & floors','Aspirar','tapetes y pisos']],
 car_detail:[['droplets','Extract','carpets & mats','Extraer','alfombras y tapetes'],['car','Clean','seats','Limpiar','asientos'],['sparkles','Clean','vents & crevices','Limpiar','rejillas y rendijas'],['spray','Clean','wheel wells','Limpiar','guardafangos'],['sun','Spray wax','on paint','Cera en aerosol','sobre la pintura']],
};
const needs:Record<string,Array<[string,string,string]>>={
 lawn:[['lock','Give gate access (code or unlocked) on your service day','Dar acceso al portón (código o abierto) el día del servicio'],['paw','Keep dogs inside during the visit','Mantener los perros dentro durante la visita'],['clear','Clear toys, hoses, furniture and anything else off the lawn','Retirar juguetes, mangueras, muebles y todo lo demás de la grama']],
 cleaning:[['lock','Give entry (lockbox, code or key)','Dar entrada (caja de llaves, código o llave)'],['paw','Secure pets during the visit','Mantener las mascotas seguras durante la visita'],['clear','Clear counters and floors of clutter','Despejar encimeras y pisos']],
 car:[['droplets','Park in reach of an outdoor spigot and outlet','Estacionar al alcance de una llave de agua y tomacorriente exteriores'],['lock','Leave the car unlocked or keys out','Dejar el auto sin seguro o las llaves disponibles'],['clear','Remove valuables from the car','Retirar objetos de valor del auto']],
};
export function serviceSections(r:ReservationEmailPlan,rows:EmailScopeRow[]){
 const es=r.lang==='es',services=[...new Set((r.lines??[]).map(l=>l.service))],multi=services.length>1;
 return services.map(service=>{
 const car=!['lawn','cleaning'].includes(service), scopes=car?['car_wash']:[service];
 return scopes.map(scope=>{
 const heading=multi?(es?`TU PLAN DE ${emailServiceName(service,true).toUpperCase()} INCLUYE`:`YOUR ${emailServiceName(service,false).toUpperCase()} PLAN INCLUDES`):(es?'TU PLAN INCLUYE':'YOUR PLAN INCLUDES');
 const ph=servicePhotos[scope];
 const banner=ph?`<tr><td class="pad" style="padding:26px 28px 0;font-size:0;line-height:0"><img data-tidy-photo="1" data-brand-edit="true" src="${PHOTO_BASE}${ph.banner}" width="584" alt="${ph.bannerAlt[es?1:0]}" style="display:block;width:100%;height:auto;border:0;border-radius:14px"></td></tr>`:'';
 const list=(features[scope]??[]).map(([im,title,sub,tEs,sEs])=>`<tr><td width="36" valign="middle" style="width:36px;padding:7px 0">${icon(im,36)}</td><td valign="middle" style="padding:7px 0 7px 14px;font:500 15px/1.35 Montserrat,Arial,sans-serif;color:#334155"><b style="font-weight:800;color:#0B1F3A">${es?tEs:title}</b> ${es?sEs:sub}</td></tr>`).join('');
 const items=(section:string)=>car?(section==='included'?[...scopeCardItems(rows,'car_wash',section,es).slice(0,2),...scopeCardItems(rows,'car_detail',section,es).slice(0,3)]:scopeCardItems(rows,'car_detail',section,es)):scopeCardItems(rows,scope,section,es);
 const card=(section:string)=>`<td width="100%" valign="top" bgcolor="#F1F5FB" style="background:#F1F5FB;border-radius:12px;padding:18px 20px"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td>${icon(section==='included'?'checkcircle':'ban',26)}</td><td style="padding-left:10px;font:800 17px Montserrat,Arial,sans-serif;letter-spacing:2px;color:#0B1F3A">${section==='included'?(es?'INCLUIDO':'INCLUDED'):(es?'NO INCLUIDO':'NOT INCLUDED')}</td></tr></table><table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:10px">${items(section).map(t=>section==='included'?`<tr><td width="26" valign="top" style="padding:4px 0">${icon('check',20)}</td><td style="padding:4px 0;font:500 14px/1.4 Montserrat,Arial,sans-serif;color:#1F2937">${escapeEmail(t)}</td></tr>`:`<tr><td width="18" valign="top" style="padding:3px 0;font:500 14px Montserrat,Arial,sans-serif;color:#1F2937">&bull;</td><td style="padding:3px 0;font:500 14px/1.4 Montserrat,Arial,sans-serif;color:#1F2937">${escapeEmail(t)}</td></tr>`).join('')}</table></td>`;
 const rule=`<td width="28" valign="middle" style="width:28px;font-size:0;line-height:0">${emailRule(3,28)}</td>`;
 return `${banner}<tr><td class="pad" style="padding:${ph?18:22}px 28px 6px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${rule}<td ${multi?'class="multi-title" ':''}align="center" style="padding:0 14px;white-space:${multi?'normal':'nowrap'};font:800 16px Montserrat,Arial,sans-serif;letter-spacing:2px;color:#0B1F3A">${heading}</td>${rule}</tr></table></td></tr>
 <tr><td class="pad" style="padding:10px 28px 4px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${list}</table></td></tr>
 <tr><td class="pad" style="padding:18px 28px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${card('included')}</tr><tr><td height="12" style="font-size:0;line-height:0">&nbsp;</td></tr><tr>${card('not_included')}</tr></table></td></tr>`;
 }).join('')+`<tr><td class="pad" style="padding:18px 28px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#FEF7D9" style="background:#FEF7D9;border-radius:12px"><tr><td width="100%" valign="middle" style="padding:20px 14px 8px 24px;font:italic 800 21px Montserrat,Arial,sans-serif;color:#0B1F3A">${es?'DEBES':'YOU NEED TO'}</td></tr>${needs[car?'car':service].map(([im,en,sp])=>`<tr><td width="100%" style="padding:8px 24px"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td width="32" valign="top" style="width:32px">${icon(im,32)}</td><td valign="middle" style="padding-left:12px;font:500 14px/1.4 Montserrat,Arial,sans-serif;color:#1F2937">${escapeEmail(es?sp:en)}</td></tr></table></td></tr>`).join('')}<tr><td height="14" style="font-size:0;line-height:0">&nbsp;</td></tr></table></td></tr>`;
 }).join('');
}
export function reservationV2Html(r:ReservationEmailPlan,o:{preview:string;starts:string;heading:string;eyebrow:string;paragraphs?:string;visit?:string;ctaUrl?:string;ctaLabel?:string;scopeRows?:EmailScopeRow[];convert?:boolean}){
 const es=r.lang==='es',t=(en:string,sp:string)=>es?sp:en;
 const total=r.custom_quote||typeof r.monthly_cents!=='number'?'':`<tr><td style="padding:0 20px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #D5DFEC;border-bottom:1px solid #D5DFEC"><tr><td class="f reservation-total-cell" width="100%" style="display:block;width:100%;box-sizing:border-box;padding:14px 0 12px;font:700 14px Montserrat,Arial,sans-serif;color:#0B1F3A">${t('Monthly Total','Total mensual')}</td><td align="left" class="f reservation-total-cell reservation-total-price" width="100%" style="display:block;width:100%;box-sizing:border-box;padding:0 0 14px;white-space:nowrap;font:800 22px Montserrat,Arial,sans-serif;color:#0B1F3A">$${(r.monthly_cents/100).toLocaleString('en-US',{maximumFractionDigits:2})}/${t('mo','mes')}</td></tr></table></td></tr>`;
 return tidyEmailV2({fluidReservation:true,lang:es?'es':'en',heading:o.heading,previewText:o.preview,art:visitEmailArt(es?'es':'en'),rawIntroHtml:`   <div class="f" style="font:800 13px Montserrat,Arial,sans-serif;letter-spacing:2.5px;color:#1E6FE8">${escapeEmail(o.eyebrow)}</div>
   <div class="f h1 ${o.convert?'convert-h1':'reservation-h1'}" style="margin:10px 0 8px;font:800 30px/1.08 Montserrat,Arial,sans-serif;color:#0B1F3A;letter-spacing:0">${escapeEmail(o.heading)}</div>
   ${o.convert?'':`${emailPill(t('No charge today.','Sin cargo hoy.'))}`}
   <p class="f" style="margin:18px 0 0;font:500 15px/1.55 Montserrat,Arial,sans-serif;color:#1F2937">${t('Hi','Hola')} ${escapeEmail(r.first_name)},</p>
   ${o.paragraphs??`<p class="f" style="margin:10px 0 0;font:500 15px/1.55 Montserrat,Arial,sans-serif;color:#1F2937">${t('No charge today.','Sin cargo hoy.')} ${escapeEmail(o.starts)}.</p>
   <p class="f" style="margin:10px 0 0;font:500 15px/1.55 Montserrat,Arial,sans-serif;color:#1F2937">${t("Tidy Customer Care will text you to confirm your first visit day. You confirm your plan and add your card 48 hours before that visit. Nothing is charged until after your first visit.",'Tidy Customer Care te escribirá para confirmar el día de tu primera visita. Confirmas tu plan y agregas tu tarjeta 48 horas antes de esa visita. No se cobra nada hasta después de tu primera visita.')}</p>
   <p class="f" style="margin:10px 0 0;font:500 15px/1.55 Montserrat,Arial,sans-serif;color:#1F2937">${t("Confirm and add your card. Your first month is charged when you confirm, then on the same date each month.","Confirma y añade tu tarjeta. Tu primer mes se cobra al confirmar, y luego en la misma fecha cada mes.")}</p>`}
   ${r.gift_addons?.length?`<p class="f" style="margin:10px 0 0;font:500 15px/1.55 Montserrat,Arial,sans-serif;color:#1F2937">${t('Free add-on on your first visit','Complemento gratis en tu primera visita')}: ${escapeEmail(r.gift_addons.join(', '))}</p>`:''}`,rawSummaryHtml:`   <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#EEF3FA" style="background:#EEF3FA;border-radius:14px">
    <tr><td bgcolor="#E2EBF7" style="background:#E2EBF7;border-radius:14px 14px 0 0;padding:14px 20px"><span class="f" style="font:800 13px Montserrat,Arial,sans-serif;letter-spacing:2.5px;color:#0B1F3A">${t('YOUR PLAN','TU PLAN')}</span></td></tr>
    ${emailPlanLines(r)}
    ${total}
    <tr><td style="padding:14px 20px 4px"><table role="presentation" cellpadding="0" cellspacing="0"><tr>
     <td valign="top" width="40">${icon('cal',28)}</td>
     <td class="f" style="padding-left:6px;font:700 14px/1.35 Montserrat,Arial,sans-serif;color:#0B1F3A">${t('Preferred Day','Día preferido')}<br><span style="font-weight:500;color:#334155">${escapeEmail(emailPreferredDay(r))}</span></td></tr></table></td></tr>
    <tr><td style="padding:10px 20px 18px"><table role="presentation" cellpadding="0" cellspacing="0"><tr>
     <td valign="top" width="40">${icon('pin',28)}</td>
     <td class="f" style="padding-left:6px;font:700 14px/1.35 Montserrat,Arial,sans-serif;color:#0B1F3A">${t('Service Area','Área de servicio')}<br><span style="font-weight:500;color:#334155">ZIP ${escapeEmail(r.zip??'')}</span></td></tr></table></td></tr>
   </table>`,sectionsHtml:(o.visit??'')+serviceSections(r,o.scopeRows??[]),ctaUrl:o.ctaUrl??TIDY_SITE,ctaLabel:o.ctaLabel??t('Visit Tidy','Visitar Tidy')});
}
