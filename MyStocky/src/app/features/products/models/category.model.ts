export interface ProductCategory {
  id: string;
  name: string;
  description?: string;
  icon?: string;
  color?: string;
  parentId?: string | null;
  active?: boolean;
  childCount?: number;
  productsCount: number;
  totalProductsCount?: number;
  stockValue: number;
  commercialValue: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface CategoryUpsertRequest {
  nom: string;
  description?: string;
  icon?: string;
  couleur?: string;
  parentId?: string | null;
  actif?: boolean;
}

