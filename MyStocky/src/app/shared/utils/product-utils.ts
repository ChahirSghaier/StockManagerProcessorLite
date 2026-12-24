import { StockMovement } from '../../features/stock/models/stock.model';

export function normalizedMovementType(type?: string): string {
  if (!type) return 'MOVEMENT';
  const u = type.toUpperCase();
  if (u === 'ENTREE') return 'IN';
  if (u === 'SORTIE') return 'OUT';
  if (u === 'TRANSFERT') return 'TRANSFER';
  if (u === 'INITIALISATION') return 'INITIALIZATION';
  return u;
}

export function invoiceRoute(movement: StockMovement): (string | number)[] {
  if (!movement.referenceId) return ['/app/invoices/history'];
  const prefix = movement.factureType === 'VENTE' ? 'sale' : 'history';
  return ['/app/invoices', prefix, movement.referenceId];
}

export { toUiUnit, unitLabel } from '../../features/products/models/product.model';
