export interface ProductImageMeta {
  id: string;
  produitId?: string;
  fileName?: string;
  contentType?: string;
  sizeBytes?: number;
  uploadedAt?: string;
  isPrimary?: boolean;
  sortOrder?: number;
}
