/**
 * The 36 owner-approved V3 email layouts (Tidy Email Mockups V3, EN + ES, Dec 22 2026).
 * Copy is the mockup copy; live values (name, price, dates) come from `d`.
 */
import { row, button, callout, dateCard, eyebrow, frame, h1, h2, iconTriple, infoRows, noticeTitle, p, pairCard, photo, photoReport, raw, scheduleRow, serviceTile, statCard, stars, steps, type Lang } from './email-v3.ts';

export type V3Kind = '00' | '01' | '02a' | '02b' | '03' | '04' | '05' | '06' | '07' | '08a' | '08b' | '08c' | '09' | '10' | '11a' | '11b' | '12' | '13' | '14' | '15a' | '15b' | '15c' | '15d' | '15e' | '15f' | '16a' | '16b' | '16c' | '17a' | '17b' | '17c' | '17d' | '17e' | '17f' | '18a' | '18b';
export type V3Data = Partial<Record<string, string>>;

/** Hero art: width 420, natural heights from the mockups. */
const HERO_H: Record<string, number> = { '01': 381, '02a': 287, '02b': 289, '03': 364, '04': 263, '06': 330, '07': 259, '08a': 287, '08b': 287, '08c': 287, '10': 267, '11a': 364, '11b': 364, '12': 409, '13': 277, '14': 364, '17c': 364, '17d': 315, '17e': 363, '17f': 315, '18a': 315, '18b': 315 };
const HERO_H_ES: Record<string, number> = { '11a': 354, '12': 426 };
const MONTHS = { en: ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'], es: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'] };
const hero = (k: string, lang: Lang, alt: string, month?: number) => {
  const h = (lang === 'es' ? HERO_H_ES[k] : undefined) ?? HERO_H[k];
  const file = k === '14' && month != null && month !== 0 ? `hero-14-${lang}-${month + 1}.jpg` : `hero-${k}-${lang}.jpg`;
  return photo(file, 420, h, alt);
};
const strip = (f: 'house' | 'door' | 'aerial') => photo(`strip-${f}.jpg`, 420, f === 'aerial' ? 169 : f === 'door' ? 105 : 106, '');

export const V3_SUBJECTS: Record<V3Kind, [string, string]> = {
  '00': ['New booking', 'Nueva reserva'], '01': ["You're booked with Tidy", 'Ya estás reservado con Tidy'],
  '02a': ['Your Tidy price is saved', 'Tu precio Tidy está guardado'], '02b': ['Your Tidy price is saved', 'Tu precio Tidy está guardado'],
  '03': ['Confirm your Tidy day and add your card', 'Confirma tu día y agrega tu tarjeta'], '04': ['Please review your size and price', 'Revisa el tamaño y precio'],
  '05': ['What your Tidy plan includes', 'Lo que incluye tu plan Tidy'], '06': ['Meet your Tidy Pro', 'Conoce a tu Pro de Tidy'],
  '07': ['Your Tidy visit is tomorrow', 'Tu visita de Tidy es mañana'], '08a': ['Your cleaning is complete', 'Tu limpieza está lista'],
  '08b': ['Your lawn care is complete', 'Tu grama está lista'], '08c': ['Your car care is complete', 'Tu carro está listo'],
  '09': ['Your Tidy receipt', 'Tu recibo de Tidy'], '10': ['How was your Tidy visit?', '¿Cómo estuvo tu visita de Tidy?'],
  '11a': ['Enjoying your Tidy membership?', '¿Disfrutas tu membresía Tidy?'], '11b': ['Would you recommend Tidy on Nextdoor?', '¿Recomendarías Tidy en Nextdoor?'],
  '12': ["Know a neighbor who'd love Tidy?", '¿Conoces a un vecino al que le encantaría Tidy?'], '13': ["Your friend's first visit is done", 'Tu amigo completó su primera visita'],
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

/** Every button label used, for the asset builder. */
export const V3_BUTTONS: Record<Lang, string[]> = {
  en: ['View booking', 'View my reservation', 'See my saved price', 'Finish my reservation', 'Confirm and add card', 'Review updated price', 'View full service scope', 'View Pro profile', 'View visit details', 'View photo report & rate', 'View full receipt', 'Rate my visit', 'Leave a review', 'Recommend on Nextdoor', 'Share my referral', 'View my credit', 'View my monthly schedule', 'View updated visit', 'View visit status', 'Update access details', 'Review service details', 'Update payment method', 'View my account', 'Update my card', 'Manage my membership', 'Explore my options', 'See current plans', 'See my options', 'View my membership', 'Book my Tidy', 'View my plan', 'Call Tidy'],
  es: ['Ver reserva', 'Ver mi reserva', 'Ver mi precio', 'Completar mi reserva', 'Confirmar y agregar tarjeta', 'Revisar precio actualizado', 'Ver todos los detalles', 'Ver perfil de mi Pro', 'Ver detalles de mi visita', 'Ver fotos y calificar', 'Ver recibo completo', 'Calificar mi visita', 'Dejar una reseña', 'Recomendar en Nextdoor', 'Compartir mi referido', 'Ver mi crédito', 'Ver mi calendario', 'Ver visita actualizada', 'Ver estado de mi visita', 'Actualizar instrucciones', 'Revisar detalles del servicio', 'Actualizar método de pago', 'Ver mi cuenta', 'Actualizar mi tarjeta', 'Administrar mi membresía', 'Ver mis opciones', 'Ver planes actuales', 'Reserva mi Tidy', 'Ver mi plan', 'Llamar a Tidy'],
};

const S = 'https://jointidy.co';
export interface V3Render { html: string; subject: string }

/** Build one V3 email. `d` holds live values; anything missing falls back to a neutral line, never sample data. */
export function renderV3(kind: V3Kind, lang: Lang, d: V3Data = {}): V3Render {
  const es = lang === 'es', L = (en: string, sp: string) => (es ? sp : en);
  const v = (k: string, fallback = '') => d[k] ?? fallback;
  const url = v('url', `${S}/account`);
  const btn = (en: string, sp: string, u = url) => button(u, L(en, sp), lang);
  const svcName = (s = v('service')) => s || L('Your visit', 'Tu visita');
  const subject = v('subject') || L(...V3_SUBJECTS[kind]);
  let heroHtml = '', body = '', owner = false;
  switch (kind) {
    case '00': owner = true;
      body = eyebrow(L('Operations · Justin only', 'Operaciones · Solo Justin')) + h1(L('New booking.', 'Nueva reserva.')) +
        p(L('A new home has reserved its Tidy plan. Review the booking and contact the member to confirm the first visit.', 'Un nuevo hogar reservó su plan Tidy. Revisa la reserva y contacta al miembro para confirmar la primera visita.'), 10) +
        infoRows([{ icon: 'user', label: L('Customer', 'Cliente'), value: v('customer') }, { icon: 'house', label: L('Services', 'Servicios'), value: v('plan') }, { icon: 'map-pin', label: 'ZIP', value: v('zip') }, { icon: 'receipt-text', label: L('Monthly price', 'Precio mensual'), value: v('price') }, { icon: 'receipt-text', label: L('Paid today', 'Pago hoy'), value: '$0' }]) +
        (d.note_html ? row(d.note_html, '14px 26px 0') : '') +
        btn('View booking', 'Ver reserva');
      break;
    case '01':
      heroHtml = hero('01', lang, L("You're booked!", '¡Ya estás reservado!'));
      body = h2(v('first') ? L(`Welcome to Tidy, ${v('first')}.`, `¡Bienvenida a Tidy, ${v('first')}!`) : L('Welcome to Tidy.', '¡Bienvenido a Tidy!'), 14) +
        p(L('Your plan and price are reserved. Tidy Customer Care will contact you to confirm your first visit day.', 'Tu plan y precio están reservados. Atención al Cliente de Tidy te contactará para confirmar el día de tu primera visita.')) +
        statCard('$0', L('Due today. No card needed.', 'Pago hoy. Sin tarjeta.'), 'shield-check') +
        infoRows([{ icon: 'house', label: L('Reserved plan', 'Plan reservado'), value: v('plan') }, ...(d.price ? [{ icon: 'receipt-text' as const, label: L('Monthly price', 'Precio mensual'), value: v('price') }] : [])], { outline: true }) +
        (d.note ? p(d.note, 14) : '') +
        h2(L('What happens next?', '¿Qué sigue?'), 22) +
        steps([{ disc: 'step-done.png', title: L('Reservation confirmed', 'Reserva confirmada'), sub: L('Your plan and price are saved.', 'Tu plan y precio están guardados.') }, { disc: 'step-cal.png', title: L('Next: your first visit', 'Siguiente: tu primera visita'), sub: L('Customer Care will confirm the day.', 'Atención al Cliente confirmará el día.') }]) +
        btn('View my reservation', 'Ver mi reserva');
      break;
    case '02a': case '02b': {
      const a = kind === '02a';
      heroHtml = hero(kind, lang, a ? L('More life. Less chores.', 'Más vida. Menos tareas.') : L('Your time. Your Tidy.', 'Tu tiempo. Tu Tidy.'));
      body = h2(L('Your Tidy price is saved', 'Tu precio Tidy está guardado'), 22) +
        p(a ? L('Your personalized price is ready whenever you are. Pick up where you left off and reserve your home for $0 today.', 'Tu precio personalizado está listo cuando tú lo estés. Continúa donde lo dejaste y reserva tu hogar por $0 hoy.')
          : L('A little more time for the things you love. Your saved plan is waiting. Finish your reservation with no card needed today.', 'Más tiempo para lo que disfrutas. Tu plan guardado te espera. Completa tu reserva sin tarjeta y sin pagar hoy.')) +
        statCard(v('price', '$—'), L('Your saved monthly price', 'Tu precio mensual guardado'), 'receipt-text') +
        infoRows([{ icon: 'house', label: L('Your plan', 'Tu plan'), value: v('plan') }, { icon: es ? 'receipt-text' : 'circle-check', label: L('Due today', 'Pago hoy'), value: '$0' }]) +
        iconTriple([{ icon: 'lock', label: L('No card today', 'Sin tarjeta hoy') }, { icon: 'calendar-check', label: L('Choose your plan', 'Elige tu plan') }, { icon: 'circle-check', label: L('Reserve for $0', 'Reserva por $0') }]) +
        (a ? btn('See my saved price', 'Ver mi precio') : btn('Finish my reservation', 'Completar mi reserva'));
      break;
    }
    case '03':
      heroHtml = hero('03', lang, L("Let's make it official.", '¡Todo casi listo!'));
      body = h2(L('Confirm your Tidy day and add your card', 'Confirma tu día y agrega tu tarjeta'), 12) +
        dateCard(v('mon', ''), v('day', ''), L('Arrival window', 'Horario de llegada'), v('window', ''), svcName(), 14) +
        p(L("You're nearly ready for your first visit. Confirm your arrival window and securely add your payment method. Nothing is charged until after the visit.", 'Ya casi es hora de tu primera visita. Confirma el horario y agrega tu método de pago de forma segura. No se cobrará nada hasta después de la visita.'), 22) +
        callout('dot-lock.png', L('Secure payment', 'Pago seguro'), L('No charge until after your visit.', 'Sin cobro hasta después de tu visita.')) +
        (d.note ? p(d.note, 14) : '') +
        btn('Confirm and add card', 'Confirmar y agregar tarjeta');
      break;
    case '04':
      heroHtml = hero('04', lang, L("Let's get it right.", 'Ajustemos tu plan.'));
      body = h2(L('Please review your size and price', 'Revisa el tamaño y precio'), 18) +
        p(L('We measured your property and found a different size than the one selected. Review the updated plan and approve the new price before we proceed.', 'Al medir tu propiedad encontramos un tamaño diferente al seleccionado. Revisa el plan actualizado y aprueba el nuevo precio antes de continuar.')) +
        pairCard({ label: L('Previous / mo', 'Anterior / mes'), value: v('old_price') }, { label: L('Updated / mo', 'Nuevo / mes'), value: v('new_price') }) +
        infoRows([{ icon: 'circle-check', label: L('Selected size', 'Tamaño elegido'), value: v('old_size') }, { icon: 'circle-check', label: L('Measured size', 'Tamaño medido'), value: v('new_size') }]) +
        btn('Review updated price', 'Revisar precio actualizado');
      break;
    case '05':
      body = eyebrow(L('Your membership', 'Tu membresía')) +
        `<tr><td style="padding:12px 26px 0"><img src="https://jointidy.co/email/v3/head-05-${lang}.png" width="370" height="${es ? 97 : 96}" alt="${L('All taken care of.', 'Todo resuelto.')}" style="display:block;border:0;width:370px;max-width:100%;height:auto"></td></tr>` +
        p(L('Know exactly what to expect. Your service details are available anytime in your member center.', 'Conoce exactamente qué puedes esperar. Los detalles de tus servicios están siempre disponibles en tu centro de miembros.'), 22) +
        (d.home !== 'no' ? serviceTile('thumb-home.jpg', 'house', L('HOME', 'CASA'), L('Rooms, surfaces & floors', 'Cuartos, superficies y pisos'), 20) : '') +
        (d.lawn !== 'no' ? serviceTile('thumb-lawn.jpg', 'leaf', L('LAWN', 'GRAMA'), L('Mow, edge, trim & blow', 'Corte, bordes y soplado')) : '') +
        (d.car !== 'no' ? serviceTile('thumb-car.jpg', 'car-front', L('CAR', 'CARRO'), L('Maintenance washes, inside & out', 'Lavado de mantenimiento interior y exterior')) : '') +
        infoRows([{ icon: 'circle-check', label: L('Not included', 'No incluye'), value: v('not_included', L('Exterior windows, pressure washing, hedge trimming', 'Ventanas exteriores, lavado a presión, corte de setos')) }], { outline: true, top: 10 }) +
        btn('View full service scope', 'Ver todos los detalles');
      break;
    case '06':
      heroHtml = hero('06', lang, L('Meet your pro.', 'Conoce a tu pro.'));
      body = h2(L('Your home’s own team.', 'El equipo de tu hogar.'), 22) +
        p(L('Your dedicated Tidy Pro is ready to take care of your home. Get to know your Pro before the first visit.', 'Tu Tidy Pro está listo para cuidar tu hogar. Conócelo antes de tu primera visita.')) +
        infoRows([{ icon: 'user', label: L('Assigned Pro', 'Pro asignado'), value: v('pro_name') }, { icon: 'house', label: L('Service', 'Servicio'), value: svcName() }]) +
        iconTriple([{ icon: 'shield-check', label: L('Background-checked', 'Antecedentes verificados') }, { icon: 'user', label: L('Your Tidy Pro', 'Tu Tidy Pro') }, { icon: 'camera', label: L('Photo reports', 'Informes de fotos') }]) +
        btn('View Pro profile', 'Ver perfil de mi Pro');
      break;
    case '07':
      heroHtml = hero('07', lang, L('See you tomorrow!', '¡Nos vemos mañana!'));
      body = dateCard(v('mon', ''), v('day', ''), L('Arrival window', 'Horario de llegada'), v('window', ''), svcName(), 22) +
        p(L("We're looking forward to seeing you tomorrow. Please make sure your Pro can access the service area during your arrival window.", 'Nos vemos mañana. Asegúrate de que tu Pro pueda acceder al área de servicio durante el horario de llegada.'), 18) +
        btn('View visit details', 'Ver detalles de mi visita');
      break;
    case '08a': case '08b': case '08c': {
      const s = kind === '08a' ? 'home' : kind === '08b' ? 'lawn' : 'car';
      heroHtml = hero(kind, lang, s === 'home' ? L('All clean.', 'Todo limpio.') : s === 'lawn' ? L('Fresh cut.', 'Grama lista.') : L('Looking sharp.', '¡Qué brillo!'));
      body = eyebrow(L('Visit complete · ', 'Visita completa · ') + (s === 'home' ? L('Home', 'Casa') : s === 'lawn' ? L('Lawn', 'Grama') : L('Car', 'Carro'))) +
        h2(s === 'home' ? L('Your cleaning is complete', 'Tu limpieza está lista') : s === 'lawn' ? L('Your lawn care is complete', 'Tu grama está lista') : L('Your car care is complete', 'Tu carro está listo'), 10) +
        p(s === 'home' ? L('Your home has been taken care of. Your visit photos are ready to review. Let us know how we did.', 'Tu hogar ya está atendido. Las fotos de tu visita están listas. Cuéntanos cómo nos fue.')
          : s === 'lawn' ? L("Your lawn is ready to enjoy. Review today's service photos and tell us how your visit went.", 'Tu grama está lista para disfrutar. Revisa las fotos del servicio de hoy y cuéntanos cómo nos fue.')
          : L('Your car care visit is complete. Review the photos and share your feedback with us.', 'Tu servicio de carro está completo. Revisa las fotos y comparte tus comentarios con nosotros.')) +
        photoReport(d.photo && /^https:\/\//.test(d.photo) ? d.photo : `rep-${s}.jpg`, L('Photo report', 'Informe de fotos'), L('Your results are ready.', 'Tus resultados están listos.')) +
        btn('View photo report & rate', 'Ver fotos y calificar');
      break;
    }
    case '09': {
      const credit = d.credit;
      body = eyebrow(L('Payment receipt', 'Recibo de pago')) + h1(L('Your Tidy receipt', 'Tu recibo de Tidy'), 30.5, 6) +
        statCard(v('total'), L('Total paid', 'Total pagado'), 'receipt-text', { tone: 'blue', size: 46, top: 14 }) +
        (credit ? callout('dot-gift.png', L(`${credit} first-month credit`, `Crédito de ${credit}`), L('Applied to your first payment.', 'Aplicado a tu primer pago.'), 18) : '') +
        infoRows([
          { icon: 'receipt-text', label: L('Monthly membership', 'Membresía mensual'), value: v('subtotal', v('total')) },
          ...(credit ? [{ icon: 'receipt-text' as const, label: L('First-month credit', 'Crédito del primer mes'), value: `–${credit}` }] : []),
          { icon: 'receipt-text', label: L('Total paid', 'Total pagado'), value: v('total') },
          ...(d.card ? [{ icon: 'credit-card' as const, label: L('Payment method', 'Método de pago'), value: v('card') }] : []),
        ], { outline: true, top: 18 }) +
        p(credit ? L('Thank you for your payment. Your first-month member credit has been applied.', 'Gracias por tu pago. Se aplicó el crédito de miembro de tu primer mes.') : L('Thank you for your payment.', 'Gracias por tu pago.'), 18) +
        btn('View full receipt', 'Ver recibo completo');
      break;
    }
    case '10':
      heroHtml = hero('10', lang, L('How did we do?', '¿Cómo nos fue?'));
      body = p(L('Your feedback helps us deliver the experience you deserve, every time. How did we do?', 'Tu opinión nos ayuda a darte el servicio que mereces en cada visita. ¿Cómo nos fue?'), 22) +
        stars((d.rate_links ?? '').split('|').filter(Boolean).length ? (d.rate_links as string).split('|') : [1, 2, 3, 4, 5].map(() => url), L('Needs improvement', 'Debe mejorar'), L('Excellent', 'Excelente')) +
        btn('Rate my visit', 'Calificar mi visita', (d.rate_links ?? '').split('|')[4] || url);
      break;
    case '11a':
      heroHtml = hero('11a', lang, L('Love your Tidy?', '¿Te encanta Tidy?'));
      body = h2(L('Enjoying your Tidy membership?', '¿Disfrutas tu membresía Tidy?'), 16) +
        p(L("We'd love to hear what Tidy has made possible for you. Share your experience in a quick review.", 'Nos encantaría saber cómo Tidy ha mejorado tu día a día. Comparte tu experiencia en una breve reseña.')) +
        callout('dot-heart.png', L('A little feedback goes a long way.', 'Tu opinión hace la diferencia.'), L('Tell us about your Tidy experience.', 'Cuéntanos tu experiencia con Tidy.')) +
        btn('Leave a review', 'Dejar una reseña');
      break;
    case '11b':
      heroHtml = hero('11b', lang, L('Good neighbors.', 'Buenos vecinos.'));
      body = h2(L('Would you recommend Tidy on Nextdoor?', '¿Recomendarías Tidy en Nextdoor?'), 16) +
        p(L('Help your neighbors discover a simpler way to care for their homes. Share your experience on Nextdoor.', 'Ayuda a tus vecinos a descubrir una forma más sencilla de cuidar sus hogares. Comparte tu experiencia en Nextdoor.')) +
        callout('dot-users.png', L('Your neighborhood matters.', 'Tu comunidad importa.'), L('Recommend Tidy on Nextdoor.', 'Recomienda Tidy en Nextdoor.')) +
        btn('Recommend on Nextdoor', 'Recomendar en Nextdoor');
      break;
    case '12':
      heroHtml = hero('12', lang, L('Good things are better shared.', 'Lo bueno es para compartir.'));
      body = h2(L('Give. Get. Repeat.', 'Regala. Recibe.'), 14) +
        pairCard({ label: L('Give', 'Regala'), value: '$50' }, { label: L('Get', 'Recibe'), value: '$50' }, 12, true) +
        p(L("Give a neighbor $50 toward their first month. Once their first visit is complete and eligible, you'll receive $50 in member credit too.", 'Regala a un vecino $50 para su primer mes. Cuando complete su primera visita elegible, tú también recibirás $50 de crédito de miembro.'), 18) +
        steps([{ disc: 'step-users.png', title: L('Share with a neighbor', 'Comparte con un vecino'), sub: L('Send your personal referral link.', 'Envía tu enlace de referido.') }, { disc: 'step-gift.png', title: L('First visit complete', 'Primera visita completa'), sub: L('Earn your credit after their first eligible visit.', 'Recibe tu crédito después de su primera visita elegible.') }], 20) +
        btn('Share my referral', 'Compartir mi referido');
      break;
    case '13':
      heroHtml = hero('13', lang, L('Good karma.', '¡Buenas noticias!'));
      body = statCard(v('amount', '$50'), L('Referral credit earned', 'Crédito por referido ganado'), 'gift', { top: 20 }) +
        h2(L("Your friend's first visit is done", 'Tu amigo completó su primera visita'), 18) +
        p(L(`Good things are better shared. Your ${v('amount', '$50')} referral credit is now available in your member center.`, `Lo bueno se comparte. Tu crédito de ${v('amount', '$50')} por referido ya está disponible en tu centro de miembros.`)) +
        btn('View my credit', 'Ver mi crédito');
      break;
    case '14': {
      const month = Number(v('month', '0'));
      const visits = (v('visits') || '').split('|').filter(Boolean).map((x) => x.split('~'));
      heroHtml = hero('14', lang, es ? `¡Hola, ${MONTHS.es[month]}!` : `Hello, ${MONTHS.en[month]}!`, month);
      body = h2(L('Your month with Tidy', 'Tu mes con Tidy'), 14) +
        p(L("Your upcoming visits are ready. We've also included your monthly complimentary add-on. See what's planned for your home.", 'Tus próximas visitas están listas. También incluimos tu servicio adicional de cortesía del mes. Consulta lo que tenemos preparado para tu hogar.')) +
        visits.map(([day, svc], i) => scheduleRow(day, /lawn|grama/i.test(svc) ? 'leaf' : /car/i.test(svc) ? 'car-front' : 'house', svc, i ? 8 : 20)).join('') +
        (d.gift ? callout('dot-gift.png', L('Your free add-on', 'Tu servicio adicional gratis'), L('Ready to view in your member center.', 'Disponible en tu centro de miembros.'), 8) : '') +
        btn('View my monthly schedule', 'Ver mi calendario');
      break;
    }
    case '15a':
      heroHtml = strip('house');
      body = noticeTitle('tile-calendar-check.png', L('Your Tidy visit has moved', 'Cambiamos tu visita Tidy')) +
        p(L("We've updated your visit schedule. Please review your new date and arrival window. We appreciate your flexibility.", 'Actualizamos el horario de tu visita. Revisa la nueva fecha y ventana de llegada. Gracias por tu flexibilidad.'), 12) +
        infoRows([...(d.old_date ? [{ icon: 'calendar-check' as const, label: L('Previous date', 'Fecha anterior'), value: v('old_date') }] : []), { icon: 'calendar-check', label: L('New date', 'Nueva fecha'), value: v('new_date') }, ...(d.window ? [{ icon: 'clock' as const, label: L('Arrival window', 'Horario de llegada'), value: v('window') }] : [])]) +
        btn('View updated visit', 'Ver visita actualizada');
      break;
    case '15b':
      heroHtml = strip('house');
      body = noticeTitle('tile-cloud-drizzle.png', L('A weather update for your visit', 'Cambio por el clima')) +
        p(L("Due to weather conditions, we've moved your outdoor visit. We'll keep you updated as we confirm your next available window.", 'Debido al clima, cambiamos tu visita al aire libre. Te mantendremos al tanto mientras confirmamos el próximo horario disponible.'), 12) +
        infoRows([{ icon: 'house', label: L('Affected service', 'Servicio afectado'), value: svcName(v('service', L('Lawn care', 'Cuidado de grama'))) }, { icon: 'calendar-check', label: L('Next visit', 'Próxima visita'), value: v('new_date', L('Pending confirmation', 'Pendiente de confirmación')) }]) +
        btn('View visit status', 'Ver estado de mi visita');
      break;
    case '15c':
      heroHtml = strip('door');
      body = noticeTitle('tile-lock.png', L("We couldn't access your home", 'No pudimos acceder a tu hogar')) +
        p(L("Your Pro couldn't access the service area today. Please confirm the access instructions so we can coordinate your next visit.", 'Tu Pro no pudo acceder al área de servicio hoy. Confirma las instrucciones de acceso para coordinar tu próxima visita.'), 12) +
        infoRows([{ icon: 'calendar-check', label: L('Visit', 'Visita'), value: v('date') }, { icon: 'circle-check', label: L('Action needed', 'Acción requerida'), value: L('Confirm access instructions', 'Confirma instrucciones de acceso') }]) +
        btn('Update access details', 'Actualizar instrucciones');
      break;
    case '15d':
      heroHtml = strip('house');
      body = noticeTitle('tile-info.png', L('Your Tidy visit was canceled', 'Cancelamos tu visita Tidy')) +
        p(L("We're sorry we couldn't complete your scheduled visit. Please review your visit status and available next steps.", 'Lamentamos no haber podido completar tu visita programada. Revisa el estado de tu visita y los próximos pasos disponibles.'), 12) +
        infoRows([{ icon: 'calendar-check', label: L('Affected visit', 'Visita afectada'), value: v('date') }, { icon: 'info', label: L('Status', 'Estado'), value: L('Canceled', 'Cancelada') }]) +
        btn('View visit status', 'Ver estado de mi visita');
      break;
    case '15e':
      heroHtml = strip('house');
      body = noticeTitle('tile-clock.png', L("Your Pro couldn't make it", 'Tu Pro no pudo llegar')) +
        p(L('We apologize for missing your scheduled visit. Tidy Customer Care is coordinating the next steps and will keep you informed.', 'Te pedimos disculpas por no realizar tu visita programada. Atención al Cliente de Tidy está coordinando los próximos pasos y te mantendrá informado.'), 12) +
        infoRows([{ icon: 'calendar-check', label: L('Affected visit', 'Visita afectada'), value: v('date') }, { icon: 'info', label: L('Status', 'Estado'), value: L('Customer Care follow-up', 'Seguimiento de Atención al Cliente') }]) +
        btn('View visit status', 'Ver estado de mi visita');
      break;
    case '15f':
      heroHtml = strip('house');
      body = noticeTitle('tile-file-text.png', L('An update to your visit scope', 'Actualización de tu servicio')) +
        p(L('Your Pro identified a difference in the requested service. Review the details before confirming any changes to your plan.', 'Tu Pro identificó una diferencia en el servicio solicitado. Revisa los detalles antes de confirmar cualquier cambio en tu plan.'), 12) +
        infoRows([{ icon: 'info', label: L('Status', 'Estado'), value: L('Review required', 'Revisión requerida') }, { icon: 'circle-check', label: L('Next step', 'Próximo paso'), value: L('Approve any changes', 'Aprueba los cambios') }]) +
        btn('Review service details', 'Revisar detalles del servicio');
      break;
    case '16a':
      body = noticeTitle('tile-credit-card.png', L("Your payment didn't go through", 'No se pudo procesar tu pago')) +
        p(L("We couldn't process your latest payment. Please securely update your payment method in your member center.", 'No pudimos procesar tu último pago. Actualiza tu método de pago de forma segura en tu centro de miembros.'), 12) +
        infoRows([...(d.amount ? [{ icon: 'receipt-text' as const, label: L('Amount due', 'Saldo pendiente'), value: v('amount') }] : []), ...(d.card ? [{ icon: 'credit-card' as const, label: L('Payment method', 'Método de pago'), value: v('card') }] : []), { icon: 'info', label: L('Status', 'Estado'), value: L('Action needed', 'Acción requerida') }]) +
        btn('Update payment method', 'Actualizar método de pago');
      break;
    case '16b':
      body = noticeTitle('tile-circle-check.png', L('Your payment is all set', 'Tu pago está al día')) +
        p(L('Thank you. Your payment has been processed successfully. You can view your updated account and receipt anytime.', 'Gracias. Tu pago se procesó correctamente. Puedes consultar tu cuenta actualizada y tu recibo en cualquier momento.'), 12) +
        (d.amount ? statCard(v('amount'), L('Payment received', 'Pago recibido'), 'receipt-text', { tone: 'blue' }) : '') +
        infoRows([{ icon: es ? 'receipt-text' : 'info', label: L('Payment status', 'Estado del pago'), value: L('Paid', 'Pagado') }], { outline: true, top: 12 }) +
        btn('View my account', 'Ver mi cuenta');
      break;
    case '16c':
      body = noticeTitle('tile-credit-card.png', L('Your card expires soon', 'Tu tarjeta vence pronto')) +
        p(L('Your saved payment card is expiring soon. Update your card to keep your membership running smoothly.', 'Tu tarjeta guardada vence pronto. Actualízala para mantener tu membresía al día.'), 12) +
        (d.card || d.expiry ? infoRows([...(d.card ? [{ icon: 'credit-card' as const, label: L('Saved card', 'Tarjeta guardada'), value: v('card') }] : []), ...(d.expiry ? [{ icon: 'circle-check' as const, label: L('Expiration', 'Vencimiento'), value: v('expiry') }] : [])]) : '') +
        btn('Update my card', 'Actualizar mi tarjeta');
      break;
    case '17a':
      heroHtml = strip('aerial');
      body = eyebrow(L('Membership update', 'Actualización de membresía')) + h1(L('Your Tidy plan is paused', 'Tu plan Tidy está en pausa'), 30, 8) +
        p(L("Your membership is paused. Whenever you're ready, you can review your plan and choose your next step in the member center.", 'Tu membresía está en pausa. Cuando estés listo, revisa tu plan y elige el próximo paso en el centro de miembros.'), 10) +
        infoRows([{ icon: 'receipt-text', label: L('Membership status', 'Estado de membresía'), value: L('Paused', 'En pausa') }]) +
        btn('Manage my membership', 'Administrar mi membresía');
      break;
    case '17b':
      heroHtml = strip('aerial');
      body = eyebrow(L('Membership canceled', 'Membresía cancelada')) + h1(L('Sorry to see you go', 'Lamentamos verte partir'), 30, 8) +
        p(L("Thank you for trusting Tidy with your home. Your membership has been canceled. We'll be here if you need us again.", 'Gracias por confiarle tu hogar a Tidy. Tu membresía ha sido cancelada. Aquí estaremos si nos necesitas de nuevo.'), 10) +
        infoRows([{ icon: 'receipt-text', label: L('Membership status', 'Estado de membresía'), value: L('Canceled', 'Cancelada') }]) +
        btn('View my account', 'Ver mi cuenta');
      break;
    case '17c': case '17d': case '17e': case '17f': {
      const tri = iconTriple([{ icon: 'house', label: L('House', 'Casa') }, { icon: 'leaf', label: L('Lawn', 'Grama') }, { icon: 'car-front', label: L('Car', 'Carro') }]);
      const plans = `${S}/founding`;
      if (kind === '17c') {
        heroHtml = hero('17c', lang, L('Take back your time.', 'Recupera tu tiempo.'));
        body = h2(L('Ready to get your time back?', '¿Listo para recuperar tu tiempo?'), 16) + p(L('Your home deserves a little more care, and you deserve a little more time. See what returning to Tidy could look like.', 'Tu hogar merece un poco más de cuidado y tú mereces un poco más de tiempo. Descubre cómo sería regresar a Tidy.')) + tri + btn('Explore my options', 'Ver mis opciones', d.url ?? plans);
      } else if (kind === '17d') {
        heroHtml = hero('17d', lang, L('Home. Handled.', 'Tu hogar. Resuelto.'));
        body = h2(L('Your home. Handled again.', 'Tu hogar. Atendido de nuevo.'), 18) + p(L("It's been a while. Whenever you're ready for one membership to handle your recurring home needs, we're here.", 'Ha pasado un tiempo. Cuando quieras una sola membresía para cuidar tu hogar, aquí estaremos.')) + tri + btn('See current plans', 'Ver planes actuales', d.url ?? plans);
      } else if (kind === '17e') {
        heroHtml = hero('17e', lang, L('Still thinking?', '¿Aún lo piensas?'));
        body = h2(L('Still thinking about Tidy?', '¿Todavía piensas en Tidy?'), 16) + p(L("There's a simpler way to take care of your home. Explore your options whenever the time feels right.", 'Hay una forma más sencilla de cuidar tu hogar. Explora tus opciones cuando sea el momento indicado.')) + tri + btn('See my options', 'Ver mis opciones', d.url ?? plans);
      } else {
        heroHtml = hero('17f', lang, L('More life. Less chores.', 'Más vida. Menos tareas.'));
        body = h2(L('More life. Less chores.', 'Más vida. Menos tareas.'), 18) + p(L('Take the next step toward a home you can enjoy more. See the plans available for your address today.', 'Da el próximo paso para disfrutar más de tu hogar. Consulta los planes disponibles para tu dirección hoy.')) + tri + btn('See current plans', 'Ver planes actuales', d.url ?? plans);
      }
      break;
    }
    case '18a': case '18b':
      heroHtml = hero(kind, lang, kind === '18a' ? L('3 Months together.', '3 Meses juntos.') : L('6 Months together.', '6 Meses juntos.'));
      body = h2(L('Thank you for having Tidy.', 'Gracias por tener Tidy.'), 22) +
        p(kind === '18a' ? L("Thank you for making Tidy part of your home. Here's to three months of more time for what matters most.", 'Gracias por hacer a Tidy parte de tu hogar. Celebramos tres meses de más tiempo para lo que realmente importa.')
          : L("Six months of caring for your home, together. Thank you for being part of Tidy. We're proud to be your home's own team.", 'Seis meses cuidando tu hogar juntos. Gracias por ser parte de Tidy. Nos enorgullece ser el equipo de tu hogar.')) +
        btn('View my membership', 'Ver mi membresía');
      break;
  }
  if (d.extra_html) body += raw(d.extra_html).raw;
  return { subject, html: frame({ lang, title: subject, preview: v('preview', subject), hero: heroHtml, body, owner }) };
}
