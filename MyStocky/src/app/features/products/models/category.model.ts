export interface ProductCategory {
  id: string;
  name: string;
  description?: string;
  icon?: string;
  productsCount: number;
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
}

