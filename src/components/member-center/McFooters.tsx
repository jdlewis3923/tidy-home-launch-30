import { Link } from 'react-router-dom';
import logo from '@/assets/tidy-official-logo-132.webp';
import { useMc } from './mc-data';

/** Short interior footer: links to the same legal pages as the full footer. */
export function McFooter() {
  const { t } = useMc();
  return (
    <footer className="mc-footer">
      <span className="heading">{t('More life.', 'Más vida.')} <span>{t('Less chores.', 'Menos tareas.')}</span></span>
      <nav aria-label={t('Legal', 'Legal')}>
        <Link to="/terms">{t('Terms', 'Términos')}</Link>
        <Link to="/privacy">{t('Privacy', 'Privacidad')}</Link>
        <Link to="/service-guarantee">{t('Guarantee', 'Garantía')}</Link>
        <Link to="/accessibility">{t('Accessibility', 'Accesibilidad')}</Link>
      </nav>
    </footer>
  );
}

/** Full institutional footer (overview + extras catalog). Company and care details match the live site. */
export function McLegalFooter() {
  const { t } = useMc();
  const year = new Date().getFullYear();
  return (
    <footer className="mc-legal">
      <div className="mc-legal-top">
        <div className="mc-legal-brand">
          <div className="mc-legal-logo"><img src={logo} alt="Tidy" width={58} height={51} /><p className="heading">{t('More life.', 'Más vida.')}<br /><span>{t('Less chores.', 'Menos tareas.')}</span></p></div>
          <p className="mc-legal-copy">Tidy Home Concierge LLC · Miami, Florida.<br />{t('Home, lawn and car. One membership.', 'Casa, grama y carro. Una membresía.')}<br />{t('Licensed & insured.', 'Con licencia y seguro.')}</p>
        </div>
        <div className="mc-legal-col"><h4>{t('Services', 'Servicios')}</h4>
          <Link to="/house-cleaning">{t('House cleaning', 'Limpieza del hogar')}</Link>
          <Link to="/lawn-care">{t('Lawn care', 'Cuidado de la grama')}</Link>
          <Link to="/car-detailing">{t('Car care', 'Cuidado del carro')}</Link>
          <Link to="/dashboard/extras">{t('Extras & upgrades', 'Extras y mejoras')}</Link>
          <Link to="/bundle">{t('Bundles', 'Paquetes')}</Link>
        </div>
        <div className="mc-legal-col"><h4>{t('Customer Care', 'Atención al cliente')}</h4>
          <a href="tel:+17868291141">(786) 829-1141</a>
          <a href="mailto:hello@jointidy.co">hello@jointidy.co</a>
          <p>{t('Mon–Sat · 8 AM–6 PM', 'Lun–Sáb · 8 AM–6 PM')}</p>
          <Link to="/account">{t('My account', 'Mi cuenta')}</Link>
          <Link to="/refer">{t('Referral program', 'Programa de referidos')}</Link>
        </div>
        <div className="mc-legal-col"><h4>{t('Legal', 'Legal')}</h4>
          <Link to="/terms">{t('Terms of Service', 'Términos de servicio')}</Link>
          <Link to="/privacy">{t('Privacy Policy', 'Política de privacidad')}</Link>
          <Link to="/service-guarantee">{t('Service Guarantee & Policies', 'Garantía de servicio y políticas')}</Link>
          <Link to="/accessibility">{t('Accessibility', 'Accesibilidad')}</Link>
          <Link to="/terms">{t('Cancellation & rescheduling', 'Cancelación y cambios de fecha')}</Link>
        </div>
      </div>
      <div className="mc-legal-disc">
        <p>{t('Membership, scheduling and services are subject to the Terms of Service and current policies. Starting prices depend on property or vehicle size, frequency, availability and eligibility.', 'La membresía, la programación y los servicios están sujetos a los Términos de servicio y a las políticas vigentes. Los precios iniciales dependen del tamaño de la propiedad o del vehículo, la frecuencia, la disponibilidad y la elegibilidad.')}</p>
        <p>{t('Add-ons, upgrades, bundle benefits and referral credits apply to qualifying services under current terms; final price and terms are confirmed before changes are made.', 'Los extras, mejoras, beneficios de paquete y créditos por referidos aplican a servicios elegibles según los términos vigentes; el precio final y los términos se confirman antes de hacer cambios.')}</p>
      </div>
      <div className="mc-legal-bottom"><span>© {year} Tidy Home Concierge LLC. {t('All rights reserved.', 'Todos los derechos reservados.')}</span><strong>{t('Service area', 'Área de servicio')}: 33156 · 33183 · 33186</strong></div>
    </footer>
  );
}
