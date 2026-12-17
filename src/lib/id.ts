/** Random identifier for client-side entities (tabs, table rows). */
export function newId(): string {
  return crypto.randomUUID();
}
