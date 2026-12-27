import { ConfigState, VALID_ZIPS } from '@/lib/dashboard-pricing';
import { useId } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';
interface Props { state: ConfigState; onChange: (s: ConfigState) => void; accountReady?: boolean; }
function Field({ label, value, onChange, placeholder, type = 'text', required = false, helpText, autoComplete }: {
  label: string; value: string; onChange: (v: string) => void; placeholder?: string; type?: string;
  required?: boolean; helpText?: string; autoComplete?: string;
}) {
  const id = useId();
  return <div className="space-y-2"><label htmlFor={id} className="text-xs font-medium text-foreground">{label}{required && ' *'}</label>
    <input id={id} type={type} value={value} aria-required={required} autoComplete={autoComplete} onChange={e => onChange(e.target.value)} placeholder={placeholder} className="w-full border border-border px-4 py-3 focus:outline-none focus:ring-2 focus:ring-primary/20" />
    {helpText && <p className="text-xs text-muted-foreground">{helpText}</p>}</div>;
}
export default function StepDetails({ state, onChange, accountReady = false }: Props) {
  const { language } = useLanguage(); const es = language === 'es';
  const set = (field: keyof ConfigState, value: string) => onChange({ ...state, [field]: value, ...(field === 'zip' ? { outOfCoverage: value.length === 5 && !VALID_ZIPS.includes(value) } : {}) });
  const dayId = useId(); const windowId = useId(); const accessId = useId();
  return <div className="space-y-6">
    <h2 className="text-lg font-bold">{es ? 'Tus datos' : 'Your information'}</h2>
    <div className="grid gap-4 sm:grid-cols-2"><Field label={es ? 'Nombre' : 'First name'} value={state.firstName} onChange={v => set('firstName', v)} required autoComplete="given-name" /><Field label={es ? 'Apellido' : 'Last name'} value={state.lastName} onChange={v => set('lastName', v)} required autoComplete="family-name" /></div>
    <Field label={es ? 'Correo electrónico' : 'Email'} value={state.email} onChange={v => set('email', v)} type="email" required autoComplete="email" />
    {!accountReady && <Field label={es ? 'Contraseña' : 'Password'} value={state.password} onChange={v => set('password', v)} type="password" required autoComplete="new-password" placeholder={es ? 'Mínimo 8 caracteres' : 'At least 8 characters'} helpText={es ? 'Si ya tienes una cuenta, usa tu contraseña actual.' : 'Already have an account? Use your existing password.'} />}
    <Field label={es ? 'Teléfono' : 'Phone'} value={state.phone} onChange={v => set('phone', v)} type="tel" required autoComplete="tel" />
    <h2 className="border-t border-border pt-5 text-lg font-bold">{es ? 'Dirección del servicio' : 'Service address'}</h2>
    <Field label={es ? 'Dirección' : 'Street address'} value={state.address} onChange={v => set('address', v)} required autoComplete="street-address" />
    <div className="grid gap-4 sm:grid-cols-2"><Field label={es ? 'Ciudad' : 'City'} value={state.city} onChange={v => set('city', v)} required autoComplete="address-level2" /><Field label={es ? 'Código postal' : 'ZIP code'} value={state.zip} onChange={v => set('zip', v)} required autoComplete="postal-code" /></div>
    {state.outOfCoverage && <p role="alert" className="text-sm text-destructive">{es ? 'Atendemos 33156, 33183 y 33186.' : 'We serve ZIPs 33156, 33183, and 33186.'}</p>}
    <div className="space-y-2"><label htmlFor={accessId} className="text-xs font-medium">{es ? 'Instrucciones de acceso' : 'Access instructions'}</label><textarea id={accessId} value={state.accessNotes} onChange={e => set('accessNotes', e.target.value)} placeholder={es ? 'Código del portón, caja de llaves…' : 'Gate code, lockbox…'} rows={3} className="w-full border border-border px-4 py-3" /><p className="text-xs text-muted-foreground">{es ? 'No necesitas estar en casa. Un Pro habitual de Tidy para cada servicio, visita tras visita.' : "You don't need to be home. A regular Tidy Pro for each service, visit after visit."}</p></div>
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="space-y-2"><label htmlFor={dayId} className="text-xs font-medium">{es ? 'Día preferido' : 'Preferred day'}</label><select id={dayId} value={state.preferredDay} onChange={e => set('preferredDay', e.target.value)} className="w-full border border-border px-4 py-3"><option value="">{es ? 'Sin preferencia' : 'No preference'}</option>{['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'].map((d,i) => <option key={d} value={d}>{es ? ['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'][i] : d}</option>)}</select></div>
      <div className="space-y-2"><label htmlFor={windowId} className="text-xs font-medium">{es ? 'Horario preferido' : 'Preferred window'}</label><select id={windowId} value={state.preferredTime} onChange={e => set('preferredTime', e.target.value)} className="w-full border border-border px-4 py-3"><option value="">{es ? 'Sin preferencia' : 'No preference'}</option><option value="morning">{es ? 'Mañana · 8–12' : 'Morning · 8am–12pm'}</option><option value="afternoon">{es ? 'Tarde · 12–5' : 'Afternoon · 12pm–5pm'}</option></select></div>
    </div>
    <Field label={es ? 'Código de referido (opcional)' : 'Referral code (optional)'} value={state.referralCode} onChange={v => set('referralCode', v)} helpText={es ? 'Ambos reciben $50 de descuento cuando el código es válido.' : 'Both of you get $50 off when the code is valid.'} />
  </div>;
}
