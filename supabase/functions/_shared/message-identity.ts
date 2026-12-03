/** Stable producer-owned identity; retries, page visits and attempt counts are not events. */
export function messageIdentity(producer: string, entity: string | number, template: string): string {
  if (!producer || !String(entity) || !template) throw new Error('Message identity needs producer, entity and template');
  return `${producer}:${entity}:${template}`;
}