/** Opens the site's Tidy Concierge chat in place, optionally with context for the assistant/owner. */
export type ChatContext = { kind: string; step?: string; reservation_id?: string; error?: string; [k: string]: string | undefined };
export const OPEN_CHAT_EVENT = 'tidy:open-chat';
export function openTidyChat(context?: ChatContext) {
  window.dispatchEvent(new CustomEvent(OPEN_CHAT_EVENT, { detail: context ?? null }));
}
/** One plain line the assistant and Justin can read. */
export function chatContextLine(c: ChatContext | null | undefined): string {
  if (!c) return '';
  return Object.entries(c).filter(([, v]) => v).map(([k, v]) => `${k}=${String(v).slice(0, 200)}`).join('; ').slice(0, 600);
}
