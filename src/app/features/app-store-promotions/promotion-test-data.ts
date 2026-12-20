import { AppStoreApplication } from '../../core/app-store/app-store-notification.models';
import {
  PromotionCampaign,
  PromotionConfiguration,
  PromotionStatistics,
} from '../../core/app-store/app-store-promotion.models';

export const application: AppStoreApplication = {
  id: 'app-1',
  applicationKey: 'collector',
  displayName: 'Collector',
  bundleId: 'com.example.collector',
  appAppleId: 123,
  enabled: true,
  ratingsEnabled: true,
  version: 1,
  createdAt: '2026-01-01T05:00:00Z',
  updatedAt: '2026-01-01T05:00:00Z',
};

export const config: PromotionConfiguration = {
  promotionKey: 'CUSTOMER_GIFT',
  name: 'Christmas Gift 2026',
  description: null,
  offerType: 'FREE',
  distributionType: 'UNIQUE_CODE',
  customerType: 'PREMIUM',
  startsAt: '2026-12-15T05:00:00Z',
  endsAt: '2027-01-01T05:00:00Z',
  codeExpiresAt: '2027-02-01T05:00:00Z',
  maxDistributions: 200,
  sharedCode: null,
  sharedRedemptionUrl: null,
  minimumLaunchCount: null,
  minimumCollectionCount: null,
  minimumDaysSinceInstallation: null,
};
export const campaign: PromotionCampaign = {
  id: 'gift-1',
  applicationId: application.id,
  enabled: false,
  promotion: {
    id: 'gift-1',
    alreadyClaimed: false,
    promotionKey: config.promotionKey,
    name: config.name,
    offerType: config.offerType,
    distributionType: config.distributionType,
    customerType: config.customerType,
    startsAt: config.startsAt,
    endsAt: config.endsAt,
    codeExpiresAt: config.codeExpiresAt,
    minimumLaunchCount: null,
    minimumCollectionCount: null,
    minimumDaysSinceInstallation: null,
  },
  maxDistributions: config.maxDistributions,
  description: null,
  sharedCodeConfigured: false,
  sharedFirstDistributedAt: null,
  createdAt: application.createdAt,
  updatedAt: application.updatedAt,
};
export const statistics: PromotionStatistics = {
  campaignId: campaign.id,
  importedCount: 500,
  assignedCount: 137,
  availableCount: 363,
  maxDistributions: 200,
  remainingDistributableCount: 63,
  distributionPercentage: 27.4,
};
