export function canReturnInvoiceByRawStatus(statut?: string | null): boolean {
  const s = String(statut ?? '').toUpperCase();
  return s !== 'EN_ATTENTE' && s !== 'ANNULEE';
}