export const STOCK_UNITS = [
  'PIECE',
  'PACKET',
  'CARTON',
  'PALETTE',
  'KILOGRAMME',
  'GRAMME',
  'LITRE',
  'MILLILITRE',
] as const;

export type StockUnit = (typeof STOCK_UNITS)[number];

const UI_MAP: Record<string, string> = {
  piece: 'PIECE',
  pcs: 'PIECE',
  un: 'PIECE',
  unite: 'PIECE',
  packet: 'PACKET',
  paquet: 'PACKET',
  pack: 'PACKET',
  carton: 'CARTON',
  palette: 'PALETTE',
  kilogramme: 'KILOGRAMME',
  kg: 'KILOGRAMME',
  gramme: 'GRAMME',
  g: 'GRAMME',
  litre: 'LITRE',
  l: 'LITRE',
  millilitre: 'MILLILITRE',
  ml: 'MILLILITRE',
};

export function toUiUnit(unit?: string | null): string {
  const key = String(unit ?? 'piece').trim().toLowerCase();
  return UI_MAP[key] ?? key.toUpperCase();
}

export function normalizeUnit(unit?: string | null): string {
  return toUiUnit(unit);
}

const BACKEND_MAP: Record<string, string> = {
  PIECE: 'piece',
  PAQUET: 'packet',
  PACKET: 'packet',
  CARTON: 'carton',
  PALETTE: 'palette',
  KILOGRAMME: 'kg',
  KG: 'kg',
  GRAMME: 'g',
  G: 'g',
  LITRE: 'l',
  L: 'l',
  MILLILITRE: 'ml',
  ML: 'ml',
};

export function toBackendUnit(unit?: string | null): string {
  const key = String(unit ?? '').trim().toUpperCase();
  return BACKEND_MAP[key] ?? String(unit ?? '').trim().toLowerCase();
}

export function unitKey(unit?: string | null): string {
  return `products.unit.${toUiUnit(unit)}`;
}
