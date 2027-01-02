/**
 * The 36 owner-approved V3 email layouts (Tidy Email Mockups V3, EN + ES, Dec 22 2026), built block for block
 * from the owner's V3 reference renderer (render-reference.js). Copy is the mockup copy (email-copy.tsv);
 * live values (name, price, dates) come from `d`. Missing values render a neutral line, never sample data.
 */
import { pillButton, amount, button, datePanel, frame, headArt, hero, label, money2, notice, pairs, photoReport, plain, raw, row, scheduleRow, serviceRow, stars, status, steps, strip, sub, text, gap, type InfoRow, type Lang } from './email-v3.ts';

export type V3Kind = '00' | '01' | '02a' | '02b' | '03' | '04' | '05' | '06' | '07' | '08a' | '08b' | '08c' | '09' | '10' | '11a' | '11b' | '12' | '13' | '14' | '15a' | '15b' | '15c' | '15d' | '15e' | '15f' | '16a' | '16b' | '16c' | '17a' | '17b' | '17c' | '17d' | '17e' | '17f' | '18a' | '18b';
export type V3Data = Partial<Record<string, string>>;

/** Hero art heights (600 wide, 2x JPEGs rendered from the original photos), and the renderer's gap below each hero type. */
const HERO_H: Record<string, number> = {"01-en": 544, "01-es": 544, "02a-en": 410, "02a-es": 410, "02b-en": 410, "02b-es": 410, "03-en": 519, "03-es": 519, "04-en": 375, "04-es": 375, "06-en": 469, "06-es": 469, "07-en": 370, "07-es": 370, "08a-en": 410, "08a-es": 410, "08b-en": 410, "08b-es": 410, "08c-en": 410, "08c-es": 410, "10-en": 380, "10-es": 380, "11a-en": 519, "11a-es": 505, "11b-en": 519, "11b-es": 519, "12-en": 584, "12-es": 607, "13-en": 395, "13-es": 395, "14-en-10": 519, "14-en-11": 519, "14-en-12": 519, "14-en-2": 519, "14-en-3": 519, "14-en-4": 519, "14-en-5": 519, "14-en-6": 519, "14-en-7": 519, "14-en-8": 519, "14-en-9": 513, "14-en": 519, "14-es-10": 519, "14-es-11": 515, "14-es-12": 519, "14-es-2": 519, "14-es-3": 519, "14-es-4": 519, "14-es-5": 519, "14-es-6": 519, "14-es-7": 519, "14-es-8": 519, "14-es-9": 505, "14-es": 519, "15a-en": 150, "15a-es": 150, "15b-en": 150, "15b-es": 150, "15c-en": 150, "15c-es": 150, "15d-en": 150, "15d-es": 150, "15e-en": 150, "15e-es": 150, "15f-en": 150, "15f-es": 150, "17a-en": 240, "17a-es": 240, "17b-en": 240, "17b-es": 240, "17c-en": 519, "17c-es": 519, "17d-en": 450, "17d-es": 450, "17e-en": 519, "17e-es": 519, "17f-en": 450, "17f-es": 450, "18a-en": 450, "18a-es": 450, "18b-en": 450, "18b-es": 450};
const AFTER: Record<string, number> = { stack: 17, image: 30, split: 30, anniv: 34, strip: 28, photo: 28 };
const HERO_TYPE: Record<string, keyof typeof AFTER> = {
  '01': 'stack', '03': 'stack', '11a': 'stack', '11b': 'stack', '12': 'stack', '14': 'stack', '17c': 'stack', '17e': 'stack',
  '04': 'image', '07': 'image', '08a': 'image', '08b': 'image', '08c': 'image', '13': 'image', '17d': 'image', '17f': 'image',
  '02a': 'split', '02b': 'split', '06': 'split', '10': 'split', '18a': 'anniv', '18b': 'anniv',
  '15a': 'strip', '15b': 'strip', '15c': 'strip', '15d': 'strip', '15e': 'strip', '15f': 'strip', '17a': 'photo', '17b': 'photo',
};
const MONTHS = { en: ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'], es: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'] };
function heroFor(k: string, lang: Lang, alt: string, month?: number) {
  const m = k === '14' && month != null && month > 0 && month < 12 ? `-${month + 1}` : '';
  const key = `${k}-${lang}${m}`;
  return hero(`hero-${key}.jpg`, HERO_H[key] ?? HERO_H[`${k}-${lang}`], alt, AFTER[HERO_TYPE[k]]);
}

export const V3_SUBJECTS: Record<V3Kind, [string, string]> = {
  '00': ['New booking', 'Nueva contratación'], '01': ["You're booked with Tidy", 'Tu Tidy ya está contratado'],
  '02a': ['Your Tidy price is saved', 'Tu precio Tidy está guardado'], '02b': ['Your Tidy price is saved', 'Tu precio Tidy está guardado'],
  '03': ['Confirm your Tidy day and add your card', 'Confirma tu día y agrega tu tarjeta'], '04': ['Please review your size and price', 'Revisa el tamaño y precio'],
  '05': ['What your Tidy plan includes', 'Qué incluye tu plan Tidy'], '06': ['Meet your Tidy Pro', 'Conoce a tu Tidy Pro'],
  '07': ['Your Tidy visit is tomorrow', 'Tu visita Tidy es mañana'], '08a': ['Your cleaning is complete', 'Tu limpieza está lista'],
  '08b': ['Your lawn care is complete', 'Tu grama está lista'], '08c': ['Your car care is complete', 'Tu carro está listo'],
  '09': ['Your Tidy receipt', 'Tu recibo de Tidy'], '10': ['How was your Tidy visit?', '¿Cómo fue tu visita Tidy?'],
  '11a': ['Enjoying your Tidy membership?', '¿Disfrutas tu membresía Tidy?'], '11b': ['Would you recommend Tidy on Nextdoor?', '¿Recomendarías Tidy en Nextdoor?'],
  '12': ["Know a neighbor who'd love Tidy?", '¿Conoces a alguien a quien le encantaría Tidy?'], '13': ["Your friend's first visit is done", 'Tu amigo completó su primera visita'],
  '14': ['Your month with Tidy', 'Tu mes con Tidy'], '15a': ['Your Tidy visit has moved', 'Cambiamos tu visita Tidy'],
  '15b': ['A weather update for your visit', 'Cambio por el clima'], '15c': ["We couldn't access your home", 'No pudimos acceder a tu hogar'],
  '15d': ['Your Tidy visit was canceled', 'Cancelamos tu visita Tidy'], '15e': ["Your Pro couldn't make it", 'Tu Pro no pudo llegar'],
  '15f': ['An update to your visit scope', 'Actualización de tu servicio'], '16a': ["Your payment didn't go through", 'No se pudo procesar tu pago'],
  '16b': ['Your payment is all set', 'Tu pago está al día'], '16c': ['Your card expires soon', 'Tu tarjeta vence pronto'],
  '17a': ['Your Tidy plan is paused', 'Tu plan Tidy está en pausa'], '17b': ['Sorry to see you go', 'Lamentamos verte partir'],
  '17c': ['Ready to get your time back?', '¿Listo para recuperar tu tiempo?'], '17d': ['Your home. Handled again.', 'Tu hogar. Atendido de nuevo.'],
  '17e': ['Still thinking about Tidy?', '¿Todavía piensas en Tidy?'], '17f': ['More life. Less chores.', 'Más vida. Menos tareas.'],
  '18a': ['Three months with Tidy', 'Tres meses con Tidy'], '18b': ['Six months with Tidy', 'Seis meses con Tidy'],
};

/** Every pill label with button art (mockup labels plus the labels the generic emails use). */
export const V3_BUTTONS: Record<Lang, string[]> = {
  en: ["View booking", "View my reservation", "See my saved price", "Finish my reservation", "Confirm and add card", "Review updated price", "View full service scope", "View Pro profile", "View visit details", "View photo report & rate", "View full receipt", "Rate my visit", "Leave a review", "Recommend on Nextdoor", "Share my referral", "View my credit", "View my monthly schedule", "View updated visit", "View visit status", "Update access details", "Review service details", "Update payment method", "View my account", "Update my card", "Manage my membership", "Explore my options", "See current plans", "See my options", "View my membership", "Book my Tidy", "View my plan", "Call Tidy", "Open my account", "Open your account", "Review and confirm", "Review and approve", "Write a review", "Open your schedule", "See my price and reserve", "See my price", "Rate your visit", "Leave a Google review", "Send on WhatsApp", "Open", "Claim your spot", "Confirm your plan", "Finish checkout", "Reserve now", "Reserve yours", "See it here", "See plans", "See your quote", "Leave a quick rating", "Manage my plan", "Update my payment info", "Come back anytime", "Visit jointidy.co", "Set up my account", "Manage in your dashboard", "Update card", "Let us know", "Pause instead of cancelling", "Resume my service", "Reactivate my account", "Get started", "View plan options", "View full plan options", "Refer a neighbor"],
  es: ["Ver reserva", "Ver mi reserva", "Ver mi precio", "Completar mi reserva", "Confirmar y agregar tarjeta", "Revisar precio actualizado", "Ver todos los detalles", "Ver perfil de mi Pro", "Ver detalles de mi visita", "Ver fotos y calificar", "Ver recibo completo", "Calificar mi visita", "Dejar una rese\u00f1a", "Recomendar en Nextdoor", "Compartir mi referido", "Ver mi cr\u00e9dito", "Ver mi calendario", "Ver visita actualizada", "Ver estado de mi visita", "Actualizar instrucciones", "Revisar detalles del servicio", "Actualizar m\u00e9todo de pago", "Ver mi cuenta", "Actualizar mi tarjeta", "Administrar mi membres\u00eda", "Ver mis opciones", "Ver planes actuales", "Reserva mi Tidy", "Ver mi plan", "Llamar a Tidy", "Abrir mi cuenta", "Revisar y confirmar", "Revisar y aprobar", "Escribir una rese\u00f1a", "Abrir mi horario", "Ver mi precio y reservar", "Califica tu visita", "Deja una rese\u00f1a en Google", "Enviar por WhatsApp", "Abrir", "Reclama tu lugar", "Confirma tu plan", "Terminar el pago", "Reserva ahora", "Reserva el tuyo", "M\u00edrala aqu\u00ed", "Ver planes", "Ver tu cotizaci\u00f3n", "Ver mi membres\u00eda"],
};

const S = 'https://jointidy.co';
export interface V3Render { html: string; subject: string }

/** Build one V3 email. `d` holds live values; anything missing falls back to a neutral line, never sample data. */
export function renderV3(kind: V3Kind, lang: Lang, d: V3Data = {}): V3Render {
  const es = lang === 'es', L = (en: string, sp: string) => (es ? sp : en);
  const v = (k: string, fallback = '') => d[k] ?? fallback;
  const url = v('url', `${S}/dashboard`);
  const btn = (en: string, sp: string, u = url) => button(u, L(en, sp), lang);
  const svc = (s = v('service')) => s || L('Your visit', 'Tu visita');
  const subject = v('subject') || L(...V3_SUBJECTS[kind]);
  const note = d.note ? text(d.note) : '';
  const P = (rows: InfoRow[], white = false) => pairs(rows, { white });
  let heroHtml = '', body = '', owner = false, top = 26;
  switch (kind) {
    case '00': owner = true;
      body = plain(L('New booking.', 'Nueva reserva.'), L('Operations · Justin only', 'Operaciones · Solo Justin')) +
        text(L('A new home has reserved its Tidy plan. Review the booking and contact the member to confirm the first visit.', 'Un nuevo hogar reservó su plan Tidy. Revisa la reserva y contacta al miembro para confirmar la primera visita.')) +
        P([{ label: L('Customer', 'Cliente'), value: v('customer') }, { label: L('Services', 'Servicios'), value: v('plan') }, { label: 'ZIP', value: v('zip') }, { label: L('Monthly price', 'Precio mensual'), value: v('price') }, { label: L('Paid today', 'Pago hoy'), value: '$0' }]) +
        (d.note_html ? row(d.note_html, 26) : '') +
        btn('View booking', 'Ver reserva');
      break;
    case '01':
      heroHtml = heroFor('01', lang, L("You're booked!", '¡Ya estás reservado!'));
      body = sub(v('first') ? L(`Welcome to Tidy, ${v('first')}.`, `¡Bienvenida a Tidy, ${v('first')}!`) : L('Welcome to Tidy.', '¡Bienvenido a Tidy!')) +
        text(L('Your plan and price are reserved. Tidy Customer Care will contact you to confirm your first visit day.', 'Tu plan y precio están reservados. Atención al Cliente de Tidy te contactará para confirmar el día de tu primera visita.')) +
        amount('$0', L('Due today. No card needed.', 'Pago hoy. Sin tarjeta.'), 'shield-check') +
        P([{ label: L('Reserved plan', 'Plan reservado'), value: v('plan') }, ...(d.price ? [{ label: L('Monthly price', 'Precio mensual'), value: v('price') }] : [])], true) +
        note +
        sub(L('What happens next?', '¿Qué sigue?')) +
        steps([['circle-check', L('Reservation confirmed', 'Reserva confirmada'), L('Your plan and price are saved.', 'Tu plan y precio están guardados.')], ['calendar-check', L('Next: your first visit', 'Siguiente: tu primera visita'), L('Customer Care will confirm the day.', 'Atención al Cliente confirmará el día.')]]) +
        // Account activation (owner brief Jan 1 2027): the booking email carries the customer's private activation link.
        (d.activate_url
          ? notice('user', L('Your Tidy account is ready', 'Tu cuenta Tidy está lista'), L('Activate it to see your booking, visits, photo reports and billing, and to add lawn or car care anytime. Your details are already in it.', 'Actívala para ver tu reserva, visitas, fotos y facturación, y para añadir grama o carro cuando quieras. Tus datos ya están en ella.')) +
            pillButton(d.activate_url, L('Activate my account', 'Activar mi cuenta'))
          : btn('View my reservation', 'Ver mi reserva'));
      break;
    case '02a': case '02b': {
      const a = kind === '02a';
      heroHtml = heroFor(kind, lang, a ? L('More life. Less chores.', 'Más vida. Menos tareas.') : L('Your time. Your Tidy.', 'Tu tiempo. Tu Tidy.'));
      body = sub(L('Your Tidy price is saved', 'Tu precio Tidy está guardado')) +
        text(a ? L('Your personalized price is ready whenever you are. Pick up where you left off and reserve your home for $0 today.', 'Tu precio personalizado está listo cuando tú lo estés. Continúa donde lo dejaste y reserva tu hogar por $0 hoy.')
          : L('A little more time for the things you love. Your saved plan is waiting. Finish your reservation with no card needed today.', 'Más tiempo para lo que disfrutas. Tu plan guardado te espera. Completa tu reserva sin tarjeta y sin pagar hoy.')) +
        (d.price ? amount(v('price'), L('Your saved monthly price', 'Tu precio mensual guardado'), 'receipt-text') : '') +
        P([...(d.plan ? [{ label: L('Your plan', 'Tu plan'), value: v('plan') }] : []), { label: L('Due today', 'Pago hoy'), value: '$0' }]) +
        strip([['lock', L('No card today', 'Sin tarjeta hoy')], ['calendar-check', L('Choose your plan', 'Elige tu plan')], ['circle-check', L('Reserve for $0', 'Reserva por $0')]]) +
        (a ? btn('See my saved price', 'Ver mi precio') : btn('Finish my reservation', 'Completar mi reserva'));
      break;
    }
    case '03':
      heroHtml = heroFor('03', lang, L("Let's make it official.", '¡Todo casi listo!'));
      body = sub(L('Confirm your Tidy day and add your card', 'Confirma tu día y agrega tu tarjeta')) +
        datePanel(v('mon'), v('day'), L('Arrival window', 'Horario de llegada'), v('window'), svc()) +
        text(L("You're nearly ready for your first visit. Confirm your arrival window and securely add your payment method. Nothing is charged until after the visit.", 'Ya casi es hora de tu primera visita. Confirma el horario y agrega tu método de pago de forma segura. No se cobrará nada hasta después de la visita.')) +
        notice('lock', L('Secure payment', 'Pago seguro'), L('No charge until after your visit.', 'Sin cobro hasta después de tu visita.')) +
        note +
        btn('Confirm and add card', 'Confirmar y agregar tarjeta') +
        notice('user', L('Your Tidy account', 'Tu cuenta Tidy'), L('Visits, photo reports, plan and billing in one place: jointidy.co/login', 'Visitas, fotos, plan y facturación en un solo lugar: jointidy.co/login'));
      break;
    case '04':
      heroHtml = heroFor('04', lang, L("Let's get it right.", 'Ajustemos tu plan.'));
      body = sub(L('Please review your size and price', 'Revisa el tamaño y precio')) +
        text(L('We measured your property and found a different size than the one selected. Review the updated plan and approve the new price before we proceed.', 'Al medir tu propiedad encontramos un tamaño diferente al seleccionado. Revisa el plan actualizado y aprueba el nuevo precio antes de continuar.')) +
        money2(v('old_price'), v('new_price'), [L('Previous / mo', 'Anterior / mes'), L('Updated / mo', 'Nuevo / mes')]) +
        P([{ label: L('Selected size', 'Tamaño elegido'), value: v('old_size') }, { label: L('Measured size', 'Tamaño medido'), value: v('new_size') }]) +
        btn('Review updated price', 'Revisar precio actualizado');
      break;
    case '05':
      top = 24;
      body = label(L('Your membership', 'Tu membresía'), 16) +
        headArt(`head-05-${lang}.png`, 528, 157, L('All taken care of.', 'Todo resuelto.'), 24) +
        text(L('Know exactly what to expect. Your service details are available anytime in your member center.', 'Conoce exactamente qué puedes esperar. Los detalles de tus servicios están siempre disponibles en tu centro de miembros.')) +
        (d.home !== 'no' ? serviceRow('svc-home.jpg', 'house', L('HOME', 'CASA'), L('Rooms, surfaces & floors', 'Cuartos, superficies y pisos')) : '') +
        (d.lawn !== 'no' ? serviceRow('svc-lawn.jpg', 'leaf', L('LAWN', 'GRAMA'), L('Mow, edge, trim & blow', 'Corte, bordes y soplado')) : '') +
        (d.car !== 'no' ? serviceRow('svc-car.jpg', 'car-front', L('CAR', 'CARRO'), L('Maintenance washes, inside & out', 'Lavado de mantenimiento interior y exterior')) : '') +
        P([{ icon: 'circle-check', label: L('Not included', 'No incluye'), value: v('not_included', L('Exterior windows, pressure washing, hedge trimming', 'Ventanas exteriores, lavado a presión, corte de setos')) }], true) +
        btn('View full service scope', 'Ver todos los detalles');
      break;
    case '06':
      heroHtml = heroFor('06', lang, L('Meet your Pro.', 'Conoce a tu Pro.'));
      body = sub(L('Your home’s own team.', 'El equipo de tu hogar.')) +
        text(L('Your regular Tidy Pro is ready to take care of your home. Get to know your Pro before the first visit.', 'Tu Tidy Pro está listo para cuidar tu hogar. Conócelo antes de tu primera visita.')) +
        P([{ label: L('Assigned Pro', 'Pro asignado'), value: v('pro_name') }, { label: L('Service', 'Servicio'), value: svc() }]) +
        strip([['shield-check', L("Trained to Tidy's standard", 'Entrenado con el estándar Tidy')], ['user', L('Your Tidy Pro', 'Tu Tidy Pro')], ['camera', L('Photo reports', 'Informes de fotos')]]) +
        btn('View Pro profile', 'Ver perfil de mi Pro');
      break;
    case '07':
      heroHtml = heroFor('07', lang, L('See you tomorrow!', '¡Nos vemos mañana!'));
      body = datePanel(v('mon'), v('day'), L('Arrival window', 'Horario de llegada'), v('window'), svc()) +
        text(L("We're looking forward to seeing you tomorrow. Please make sure your Pro can access the service area during your arrival window.", 'Nos vemos mañana. Asegúrate de que tu Pro pueda acceder al área de servicio durante el horario de llegada.')) +
        btn('View visit details', 'Ver detalles de mi visita') +
        notice('user', L('Your Tidy account', 'Tu cuenta Tidy'), L('Visits, photo reports, plan and billing in one place: jointidy.co/login', 'Visitas, fotos, plan y facturación en un solo lugar: jointidy.co/login'));
      break;
    case '08a': case '08b': case '08c': {
      const s = kind === '08a' ? 'home' : kind === '08b' ? 'lawn' : 'car';
      heroHtml = heroFor(kind, lang, s === 'home' ? L('All clean.', 'Todo limpio.') : s === 'lawn' ? L('Fresh cut.', 'Grama lista.') : L('Looking sharp.', '¡Qué brillo!'));
      body = label(L('Visit complete · ', 'Visita completa · ') + (s === 'home' ? L('Home', 'Casa') : s === 'lawn' ? L('Lawn', 'Grama') : L('Car', 'Carro')), 15) +
        sub(s === 'home' ? L('Your cleaning is complete', 'Tu limpieza está lista') : s === 'lawn' ? L('Your lawn care is complete', 'Tu grama está lista') : L('Your car care is complete', 'Tu carro está listo')) +
        text(s === 'home' ? L('Your home has been taken care of. Your visit photos are ready to review. Let us know how we did.', 'Tu hogar ya está atendido. Las fotos de tu visita están listas. Cuéntanos cómo nos fue.')
          : s === 'lawn' ? L("Your lawn is ready to enjoy. Review today's service photos and tell us how your visit went.", 'Tu grama está lista para disfrutar. Revisa las fotos del servicio de hoy y cuéntanos cómo nos fue.')
          : L('Your car care visit is complete. Review the photos and share your feedback with us.', 'Tu servicio de carro está completo. Revisa las fotos y comparte tus comentarios con nosotros.')) +
        photoReport(d.photo && /^https:\/\//.test(d.photo) ? d.photo : `rep-${s}.jpg`, L('Photo report', 'Informe de fotos'), L('Your results are ready.', 'Tus resultados están listos.')) +
        btn('View photo report & rate', 'Ver fotos y calificar') +
        notice('user', L('Your Tidy account', 'Tu cuenta Tidy'), L('Visits, photo reports, plan and billing in one place: jointidy.co/login', 'Visitas, fotos, plan y facturación en un solo lugar: jointidy.co/login')) +
        // Subtle referral link (owner rule Dec 24 2026): after the member has experienced Tidy, one quiet line.
        (d.referral_link && /^https:\/\/jointidy\.co\/r\//.test(d.referral_link)
          ? raw(`<tr><td class="px" style="padding:0 36px 28px 36px;font-family:Montserrat,'Helvetica Neue',Helvetica,Arial,sans-serif;font-weight:500;font-size:13px;line-height:19px;color:#5B6B8C;">${L('Know a neighbor who would love Tidy?', '¿Conoces a un vecino a quien le encantaría Tidy?')} <a href="${d.referral_link}" style="color:#1D5FD6;text-decoration:underline">${L('Share your link', 'Comparte tu enlace')}</a> ${L('and you each get $50.', 'y cada uno recibe $50.')}</td></tr>`)
          : '');
      break;
    }
    case '09': {
      const credit = d.credit;
      body = plain(L('Your Tidy receipt', 'Tu recibo de Tidy'), L('Payment receipt', 'Recibo de pago'), 43) +
        amount(v('total', '—'), L('Total paid', 'Total pagado'), 'receipt-text', 'sky') +
        (credit ? notice('gift', L(`${credit} first-month credit`, `Crédito de ${credit}`), L('Applied to your first payment.', 'Aplicado a tu primer pago.')) : '') +
        P([
          { label: L('Monthly membership', 'Membresía mensual'), value: v('subtotal', v('total')) },
          ...(credit ? [{ label: L('First-month credit', 'Crédito del primer mes'), value: `−${credit}` }] : []),
          { label: L('Total paid', 'Total pagado'), value: v('total') },
          ...(d.card ? [{ label: L('Payment method', 'Método de pago'), value: v('card') }] : []),
        ], true) +
        text(credit ? L('Thank you for your payment. Your first-month member credit has been applied.', 'Gracias por tu pago. Se aplicó el crédito de miembro de tu primer mes.') : L('Thank you for your payment.', 'Gracias por tu pago.')) +
        btn('View full receipt', 'Ver recibo completo');
      break;
    }
    case '10': {
      const links = (d.rate_links ?? '').split('|').filter(Boolean);
      // Lawn and car visits get their own service photo under the same headline (owner rule: the right photo per service).
      const svc = d.service === 'lawn' || d.service === 'car' || d.service === 'detailing' ? (d.service === 'lawn' ? 'lawn' : 'car') : null;
      heroHtml = svc
        ? hero(`hero-10-${lang}-${svc}.jpg`, HERO_H[`10-${lang}`], L('How did we do?', '¿Cómo nos fue?'), AFTER[HERO_TYPE['10']])
        : heroFor('10', lang, L('How did we do?', '¿Cómo nos fue?'));
      body = text(L('Your feedback helps us deliver the experience you deserve, every time. How did we do?', 'Tu opinión nos ayuda a darte el servicio que mereces en cada visita. ¿Cómo nos fue?')) +
        stars(links.length ? links : [1, 2, 3, 4, 5].map(() => url), L('Needs improvement', 'Debe mejorar'), L('Excellent', 'Excelente')) +
        // The button opens the star picker; it must never record a rating by itself (a 5-star link here inflated
        // ratings and skipped the low-rating hold on the first charge).
        btn('Rate my visit', 'Calificar mi visita', (links[0] ?? url).replace(/([?&])s=\d(&|$)/, (_m, a, b) => (b ? a : '')));
      break;
    }
    case '11a':
      heroHtml = heroFor('11a', lang, L('Love your Tidy?', '¿Te encanta Tidy?'));
      body = sub(L('Enjoying your Tidy membership?', '¿Disfrutas tu membresía Tidy?')) +
        text(L("We'd love to hear what Tidy has made possible for you. Share your experience in a quick review.", 'Nos encantaría saber cómo Tidy ha mejorado tu día a día. Comparte tu experiencia en una breve reseña.')) +
        notice('heart', L('A little feedback goes a long way.', 'Tu opinión hace la diferencia.'), L('Tell us about your Tidy experience.', 'Cuéntanos tu experiencia con Tidy.')) +
        btn('Leave a review', 'Dejar una reseña');
      break;
    case '11b':
      heroHtml = heroFor('11b', lang, L('Good neighbors.', 'Buenos vecinos.'));
      body = sub(L('Would you recommend Tidy on Nextdoor?', '¿Recomendarías Tidy en Nextdoor?')) +
        text(L('Help your neighbors discover a simpler way to care for their homes. Share your experience on Nextdoor.', 'Ayuda a tus vecinos a descubrir una forma más sencilla de cuidar sus hogares. Comparte tu experiencia en Nextdoor.')) +
        notice('users', L('Your neighborhood matters.', 'Tu comunidad importa.'), L('Recommend Tidy on Nextdoor.', 'Recomienda Tidy en Nextdoor.')) +
        btn('Recommend on Nextdoor', 'Recomendar en Nextdoor');
      break;
    case '12':
      heroHtml = heroFor('12', lang, L('Good things are better shared.', 'Lo bueno es para compartir.'));
      body = sub(L('Give. Get. Repeat.', 'Regala. Recibe.')) +
        money2('$50', '$50', [L('GIVE', 'REGALA'), L('GET', 'RECIBE')]) +
        text(L("Give a neighbor $50 toward their first month. Once their first visit is complete and eligible, you'll receive $50 in member credit too.", 'Regala a un vecino $50 para su primer mes. Cuando complete su primera visita elegible, tú también recibirás $50 de crédito de miembro.')) +
        steps([['users', L('Share with a neighbor', 'Comparte con un vecino'), L('Send your personal referral link.', 'Envía tu enlace de referido.')], ['gift', L('First visit complete', 'Primera visita completa'), L('Earn your credit after their first eligible visit.', 'Recibe tu crédito después de su primera visita elegible.')]]) +
        btn('Share my referral', 'Compartir mi referido');
      break;
    case '13':
      heroHtml = heroFor('13', lang, L('Good karma.', '¡Buenas noticias!'));
      body = amount(v('amount', '$50'), L('Referral credit earned', 'Crédito por referido ganado'), 'gift') +
        sub(L("Your friend's first visit is done", 'Tu amigo completó su primera visita')) +
        text(L(`Good things are better shared. Your ${v('amount', '$50')} referral credit is now available in your member center.`, `Lo bueno se comparte. Tu crédito de ${v('amount', '$50')} por referido ya está disponible en tu centro de miembros.`)) +
        btn('View my credit', 'Ver mi crédito');
      break;
    case '14': {
      const month = Number(v('month', '0'));
      const visits = (v('visits') || '').split('|').filter(Boolean).map((x) => x.split('~'));
      heroHtml = heroFor('14', lang, es ? `¡Hola, ${MONTHS.es[month] ?? ''}!` : `Hello, ${MONTHS.en[month] ?? ''}!`, month);
      body = sub(L('Your month with Tidy', 'Tu mes con Tidy')) +
        text(L("Your upcoming visits are ready. We've also included your monthly complimentary add-on. See what's planned for your home.", 'Tus próximas visitas están listas. También incluimos tu servicio adicional de cortesía del mes. Consulta lo que tenemos preparado para tu hogar.')) +
        visits.map(([day, s]) => scheduleRow(day, /lawn|grama/i.test(s) ? 'leaf' : /car/i.test(s) ? 'car-front' : 'house', s)).join('') +
        (visits.length ? gap(13) : '') +
        (d.gift ? notice('gift', L('Your free add-on', 'Tu servicio adicional gratis'), L('Ready to view in your member center.', 'Disponible en tu centro de miembros.')) : '') +
        btn('View my monthly schedule', 'Ver mi calendario');
      break;
    }
    case '15a': case '15b': case '15c': case '15d': case '15e': case '15f': {
      const ic = ({ '15a': 'calendar-check', '15b': 'cloud-drizzle', '15c': 'lock', '15d': 'info', '15e': 'clock', '15f': 'receipt-text' } as const)[kind];
      const copy = {
        '15a': L("We've updated your visit schedule. Please review your new date and arrival window. We appreciate your flexibility.", 'Actualizamos el horario de tu visita. Revisa la nueva fecha y ventana de llegada. Gracias por tu flexibilidad.'),
        '15b': L("Due to weather conditions, we've moved your outdoor visit. We'll keep you updated as we confirm your next available window.", 'Debido al clima, cambiamos tu visita al aire libre. Te mantendremos al tanto mientras confirmamos el próximo horario disponible.'),
        '15c': L("Your Pro couldn't access the service area today. Please confirm the access instructions so we can coordinate your next visit.", 'Tu Pro no pudo acceder al área de servicio hoy. Confirma las instrucciones de acceso para coordinar tu próxima visita.'),
        '15d': L("We're sorry we couldn't complete your scheduled visit. Please review your visit status and available next steps.", 'Lamentamos no haber podido completar tu visita programada. Revisa el estado de tu visita y los próximos pasos disponibles.'),
        '15e': L('We apologize for missing your scheduled visit. Tidy Customer Care is coordinating the next steps and will keep you informed.', 'Te pedimos disculpas por no realizar tu visita programada. Atención al Cliente de Tidy está coordinando los próximos pasos y te mantendrá informado.'),
        '15f': L('Your Pro identified a difference in the requested service. Review the details before confirming any changes to your plan.', 'Tu Pro identificó una diferencia en el servicio solicitado. Revisa los detalles antes de confirmar cualquier cambio en tu plan.'),
      }[kind];
      const rows: Record<string, InfoRow[]> = {
        '15a': [...(d.old_date ? [{ label: L('Previous date', 'Fecha anterior'), value: v('old_date') }] : []), { label: L('New date', 'Nueva fecha'), value: v('new_date') }, ...(d.window ? [{ label: L('Arrival window', 'Horario de llegada'), value: v('window') }] : [])],
        '15b': [{ label: L('Affected service', 'Servicio afectado'), value: svc(v('service', L('Lawn care', 'Cuidado de grama'))) }, { label: L('Next visit', 'Próxima visita'), value: v('new_date', L('Pending confirmation', 'Pendiente de confirmación')) }],
        '15c': [{ label: L('Visit', 'Visita'), value: v('date') }, { label: L('Action needed', 'Acción requerida'), value: L('Confirm access instructions', 'Confirma instrucciones de acceso') }],
        '15d': [{ label: L('Affected visit', 'Visita afectada'), value: v('date') }, { label: L('Status', 'Estado'), value: L('Canceled', 'Cancelada') }],
        '15e': [{ label: L('Affected visit', 'Visita afectada'), value: v('date') }, { label: L('Status', 'Estado'), value: L('Customer Care follow-up', 'Seguimiento de Atención al Cliente') }],
        '15f': [{ label: L('Status', 'Estado'), value: L('Review required', 'Revisión requerida') }, { label: L('Next step', 'Próximo paso'), value: L('Approve any changes', 'Aprueba los cambios') }],
      };
      const btns: Record<string, [string, string]> = { '15a': ['View updated visit', 'Ver visita actualizada'], '15b': ['View visit status', 'Ver estado de mi visita'], '15c': ['Update access details', 'Actualizar instrucciones'], '15d': ['View visit status', 'Ver estado de mi visita'], '15e': ['View visit status', 'Ver estado de mi visita'], '15f': ['Review service details', 'Revisar detalles del servicio'] };
      heroHtml = heroFor(kind, lang, '');
      body = status(ic, L(...V3_SUBJECTS[kind])) + text(copy) + P(rows[kind]) + btn(...btns[kind]);
      break;
    }
    case '16a':
      top = 32;
      body = status('credit-card', L("Your payment didn't go through", 'No se pudo procesar tu pago')) +
        text(L("We couldn't process your latest payment. Please securely update your payment method in your member center.", 'No pudimos procesar tu último pago. Actualiza tu método de pago de forma segura en tu centro de miembros.')) +
        P([...(d.amount ? [{ label: L('Amount due', 'Saldo pendiente'), value: v('amount') }] : []), ...(d.card ? [{ label: L('Payment method', 'Método de pago'), value: v('card') }] : []), { label: L('Status', 'Estado'), value: L('Action needed', 'Acción requerida') }]) +
        btn('Update payment method', 'Actualizar método de pago');
      break;
    case '16b':
      top = 32;
      body = status('circle-check', L('Your payment is all set', 'Tu pago está al día')) +
        text(L('Thank you. Your payment has been processed successfully. You can view your updated account and receipt anytime.', 'Gracias. Tu pago se procesó correctamente. Puedes consultar tu cuenta actualizada y tu recibo en cualquier momento.')) +
        (d.amount ? amount(v('amount'), L('Payment received', 'Pago recibido'), 'receipt-text', 'sky') : '') +
        P([{ label: L('Payment status', 'Estado del pago'), value: L('Paid', 'Pagado') }], true) +
        btn('View my account', 'Ver mi cuenta');
      break;
    case '16c':
      top = 32;
      body = status('credit-card', L('Your card expires soon', 'Tu tarjeta vence pronto')) +
        text(L('Your saved payment card is expiring soon. Update your card to keep your membership running smoothly.', 'Tu tarjeta guardada vence pronto. Actualízala para mantener tu membresía al día.')) +
        (d.card || d.expiry ? P([...(d.card ? [{ label: L('Saved card', 'Tarjeta guardada'), value: v('card') }] : []), ...(d.expiry ? [{ label: L('Expiration', 'Vencimiento'), value: v('expiry') }] : [])]) : '') +
        btn('Update my card', 'Actualizar mi tarjeta');
      break;
    case '17a': case '17b': {
      const a = kind === '17a';
      heroHtml = heroFor(kind, lang, '');
      body = plain(a ? L('Your Tidy plan is paused', 'Tu plan Tidy está en pausa') : L('Sorry to see you go', 'Lamentamos verte partir'), a ? L('Membership update', 'Actualización de membresía') : L('Membership canceled', 'Membresía cancelada'), 42) +
        text(a ? L("Your membership is paused. Whenever you're ready, you can review your plan and choose your next step in the member center.", 'Tu membresía está en pausa. Cuando estés listo, revisa tu plan y elige el próximo paso en el centro de miembros.')
          : L("Thank you for trusting Tidy with your home. Your membership has been canceled. We'll be here if you need us again.", 'Gracias por confiarle tu hogar a Tidy. Tu membresía ha sido cancelada. Aquí estaremos si nos necesitas de nuevo.')) +
        P([{ label: L('Membership status', 'Estado de membresía'), value: a ? L('Paused', 'En pausa') : L('Canceled', 'Cancelada') }]) +
        (a ? btn('Manage my membership', 'Administrar mi membresía') : btn('View my account', 'Ver mi cuenta'));
      break;
    }
    case '17c': case '17d': case '17e': case '17f': {
      const plans = `${S}/founding`;
      const tri = strip([['house', L('House', 'Casa')], ['leaf', L('Lawn', 'Grama')], ['car-front', L('Car', 'Carro')]]);
      const c = {
        '17c': [L('Take back your time.', 'Recupera tu tiempo.'), L('Your home deserves a little more care, and you deserve a little more time. See what returning to Tidy could look like.', 'Tu hogar merece un poco más de cuidado y tú mereces un poco más de tiempo. Descubre cómo sería regresar a Tidy.'), 'Explore my options', 'Ver mis opciones'],
        '17d': [L('Home. Handled.', 'Tu hogar. Resuelto.'), L("It's been a while. Whenever you're ready for one membership to handle your recurring home needs, we're here.", 'Ha pasado un tiempo. Cuando quieras una sola membresía para cuidar tu hogar, aquí estaremos.'), 'See current plans', 'Ver planes actuales'],
        '17e': [L('Still thinking?', '¿Aún lo piensas?'), L("There's a simpler way to take care of your home. Explore your options whenever the time feels right.", 'Hay una forma más sencilla de cuidar tu hogar. Explora tus opciones cuando sea el momento indicado.'), 'See my options', 'Ver mis opciones'],
        '17f': [L('More life. Less chores.', 'Más vida. Menos tareas.'), L('Take the next step toward a home you can enjoy more. See the plans available for your address today.', 'Da el próximo paso para disfrutar más de tu hogar. Consulta los planes disponibles para tu dirección hoy.'), 'See current plans', 'Ver planes actuales'],
      }[kind];
      heroHtml = heroFor(kind, lang, c[0]);
      body = sub(L(...V3_SUBJECTS[kind])) + text(c[1]) + tri + btn(c[2], c[3], d.url ?? plans);
      break;
    }
    case '18a': case '18b':
      heroHtml = heroFor(kind, lang, kind === '18a' ? L('3 Months together.', '3 Meses juntos.') : L('6 Months together.', '6 Meses juntos.'));
      body = sub(L('Thank you for having Tidy.', 'Gracias por tener Tidy.')) +
        text(kind === '18a' ? L("Thank you for making Tidy part of your home. Here's to three months of more time for what matters most.", 'Gracias por hacer a Tidy parte de tu hogar. Celebramos tres meses de más tiempo para lo que realmente importa.')
          : L("Six months of caring for your home, together. Thank you for being part of Tidy. We're proud to be your home's own team.", 'Seis meses cuidando tu hogar juntos. Gracias por ser parte de Tidy. Nos enorgullece ser el equipo de tu hogar.')) +
        btn('View my membership', 'Ver mi membresía');
      break;
  }
  if (d.extra_html) body = body.replace(/(<tr><td class="px"[^>]*><a href="[^"]*" style="display:block;text-decoration:none"><img src="[^"]*btn-[^"]*"[\s\S]*?<\/tr>)$/, `${row(raw(d.extra_html).raw, 26)}$1`);
  return { subject, html: frame({ lang, title: subject, preview: v('preview', subject), hero: heroHtml, body, owner, top }) };
}
