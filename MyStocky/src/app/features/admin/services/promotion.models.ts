export interface PromotionDefinition {
  id?: number;
  name: string;
  description?: string;
  active: boolean;
  priority: number;
  conditionType: string;
  conditionConfig?: string;
  eligibleSegments?: string;     // JSON: ["VIP","LOYAL"]
  eligibleLoyaltyLevels?: string; // JSON: ["GOLD","SILVER"]
  effectType: string;
  effectConfig?: string;
  startDate?: string;
  endDate?: string;
}

export type ConditionType = 'NONE' | 'MIN_QTY' | 'MIN_TOTAL' | 'CATEGORY' | 'DATE_RANGE';
export type EffectType = 'PERCENT' | 'FIXED_AMOUNT' | 'FIXED_PRICE';

export interface ConditionConfig {
  minQuantity?: number;
  minTotal?: number;
  category?: string;
}

export interface EffectConfig {
  percent?: number;
  amount?: number;
  price?: number;
}
