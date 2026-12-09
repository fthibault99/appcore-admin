import { DatePipe, JsonPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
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

  ngOnInit(): void {
    this.load();
    const id = appStoreApprovalId(this.route.snapshot.queryParamMap.get(APP_STORE_APPROVAL_PARAM));
    if (id) this.open(id);
  }

  reload(): void {
    const id =
      this.selected()?.request.id ??
      appStoreApprovalId(this.route.snapshot.queryParamMap.get(APP_STORE_APPROVAL_PARAM));
    this.decisionError.set('');
    this.load();
    if (id) this.open(id);
  }

  open(id: string): void {
    if (this.reviewing() || this.deciding()) return;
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

  decide(decision: 'approve' | 'reject'): void {
    const detail = this.selected();
    if (
      !detail ||
      detail.request.status !== 'PENDING_APPROVAL' ||
      this.deciding() ||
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
        next: (rows) => this.requests.set(rows),
        error: (error: unknown) =>
          this.listError.set(this.message(error, 'Unable to load event requests.')),
      });
  }

  private message(error: unknown, fallback: string): string {
    return error instanceof HttpErrorResponse && typeof error.error?.message === 'string'
      ? error.error.message
      : fallback;
  }
}
