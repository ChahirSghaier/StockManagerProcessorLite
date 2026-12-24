import { StockMovement } from '../models/stock.model';

export type NormalizedMovementType = 'IN' | 'OUT' | 'TRANSFER' | 'INITIALIZATION' | 'OTHER';

export function normalizedMovementType(type?: string): NormalizedMovementType {
  const v = String(type || '').toUpperCase();
  if (['IN', 'ENTREE'].includes(v)) return 'IN';
  if (['OUT', 'SORTIE'].includes(v)) return 'OUT';
  if (['TRANSFER', 'TRANSFERT'].includes(v)) return 'TRANSFER';
  if (['INITIALIZATION', 'INITIALISATION'].includes(v)) return 'INITIALIZATION';
  return 'OTHER';
}

export function movementTone(type?: string): string {
  return (type || 'adjustment').toLowerCase();
}

export function dateRangeFromPeriod(period: string): { dateFrom?: string; dateTo?: string } {
  if (period === 'all') return {};
  const to = new Date();
  const from = new Date(to);
  const days: Record<string, number> = { today: 0, week: 6, month: 29, year: 364 };
  from.setDate(to.getDate() - (days[period] ?? 0));
  return { dateFrom: toIsoDate(from), dateTo: toIsoDate(to) };
}

export function toIsoDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function matchesPeriod(dateValue: string | undefined, period: string): boolean {
  if (period === 'all') return true;
  if (!dateValue) return false;
  const date = new Date(dateValue).getTime();
  if (!Number.isFinite(date)) return false;
  const day = 24 * 60 * 60 * 1000;
  const ranges: Record<string, number> = { today: day, week: 7 * day, month: 30 * day, year: 365 * day };
  return Date.now() - date <= (ranges[period] ?? Number.MAX_SAFE_INTEGER);
}

export function matchesSource(movement: StockMovement, source: string): boolean {
  if (source === 'all') return true;
  const type = normalizedMovementType(movement.type);
  const origin = String(`${movement.origin ?? ''} ${movement.factureType ?? ''} ${movement.factureNature ?? ''}`).toUpperCase();
  if (source === 'sale') return type === 'OUT' || origin.includes('VENTE') || origin.includes('SALE');
  if (source === 'transfer') return type === 'TRANSFER';
  if (source === 'invoice') return Boolean(movement.referenceId || movement.referenceNumber);
  if (source === 'manual') return !movement.referenceId && !movement.referenceNumber;
  return true;
}

export function impactedLocations(movement: StockMovement, notSpecifiedLabel?: string): string[] {
  const locs = [movement.localisationSource, movement.localisationDestination]
    .filter((l): l is string => Boolean(l?.trim()));
  return Array.from(new Set(locs.length ? locs : [notSpecifiedLabel || '-']));
}

export function invoiceRoute(movement: StockMovement): unknown[] {
  const invoiceId = movement.referenceId || '';
  if (!invoiceId) return ['/app/invoices/history'];
  const type = String(movement.factureType || movement.origin || '').toUpperCase();
  if (type.includes('VENTE') || type.includes('SALE')) return ['/app/invoices/sale', invoiceId];
  return ['/app/invoices/history'];
}

export function normalizeTechnicalCode(code?: string): string {
  return String(code || '')
    .trim()
    .toUpperCase();
}

export function productInitials(name?: string): string {
  if (!name) return '?';
  return name.split(' ').map(w => w.charAt(0)).join('').toUpperCase().slice(0, 2) || '?';
}

export function unitTranslationKey(unit: string): string | null {
  const map: Record<string, string> = {
    piece: 'stock.movement.unit_piece',
    packet: 'stock.movement.unit_packet',
    paquet: 'stock.movement.unit_packet',
    carton: 'stock.movement.unit_carton',
    palette: 'stock.movement.unit_palette',
    kg: 'stock.movement.unit_kg',
    g: 'stock.movement.unit_gram',
    l: 'stock.movement.unit_liter',
    ml: 'stock.movement.unit_milliliter',
  };
  return map[unit.toLowerCase()] || null;
}
