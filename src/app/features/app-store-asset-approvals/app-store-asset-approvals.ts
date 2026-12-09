import { DatePipe, JsonPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { firstValueFrom, Observable } from 'rxjs';
import {
  AdminAppStoreService,
  AppStoreAssetApprovalDraft,
  AppStoreAssetApprovalPreview,
  StagedAppStoreAsset,
} from '../../core/app-store/admin-app-store.service';
import { AppStoreConnection } from '../../core/app-store/app-store-connection.models';

interface Review {
  request: AppStoreAssetApprovalDraft;
  preview: AppStoreAssetApprovalPreview;
}

@Component({
  selector: 'app-store-asset-approvals',
  imports: [DatePipe, FormsModule, JsonPipe],
  templateUrl: './app-store-asset-approvals.html',
  styleUrl: '../app-store-approvals/app-store-approvals.scss',
  styles: [
    'img { display: block; max-width: min(100%, 32rem); max-height: 24rem; object-fit: contain; }',
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppStoreAssetApprovalsComponent {
  private readonly service = inject(AdminAppStoreService);
  private readonly destroyRef = inject(DestroyRef);
  readonly connections = input<AppStoreConnection[]>([]);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly approvedUntil = signal('');
  readonly staged = signal<StagedAppStoreAsset | null>(null);
  readonly imageUrl = signal('');
  readonly review = signal<Review | null>(null);
  mode: 'upload' | 'attach' | 'submit' = 'upload';
  subject = '';
  appId = '';
  eventId = '';
  manualChecksAttested = false;
  referenceName = '';
  usage = 'EVENT_CARD';
  file: File | null = null;
  placementArgs = '';

  constructor() {
    this.destroyRef.onDestroy(() => this.releaseImage());
  }

  reset(): void {
    this.releaseImage();
    this.manualChecksAttested = false;
    this.staged.set(null);
    this.review.set(null);
    this.approvedUntil.set('');
    this.error.set('');
  }

  selectImage(input: HTMLInputElement): void {
    this.reset();
    this.file = input.files?.item(0) ?? null;
  }

  async prepare(): Promise<void> {
    const connection = this.connections().find(
      (row) => row.allowlisted && row.subject === this.subject,
    );
    if (this.busy() || !connection) return;
    this.reset();
    this.busy.set(true);
    try {
      const actor = { subject: connection.subject, clientId: connection.clientId };
      let request: AppStoreAssetApprovalDraft;
      if (this.mode === 'upload') {
        if (!this.file || !this.referenceName.trim() || !this.appId.trim()) return;
        const form = new FormData();
        form.set('subject', actor.subject);
        form.set('clientId', actor.clientId);
        form.set('appId', this.appId.trim());
        form.set('referenceName', this.referenceName.trim());
        form.set('category', 'CREATIVE_ASSETS');
        form.set('intendedUsage', this.usage);
        form.set('file', this.file);
        const staged = await this.read(this.service.stageAsset(form));
        const image = await this.read(
          this.service.getStagedAssetImage(staged, actor.subject, actor.clientId),
        );
        if (this.destroyRef.destroyed) return;
        this.imageUrl.set(URL.createObjectURL(image));
        this.staged.set(staged);
        request = {
          ...actor,
          tool: 'upload_app_asset',
          arguments: { appId: staged.appId, stagedAssetId: staged.stagedAssetId },
        };
      } else if (this.mode === 'submit') {
        if (!this.appId.trim() || !this.eventId.trim()) return;
        request = {
          ...actor,
          tool: 'submit_app_event_for_review',
          arguments: { appId: this.appId.trim(), eventId: this.eventId.trim() },
        };
      } else {
        const args: unknown = JSON.parse(this.placementArgs);
        if (!args || typeof args !== 'object' || Array.isArray(args)) throw new SyntaxError();
        request = {
          ...actor,
          tool: 'attach_app_event_assets',
          arguments: args as Record<string, unknown>,
        };
      }
      const preview = await this.read(this.service.previewAssetApproval(request));
      this.review.set({ request, preview });
    } catch (error) {
      this.report(error);
    } finally {
      this.busy.set(false);
    }
  }

  async approve(): Promise<void> {
    const review = this.review();
    if (!review || this.busy() || this.approvedUntil() || !review.preview.plan.commands.length)
      return;
    const isSubmission = review.request.tool === 'submit_app_event_for_review';
    if (isSubmission && !this.manualChecksAttested) return;
    this.busy.set(true);
    this.error.set('');
    try {
      const approved = await this.read(
        this.service.approveAsset(
          review.request,
          review.preview.planHash,
          isSubmission ? this.manualChecksAttested : undefined,
        ),
      );
      this.approvedUntil.set(approved.expiresAt);
    } catch (error) {
      this.review.set(null);
      this.report(error);
    } finally {
      this.busy.set(false);
    }
  }

  private read<T>(request: Observable<T>): Promise<T> {
    return firstValueFrom(request.pipe(takeUntilDestroyed(this.destroyRef)));
  }

  private releaseImage(): void {
    if (this.imageUrl()) URL.revokeObjectURL(this.imageUrl());
    this.imageUrl.set('');
  }

  private report(error: unknown): void {
    if (this.destroyRef.destroyed) return;
    if (error instanceof SyntaxError) {
      this.error.set('Paste the JSON object passed as arguments to attach_app_event_assets.');
    } else if (error instanceof HttpErrorResponse && error.status === 404) {
      this.error.set(
        'Asset staging is unavailable. Check that App Store asset management is enabled.',
      );
    } else if (error instanceof HttpErrorResponse && typeof error.error?.message === 'string') {
      this.error.set(error.error.message);
    } else {
      this.error.set('The App Store Connect request failed. Review the connection and try again.');
    }
  }
}
