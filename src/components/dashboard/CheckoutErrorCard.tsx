import "@/styles/route-surfaces.css";
import { AlertCircle, MessageCircle, RotateCcw } from 'lucide-react';
import { useLanguage } from '@/contexts/LanguageContext';
import { openTidyChat, type ChatContext } from '@/lib/chatLauncher';

interface Props { id?: string; message: string; title?: string; onRetry?: () => void; retryDisabled?: boolean; chatContext?: ChatContext }

/** Checkout-style alert: icon, one-line title, the specific reason, Try again + Chat with us. */
export default function CheckoutErrorCard({ id, message, title, onRetry, retryDisabled, chatContext }: Props) {
  const { language } = useLanguage(); const es = language === 'es';
  return <div id={id} role="alert" className="checkout-error-card">
    <div className="checkout-error-head">
      <span className="checkout-error-icon" aria-hidden><AlertCircle size={20} /></span>
      <div className="min-w-0">
        <p className="checkout-error-title">{title ?? (es ? 'El pago no se completó' : "Payment didn't go through")}</p>
        <p className="checkout-error-reason">{message}</p>
      </div>
    </div>
    <div className="checkout-error-actions">
      {onRetry && <button type="button" className="checkout-primary checkout-error-btn" onClick={onRetry} disabled={retryDisabled}><RotateCcw size={16} />{es ? 'Intentar de nuevo' : 'Try again'}</button>}
      <button type="button" className="checkout-error-secondary checkout-error-btn" onClick={() => openTidyChat(chatContext)}><MessageCircle size={16} />{es ? 'Chatea con nosotros' : 'Chat with us'}</button>
    </div>
  </div>;
}
