import { HttpErrorResponse } from '@angular/common/http';
import {
  PromotionCampaign,
  PromotionKey,
  PromotionStatistics,
} from '../../core/app-store/app-store-promotion.models';

export const promotionKeyLabels: Record<PromotionKey, string> = {
  CUSTOMER_GIFT: 'Customer gift',
  PAYWALL_OFFER: 'Paywall offer',
};
export const offerLabels = { FREE: 'Free', DISCOUNT: 'Discount' };
export const distributionLabels = { UNIQUE_CODE: 'Individual codes', SHARED_CODE: 'Shared code' };
export const customerLabels = { PREMIUM: 'Premium', FREE: 'Free users', ALL: 'All users' };

export const statusLabels = {
  active: 'Active',
  scheduled: 'Scheduled',
  ended: 'Distribution ended',
  expired: 'Expired',
  disabled: 'Draft / Disabled',
  stock: 'Out of stock',
  limit: 'Distribution limit reached',
};
export type PromotionStatus = keyof typeof statusLabels;
export const statusOrder: PromotionStatus[] = [
  'active',
  'stock',
  'limit',
  'scheduled',
  'ended',
  'expired',
  'disabled',
];

export function statusOf(
  campaign: PromotionCampaign,
  stats: PromotionStatistics | undefined,
  now: number,
): PromotionStatus {
  if (now >= Date.parse(campaign.promotion.codeExpiresAt)) return 'expired';
  if (now >= Date.parse(campaign.promotion.endsAt)) return 'ended';
  if (!campaign.enabled) return 'disabled';
  if (now < Date.parse(campaign.promotion.startsAt)) return 'scheduled';
  if (campaign.promotion.distributionType === 'UNIQUE_CODE' && stats) {
    if (stats.maxDistributions !== null && stats.assignedCount >= stats.maxDistributions)
      return 'limit';
    if (stats.availableCount === 0) return 'stock';
  }
  return 'active';
}

export function withinDistribution(campaign: PromotionCampaign): boolean {
  const now = Date.now();
  return (
    campaign.enabled &&
    Date.parse(campaign.promotion.startsAt) <= now &&
    now < Date.parse(campaign.promotion.endsAt)
  );
}

export function confirmDeactivation(campaign: PromotionCampaign): boolean {
  return (
    !withinDistribution(campaign) ||
    window.confirm(
      'Deactivate this campaign? New distributions will stop. Codes already issued remain valid until Apple expiration.',
    )
  );
}

export function promotionError(error: unknown, fallback: string): string {
  if (!(error instanceof HttpErrorResponse)) return fallback;
  if (error.status === 401 || error.status === 403)
    return 'An active administrator session is required. Sign in again and retry.';
  const body = error.error;
  return typeof body?.error === 'string' &&
    body.error.startsWith('PROMOTION_') &&
    typeof body.message === 'string'
    ? body.message
    : fallback;
}

export function promotionRoute(applicationId: string): string[] {
  return ['/app-store/applications', applicationId, 'promotions'];
}

export const scheduleZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
