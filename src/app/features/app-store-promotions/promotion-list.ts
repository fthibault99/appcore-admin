import { DatePipe } from '@angular/common';
import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  catchError,
  finalize,
  forkJoin,
  from,
  interval,
  map,
  mergeMap,
  of,
  Subscription,
  switchMap,
  tap,
  toArray,
} from 'rxjs';
import { AdminAppStoreService } from '../../core/app-store/admin-app-store.service';
import { AppStoreApplication } from '../../core/app-store/app-store-notification.models';
import {
  PromotionCampaign,
  PromotionKey,
  PromotionStatistics,
} from '../../core/app-store/app-store-promotion.models';
import { AdminHeaderComponent } from '../../shared/admin-header/admin-header';
import { PromotionFormComponent, PromotionSave } from './promotion-form';
import {
  confirmDeactivation,
  customerLabels,
  distributionLabels,
  offerLabels,
  promotionError,
  promotionKeyLabels,
  scheduleZone,
  statusLabels,
  statusOf,
  statusOrder,
  PromotionStatus,
} from './promotion-view';

@Component({
  selector: 'app-promotion-list',
  imports: [AdminHeaderComponent, DatePipe, FormsModule, RouterLink, PromotionFormComponent],
  templateUrl: './promotion-list.html',
  styleUrl: './promotions.scss',
})
export class PromotionListComponent implements OnInit {
  private readonly api = inject(AdminAppStoreService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroy = inject(DestroyRef);
  private request?: Subscription;
  readonly applicationId = signal('');
  readonly application = signal<AppStoreApplication | undefined>(undefined);
  readonly campaigns = signal<PromotionCampaign[]>([]);
  readonly statistics = signal(new Map<string, PromotionStatistics>());
  readonly statsFailed = signal(false);
  readonly loading = signal(true);
  readonly pending = signal(false);
  readonly creating = signal(false);
  readonly error = signal('');
  readonly actionError = signal('');
  readonly success = signal('');
  readonly statusFilter = signal<PromotionStatus | ''>('');
  readonly keyFilter = signal<PromotionKey | ''>('');
  readonly now = signal(Date.now());
  readonly labels = {
    key: promotionKeyLabels,
    offer: offerLabels,
    distribution: distributionLabels,
    customer: customerLabels,
    status: statusLabels,
  };
  readonly statuses = statusOrder;
  readonly zone = scheduleZone;

  readonly rows = computed(() =>
    this.campaigns()
      .map((campaign) => {
        const stats = this.statistics().get(campaign.id);
        return { campaign, stats, status: statusOf(campaign, stats, this.now()) };
      })
      .filter(
        ({ campaign, status }) =>
          (!this.keyFilter() || campaign.promotion.promotionKey === this.keyFilter()) &&
          (!this.statusFilter() || status === this.statusFilter()),
      )
      .sort(
        (a, b) =>
          statusOrder.indexOf(a.status) - statusOrder.indexOf(b.status) ||
          Date.parse(a.campaign.promotion.startsAt) - Date.parse(b.campaign.promotion.startsAt),
      ),
  );

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroy)).subscribe((params) => {
      this.applicationId.set(params.get('applicationId') ?? '');
      this.application.set(undefined);
      this.creating.set(false);
      this.actionError.set('');
      this.success.set('');
      this.load();
    });
    interval(30_000)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe(() => this.now.set(Date.now()));
  }

  load(): void {
    this.request?.unsubscribe();
    const applicationId = this.applicationId();
    this.loading.set(true);
    this.error.set('');
    this.statsFailed.set(false);
    this.statistics.set(new Map());
    this.request = forkJoin({
      applications: this.api.getApplications(),
      campaigns: this.api.getPromotionCampaigns(applicationId),
    })
      .pipe(
        switchMap(({ applications, campaigns }) => {
          const application = applications.find((app) => app.id === applicationId);
          if (!application) throw new Error('Application not found');
          this.application.set(application);
          this.campaigns.set(campaigns);
          return from(
            campaigns.filter((campaign) => campaign.promotion.distributionType === 'UNIQUE_CODE'),
          ).pipe(
            mergeMap(
              (campaign) =>
                this.api.getPromotionStatistics(applicationId, campaign.id).pipe(
                  catchError(() => {
                    this.statsFailed.set(true);
                    return of(null);
                  }),
                ),
              4,
            ),
            toArray(),
          );
        }),
        takeUntilDestroyed(this.destroy),
      )
      .subscribe({
        next: (statistics) => {
          this.statistics.set(
            new Map(
              statistics
                .filter((stats) => stats !== null)
                .map((stats) => [stats.campaignId, stats]),
            ),
          );
          this.now.set(Date.now());
          this.loading.set(false);
        },
        error: (error) => {
          this.error.set(promotionError(error, 'Unable to load campaigns for this application.'));
          this.loading.set(false);
        },
      });
  }

  create({ configuration, enabled }: PromotionSave): void {
    if (this.pending()) return;
    const applicationId = this.applicationId();
    this.pending.set(true);
    this.actionError.set('');
    this.success.set('');
    this.api
      .createPromotionCampaign(applicationId, configuration)
      .pipe(
        tap(() => {
          if (this.applicationId() === applicationId) this.creating.set(false);
        }),
        switchMap((campaign) =>
          enabled
            ? this.api.setPromotionEnabled(applicationId, campaign.id, true).pipe(
                map(() => 'Campaign created and enabled.'),
                catchError((error) =>
                  of(promotionError(error, 'Unable to activate the campaign.')),
                ),
              )
            : of('Campaign created.'),
        ),
        takeUntilDestroyed(this.destroy),
        finalize(() => this.pending.set(false)),
      )
      .subscribe({
        next: (message) => {
          if (this.applicationId() !== applicationId) return;
          if (message.startsWith('Campaign created')) this.success.set(message);
          else this.actionError.set('Campaign saved as disabled. ' + message);
          this.load();
        },
        error: (error) => {
          if (this.applicationId() === applicationId)
            this.actionError.set(promotionError(error, 'Unable to create the campaign.'));
        },
      });
  }

  toggle(campaign: PromotionCampaign): void {
    if (this.pending() || (campaign.enabled && !confirmDeactivation(campaign))) return;
    const applicationId = this.applicationId();
    this.pending.set(true);
    this.actionError.set('');
    this.success.set('');
    this.api
      .setPromotionEnabled(applicationId, campaign.id, !campaign.enabled)
      .pipe(
        takeUntilDestroyed(this.destroy),
        finalize(() => this.pending.set(false)),
      )
      .subscribe({
        next: () => {
          if (this.applicationId() !== applicationId) return;
          this.success.set(campaign.enabled ? 'Campaign deactivated.' : 'Campaign enabled.');
          this.load();
        },
        error: (error) => {
          if (this.applicationId() === applicationId)
            this.actionError.set(promotionError(error, 'Unable to change the campaign status.'));
        },
      });
  }
}
