export function isFinalPaidSale(type?: string | null, status?: string | null): boolean {
  return String(type ?? '').toUpperCase() === 'VENTE'
    && String(status ?? '').toUpperCase() === 'PAYEE';
}
