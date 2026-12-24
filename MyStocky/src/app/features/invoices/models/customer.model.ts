export interface Customer {
  id?: number;
  code: string;
  fullName: string;
  phone?: string;
  email?: string;
  segment?: string;
  loyaltyLevel?: string;
  active: boolean;
}
