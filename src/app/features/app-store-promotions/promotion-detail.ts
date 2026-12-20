import { DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import {
  catchError,
  finalize,
  forkJoin,
  interval,
  map,
  of,
  Subscription,
  switchMap,
  tap,
} from 'rxjs';
import { AdminAppStoreService } from '../../core/app-store/admin-app-store.service';
import { AppStoreApplication } from '../../core/app-store/app-store-notification.models';
import {
  PromotionCampaign,
  PromotionCodePage,
  PromotionImportResult,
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
  promotionRoute,
  scheduleZone,
  statusLabels,
  statusOf,
} from './promotion-view';

@Component({
  selector: 'app-promotion-detail',
  imports: [
    AdminHeaderComponent,
    DatePipe,
    DecimalPipe,
    FormsModule,
    NgTemplateOutlet,
    RouterLink,
    PromotionFormComponent,
  ],
  templateUrl: './promotion-detail.html',
  styleUrl: './promotions.scss',
})
export class PromotionDetailComponent implements OnInit {
  private readonly api = inject(AdminAppStoreService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroy = inject(DestroyRef);
  private detailsRequest?: Subscription;
  private statisticsRequest?: Subscription;
  private codesRequest?: Subscription;
  readonly applicationId = signal('');
  readonly campaignId = signal('');
  readonly application = signal<AppStoreApplication | undefined>(undefined);
  readonly campaign = signal<PromotionCampaign | undefined>(undefined);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly actionError = signal('');
  readonly success = signal('');
  readonly pending = signal<'save' | 'toggle' | 'import' | null>(null);
  readonly editing = signal(false);
  readonly prioritizeImport = signal(false);
  readonly now = signal(Date.now());
  readonly statistics = signal<PromotionStatistics | undefined>(undefined);
  readonly statsLoading = signal(false);
  readonly statsError = signal('');
  readonly codePage = signal<PromotionCodePage | undefined>(undefined);
  readonly codesLoading = signal(false);
  readonly codesError = signal('');
  readonly codeFilter = signal<'all' | 'available' | 'assigned'>('all');
  readonly file = signal<File | undefined>(undefined);
  readonly importError = signal('');
  readonly importResult = signal<PromotionImportResult | undefined>(undefined);
  readonly labels = {
    key: promotionKeyLabels,
    offer: offerLabels,
    distribution: distributionLabels,
    customer: customerLabels,
    status: statusLabels,
  };
  readonly zone = scheduleZone;
  readonly listRoute = computed(() => promotionRoute(this.applicationId()));
  readonly status = computed(() => {
    const campaign = this.campaign();
    return campaign ? statusOf(campaign, this.statistics(), this.now()) : 'disabled';
  });
  readonly visibleCodes = computed(
    () =>
      this.codePage()?.content.filter(
        (code) =>
          this.codeFilter() === 'all' ||
          (this.codeFilter() === 'assigned' ? code.assignedAt !== null : code.assignedAt === null),
      ) ?? [],
  );

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroy)).subscribe((params) => {
      this.detailsRequest?.unsubscribe();
      this.statisticsRequest?.unsubscribe();
      this.codesRequest?.unsubscribe();
      this.applicationId.set(params.get('applicationId') ?? '');
      this.campaignId.set(params.get('campaignId') ?? '');
      this.application.set(undefined);
      this.campaign.set(undefined);
      this.statistics.set(undefined);
      this.codePage.set(undefined);
      this.file.set(undefined);
      this.importResult.set(undefined);
      this.importError.set('');
      this.actionError.set('');
      this.success.set('');
      this.editing.set(this.route.snapshot.queryParamMap.has('edit'));
      this.prioritizeImport.set(this.route.snapshot.queryParamMap.has('import'));
      this.load();
    });
    interval(30_000)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe(() => this.now.set(Date.now()));
  }

  load(): void {
    this.detailsRequest?.unsubscribe();
    const applicationId = this.applicationId();
    const id = this.campaignId();
    this.loading.set(true);
    this.error.set('');
    this.detailsRequest = forkJoin({
      applications: this.api.getApplications(),
      campaign: this.api.getPromotionCampaign(applicationId, id),
    })
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: ({ applications, campaign }) => {
          const application = applications.find((app) => app.id === applicationId);
          if (!application) {
            this.error.set('Application not found.');
          } else {
            this.application.set(application);
            this.campaign.set(campaign);
            this.now.set(Date.now());
            if (campaign.promotion.distributionType === 'UNIQUE_CODE') {
              this.refreshStatistics();
              this.loadCodes(0);
            }
          }
          this.loading.set(false);
        },
        error: (error) => {
          this.error.set(promotionError(error, 'Unable to load this campaign.'));
          this.loading.set(false);
        },
      });
  }

  refreshStatistics(): void {
    this.statisticsRequest?.unsubscribe();
    this.statsLoading.set(true);
    this.statsError.set('');
    this.statisticsRequest = this.api
      .getPromotionStatistics(this.applicationId(), this.campaignId())
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (statistics) => {
          this.statistics.set(statistics);
          this.statsLoading.set(false);
        },
        error: (error) => {
          this.statsError.set(promotionError(error, 'Unable to load statistics.'));
          this.statsLoading.set(false);
        },
      });
  }

  loadCodes(page: number): void {
    this.codesRequest?.unsubscribe();
    this.codesLoading.set(true);
    this.codesError.set('');
    this.codesRequest = this.api
      .getPromotionCodes(this.applicationId(), this.campaignId(), page, 50)
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (result) => {
          this.codePage.set(result);
          this.codesLoading.set(false);
        },
        error: (error) => {
          this.codesError.set(promotionError(error, 'Unable to load codes.'));
          this.codesLoading.set(false);
        },
      });
  }

  toggle(): void {
    const campaign = this.campaign();
    if (!campaign || this.pending() || (campaign.enabled && !confirmDeactivation(campaign))) return;
    const app = this.applicationId();
    this.start('toggle');
    this.api
      .setPromotionEnabled(app, campaign.id, !campaign.enabled)
      .pipe(
        takeUntilDestroyed(this.destroy),
        finalize(() => this.pending.set(null)),
      )
      .subscribe({
        next: (updated) =>
          this.finish(updated, campaign.enabled ? 'Campaign deactivated.' : 'Campaign enabled.'),
        error: (error) =>
          this.report(app, campaign.id, error, 'Unable to change the campaign status.'),
      });
  }

  edit({ configuration, enabled }: PromotionSave): void {
    const campaign = this.campaign();
    if (
      !campaign ||
      this.pending() ||
      (campaign.enabled && !enabled && !confirmDeactivation(campaign))
    )
      return;
    const app = this.applicationId();
    this.start('save');
    this.api
      .updatePromotionCampaign(app, campaign.id, configuration)
      .pipe(
        tap((updated) => {
          if (this.matches(app, campaign.id)) {
            this.campaign.set(updated);
            this.editing.set(false);
          }
        }),
        switchMap((updated) =>
          updated.enabled === enabled
            ? of({ campaign: updated, warning: '' })
            : this.api.setPromotionEnabled(app, campaign.id, enabled).pipe(
                map((campaign) => ({ campaign, warning: '' })),
                catchError((error) =>
                  of({
                    campaign: updated,
                    warning: promotionError(error, 'Unable to change the campaign status.'),
                  }),
                ),
              ),
        ),
        takeUntilDestroyed(this.destroy),
        finalize(() => this.pending.set(null)),
      )
      .subscribe({
        next: (result) => {
          this.finish(result.campaign, 'Campaign changes saved.');
          if (result.warning && this.matches(app, campaign.id)) {
            this.actionError.set('Configuration saved. ' + result.warning);
          }
        },
        error: (error) => this.report(app, campaign.id, error, 'Unable to save the campaign.'),
      });
  }

  selectFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.setFile(input.files?.item(0) ?? undefined);
    input.value = '';
  }

  dropFile(event: DragEvent): void {
    event.preventDefault();
    this.setFile(event.dataTransfer?.files.item(0) ?? undefined);
  }

  private setFile(file: File | undefined): void {
    if (this.pending() || !file) return;
    this.importError.set('');
    this.file.set(undefined);
    if (!file.name.toLowerCase().endsWith('.csv') || file.size === 0 || file.size > 1024 * 1024) {
      this.importError.set('Select a non-empty Apple CSV file up to 1 MiB.');
      return;
    }
    this.file.set(file);
  }

  importCodes(): void {
    const campaign = this.campaign();
    const file = this.file();
    if (!campaign || !file || this.pending()) return;
    const app = this.applicationId();
    this.start('import');
    this.importError.set('');
    this.importResult.set(undefined);
    this.file.set(undefined);
    this.api
      .importPromotionCodes(app, campaign.id, file)
      .pipe(
        takeUntilDestroyed(this.destroy),
        finalize(() => this.pending.set(null)),
      )
      .subscribe({
        next: (result) => {
          if (!this.matches(app, campaign.id)) return;
          this.importResult.set(result);
          this.success.set('CSV import processed.');
          this.refreshStatistics();
          this.loadCodes(0);
        },
        error: (error) => {
          if (this.matches(app, campaign.id)) {
            this.importError.set(
              promotionError(error, 'Unable to import codes. Select the file again to retry.'),
            );
          }
        },
      });
  }

  private start(action: 'save' | 'toggle' | 'import'): void {
    this.pending.set(action);
    this.actionError.set('');
    this.success.set('');
  }

  private finish(campaign: PromotionCampaign, message: string): void {
    if (!this.matches(campaign.applicationId, campaign.id)) return;
    this.campaign.set(campaign);
    this.now.set(Date.now());
    this.success.set(message);
    if (campaign.promotion.distributionType === 'UNIQUE_CODE') this.refreshStatistics();
  }

  private matches(app: string, campaign: string): boolean {
    return app === this.applicationId() && campaign === this.campaignId();
  }

  private report(app: string, campaign: string, error: unknown, fallback: string): void {
    if (this.matches(app, campaign)) this.actionError.set(promotionError(error, fallback));
  }
}
