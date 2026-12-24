import { DatePipe, DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom, timer } from 'rxjs';
import { appStoreApprovalId } from '../../core/app-store/app-store-event-approval.models';
import { AdminAppStoreService } from '../../core/app-store/admin-app-store.service';
import {
  AppStoreCatalogApp,
  AppStoreCatalogVersion,
} from '../../core/app-store/app-store-approval.models';
import {
  APP_STORE_SCREENSHOT_BATCH_PARAM,
  ScreenshotBatch,
  ScreenshotItem,
  ScreenshotReconciliationReview,
} from '../../core/app-store/app-store-screenshot.models';

@Component({
  selector: 'app-store-screenshot-approvals',
  imports: [DatePipe, DecimalPipe, FormsModule],
  templateUrl: './app-store-screenshot-approvals.html',
  styleUrls: [
    '../app-store-approvals/app-store-approvals.scss',
    './app-store-screenshot-approvals.scss',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppStoreScreenshotApprovalsComponent implements OnInit {
  private readonly service = inject(AdminAppStoreService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  readonly batches = signal<ScreenshotBatch[]>([]);
  private readonly apps = signal<AppStoreCatalogApp[]>([]);
  private readonly versions = signal(new Map<string, AppStoreCatalogVersion[]>());
  readonly selected = signal<ScreenshotBatch | null>(null);
  readonly reconciliation = signal<ScreenshotReconciliationReview | null>(null);
  readonly loading = signal(false);
  readonly working = signal(false);
  readonly listError = signal('');
  readonly detailError = signal('');
  readonly message = signal('');
  readonly decisionBlocked = signal(false);
  readonly filter = signal('ALL');
  readonly archived = signal(false);
  readonly checkedIds = signal(new Set<string>());
  readonly search = signal('');
  private readonly now = signal(Date.now());
  readonly busy = computed(() => this.loading() || this.working());
  readonly visibleBatches = computed(() => {
    const filter = this.filter();
    const search = this.search().trim().toLowerCase();
    return this.batches().filter((batch) => {
      const status = this.displayState(batch);
      return (
        !!batch.archived === this.archived() &&
        (filter === 'ALL' || filter === status) &&
        [
          batch.id,
          batch.manifest.appId,
          batch.manifest.versionId,
          batch.owner,
          this.appLabel(batch),
          this.versionLabel(batch),
          ...batch.manifest.selections.map(
            (selection) => selection.locale + ' ' + selection.placementGroup,
          ),
        ].some((value) => value.toLowerCase().includes(search))
      );
    });
  });
  readonly eligibleBatches = computed(() =>
    this.visibleBatches().filter((batch) => this.archived() || this.canArchive(batch)),
  );
  readonly checkedVisibleIds = computed(() =>
    this.eligibleBatches()
      .filter((batch) => this.checkedIds().has(batch.id))
      .map((batch) => batch.id),
  );
  readonly pendingCount = computed(
    () => this.batches().filter((batch) => this.displayState(batch) === 'PENDING_APPROVAL').length,
  );
  readonly groups = computed(() => {
    const batch = this.selected();
    if (!batch) return [];
    const items = new Map(
      batch.progress.items.map((item) => [this.itemKey(item.selection, item.position), item]),
    );
    return batch.review.map((review) => {
      const selectionIndex = batch.manifest.selections.findIndex(
        (selection) =>
          selection.locale === review.locale && selection.placementGroup === review.placementGroup,
      );
      const removals = new Set(review.removals.map((placement) => placement.id));
      const additions = new Set(review.additionPositions);
      return {
        ...review,
        original: review.before.map((placement) => ({
          ...placement,
          removed: removals.has(placement.id),
        })),
        files: review.desired.map((file, index) => {
          const position = review.replacementPositions?.[index] ?? index;
          return {
            ...file,
            position,
            added: additions.has(position),
            item: items.get(this.itemKey(selectionIndex, index)),
          };
        }).sort((first, second) => first.position - second.position),
      };
    });
  });
  readonly canApprove = computed(() => {
    const batch = this.selected();
    return (
      !!batch &&
      this.displayState(batch) === 'PENDING_APPROVAL' &&
      /^[a-f0-9]{64}$/.test(batch.planHash) &&
      !this.busy() &&
      !this.decisionBlocked()
    );
  });
  readonly canAbandon = computed(() => {
    const review = this.reconciliation();
    return (
      !!review &&
      /^[a-f0-9]{64}$/.test(review.observedHash) &&
      this.selected()?.state === 'UNCERTAIN' &&
      !!this.selected()?.progress.pending &&
      !this.busy() &&
      !this.decisionBlocked()
    );
  });

  ngOnInit(): void {
    void this.reload();
    this.service
      .getConnectApps()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (apps) => this.apps.set(apps),
        error: () => {
          /* Exact Apple application IDs are available from the manifest. */
        },
      });
    timer(15_000, 15_000)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.now.set(Date.now());
        // Keep the reviewed reconciliation snapshot stable until the administrator reloads it.
        if (!this.reconciliation() && !this.listError()) void this.load(false);
      });
  }

  async reload(): Promise<void> {
    if (this.busy()) return;
    this.reconciliation.set(null);
    this.decisionBlocked.set(true);
    this.detailError.set('');
    this.message.set('');
    await this.load(true);
    const linkedId = appStoreApprovalId(
      this.route.snapshot.queryParamMap.get(APP_STORE_SCREENSHOT_BATCH_PARAM),
    );
    if (!this.selected() && linkedId && !this.destroyRef.destroyed) await this.open(linkedId);
  }

  private async load(explicit: boolean): Promise<void> {
    if (this.busy() || this.destroyRef.destroyed) return;
    this.loading.set(true);
    this.now.set(Date.now());
    this.listError.set('');
    try {
      const batches = await firstValueFrom(
        this.service
          .listScreenshotBatches(this.archived())
          .pipe(takeUntilDestroyed(this.destroyRef)),
      );
      if (this.destroyRef.destroyed) return;
      this.batches.set(batches);
      const selected = this.selected();
      if (selected) {
        const listed = batches.find((batch) => batch.id === selected.id);
        if (listed && !explicit) {
          // Only progress may change without an explicit new review.
          if (listed.planHash === selected.planHash) this.selected.set(listed);
          else {
            this.decisionBlocked.set(true);
            this.detailError.set('The plan changed. Reload the request before approving it.');
          }
        } else if (explicit) {
          const detail = await firstValueFrom(
            this.service.getScreenshotBatch(selected.id).pipe(takeUntilDestroyed(this.destroyRef)),
          );
          if (!this.destroyRef.destroyed) this.selected.set(detail);
        }
      }
      if (explicit && !this.destroyRef.destroyed) this.decisionBlocked.set(false);
    } catch (error) {
      if (!this.destroyRef.destroyed) {
        this.listError.set(this.errorText(error, 'Unable to load screenshot batches.'));
        this.decisionBlocked.set(true);
      }
    } finally {
      this.loading.set(false);
    }
  }

  canArchive(batch: ScreenshotBatch): boolean {
    return ['COMPLETED', 'FAILED', 'CANCELLED'].includes(batch.state) && !batch.progress.pending;
  }

  async changeArchiveFilter(archived: boolean): Promise<void> {
    if (this.busy() || archived === this.archived()) return;
    this.archived.set(archived);
    this.filter.set('ALL');
    this.checkedIds.set(new Set());
    this.selected.set(null);
    this.reconciliation.set(null);
    this.batches.set([]);
    this.message.set('');
    this.detailError.set('');
    await this.load(true);
  }

  toggleBatch(id: string, checked: boolean): void {
    this.checkedIds.update((ids) => {
      const next = new Set(ids);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  toggleAll(checked: boolean): void {
    this.checkedIds.set(new Set(checked ? this.eligibleBatches().map((batch) => batch.id) : []));
  }

  async archiveSelection(): Promise<void> {
    const ids = this.checkedVisibleIds();
    if (this.busy() || !ids.length) return;
    const archived = !this.archived();
    this.working.set(true);
    this.detailError.set('');
    this.message.set('');
    try {
      const { batchIds } = await firstValueFrom(
        this.service
          .setScreenshotBatchesArchived(ids, archived)
          .pipe(takeUntilDestroyed(this.destroyRef)),
      );
      if (this.destroyRef.destroyed) return;
      const changed = new Set(batchIds);
      this.batches.update((rows) => rows.filter((batch) => !changed.has(batch.id)));
      if (changed.has(this.selected()?.id ?? '')) {
        this.selected.set(null);
        this.reconciliation.set(null);
      }
      this.checkedIds.set(new Set());
      this.message.set(
        `${archived ? 'Archived' : 'Restored'} ${changed.size} of ${ids.length} selected batches.`,
      );
    } catch (error) {
      if (!this.destroyRef.destroyed)
        this.detailError.set(this.errorText(error, 'Unable to update the selected batches.'));
    } finally {
      this.working.set(false);
    }
    await this.load(false);
  }

  async open(id: string): Promise<void> {
    if (this.busy()) return;
    this.working.set(true);
    this.selected.set(null);
    this.reconciliation.set(null);
    this.detailError.set('');
    this.message.set('');
    this.decisionBlocked.set(true);
    this.now.set(Date.now());
    try {
      const batch = await firstValueFrom(
        this.service.getScreenshotBatch(id).pipe(takeUntilDestroyed(this.destroyRef)),
      );
      if (!this.destroyRef.destroyed) {
        this.selected.set(batch);
        this.updateList(batch);
        if (!batch.manifest.customProductPageId) this.loadVersions(batch.manifest.appId);
        this.decisionBlocked.set(false);
      }
    } catch (error) {
      if (!this.destroyRef.destroyed)
        this.detailError.set(this.errorText(error, 'Unable to open this screenshot batch.'));
    } finally {
      this.working.set(false);
    }
  }

  async approve(): Promise<void> {
    this.now.set(Date.now());
    const batch = this.selected();
    if (!batch || !this.canApprove()) return;
    const removals = this.removalCount(batch);
    const target = batch.manifest.customProductPageId
      ? `custom product page ${batch.manifest.customProductPageName || batch.manifest.customProductPageId}`
      : `app version ${batch.manifest.versionId}`;
    if (
      !window.confirm(
        `Approve this entire screenshot batch for ${batch.manifest.appId}, ${target} (${batch.manifest.selections.length} locale/device groups, ${removals} screenshot placements to remove)? Screenshots Editor will continue the upload and placement workflow.`,
      )
    )
      return;
    this.working.set(true);
    this.detailError.set('');
    this.message.set('');
    try {
      const approved = await firstValueFrom(
        this.service
          .approveScreenshotBatch(batch.id, batch.planHash)
          .pipe(takeUntilDestroyed(this.destroyRef)),
      );
      if (!this.destroyRef.destroyed) {
        this.selected.set(approved);
        this.updateList(approved);
        this.message.set(
          'Batch approved. Screenshots Editor can now reserve, upload and apply the reviewed screenshots.',
        );
      }
    } catch (error) {
      if (!this.destroyRef.destroyed) {
        this.decisionBlocked.set(true);
        this.detailError.set(
          this.errorText(
            error,
            'Unable to confirm approval. Reload and review the batch before retrying.',
          ),
        );
      }
    } finally {
      this.working.set(false);
    }
  }

  async reviewReconciliation(): Promise<void> {
    const batch = this.selected();
    if (this.busy() || batch?.state !== 'UNCERTAIN' || !batch.progress.pending) return;
    this.working.set(true);
    this.reconciliation.set(null);
    this.detailError.set('');
    this.message.set('');
    try {
      const review = await firstValueFrom(
        this.service
          .getScreenshotReconciliation(batch.id)
          .pipe(takeUntilDestroyed(this.destroyRef)),
      );
      if (!this.destroyRef.destroyed) {
        this.reconciliation.set(review);
        this.decisionBlocked.set(false);
      }
    } catch (error) {
      if (!this.destroyRef.destroyed)
        this.detailError.set(
          this.errorText(
            error,
            'Unable to read the current Apple placements. Reload before trying again.',
          ),
        );
    } finally {
      this.working.set(false);
    }
  }

  async abandon(): Promise<void> {
    const batch = this.selected();
    const review = this.reconciliation();
    if (!batch || !review || !this.canAbandon()) return;
    if (
      !window.confirm(
        'Abandon this uncertain batch after reviewing the current Apple placements? Previously completed Apple changes will remain in place.',
      )
    )
      return;
    this.working.set(true);
    this.detailError.set('');
    this.message.set('');
    try {
      const cancelled = await firstValueFrom(
        this.service
          .abandonScreenshotBatch(batch.id, review.observedHash)
          .pipe(takeUntilDestroyed(this.destroyRef)),
      );
      if (!this.destroyRef.destroyed) {
        this.selected.set(cancelled);
        this.updateList(cancelled);
        this.reconciliation.set(null);
        this.message.set(
          'Batch abandoned. Screenshots Editor can create a new proposal from the current Apple placements.',
        );
      }
    } catch (error) {
      if (!this.destroyRef.destroyed) {
        this.reconciliation.set(null);
        this.decisionBlocked.set(true);
        this.detailError.set(
          this.errorText(
            error,
            'Unable to confirm abandonment. Reload and review the current Apple snapshot.',
          ),
        );
      }
    } finally {
      this.working.set(false);
    }
  }

  appLabel(batch: ScreenshotBatch): string {
    return (
      this.apps().find((app) => app.id === batch.manifest.appId)?.name ??
      `App ${batch.manifest.appId}`
    );
  }

  versionLabel(batch: ScreenshotBatch): string {
    if (batch.manifest.customProductPageId) {
      return `Custom product page · ${batch.manifest.customProductPageName || batch.manifest.customProductPageId}`;
    }
    const version = this.versions()
      .get(batch.manifest.appId)
      ?.find((row) => row.id === batch.manifest.versionId);
    return version ? `${version.version} · ${version.platform}` : batch.manifest.versionId;
  }

  private loadVersions(appId: string): void {
    if (this.versions().has(appId)) return;
    this.service
      .getConnectVersions(appId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (versions) => this.versions.update((rows) => new Map(rows).set(appId, versions)),
        error: () => {
          /* The exact version ID still identifies the reviewed batch. */
        },
      });
  }

  displayState(batch: ScreenshotBatch): string {
    if (
      ['PENDING_APPROVAL', 'APPROVED'].includes(batch.state) &&
      Date.parse(batch.expiresAt) <= this.now()
    )
      return 'EXPIRED';
    return batch.state;
  }

  statusLabel(state: string): string {
    const labels: Record<string, string> = {
      PENDING_APPROVAL: 'Awaiting approval',
      APPROVED: 'Approved',
      EXPIRED: 'Expired',
      UNCERTAIN: 'Outcome uncertain',
      COMPLETED: 'Completed',
      FAILED: 'Failed',
      CANCELLED: 'Cancelled',
      RESERVED: 'Reserved · waiting for upload',
      UPLOADING: 'Uploading',
      UPLOAD_REPORTED: 'Upload reported',
      PROCESSING: 'Processing at Apple',
      READY: 'Ready for placement',
      PLACED: 'Placed and verified',
    };
    return labels[state] ?? state;
  }

  itemLabel(item: ScreenshotItem | undefined): string {
    return item ? this.statusLabel(item.state) : 'Unavailable';
  }

  readyCount(batch: ScreenshotBatch): number {
    return batch.progress.items.filter((item) => item.state === 'READY' || item.state === 'PLACED')
      .length;
  }

  placedCount(batch: ScreenshotBatch): number {
    return batch.progression.PLACED ?? 0;
  }

  removalCount(batch: ScreenshotBatch): number {
    return batch.review.reduce((total, group) => total + group.removals.length, 0);
  }

  additionCount(batch: ScreenshotBatch): number {
    return batch.review.reduce((total, group) => total + group.additionPositions.length, 0);
  }

  private itemKey(selection: number, position: number): string {
    return `${selection}:${position}`;
  }

  private updateList(batch: ScreenshotBatch): void {
    this.batches.update((rows) => rows.map((row) => (row.id === batch.id ? batch : row)));
  }

  private errorText(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 401) {
        const id =
          appStoreApprovalId(this.selected()?.id) ??
          appStoreApprovalId(
            this.route.snapshot.queryParamMap.get(APP_STORE_SCREENSHOT_BATCH_PARAM),
          );
        void this.router.navigate(
          ['/login'],
          id
            ? {
                queryParams: { [APP_STORE_SCREENSHOT_BATCH_PARAM]: id },
              }
            : {},
        );
        return 'Sign in again to continue.';
      }
      if (error.error?.code === 'WRITES_DISABLED')
        return 'Apple writes are disabled in AppCore configuration.';
      if (error.status === 403) return 'Administrator access was refused. Reload your session.';
      if (error.status === 404)
        return 'Screenshot batch or administration endpoint unavailable. Check that screenshot management is enabled in AppCore.';
      if (typeof error.error?.message === 'string') return error.error.message;
    }
    return fallback;
  }
}
