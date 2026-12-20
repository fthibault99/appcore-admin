import { Component, inject, input, OnInit, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  PromotionCampaign,
  PromotionConfiguration,
  PromotionDistributionType,
  PromotionKey,
} from '../../core/app-store/app-store-promotion.models';
import {
  customerLabels,
  distributionLabels,
  offerLabels,
  promotionKeyLabels,
  scheduleZone,
} from './promotion-view';

export interface PromotionSave {
  configuration: PromotionConfiguration;
  enabled: boolean;
}

const maximumInteger = 2_147_483_647;
const wholeNumber = (minimum: number) => [
  Validators.min(minimum),
  Validators.max(maximumInteger),
  Validators.pattern(/^\d+$/),
];

@Component({
  selector: 'app-promotion-form',
  imports: [ReactiveFormsModule],
  templateUrl: './promotion-form.html',
  styleUrl: './promotions.scss',
})
export class PromotionFormComponent implements OnInit {
  readonly application = input.required<string>();
  readonly campaign = input<PromotionCampaign>();
  readonly available = input<number>();
  readonly busy = input(false);
  readonly save = output<PromotionSave>();
  readonly cancel = output<void>();
  readonly validation = signal('');
  readonly labels = {
    key: promotionKeyLabels,
    offer: offerLabels,
    distribution: distributionLabels,
    customer: customerLabels,
  };
  readonly zone = scheduleZone;

  private readonly fb = inject(FormBuilder).nonNullable;
  readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(120)]],
    description: ['', Validators.maxLength(4000)],
    promotionKey: this.fb.control<PromotionKey>('CUSTOMER_GIFT'),
    distributionType: this.fb.control<PromotionDistributionType>('UNIQUE_CODE'),
    startsAt: ['', Validators.required],
    endsAt: ['', Validators.required],
    codeExpiresAt: ['', Validators.required],
    enabled: false,
    maxDistributions: this.fb.control<number | null>(null, wholeNumber(1)),
    sharedCode: ['', Validators.maxLength(255)],
    sharedRedemptionUrl: ['', Validators.maxLength(2048)],
    minimumLaunchCount: this.fb.control<number | null>(null, wholeNumber(0)),
    minimumCollectionCount: this.fb.control<number | null>(null, wholeNumber(0)),
    minimumDaysSinceInstallation: this.fb.control<number | null>(null, wholeNumber(0)),
  });

  ngOnInit(): void {
    const campaign = this.campaign();
    if (!campaign) return;
    const config = campaign.promotion;
    this.form.patchValue({
      name: config.name,
      description: campaign.description ?? '',
      promotionKey: config.promotionKey,
      distributionType: config.distributionType,
      startsAt: localDateTime(config.startsAt),
      endsAt: localDateTime(config.endsAt),
      codeExpiresAt: localDateTime(config.codeExpiresAt),
      enabled: campaign.enabled,
      maxDistributions: campaign.maxDistributions,
      minimumLaunchCount: config.minimumLaunchCount,
      minimumCollectionCount: config.minimumCollectionCount,
      minimumDaysSinceInstallation: config.minimumDaysSinceInstallation,
    });
  }

  setDefaults(): void {
    this.form.controls.distributionType.setValue(
      this.form.controls.promotionKey.value === 'CUSTOMER_GIFT' ? 'UNIQUE_CODE' : 'SHARED_CODE',
    );
    this.clearUnusedDistributionFields();
  }

  clearUnusedDistributionFields(): void {
    const controls = this.form.controls;
    if (controls.distributionType.value === 'UNIQUE_CODE') {
      controls.sharedCode.reset();
      controls.sharedRedemptionUrl.reset();
    } else {
      controls.maxDistributions.reset();
    }
  }

  submit(): void {
    if (this.busy()) return;
    this.validation.set('');
    const value = this.form.getRawValue();
    const campaign = this.campaign();
    const gift = value.promotionKey === 'CUSTOMER_GIFT';
    const unique = value.distributionType === 'UNIQUE_CODE';
    if (this.form.invalid || !value.name.trim()) {
      this.form.markAllAsTouched();
      this.validation.set(
        'Enter a campaign name, valid schedule and whole numbers for the limits and conditions.',
      );
      return;
    }
    const startsAt = toInstant(value.startsAt, campaign?.promotion.startsAt);
    const endsAt = toInstant(value.endsAt, campaign?.promotion.endsAt);
    const codeExpiresAt = toInstant(value.codeExpiresAt, campaign?.promotion.codeExpiresAt);
    if (
      !startsAt ||
      !endsAt ||
      !codeExpiresAt ||
      Date.parse(startsAt) >= Date.parse(endsAt) ||
      Date.parse(endsAt) > Date.parse(codeExpiresAt)
    ) {
      this.validation.set(
        'Enter valid local times. Start must precede the distribution end, and Apple expiration must be at or after the end.',
      );
      return;
    }
    const canReplaceShared = !unique && !campaign?.sharedFirstDistributedAt;
    const sharedCode = canReplaceShared ? value.sharedCode.trim() || null : null;
    const sharedRedemptionUrl = canReplaceShared ? value.sharedRedemptionUrl.trim() || null : null;
    if (
      !unique &&
      ((!campaign?.sharedCodeConfigured && !sharedCode) ||
        Boolean(sharedCode) !== Boolean(sharedRedemptionUrl))
    ) {
      this.validation.set('Enter both the shared offer code and its Apple redemption URL.');
      return;
    }
    this.save.emit({
      enabled: value.enabled,
      configuration: {
        promotionKey: value.promotionKey,
        name: value.name.trim(),
        description: value.description.trim() || null,
        offerType: gift ? 'FREE' : 'DISCOUNT',
        distributionType: value.distributionType,
        customerType: gift ? 'PREMIUM' : 'FREE',
        startsAt,
        endsAt,
        codeExpiresAt,
        maxDistributions: unique ? value.maxDistributions : null,
        sharedCode,
        sharedRedemptionUrl,
        minimumLaunchCount: value.minimumLaunchCount,
        minimumCollectionCount: value.minimumCollectionCount,
        minimumDaysSinceInstallation: value.minimumDaysSinceInstallation,
      },
    });
  }
}

function localDateTime(value: string): string {
  const date = new Date(value);
  const pad = (part: number) => String(part).padStart(2, '0');
  return (
    date.getFullYear() +
    '-' +
    pad(date.getMonth() + 1) +
    '-' +
    pad(date.getDate()) +
    'T' +
    pad(date.getHours()) +
    ':' +
    pad(date.getMinutes()) +
    ':' +
    pad(date.getSeconds())
  );
}

function toInstant(value: string, original?: string): string | null {
  const full = value.length === 16 ? value + ':00' : value;
  if (original && full === localDateTime(original)) return original;
  const date = new Date(full);
  return Number.isFinite(date.getTime()) && localDateTime(date.toISOString()) === full
    ? date.toISOString()
    : null;
}
