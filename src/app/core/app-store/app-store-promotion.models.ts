export type PromotionKey = 'CUSTOMER_GIFT' | 'PAYWALL_OFFER';
export type PromotionOfferType = 'FREE' | 'DISCOUNT';
export type PromotionDistributionType = 'UNIQUE_CODE' | 'SHARED_CODE';
export type PromotionCustomerType = 'PREMIUM' | 'FREE' | 'ALL';

interface PromotionSettings {
  promotionKey: PromotionKey;
  name: string;
  offerType: PromotionOfferType;
  distributionType: PromotionDistributionType;
  customerType: PromotionCustomerType;
  startsAt: string;
  endsAt: string;
  codeExpiresAt: string;
  minimumLaunchCount: number | null;
  minimumCollectionCount: number | null;
  minimumDaysSinceInstallation: number | null;
}

export interface PromotionConfiguration extends PromotionSettings {
  description: string | null;
  maxDistributions: number | null;
  sharedCode: string | null;
  sharedRedemptionUrl: string | null;
}

export interface PromotionCampaign {
  id: string;
  applicationId: string;
  promotion: PromotionSettings & { id: string; alreadyClaimed: boolean };
  description: string | null;
  enabled: boolean;
  sharedCodeConfigured: boolean;
  sharedFirstDistributedAt: string | null;
  maxDistributions: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface PromotionStatistics {
  campaignId: string;
  importedCount: number;
  assignedCount: number;
  availableCount: number;
  maxDistributions: number | null;
  remainingDistributableCount: number;
  distributionPercentage: number;
}

export interface MaskedPromotionCode {
  id: string;
  maskedCode: string;
  assignedAt: string | null;
  createdAt: string;
}

export interface PromotionCodePage {
  content: MaskedPromotionCode[];
  page: number;
  size: number;
  totalElements: number;
}

export interface PromotionImportResult {
  totalRows: number;
  importedCount: number;
  duplicateCount: number;
  invalidCount: number;
  errors: { line: number; reason: string }[];
}
