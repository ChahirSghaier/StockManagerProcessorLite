export interface StockProduct {
  id: string;
  name: string;
  sku: string;
  category: string;
  image: string;
  stockLevel: number;
  threshold: number;
  status: 'active' | 'alert' | 'rupture';
  totalRevenue: number;
  agentQuota: number;
  salesByChannel: { label: string; value: number; color: string }[];
  monthlySales: number[];
  returnsByReason: { label: string; count: number }[];
}
