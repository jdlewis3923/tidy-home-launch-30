# Connecteam Pro checklist evidence

Generated from the isolated QA member on December 6, 2026. No provider writes, messages, emails, or charges occurred.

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


# Exact rendered shift notes

## House Cleaning Size 2 + Inside Oven gift — English

```text
House Cleaning · Size 2 · Every month
Sun, Dec 13, 2026 · 9 AM – 12 PM
Member: QA B.
Visit ID: qa-checklist-1796597308159-cleaning
9000 SW 100th St, Miami, FL, 33156

HOME PROFILE
• Preferred language: English

CHECKLIST

Arrive
□ Vest on, badge clipped, car magnet on
  Park legally; never block the driveway unless told to.
□ Read the home profile before you knock
  Entry, pets, parking, preferences, notes from last visit.
□ Arrival photo [PHOTO]
  Front of the home (or the car/lawn) as you start.
□ Walk-through (2 min) [PHOTO]
  Look for anything unsafe, damaged or outside the plan (biohazard, pet waste, bigger home/yard than booked). Photo it and report it in the app before you start; never do out-of-scope work.

Kitchen
□ Counters and backsplash
  Move small items, spray, wipe back to front, dry; put items back where they were.
□ Sink and faucet
  Scrub basin, rinse, dry and shine faucet and handles; no standing water.
□ Stovetop
  Lift grates/caps if removable, degrease, wipe, dry.
□ Outside of fridge, oven, dishwasher, microwave
  Wipe fronts, handles and tops; stainless with the grain, streak-free.
□ Inside of microwave
  Ceiling, walls, plate and door.
□ Cabinet fronts
  Spot-wipe drips, fingerprints, handles.
□ Table and chairs
  Tabletop, seats and backs.
□ Floor
  Vacuum edges and under the table, then mop toward the exit.
□ Trash
  Empty, reline if liners are left, bag to the outside bin.
□ Kitchen after-photo [PHOTO]
  Photograph the finished kitchen.

Bathrooms (each)
□ Toilet
  Bowl with brush, seat top and underside, lid, tank, base, floor around it.
□ Tub and shower
  Walls, fixtures, door/track; rinse; clear hair from drain cover.
□ Sink, vanity, counters
  Clear, clean, dry, return items.
□ Mirrors
  Streak-free, edge to edge.
□ Fixtures
  Dry and shine all chrome.
□ Floor
  Vacuum then mop, behind the door and around the toilet.
□ Trash
  Empty, reline.
□ Bathroom after-photo (each) [PHOTO]
  Photograph every finished bathroom.

Every room
□ Dusting
  Every surface reachable standing (step stool max two steps): furniture tops, sills, frames, shelves around objects.
□ Switches and door handles
  Wipe.
□ Carpets and rugs
  Vacuum in straight lines, edges included.
□ Hard floors
  Vacuum, then mop.
□ Beds
  Make neatly; change linens ONLY if a fresh set is left on the bed (or Linen add-on booked).
□ Trash
  Empty every can.

Cleaning finish
□ Final walk-through
  Lights, doors, windows as found; nothing left behind; trash out.
□ Lock up exactly as instructed
  Follow the member’s secure-exit instructions.
□ Completion photos [PHOTO]
  Kitchen, each bathroom, main living area.
□ Notes for next visit (required)
  Record useful details; write "none" if none.

BOOKED ADD-ONS
□ Inside Oven Clean · GIFT [PHOTO]
  Remove racks, oven cleaner per label (ventilate), wait, scrub, wipe out fully, clean racks, reinstall.

Finish
□ All tools and trash packed out
  Take every tool and all service trash with you.
□ Locks, gates, doors exactly as found or as instructed
  Check each lock, gate and door before leaving.
□ Final photos complete [PHOTO]
  Confirm all required photos are attached.
□ Notes for next visit — required
  Write "none" if none.
□ Submit Visit Report before leaving the property
  Complete and submit the Connecteam Visit Report.

OUT OF SCOPE: Only the work listed here. Photograph and report any extra request before doing it.

Submit the Visit Report before leaving. Notes for next visit and Issue found are required.
```

## House Cleaning Size 2 + Inside Oven gift — Español

```text
Limpieza del hogar · Tamaño 2 · Cada mes
dom, 13 de dic de 2026 · 9 AM – 12 PM
Miembro: QA B.
ID de visita: qa-checklist-1796597308159-cleaning
9000 SW 100th St, Miami, FL, 33156

PERFIL DEL HOGAR
• Idioma preferido: inglés

LISTA DE TRABAJO

LLEGADA
□ Chaleco puesto, credencial visible e imán en el vehículo
  Estacione legalmente; no bloquee la entrada de autos salvo que se lo indiquen.
□ Lea el perfil del hogar antes de tocar la puerta
  Revise acceso, mascotas, estacionamiento, preferencias y notas de la visita anterior.
□ Foto de llegada [FOTO]
  Fotografíe el frente del hogar, el auto o el césped al comenzar.
□ Revisión inicial (2 min) [FOTO]
  Busque riesgos, daños o trabajo fuera del plan (riesgo biológico, desechos de mascotas, hogar o jardín mayor al reservado). Tome una foto y repórtelo en la app antes de empezar; no haga trabajo fuera del alcance.

COCINA
□ Encimeras y pared sobre la encimera
  Mueva los objetos pequeños, rocíe, limpie de atrás hacia adelante y seque; devuelva cada objeto a su lugar.
□ Fregadero y llave
  Frote la pileta, enjuague, seque y dé brillo a la llave y sus manijas; no deje agua acumulada.
□ Superficie de la estufa
  Levante rejillas y tapas si son removibles; desengrase, limpie y seque.
□ Exterior de nevera, horno, lavaplatos y microondas
  Limpie frentes, manijas y partes superiores; siga la veta del acero inoxidable y no deje marcas.
□ Interior del microondas
  Limpie techo, paredes, plato y puerta.
□ Frentes de gabinetes
  Limpie manchas, gotas, huellas y manijas.
□ Mesa y sillas
  Limpie la mesa, los asientos y los respaldos.
□ Piso
  Aspire los bordes y debajo de la mesa; luego trapee hacia la salida.
□ Basura
  Vacíe y coloque bolsa nueva si hay bolsas disponibles; lleve la bolsa al contenedor exterior.
□ Foto final de la cocina [FOTO]
  Fotografíe la cocina terminada.

BAÑOS (CADA UNO)
□ Inodoro
  Cepille la taza; limpie asiento por ambos lados, tapa, tanque, base y piso alrededor.
□ Bañera y ducha
  Limpie paredes, grifería, puerta y riel; enjuague y retire pelos de la tapa del desagüe.
□ Lavamanos, mueble y encimera
  Retire objetos, limpie, seque y devuélvalos a su lugar.
□ Espejos
  Limpie de borde a borde sin dejar marcas.
□ Grifería
  Seque y dé brillo a todas las piezas cromadas.
□ Piso
  Aspire y trapee, también detrás de la puerta y alrededor del inodoro.
□ Basura
  Vacíe y coloque bolsa nueva.
□ Foto final de cada baño [FOTO]
  Fotografíe cada baño terminado.

TODAS LAS HABITACIONES
□ Quitar el polvo
  Limpie todas las superficies al alcance de pie (banquito de máximo dos escalones): muebles, alféizares, marcos y repisas alrededor de los objetos.
□ Interruptores y manijas de puertas
  Límpielos con un paño.
□ Alfombras y tapetes
  Aspire en líneas rectas, incluidos los bordes.
□ Pisos duros
  Aspire y luego trapee.
□ Camas
  Tiéndalas ordenadamente; cambie las sábanas SOLO si hay un juego limpio sobre la cama o está reservado el adicional de ropa de cama.
□ Basura
  Vacíe todos los cestos.

FINAL DE LA LIMPIEZA
□ Revisión final
  Deje luces, puertas y ventanas como estaban; no olvide nada y saque la basura.
□ Cierre exactamente como se le indicó
  Siga las instrucciones del miembro para dejar el hogar seguro.
□ Fotos de finalización [FOTO]
  Cocina, cada baño y sala principal.
□ Notas para la próxima visita (obligatorias)
  Anote detalles útiles; escriba «ninguna» si no hay notas.

ADICIONALES RESERVADOS
□ Limpieza interior del horno · REGALO [FOTO]
  Retire las rejillas; use limpiador según la etiqueta y ventile. Espere, frote, retire todo el producto, limpie las rejillas y reinstálelas.

FINAL
□ Retire herramientas y basura
  Llévese todas las herramientas y la basura del servicio.
□ Cerraduras, portones y puertas como estaban o según instrucciones
  Revise cada cerradura, portón y puerta antes de irse.
□ Fotos finales completas [FOTO]
  Confirme que todas las fotos obligatorias estén adjuntas.
□ Notas para la próxima visita — obligatorias
  Escriba «ninguna» si no hay notas.
□ Envíe el Reporte de Visita antes de irse
  Complete y envíe el Reporte de Visita en Connecteam.

FUERA DEL ALCANCE: Solo el trabajo indicado aquí. Fotografíe y reporte cualquier solicitud adicional antes de hacerla.

Envíe el Reporte de Visita antes de irse. Notas para la próxima visita y Problema encontrado son obligatorios.
```

## Lawn Care — English

```text
Lawn Care · Standard · Every month
Mon, Dec 14, 2026 · 9 AM – 12 PM
Member: QA B.
Visit ID: qa-checklist-1796597308159-lawn
9000 SW 100th St, Miami, FL, 33156

HOME PROFILE
• Preferred language: English

CHECKLIST

Arrive
□ Vest on, badge clipped, car magnet on
  Park legally; never block the driveway unless told to.
□ Read the home profile before you knock
  Entry, pets, parking, preferences, notes from last visit.
□ Arrival photo [PHOTO]
  Front of the home (or the car/lawn) as you start.
□ Walk-through (2 min) [PHOTO]
  Look for anything unsafe, damaged or outside the plan (biohazard, pet waste, bigger home/yard than booked). Photo it and report it in the app before you start; never do out-of-scope work.

Lawn care
□ Before photo [PHOTO]
  Front and back lawn.
□ Gate and pets
  Use gate access from the profile; confirm dogs are inside; close and latch every gate used.
□ Pick up small debris by hand
  Sticks, litter, small branches off the turf before mowing.
□ Mow all turf, front and back
  Consistent height for the season; overlap passes; no scalping; slow near beds.
□ Edge driveways, walkways and curbs
  Clean, straight vertical edge.
□ Line-trim
  Around fences, posts, trees (never touch bark), beds and A/C pads.
□ Clippings
  Mulch back into the lawn (no bagging or hauling).
□ Blow clippings off every hard surface
  Driveway, walkways, patio, street gutter in front; never into beds or the pool.
□ After photo [PHOTO]
  Same angles as before.
□ Notes for next visit [PHOTO]
  Problem spots, irrigation issues, pet-waste areas skipped; photograph these areas.

Finish
□ All tools and trash packed out
  Take every tool and all service trash with you.
□ Locks, gates, doors exactly as found or as instructed
  Check each lock, gate and door before leaving.
□ Final photos complete [PHOTO]
  Confirm all required photos are attached.
□ Notes for next visit — required
  Write "none" if none.
□ Submit Visit Report before leaving the property
  Complete and submit the Connecteam Visit Report.

OUT OF SCOPE: Only the work listed here. Photograph and report any extra request before doing it.

Submit the Visit Report before leaving. Notes for next visit and Issue found are required.
```

## Lawn Care — Español

```text
Cuidado del césped · Estándar · Cada mes
lun, 14 de dic de 2026 · 9 AM – 12 PM
Miembro: QA B.
ID de visita: qa-checklist-1796597308159-lawn
9000 SW 100th St, Miami, FL, 33156

PERFIL DEL HOGAR
• Idioma preferido: inglés

LISTA DE TRABAJO

LLEGADA
□ Chaleco puesto, credencial visible e imán en el vehículo
  Estacione legalmente; no bloquee la entrada de autos salvo que se lo indiquen.
□ Lea el perfil del hogar antes de tocar la puerta
  Revise acceso, mascotas, estacionamiento, preferencias y notas de la visita anterior.
□ Foto de llegada [FOTO]
  Fotografíe el frente del hogar, el auto o el césped al comenzar.
□ Revisión inicial (2 min) [FOTO]
  Busque riesgos, daños o trabajo fuera del plan (riesgo biológico, desechos de mascotas, hogar o jardín mayor al reservado). Tome una foto y repórtelo en la app antes de empezar; no haga trabajo fuera del alcance.

CUIDADO DEL CÉSPED
□ Fotos antes del servicio [FOTO]
  Fotografíe el césped del frente y de atrás.
□ Portón y mascotas
  Use el acceso indicado; confirme que los perros estén adentro y cierre con pestillo cada portón que use.
□ Recoja residuos pequeños a mano
  Retire palitos, basura y ramas pequeñas del césped antes de cortar.
□ Corte todo el césped, delante y detrás
  Mantenga altura uniforme según la temporada, superponga pasadas, no corte al ras y reduzca velocidad junto a canteros.
□ Bordee entradas de autos, caminos y aceras
  Deje un borde vertical limpio y recto.
□ Recorte con desbrozadora
  Alrededor de cercas, postes, árboles sin tocar la corteza, canteros y bases del aire acondicionado.
□ Césped cortado
  Déjelo triturado en el césped; no lo embolse ni lo transporte.
□ Sople recortes de todas las superficies duras
  Entrada de autos, caminos, patio y cuneta del frente; nunca hacia canteros ni piscina.
□ Fotos después del servicio [FOTO]
  Use los mismos ángulos de las fotos iniciales.
□ Notas para la próxima visita [FOTO]
  Anote zonas problemáticas, fallas de riego y áreas omitidas por desechos de mascotas; fotografíelas.

FINAL
□ Retire herramientas y basura
  Llévese todas las herramientas y la basura del servicio.
□ Cerraduras, portones y puertas como estaban o según instrucciones
  Revise cada cerradura, portón y puerta antes de irse.
□ Fotos finales completas [FOTO]
  Confirme que todas las fotos obligatorias estén adjuntas.
□ Notas para la próxima visita — obligatorias
  Escriba «ninguna» si no hay notas.
□ Envíe el Reporte de Visita antes de irse
  Complete y envíe el Reporte de Visita en Connecteam.

FUERA DEL ALCANCE: Solo el trabajo indicado aquí. Fotografíe y reporte cualquier solicitud adicional antes de hacerla.

Envíe el Reporte de Visita antes de irse. Notas para la próxima visita y Problema encontrado son obligatorios.
```

## Car Wash — English

```text
Car Care · SUV · Every month
Tue, Dec 15, 2026 · 9 AM – 12 PM
Member: QA B.
Visit ID: qa-checklist-1796597308159-car_wash
9000 SW 100th St, Miami, FL, 33156

HOME PROFILE
• Preferred language: English

CHECKLIST

Arrive
□ Vest on, badge clipped, car magnet on
  Park legally; never block the driveway unless told to.
□ Read the home profile before you knock
  Entry, pets, parking, preferences, notes from last visit.
□ Arrival photo [PHOTO]
  Front of the home (or the car/lawn) as you start.
□ Walk-through (2 min) [PHOTO]
  Look for anything unsafe, damaged or outside the plan (biohazard, pet waste, bigger home/yard than booked). Photo it and report it in the app before you start; never do out-of-scope work.

Wash arrival
□ Before photos [PHOTO]
  All 4 sides + interior front.
□ Water and power
  Member’s outdoor spigot and outlet (bring water only if the home has none).

Exterior
□ Hand wash
  Two-bucket method, top to bottom, wheels last with a separate mitt.
□ Hand dry
  Clean microfiber; no water spots.
□ Wheel faces and tires
  Clean faces, scrub tires, apply dressing (no sling on paint).
□ Door jambs
  Wipe.
□ Exterior glass and mirrors
  Streak-free.

Interior clean
□ Floor mats
  Take out, shake, vacuum, return.
□ Seats, carpets, floors
  Vacuum, between and under seats where reachable.
□ Dash, wheel, console, cupholders, door panels
  Wipe down.
□ Interior glass and mirrors
  Streak-free.
□ Loose trash
  Wrappers, cups, receipts only (never personal items).
□ Cargo area
  Vacuum only if empty.

Wash finish
□ After photos [PHOTO]
  Same angles as before.
□ Notes for next visit (required)
  Record useful details; write "none" if none.

Finish
□ All tools and trash packed out
  Take every tool and all service trash with you.
□ Locks, gates, doors exactly as found or as instructed
  Check each lock, gate and door before leaving.
□ Final photos complete [PHOTO]
  Confirm all required photos are attached.
□ Notes for next visit — required
  Write "none" if none.
□ Submit Visit Report before leaving the property
  Complete and submit the Connecteam Visit Report.

OUT OF SCOPE: Only the work listed here. Photograph and report any extra request before doing it.

Submit the Visit Report before leaving. Notes for next visit and Issue found are required.
```

## Car Wash — Español

```text
Cuidado del auto · SUV · Cada mes
mar, 15 de dic de 2026 · 9 AM – 12 PM
Miembro: QA B.
ID de visita: qa-checklist-1796597308159-car_wash
9000 SW 100th St, Miami, FL, 33156

PERFIL DEL HOGAR
• Idioma preferido: inglés

LISTA DE TRABAJO

LLEGADA
□ Chaleco puesto, credencial visible e imán en el vehículo
  Estacione legalmente; no bloquee la entrada de autos salvo que se lo indiquen.
□ Lea el perfil del hogar antes de tocar la puerta
  Revise acceso, mascotas, estacionamiento, preferencias y notas de la visita anterior.
□ Foto de llegada [FOTO]
  Fotografíe el frente del hogar, el auto o el césped al comenzar.
□ Revisión inicial (2 min) [FOTO]
  Busque riesgos, daños o trabajo fuera del plan (riesgo biológico, desechos de mascotas, hogar o jardín mayor al reservado). Tome una foto y repórtelo en la app antes de empezar; no haga trabajo fuera del alcance.

LLEGADA PARA EL LAVADO
□ Fotos antes del lavado [FOTO]
  Fotografíe los cuatro lados y el interior delantero.
□ Agua y electricidad
  Use la llave de agua y el tomacorriente exterior del miembro; traiga agua solo si el hogar no tiene llave exterior.

EXTERIOR
□ Lavado a mano
  Use dos baldes; lave de arriba hacia abajo y las ruedas al final con un guante aparte.
□ Secado a mano
  Use microfibra limpia y no deje manchas de agua.
□ Ruedas y neumáticos
  Limpie frentes, frote neumáticos y aplique abrillantador sin salpicar la pintura.
□ Marcos interiores de puertas
  Límpielos con un paño.
□ Cristales y espejos exteriores
  Límpielos sin dejar marcas.

LIMPIEZA INTERIOR
□ Tapetes
  Sáquelos, sacúdalos, aspírelos y vuelva a colocarlos.
□ Asientos, alfombras y pisos
  Aspire también entre y debajo de los asientos donde sea accesible.
□ Tablero, volante, consola, portavasos y paneles de puertas
  Límpielos con un paño.
□ Cristales y espejos interiores
  Límpielos sin dejar marcas.
□ Basura suelta
  Solo envoltorios, vasos y recibos; nunca objetos personales.
□ Área de carga
  Aspire únicamente si está vacía.

FINAL DEL LAVADO
□ Fotos después del lavado [FOTO]
  Use los mismos ángulos de las fotos iniciales.
□ Notas para la próxima visita (obligatorias)
  Anote detalles útiles; escriba «ninguna» si no hay notas.

FINAL
□ Retire herramientas y basura
  Llévese todas las herramientas y la basura del servicio.
□ Cerraduras, portones y puertas como estaban o según instrucciones
  Revise cada cerradura, portón y puerta antes de irse.
□ Fotos finales completas [FOTO]
  Confirme que todas las fotos obligatorias estén adjuntas.
□ Notas para la próxima visita — obligatorias
  Escriba «ninguna» si no hay notas.
□ Envíe el Reporte de Visita antes de irse
  Complete y envíe el Reporte de Visita en Connecteam.

FUERA DEL ALCANCE: Solo el trabajo indicado aquí. Fotografíe y reporte cualquier solicitud adicional antes de hacerla.

Envíe el Reporte de Visita antes de irse. Notas para la próxima visita y Problema encontrado son obligatorios.
```
