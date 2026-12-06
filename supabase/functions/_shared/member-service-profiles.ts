import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { checklistSeed } from './pro-checklist-seed.ts';
import { renderShiftNotes, type ProChecklistItem, type ProLanguage, type ShiftNotesModel, type VisitAddonNote } from './pro-visit-notes.ts';

const text = (value: unknown): string => typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : '';
const detail = (en: string, es: string) => ({ en, es });
const first = (value: unknown): string => Array.isArray(value) ? text(value[0]) : text(value);

function homeValue(home: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const value = home[key];
    if (Array.isArray(value) && value.length) return value.map(text).filter(Boolean).join(', ');
    if (text(value)) return text(value);
  }
  return '';
}

function yesNo(value: unknown, lang: ProLanguage): string {
  if (value === true) return lang === 'es' ? 'Sí' : 'Yes';
  if (value === false) return lang === 'es' ? 'No' : 'No';
  return '';
}

let checklistCache: { at: number; rows: ProChecklistItem[] } | null = null;
async function activeChecklist(db: SupabaseClient): Promise<ProChecklistItem[]> {
  if (checklistCache && Date.now() - checklistCache.at < 30_000) return checklistCache.rows;
  const { data, error } = await db.from('pro_checklist_items').select('*').eq('active', true).order('sort_order');
  if (error) throw error;
  checklistCache = { at: Date.now(), rows: (data ?? []) as ProChecklistItem[] };
  return checklistCache.rows;
}

export async function seedProChecklists(db: SupabaseClient): Promise<{ count: number }> {
  for (let index = 0; index < checklistSeed.length; index += 50) {
    const { error } = await db.from('pro_checklist_items').upsert(checklistSeed.slice(index, index + 50), { onConflict: 'service,section,sort_order' });
    if (error) throw error;
  }
  checklistCache = null;
  return { count: checklistSeed.length };
}

function addonServiceType(serviceLine: string): string {
  return serviceLine === 'detailing' ? 'detail' : serviceLine;
}

export interface BuiltShiftNotes {
  model: ShiftNotesModel;
  text: string;
  html: string;
  language: ProLanguage;
}

export async function buildVisitShiftNotes(
  db: SupabaseClient,
  visit: any,
  options: { language?: ProLanguage; windowLabel?: string; storageOnly?: boolean } = {},
): Promise<BuiltShiftNotes> {
  const serviceLine = (['cleaning', 'lawn', 'detailing'].includes(visit.service_line) ? visit.service_line : 'cleaning') as ShiftNotesModel['serviceLine'];
  let sub: any = null;
  if (visit.subscription_id) {
    const { data } = await db.from('subscriptions').select('*').eq('id', visit.subscription_id).maybeSingle();
    sub = data;
  }
  if (!sub && visit.user_id) {
    const { data } = await db.from('subscriptions').select('*').eq('user_id', visit.user_id).in('status', ['active', 'paused']).order('updated_at', { ascending: false }).limit(1).maybeSingle();
    sub = data;
  }
  const userId = visit.user_id ?? sub?.user_id ?? null;
  const [profileResult, homeResult, carResult, proResult, addonsResult, catalogResult, reservationResult, supportResult, checklist] = await Promise.all([
    userId ? db.from('profiles').select('*').eq('user_id', userId).maybeSingle() : Promise.resolve({ data: null }),
    userId ? db.from('home_notes').select('*').eq('user_id', userId).maybeSingle() : Promise.resolve({ data: null }),
    sub?.id ? db.from('car_wash_profiles').select('*').eq('subscription_id', sub.id).maybeSingle() : userId ? db.from('car_wash_profiles').select('*').eq('user_id', userId).order('updated_at', { ascending: false }).limit(1).maybeSingle() : Promise.resolve({ data: null }),
    visit.connecteam_user_id ? db.from('pro_pay_profiles').select('language').eq('connecteam_user_id', visit.connecteam_user_id).order('is_test', { ascending: false }).limit(1).maybeSingle() : Promise.resolve({ data: null }),
    visit.jobber_visit_id ? db.from('addon_attaches').select('addon_key,addon_name,is_free,status,removed_at').eq('jobber_visit_id', visit.jobber_visit_id).is('removed_at', null).not('status', 'in', '(removed,failed)') : Promise.resolve({ data: [] }),
    db.from('addon_catalog').select('addon_key,display_name,display_name_es').eq('is_active', true),
    userId && serviceLine === 'cleaning' ? db.from('reservations').select('cleaning_bathrooms,cleaning_verified_bathrooms').eq('user_id', userId).order('updated_at', { ascending: false }).limit(1).maybeSingle() : Promise.resolve({ data: null }),
    userId ? db.from('support_requests').select('type,payload,created_at').eq('user_id', userId).in('type', ['note', 'access', 'other']).order('created_at', { ascending: false }).limit(5) : Promise.resolve({ data: [] }),
    activeChecklist(db),
  ]);
  const profile: any = profileResult.data ?? {};
  const home: any = homeResult.data ?? {};
  const homeProfile = (home.profile ?? {}) as Record<string, unknown>;
  const car: any = carResult.data ?? {};
  const catalog = new Map((catalogResult.data ?? []).map((row: any) => [row.addon_key, row]));
  const addons: VisitAddonNote[] = (addonsResult.data ?? []).map((row: any) => ({
    addon_key: row.addon_key,
    addon_name: row.addon_name || catalog.get(row.addon_key)?.display_name || row.addon_key,
    addon_name_es: catalog.get(row.addon_key)?.display_name_es ?? null,
    is_free: row.is_free === true,
  }));
  const deepCleanDue = visit.visit_kind === 'deep_clean' || visit.visit_kind === 'quarterly_deep_clean' || addons.some((addon) => addon.addon_key === 'deep_clean');
  const language: ProLanguage = options.language ?? (text(proResult.data?.language).toLowerCase() === 'es' ? 'es' : 'en');
  let gateCode: string | null = null;
  if (!options.storageOnly && visit.connecteam_user_id && userId) {
    const { data, error } = await db.rpc('jobber_member_shift_access', { _user: userId });
    if (error) throw error;
    gateCode = text(data) || text(car.gate_code) || null;
  }

  const { data: priorReports } = userId ? await db.from('jobber_visits').select('completed_at,start_at,next_visit_notes')
    .eq('user_id', userId).eq('service_line', serviceLine).eq('status', 'complete').eq('is_test', visit.is_test === true)
    .not('next_visit_notes', 'is', null).lt('start_at', visit.start_at).order('completed_at', { ascending: false }).limit(3) : { data: [] };
  const reportNotes = (priorReports ?? []).filter((row: any) => text(row.next_visit_notes)).map((row: any) => ({ date: text(row.completed_at || row.start_at).slice(0, 10), note: text(row.next_visit_notes) }));

  const redoSince = new Date(Date.now() - 60 * 86400000).toISOString();
  const { data: redoRows } = userId ? await db.from('redo_requests').select('visit_id,redo_visit_id,note,missed_items,requested_at,created_at,status')
    .eq('user_id', userId).gte('created_at', redoSince).order('created_at', { ascending: false }).limit(20) : { data: [] };
  const relatedIds = [...new Set((redoRows ?? []).flatMap((row: any) => [row.visit_id, row.redo_visit_id]).filter(Boolean))];
  const { data: relatedVisits } = relatedIds.length ? await db.from('jobber_visits').select('id,service_line').in('id', relatedIds) : { data: [] };
  const relatedServices = new Map((relatedVisits ?? []).map((row: any) => [row.id, row.service_line]));
  const redoHistory = (redoRows ?? []).filter((row: any) => relatedServices.get(row.redo_visit_id) === serviceLine || relatedServices.get(row.visit_id) === serviceLine).slice(0, 3).map((row: any) => ({
    date: text(row.requested_at || row.created_at).slice(0, 10),
    note: [text(row.note), Array.isArray(row.missed_items) ? row.missed_items.map(text).filter(Boolean).join(', ') : ''].filter(Boolean).join(' — '),
  })).filter((row: { note: string }) => row.note);

  const details: Array<{ en: string; es: string }> = [];
  const fullAddress = [profile.address_line1, profile.address_line2, profile.city, profile.city ? 'FL' : '', profile.zip].filter(Boolean).join(', ') || text(visit.address);
  if (profile.address_line2) details.push(detail(`Unit / building: ${profile.address_line2}`, `Unidad / edificio: ${profile.address_line2}`));
  if (profile.language) details.push(detail(`Preferred language: ${profile.language === 'es' ? 'Spanish' : 'English'}`, `Idioma preferido: ${profile.language === 'es' ? 'español' : 'inglés'}`));
  const entry = homeValue(homeProfile, ['entry_method', 'entry', 'access_method', 'entry_instructions']) || text(car.interior_access);
  if (entry) details.push(detail(`Entry: ${entry}`, `Acceso: ${entry}`));
  const lockbox = homeValue(homeProfile, ['lockbox', 'lockbox_key', 'key_instructions', 'lockbox_instructions']);
  if (lockbox) details.push(detail(`Lockbox / key: ${lockbox}`, `Caja de llaves / llave: ${lockbox}`));
  const alarm = homeValue(homeProfile, ['alarm', 'alarm_instructions']);
  if (alarm) details.push(detail(`Alarm: ${alarm}`, `Alarma: ${alarm}`));
  const parking = text(car.parking_spot) || text(profile.parking_notes);
  if (parking) details.push(detail(`Parking: ${parking}`, `Estacionamiento: ${parking}`));
  const pets = text(profile.pets) || homeValue(homeProfile, ['pets', 'pet_notes']);
  if (pets) details.push(detail(`Pets: ${pets}`, `Mascotas: ${pets}`));
  const water = car.spigot_at_parking ?? sub?.has_water_spigot;
  const waterText = yesNo(water, 'en');
  if (waterText) details.push(detail(`Water spigot: ${waterText}${water === false ? ' — bring water' : ''}`, `Llave de agua: ${yesNo(water, 'es')}${water === false ? ' — traiga agua' : ''}`));
  const powerText = yesNo(sub?.has_electrical_outlet, 'en');
  if (powerText) details.push(detail(`Power outlet: ${powerText}`, `Tomacorriente: ${yesNo(sub?.has_electrical_outlet, 'es')}`));
  const spigotLocation = homeValue(homeProfile, ['spigot_location', 'water_spigot_location', 'outlet_location']);
  if (spigotLocation) details.push(detail(`Water / outlet location: ${spigotLocation}`, `Ubicación de agua / tomacorriente: ${spigotLocation}`));
  if (serviceLine === 'cleaning') {
    const bathrooms = reservationResult.data?.cleaning_verified_bathrooms ?? reservationResult.data?.cleaning_bathrooms ?? homeValue(homeProfile, ['bathrooms', 'bathroom_count']);
    if (text(bathrooms)) details.push(detail(`Bathrooms: ${bathrooms}`, `Baños: ${bathrooms}`));
    const sqft = homeValue(homeProfile, ['home_sq_ft', 'sq_ft', 'square_feet']);
    if (sqft) details.push(detail(`Home: ${sqft} sq ft · Size ${visit.size_tier}`, `Hogar: ${sqft} pies² · Tamaño ${visit.size_tier}`));
  }
  if (serviceLine === 'lawn' && sub?.lawn_measured_sqft) details.push(detail(`Verified turf: ${sub.lawn_measured_sqft} sq ft`, `Césped verificado: ${sub.lawn_measured_sqft} pies²`));
  if (serviceLine === 'detailing') {
    const vehicle = [car.vehicle_year, car.vehicle_make, car.vehicle_model, car.vehicle_color].map(text).filter(Boolean).join(' ');
    if (vehicle) details.push(detail(`Vehicle: ${vehicle}`, `Vehículo: ${vehicle}`));
    const plate = text(car.vehicle_plate);
    if (plate) details.push(detail(`Plate last 3: ${plate.slice(-3)}`, `Últimos 3 de la placa: ${plate.slice(-3)}`));
    if (car.access_note) details.push(detail(`Vehicle access: ${car.access_note}`, `Acceso al vehículo: ${car.access_note}`));
    if (car.interior_included === false) details.push(detail('Interior not included', 'Interior no incluido'));
  }
  if (profile.special_instructions) details.push(detail(`Member preferences: ${profile.special_instructions}`, `Preferencias del miembro: ${profile.special_instructions}`));
  if (home.body) details.push(detail(`Home notes: ${home.body}`, `Notas del hogar: ${home.body}`));
  for (const [key, value] of Object.entries(homeProfile)) {
    if (['entry_method', 'entry', 'access_method', 'entry_instructions', 'lockbox', 'lockbox_key', 'key_instructions', 'lockbox_instructions', 'alarm', 'alarm_instructions', 'pets', 'pet_notes', 'spigot_location', 'water_spigot_location', 'outlet_location', 'bathrooms', 'bathroom_count', 'home_sq_ft', 'sq_ft', 'square_feet'].includes(key)) continue;
    const saved = Array.isArray(value) ? value.map(text).filter(Boolean).join(', ') : text(value);
    if (saved) details.push(detail(`Home — ${key.replace(/_/g, ' ')}: ${saved}`, `Hogar — ${key.replace(/_/g, ' ')}: ${saved}`));
  }
  for (const request of supportResult.data ?? []) {
    const payload = (request.payload ?? {}) as Record<string, unknown>;
    const note = ['note', 'instructions', 'special_instructions', 'access', 'preference'].map((key) => text(payload[key])).find(Boolean);
    if (note) details.push(detail(`Support note: ${note}`, `Nota de soporte: ${note}`));
  }

  const rawClient = visit.raw?.client ?? {};
  const firstName = text(profile.first_name) || text(visit.customer_first_name) || text(rawClient.firstName) || 'Member';
  const lastName = text(profile.last_name) || text(rawClient.lastName);
  const memberName = `${firstName}${lastName ? ` ${lastName[0]}.` : ''}`;
  const planLine = (sub?.plan_lines ?? []).find((line: any) => line.service === serviceLine || (serviceLine === 'detailing' && line.service === 'detailing'));
  const model: ShiftNotesModel = {
    serviceLine,
    visitKind: text(visit.visit_kind) || 'standard',
    sizeTier: Number(visit.size_tier ?? planLine?.size_tier ?? 1),
    cadence: planLine?.cadence ?? sub?.cadence ?? null,
    startAt: visit.start_at,
    windowLabel: options.windowLabel || text(visit.raw?.instructions?.match(/Arrival window:\s*([^\n]+)/)?.[1]) || '9 AM – 12 PM',
    memberName,
    visitId: text(visit.jobber_visit_id) || text(visit.id),
    address: fullAddress,
    assigned: !!visit.connecteam_user_id,
    gateCode,
    details,
    reportNotes,
    redoHistory,
    addons,
    deepCleanDue,
    checklist,
  };
  const rendered = renderShiftNotes(model, language);
  if (userId) {
    const profileData = {
      member: { firstName, lastInitial: lastName ? `${lastName[0]}.` : '', preferredLanguage: profile.language ?? 'en' },
      address: fullAddress,
      details,
      service: serviceLine,
      size: model.sizeTier,
      cadence: model.cadence,
      addons,
      deepCleanDue,
      vehicle: serviceLine === 'detailing' ? { make: car.vehicle_make ?? null, model: car.vehicle_model ?? null, color: car.vehicle_color ?? null, plateLast3: text(car.vehicle_plate).slice(-3) || null, parking: car.parking_spot ?? null } : null,
      entry: { method: entry || null, lockbox: lockbox || null, alarm: alarm || null, gateCodeProtected: !!gateCode || !!profile.gate_code_enc },
      sourceSubscriptionId: sub?.id ?? null,
    };
    const { error } = await db.from('member_service_profile').upsert({ user_id: userId, service: serviceLine, profile_data: profileData, report_notes: reportNotes, redo_history: redoHistory, refreshed_at: new Date().toISOString(), updated_at: new Date().toISOString() }, { onConflict: 'user_id,service' });
    if (error) throw error;
  }
  return { model, ...rendered, language };
}
