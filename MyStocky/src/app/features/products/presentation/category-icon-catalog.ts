export interface CategoryIconOption {
  code: string;
  labelKey: string;
  asset: string;
}

const OPTIONS: readonly CategoryIconOption[] = [
  {
    code: 'categorie',
    labelKey: 'products.categories.icon_grid',
    asset: 'assets/product/categorie.svg',
  },
];

function normalize(code?: string | null): string {
  const normalized = code?.trim().toLowerCase();
  return OPTIONS.some((option) => option.code === normalized) ? normalized! : 'categorie';
}

function asset(code?: string | null): string {
  const normalized = normalize(code);
  return OPTIONS.find((option) => option.code === normalized)?.asset ?? OPTIONS[0].asset;
}

export const CATEGORY_ICON_CATALOG = Object.freeze({
  defaultCode: 'categorie',
  options: OPTIONS,
  normalize,
  asset,
});
