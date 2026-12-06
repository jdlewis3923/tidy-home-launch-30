# Connecteam Visit Report — current mapping and ideal forms

## Current poller

- Form ID: `20738257` (environment override: `CONNECTEAM_VISIT_FORM_ID`).
- Working name in the integration: **Tidy Visit Report**. The exact API-saved form name and wording still need provider readback; Connecteam returned its daily rate-limit response on December 6.
- The poller currently recognizes these question-ID prefixes:

| Purpose | Question-ID prefix |
|---|---|
| Service | `e1e393dc` |
| Customer / address | `cb8b9d3b` |
| Before photos | `50f5908c` |
| Checklist complete | `4362411d` |
| After photos | `21a07a18` |
| Locked up | `c061e4da` |
| Issues | `4566420b` |
| Issue photos | `ae469575` |

The matcher currently uses submitting Pro + Miami service date + customer/address. The new preferred key is a required **Visit ID** answer matching `jobber_visits.jobber_visit_id`; the old matcher remains a fallback. Set `CONNECTEAM_VISIT_ID_QUESTION_ID` and `CONNECTEAM_VISIT_NOTES_QUESTION_ID` after building the fields, or use question labels `Visit ID` and `Notes for next visit` for label-based recognition.

## Why the form is built manually

Connecteam’s Forms API reads form definitions and submissions but does not expose a create-form endpoint. Build the following once in the Connecteam form builder.

## Shared fields for every service form

| Order | Question | Type | Required | Mapping / rule |
|---:|---|---|---|---|
| 1 | Visit ID | Short text | Yes | Exact `jobber_visits.jobber_visit_id`; copy from the shift notes. |
| 2 | Service | Dropdown | Yes | House Cleaning / Lawn Care / Car Wash / Full Detail. |
| 3 | Customer and service address | Short text | Yes | Fallback match only. |
| 4 | Issue found | Yes/No | Yes | `Yes` opens issue details and issue-photo questions. |
| 5 | Issue details | Long text | When Issue found = Yes | Saved to `jobber_visits.issues`. |
| 6 | Issue photos | Image upload | When Issue found = Yes | Existing issue-photo storage path. |
| 7 | Notes for next visit | Long text | Yes; enter `none` if none | Saved to `jobber_visits.next_visit_notes`, then included on the next same-service shift. |

## Section checkboxes and photo questions

Add one required checkbox for each listed section. Add one image-upload question for every `[PHOTO]` item; it is required whenever that item applies. Arrival and Finish appear on every form.

### House Cleaning

- **Section checkbox:** Arrive
  - **Photo question:** Arrival photo / Foto de llegada
  - **Photo question:** Walk-through (2 min) / Revisión inicial (2 min)
- **Section checkbox:** Kitchen
  - **Photo question:** Kitchen after-photo / Foto final de la cocina
- **Section checkbox:** Bathrooms (each)
  - **Photo question:** Bathroom after-photo (each) / Foto final de cada baño
- **Section checkbox:** Every room
- **Section checkbox:** Cleaning finish
  - **Photo question:** Completion photos / Fotos de finalización
- **Section checkbox:** Finish
  - **Photo question:** Final photos complete / Fotos finales completas

### Quarterly Deep Clean — additional section

- **Section checkbox:** Arrive
  - **Photo question:** Arrival photo / Foto de llegada
  - **Photo question:** Walk-through (2 min) / Revisión inicial (2 min)
- **Section checkbox:** Quarterly Deep Clean
- **Section checkbox:** Finish
  - **Photo question:** Final photos complete / Fotos finales completas

### Lawn Care

- **Section checkbox:** Arrive
  - **Photo question:** Arrival photo / Foto de llegada
  - **Photo question:** Walk-through (2 min) / Revisión inicial (2 min)
- **Section checkbox:** Lawn care
  - **Photo question:** Before photo / Fotos antes del servicio
  - **Photo question:** After photo / Fotos después del servicio
  - **Photo question:** Notes for next visit / Notas para la próxima visita
- **Section checkbox:** Finish
  - **Photo question:** Final photos complete / Fotos finales completas

### Car Wash

- **Section checkbox:** Arrive
  - **Photo question:** Arrival photo / Foto de llegada
  - **Photo question:** Walk-through (2 min) / Revisión inicial (2 min)
- **Section checkbox:** Wash arrival
  - **Photo question:** Before photos / Fotos antes del lavado
- **Section checkbox:** Exterior
- **Section checkbox:** Interior clean
- **Section checkbox:** Wash finish
  - **Photo question:** After photos / Fotos después del lavado
- **Section checkbox:** Finish
  - **Photo question:** Final photos complete / Fotos finales completas

### Full Detail — additional section

- **Section checkbox:** Arrive
  - **Photo question:** Arrival photo / Foto de llegada
  - **Photo question:** Walk-through (2 min) / Revisión inicial (2 min)
- **Section checkbox:** Full detail
- **Section checkbox:** Finish
  - **Photo question:** Final photos complete / Fotos finales completas

## Add-on checkboxes and photos

Show only add-ons booked for the Visit ID. Each booked add-on gets a checkbox; its listed photo question is required. Do not show unbooked add-ons as completed work.

- **Inside Oven Clean / Limpieza interior del horno** (`inside_oven_clean`)
  - **Photo question:** Inside Oven Clean / Limpieza interior del horno
- **Inside Fridge Clean / Limpieza interior de la nevera** (`inside_fridge_clean`)
  - **Photo question:** Inside Fridge Clean / Limpieza interior de la nevera
- **Interior Windows / Ventanas interiores** (`interior_windows`)
  - **Photo question:** Interior Windows / Ventanas interiores
- **Deep Baseboard Scrub / Limpieza profunda de zócalos** (`deep_baseboard_scrub`)
  - **Photo question:** Deep Baseboard Scrub / Limpieza profunda de zócalos
- **Inside Kitchen Cabinets / Interior de gabinetes de cocina** (`inside_kitchen_cabinets`)
  - **Photo question:** Inside Kitchen Cabinets / Interior de gabinetes de cocina
- **Blinds & Shutters / Persianas y contraventanas** (`blinds_shutters`)
  - **Photo question:** Blinds & Shutters / Persianas y contraventanas
- **Fans & Fixtures / Ventiladores y lámparas** (`fans_fixtures`)
  - **Photo question:** Fans & Fixtures / Ventiladores y lámparas
- **Wall & Door Spots / Manchas en paredes y puertas** (`wall_door_spots`)
  - **Photo question:** Wall & Door Spots / Manchas en paredes y puertas
- **Patio, Lanai & Furniture / Patio, terraza y muebles** (`patio_lanai_furniture`)
  - **Photo question:** Patio, Lanai & Furniture / Patio, terraza y muebles
- **Linen & Bed Making / Cambio de sábanas y tendido de camas** (`linen_bed_making`)
- **Garage / Garaje** (`garage_sweep_tidy`)
  - **Photo question:** Garage / Garaje
- **Organization (per area) / Organización (por área)** (`pantry_closet`)
  - **Photo question:** Organization (per area) / Organización (por área)
- **Weed Removal — Garden Beds / Retiro de maleza en canteros** (`weed_removal`)
  - **Photo question:** Weed Removal — Garden Beds / Retiro de maleza en canteros
- **Leaf & Debris Cleanup / Limpieza de hojas y residuos** (`leaf_debris_cleanup`)
  - **Photo question:** Leaf & Debris Cleanup / Limpieza de hojas y residuos
- **Bed Edge Reset / Restauración de bordes de canteros** (`bed_edge_reset`)
  - **Photo question:** Bed Edge Reset / Restauración de bordes de canteros
- **Exterior Windows & Screens / Ventanas exteriores y mosquiteros** (`exterior_windows_screens`)
  - **Photo question:** Exterior Windows & Screens / Ventanas exteriores y mosquiteros
- **Driveway Pressure Wash / Lavado a presión de la entrada de autos** (`driveway_pressure_wash`)
  - **Photo question:** Driveway Pressure Wash / Lavado a presión de la entrada de autos
- **Pet Hair Removal / Retiro de pelo de mascotas** (`pet_hair_removal`)
  - **Photo question:** Pet Hair Removal / Retiro de pelo de mascotas
- **Interior Protect & Condition / Protección y acondicionamiento interior** (`interior_protect_condition`)
  - **Photo question:** Interior Protect & Condition / Protección y acondicionamiento interior
- **Headlight Restoration / Restauración de faros** (`headlight_restoration`)
  - **Photo question:** Headlight Restoration / Restauración de faros
- **Clay Bar & Ceramic Coat / Barra de arcilla y capa cerámica** (`clay_bar_ceramic_coat`)
  - **Photo question:** Clay Bar & Ceramic Coat / Barra de arcilla y capa cerámica
- **Deep Baseboard Scrub / Limpieza profunda de zócalos** (`deep_clean`)
  - **Photo question:** Deep Baseboard Scrub / Limpieza profunda de zócalos
  - **Photo question:** Blinds & Shutters / Persianas y contraventanas
  - **Photo question:** Fans & Fixtures / Ventiladores y lámparas
  - **Photo question:** Wall & Door Spots / Manchas en paredes y puertas
  - **Photo question:** Inside Oven Clean / Limpieza interior del horno
  - **Photo question:** Inside Fridge Clean / Limpieza interior de la nevera

## Completion behavior

- A submitted report stores photos, checklist state, secure-exit state, issues, and next-visit notes on the matched mirrored visit.
- The last three non-empty next-visit notes for that member and service are rendered into the next shift automatically.
- Redo/48-hour-fix history is limited to the same member and service and the last 60 days.
- Test submissions never create owner alerts or customer messages.
