import { DatePipe, JsonPipe } from '@angular/common';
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
import { ActivatedRoute } from '@angular/router';
import { finalize } from 'rxjs';
import { AdminAppStoreService } from '../../core/app-store/admin-app-store.service';
import {
  APP_STORE_APPROVAL_PARAM,
  AppStoreEventApprovalDetail,
  AppStoreEventApprovalSummary,
  appStoreApprovalId,
} from '../../core/app-store/app-store-event-approval.models';

@Component({
  selector: 'app-store-event-approval-inbox',
  imports: [DatePipe, JsonPipe],
  templateUrl: './app-store-event-approval-inbox.html',
  styleUrl: '../app-store-approvals/app-store-approvals.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppStoreEventApprovalInboxComponent implements OnInit {
  private readonly service = inject(AdminAppStoreService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  readonly requests = signal<AppStoreEventApprovalSummary[]>([]);
  readonly selected = signal<AppStoreEventApprovalDetail | null>(null);
  readonly loading = signal(false);
  readonly reviewing = signal(false);
  readonly deciding = signal(false);
  readonly listError = signal('');
  readonly detailError = signal('');
  readonly decisionError = signal('');
  readonly deleting = signal(false);
  readonly deleteError = signal('');
  readonly deleteMessage = signal('');
  readonly checkedIds = signal(new Set<string>());
  readonly busy = computed(
    () => this.loading() || this.reviewing() || this.deciding() || this.deleting(),
  );
  private deletedLinkId: string | null = null;

  ngOnInit(): void {
    this.load();
    const id = appStoreApprovalId(this.route.snapshot.queryParamMap.get(APP_STORE_APPROVAL_PARAM));
    if (id) this.open(id);
  }

  reload(): void {
    if (this.busy()) return;
    const id =
      this.selected()?.request.id ??
      appStoreApprovalId(this.route.snapshot.queryParamMap.get(APP_STORE_APPROVAL_PARAM));
    this.decisionError.set('');
    this.load();
    if (id && id !== this.deletedLinkId) this.open(id);
  }

  open(id: string): void {
    if (this.reviewing() || this.deciding() || this.deleting()) return;
    this.selected.set(null);
    this.detailError.set('');
    this.decisionError.set('');
    this.reviewing.set(true);
    this.service
      .getEventApprovalRequest(id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.reviewing.set(false)),
      )
      .subscribe({
        next: (detail) => this.selected.set(detail),
        error: (error: unknown) =>
          this.detailError.set(this.message(error, 'Unable to open this request.')),
      });
  }

  toggleRequest(id: string, checked: boolean): void {
    this.checkedIds.update((ids) => {
      const updated = new Set(ids);
      if (checked) updated.add(id);
      else updated.delete(id);
      return updated;
    });
  }

  toggleAll(checked: boolean): void {
    this.checkedIds.set(new Set(checked ? this.requests().map((request) => request.id) : []));
  }

  deleteSelected(): void {
    const ids = [...this.checkedIds()];
    if (this.busy() || !ids.length) return;
    if (
      !window.confirm(
        `Permanently delete the selected App Store change requests from AppCore (${ids.length})? Any unused authorization linked only to the deleted requests will also be removed.`,
      )
    )
      return;

    this.deleting.set(true);
    this.deleteError.set('');
    this.deleteMessage.set('');
    this.service
      .deleteEventRequests(ids)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.deleting.set(false)),
      )
      .subscribe({
        next: ({ deletedIds }) => {
          const removed = new Set(deletedIds);
          const linkedId = appStoreApprovalId(
            this.route.snapshot.queryParamMap.get(APP_STORE_APPROVAL_PARAM),
          );
          if (linkedId && removed.has(linkedId)) this.deletedLinkId = linkedId;
          const selectedId = this.selected()?.request.id;
          if (selectedId && removed.has(selectedId)) this.selected.set(null);
          this.checkedIds.set(new Set());
          this.requests.update((rows) => rows.filter((request) => !removed.has(request.id)));
          this.deleteMessage.set(
            deletedIds.length === ids.length
              ? `App Store change requests deleted: ${deletedIds.length}.`
              : `Deleted ${deletedIds.length} of ${ids.length} selected requests. Reload any remaining requests to check their status.`,
          );
          this.load();
        },
        error: (error: unknown) =>
          this.deleteError.set(
            this.message(error, 'Unable to confirm deletion. Reload to verify the requests.'),
          ),
      });
  }

  decide(decision: 'approve' | 'reject'): void {
    const detail = this.selected();
    if (
      !detail ||
      detail.request.status !== 'PENDING_APPROVAL' ||
      this.busy() ||
      (decision === 'approve' && !detail.plan)
    )
      return;
    this.deciding.set(true);
    this.decisionError.set('');
    this.service
      .decideEventApprovalRequest(detail.request.id, decision, detail.planHash)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.deciding.set(false)),
      )
      .subscribe({
        next: (updated) => {
          this.selected.set({ ...detail, request: updated, plan: null, previewError: null });
          this.load();
        },
        error: (error: unknown) => {
          const message = this.message(
            error,
            'Unable to confirm the decision. Reload to verify the request.',
          );
          if (error instanceof HttpErrorResponse && error.status === 409) {
            this.deciding.set(false);
            this.open(detail.request.id);
            this.load();
          }
          this.decisionError.set(message);
        },
      });
  }

  operation(tool: AppStoreEventApprovalSummary['tool']): string {
    return {
      update_app_metadata: 'Update app metadata',
      prepare_in_app_product_version: 'Prepare purchase or subscription version',
      upsert_in_app_product_localizations: 'Update purchase or subscription labels',
      create_app_event: 'Create event draft',
      update_app_event: 'Update event draft',
      upsert_app_event_localizations: 'Update event localizations',
    }[tool];
  }

  status(value: AppStoreEventApprovalSummary['status']): string {
    return {
      PENDING_APPROVAL: 'Pending approval',
      APPROVED: 'Approved',
      REJECTED: 'Rejected',
      STALE: 'Plan changed',
      EXPIRED: 'Expired',
      CONSUMED: 'Approval used',
    }[value];
  }

  private load(): void {
    if (this.loading()) return;
    this.listError.set('');
    this.loading.set(true);
    this.service
      .listEventApprovalRequests()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: (rows) => {
          this.requests.set(rows);
          this.checkedIds.update(
            (ids) =>
              new Set(rows.filter((request) => ids.has(request.id)).map((request) => request.id)),
          );
        },
        error: (error: unknown) =>
          this.listError.set(this.message(error, 'Unable to load App Store change requests.')),
      });
  }

  private message(error: unknown, fallback: string): string {
    return error instanceof HttpErrorResponse && typeof error.error?.message === 'string'
      ? error.error.message
      : fallback;
  }
}
