export type ReservationStatus = 'ACTIVE' | 'CONSUMED' | 'CANCELLED' | 'EXPIRED';

export interface ReservationResponse {
  id: string;
  productId: string;
  unit: string;
  locationCode: string;
  quantity: number;
  status: ReservationStatus;
  createdAt: string;
  expiresAt: string | null;
  contextType: string | null;
  contextId: string | null;
}

export interface InventoryAvailabilityResponse {
  productId: string;
  unit: string;
  physicalQuantity: number;
  reservedQuantity: number;
  availableQuantity: number;
  reservationCount: number;
  computedAt: string;
}

export interface CreateReservationRequest {
  productId: string;
  unit: string;
  quantity: number;
  locationCode?: string;
  expiresInSeconds?: number;
  contextType?: string;
  contextId?: string;
}
