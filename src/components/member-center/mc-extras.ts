/** The 25 published extras, read from the live catalog mirror (addon-catalog + Deep Clean canon). */
import { ADDON_CATALOG, addonPriceForSize, type Addon, type AddonService } from '@/lib/addon-catalog';
import { DEEP_CLEAN_PRICE, CAR_DETAIL_ONCE_PRICES } from '@/lib/pricing-canon';

export type McExtra = { key: string; service: AddonService; en: string; es: string; price: number; from: boolean; detailEn?: string; detailEs?: string; giftEligible: boolean };

const ES: Record<string, string> = {
  inside_oven_clean: 'Interior del horno', inside_fridge_clean: 'Interior del refrigerador', inside_kitchen_cabinets: 'Interior de gabinetes de cocina',
  interior_windows: 'Ventanas por dentro', blinds_shutters: 'Persianas, lámina por lámina', deep_baseboard_scrub: 'Zócalos a fondo',
  wall_door_spots: 'Paredes y puertas', fans_fixtures: 'Lámparas, por dentro y por fuera', linen_bed_making: 'Lavado y secado de ropa de cama',
  dishes_sink_load: 'Platos: lavar, secar y guardar', tile_grout_scrub: 'Azulejos y juntas', patio_lanai_furniture: 'Patio, terraza y muebles',
  garage_sweep_tidy: 'Garaje: barrer y ordenar', pantry_closet: 'Despensa o clóset (por área)', weed_removal: 'Quitar maleza de canteros',
  leaf_debris_cleanup: 'Limpieza de hojas y escombros', bed_edge_reset: 'Rediseño de bordes de canteros', exterior_windows_screens: 'Ventanas y mosquiteros por fuera',
  driveway_pressure_wash: 'Lavado a presión de la entrada', pet_hair_removal: 'Quitar pelo de mascotas', interior_protect_condition: 'Protección del interior',
  headlight_restoration: 'Restauración de faros', clay_bar_ceramic_coat: 'Clay bar y capa cerámica',
};
const EN_SHORT: Record<string, string> = {
  inside_oven_clean: 'Inside oven', inside_fridge_clean: 'Inside fridge', inside_kitchen_cabinets: 'Inside kitchen cabinets', interior_windows: 'Interior windows',
  blinds_shutters: 'Blinds, slat by slat', deep_baseboard_scrub: 'Deep baseboard scrub', wall_door_spots: 'Walls & doors', fans_fixtures: 'Light fixtures',
  linen_bed_making: 'Linen wash & dry', dishes_sink_load: 'Dishes', tile_grout_scrub: 'Tile & grout scrub', patio_lanai_furniture: 'Patio / lanai',
  garage_sweep_tidy: 'Garage', pantry_closet: 'Organization', weed_removal: 'Weed removal', leaf_debris_cleanup: 'Leaf & debris cleanup',
  bed_edge_reset: 'Bed edge reset', exterior_windows_screens: 'Exterior windows & screens', driveway_pressure_wash: 'Driveway pressure wash',
  pet_hair_removal: 'Pet hair removal', interior_protect_condition: 'Interior protect & condition', headlight_restoration: 'Headlight restoration', clay_bar_ceramic_coat: 'Clay bar & ceramic coat',
};
const DETAIL_ES: Record<string, string> = { linen_bed_making: 'una cama', dishes_sink_load: 'una carga del fregadero', tile_grout_scrub: 'un baño', pantry_closet: 'por área' };

export function extrasFor(size?: number | null): McExtra[] {
  const deep: McExtra = { key: 'deep_clean', service: 'cleaning', en: 'Deep Clean', es: 'Limpieza profunda', price: size && size >= 1 && size <= 5 ? DEEP_CLEAN_PRICE[size as 1] : DEEP_CLEAN_PRICE[1], from: !size, detailEn: 'A full detail home reset.', detailEs: 'Una renovación completa de tu hogar.', giftEligible: false };
  const list: McExtra[] = [deep, ...ADDON_CATALOG.map((a: Addon) => ({
    key: a.key, service: a.service, en: EN_SHORT[a.key] ?? a.name, es: ES[a.key] ?? a.name,
    price: addonPriceForSize(a, a.service === 'cleaning' ? size : null), from: !!a.sizePrices && !size,
    detailEn: a.detail, detailEs: DETAIL_ES[a.key] ?? a.detail, giftEligible: a.giftEligible,
  })), { key: 'full_detail', service: 'detailing', en: 'Full Detail', es: 'Detallado completo', price: CAR_DETAIL_ONCE_PRICES[1], from: true, detailEn: 'Inside and out, priced by vehicle.', detailEs: 'Por dentro y por fuera, según el vehículo.', giftEligible: false }];
  const fd = list.pop()!;
  return [...list.filter((x) => x.service !== 'detailing'), fd, ...list.filter((x) => x.service === 'detailing')];
}

/** Featured trio per service for "A little more Tidy." */
export const FEATURED: Record<AddonService, string[]> = {
  cleaning: ['deep_clean', 'inside_oven_clean', 'inside_fridge_clean'],
  lawn: ['driveway_pressure_wash', 'weed_removal', 'leaf_debris_cleanup'],
  detailing: ['full_detail', 'pet_hair_removal', 'clay_bar_ceramic_coat'],
};
