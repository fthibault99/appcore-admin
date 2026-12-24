import {
  PromotionCampaign, PromotionCodePage, PromotionConfiguration, PromotionImportResult, PromotionStatistics,
} from './app-store-promotion.models';
import { ScreenshotBatch, ScreenshotReconciliationReview } from './app-store-screenshot.models';
import { AppStoreEventApprovalDetail, AppStoreEventApprovalSummary } from './app-store-event-approval.models';
import { ReleaseNotesBatch, ReleaseNotesBatchSummary, ReleaseNotesProposal } from './app-store-approval.models';
import { AppStoreCatalogApp, AppStoreCatalogVersion, AppStoreVersionLocalization } from './app-store-approval.models';
import { AppStoreNotesRequest, AppStoreApprovalPreview, AppStoreApprovalRequest, AppStoreWriteApproval } from './app-store-approval.models';
import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable, switchMap } from 'rxjs';
import { AppStoreRatings, AppStoreRatingsComparison, AppStoreRatingsRefreshAccepted } from './app-store-ratings.models';
import { AppStoreConnection, AppStorePairingCode } from './app-store-connection.models';
import { environment } from '../../../environments/environment';
import {
  AppStoreApplication,
  CreateAppStoreApplication,
  UpdateAppStoreApplication,
  AppStoreNotificationDetail,
  AppStoreNotificationFilters,
  AppStoreNotificationPage,
} from './app-store-notification.models';

export interface AppStoreAssetApprovalDraft {
  tool: 'upload_app_asset' | 'attach_app_event_assets' | 'submit_app_event_for_review';
  subject: string;
  clientId: string;
  arguments: Record<string, unknown>;
}

export interface AppStoreAssetApprovalPreview {
  planHash: string;
  plan: {
    appId: string;
    snapshot: Record<string, unknown> & {
      validation?: { manualChecks: { code: string; message: string }[] };
      publication?: string;
    };
    commands: { method: string; path: string; body: unknown }[];
  };
}

export interface StagedAppStoreAsset {
  stagedAssetId: string;
  appId: string;
  expiresAt: string;
  metadata: {
    referenceName: string;
    intendedUsage: 'EVENT_CARD' | 'EVENT_DETAILS';
    image: {
      fileName: string;
      mimeType: string;
      size: number;
      width: number;
      height: number;
      sha256: string;
    };
  };
}

@Injectable({ providedIn: 'root' })
export class AdminAppStoreService {
  private readonly http = inject(HttpClient);
  private readonly notificationsUrl = `${environment.apiBaseUrl}/api/admin/app-store/notifications`;
  private readonly applicationsUrl = `${environment.apiBaseUrl}/api/admin/app-store/applications`;
  private readonly notificationTypesUrl = `${this.notificationsUrl}/filter-options/types`;
  private readonly eventApprovalUrl = `${environment.apiBaseUrl}/api/admin/app-store-connect/approval-requests`;
  private readonly screenshotApprovalUrl = `${environment.apiBaseUrl}/api/admin/app-store-connect/screenshots`;
  private readonly csrfUrl = `${environment.apiBaseUrl}/api/admin/auth/csrf`;

  previewReleaseNotes(request: AppStoreNotesRequest): Observable<AppStoreApprovalPreview> {
    return this.withCsrf((headers) => this.http.post<AppStoreApprovalPreview>(
      `${environment.apiBaseUrl}/api/admin/app-store-connect/approvals/preview`, request,
      { headers, withCredentials: true },
    ));
  }

  approveReleaseNotes(request: AppStoreApprovalRequest): Observable<AppStoreWriteApproval> {
    return this.withCsrf((headers) => this.http.post<AppStoreWriteApproval>(
      `${environment.apiBaseUrl}/api/admin/app-store-connect/approvals`, request,
      { headers, withCredentials: true },
    ));
  }

  stageAsset(request: FormData): Observable<StagedAppStoreAsset> {
    return this.withCsrf((headers) => this.http.post<StagedAppStoreAsset>(
      `${environment.apiBaseUrl}/api/admin/app-store-connect/assets/staging`,
      request, { headers, withCredentials: true },
    ));
  }

  getStagedAssetImage(staged: StagedAppStoreAsset, subject: string, clientId: string): Observable<Blob> {
    const params = new HttpParams().set('appId', staged.appId).set('subject', subject).set('clientId', clientId);
    return this.http.get(
      `${environment.apiBaseUrl}/api/admin/app-store-connect/assets/staging/${encodeURIComponent(staged.stagedAssetId)}/content`,
      { params, responseType: 'blob', withCredentials: true },
    );
  }

  previewAssetApproval(request: AppStoreAssetApprovalDraft): Observable<AppStoreAssetApprovalPreview> {
    return this.withCsrf((headers) => this.http.post<AppStoreAssetApprovalPreview>(
      `${environment.apiBaseUrl}/api/admin/app-store-connect/approvals/preview`,
      request, { headers, withCredentials: true },
    ));
  }

  approveAsset(
    request: AppStoreAssetApprovalDraft,
    expectedPlanHash: string,
    manualChecksAttested?: boolean,
  ): Observable<AppStoreWriteApproval> {
    return this.withCsrf((headers) => this.http.post<AppStoreWriteApproval>(
      `${environment.apiBaseUrl}/api/admin/app-store-connect/approvals`,
      { ...request, expectedPlanHash, ...(manualChecksAttested === undefined ? {} : { manualChecksAttested }) },
      { headers, withCredentials: true },
    ));
  }

  getConnectApps(): Observable<AppStoreCatalogApp[]> {
    return this.http.get<AppStoreCatalogApp[]>(`${environment.apiBaseUrl}/api/admin/app-store-connect/apps`, { withCredentials: true });
  }

  getConnectVersions(appId: string): Observable<AppStoreCatalogVersion[]> {
    return this.http.get<AppStoreCatalogVersion[]>(`${environment.apiBaseUrl}/api/admin/app-store-connect/apps/${encodeURIComponent(appId)}/versions`, { withCredentials: true });
  }

  getConnectLocalizations(appId: string, versionId: string): Observable<AppStoreVersionLocalization[]> {
    return this.http.get<AppStoreVersionLocalization[]>(`${environment.apiBaseUrl}/api/admin/app-store-connect/apps/${encodeURIComponent(appId)}/versions/${encodeURIComponent(versionId)}/localizations`, { withCredentials: true });
  }

  getReleaseNotesBatches(): Observable<ReleaseNotesBatchSummary[]> {
    return this.http.get<ReleaseNotesBatchSummary[]>(`${environment.apiBaseUrl}/api/admin/app-store-connect/release-notes`, { withCredentials: true });
  }
  deleteReleaseNotesBatches(ids: string[]): Observable<{ deletedIds: string[] }> {
    return this.withCsrf((headers) =>
      this.http.post<{ deletedIds: string[] }>(
        `${environment.apiBaseUrl}/api/admin/app-store-connect/release-notes/bulk-delete`,
        { ids },
        { headers, withCredentials: true },
      ),
    );
  }
  getReleaseNotesBatch(id: string): Observable<ReleaseNotesBatch> {
    return this.http.get<ReleaseNotesBatch>(`${environment.apiBaseUrl}/api/admin/app-store-connect/release-notes/${encodeURIComponent(id)}`, { withCredentials: true });
  }
  proposeReleaseNotes(request: ReleaseNotesProposal): Observable<ReleaseNotesBatch> {
    return this.withCsrf(headers => this.http.post<ReleaseNotesBatch>(`${environment.apiBaseUrl}/api/admin/app-store-connect/release-notes`, request, { headers, withCredentials: true }));
  }
  approveReleaseNotesBatch(id: string, expectedPlanHash: string): Observable<ReleaseNotesBatch> {
    return this.withCsrf(headers => this.http.post<ReleaseNotesBatch>(`${environment.apiBaseUrl}/api/admin/app-store-connect/release-notes/${encodeURIComponent(id)}/approve`, { expectedPlanHash }, { headers, withCredentials: true }));
  }
  refreshReleaseNotesBatch(id: string): Observable<ReleaseNotesBatch> {
    return this.withCsrf(headers => this.http.post<ReleaseNotesBatch>(`${environment.apiBaseUrl}/api/admin/app-store-connect/release-notes/${encodeURIComponent(id)}/refresh`, null, { headers, withCredentials: true }));
  }

  listScreenshotBatches(archived = false): Observable<ScreenshotBatch[]> {
    return this.http.get<ScreenshotBatch[]>(this.screenshotApprovalUrl, {
      withCredentials: true,
      ...(archived ? { params: { archived: 'true' } } : {}),
    });
  }

  setScreenshotBatchesArchived(ids: string[], archived: boolean): Observable<{ batchIds: string[] }> {
    return this.withCsrf((headers) => this.http.post<{ batchIds: string[] }>(
      `${this.screenshotApprovalUrl}/archive`, { ids, archived }, { headers, withCredentials: true },
    ));
  }

  getScreenshotBatch(id: string): Observable<ScreenshotBatch> {
    return this.http.get<ScreenshotBatch>(
      `${this.screenshotApprovalUrl}/${encodeURIComponent(id)}`, { withCredentials: true },
    );
  }

  approveScreenshotBatch(id: string, expectedPlanHash: string): Observable<ScreenshotBatch> {
    return this.withCsrf((headers) => this.http.post<ScreenshotBatch>(
      `${this.screenshotApprovalUrl}/${encodeURIComponent(id)}/approve`,
      { expectedPlanHash }, { headers, withCredentials: true },
    ));
  }

  getScreenshotReconciliation(id: string): Observable<ScreenshotReconciliationReview> {
    return this.http.get<ScreenshotReconciliationReview>(
      `${this.screenshotApprovalUrl}/${encodeURIComponent(id)}/reconciliation`, { withCredentials: true },
    );
  }

  abandonScreenshotBatch(id: string, expectedObservedHash: string): Observable<ScreenshotBatch> {
    return this.withCsrf((headers) => this.http.post<ScreenshotBatch>(
      `${this.screenshotApprovalUrl}/${encodeURIComponent(id)}/abandon`,
      { expectedObservedHash }, { headers, withCredentials: true },
    ));
  }

  listEventApprovalRequests(): Observable<AppStoreEventApprovalSummary[]> {
    return this.http.get<AppStoreEventApprovalSummary[]>(this.eventApprovalUrl, { withCredentials: true });
  }

  deleteEventRequests(ids: string[]): Observable<{ deletedIds: string[] }> {
    return this.withCsrf((headers) =>
      this.http.post<{ deletedIds: string[] }>(
        `${this.eventApprovalUrl}/bulk-delete`,
        { ids },
        { headers, withCredentials: true },
      ),
    );
  }

  getEventApprovalRequest(id: string): Observable<AppStoreEventApprovalDetail> {
    return this.http.get<AppStoreEventApprovalDetail>(
      `${this.eventApprovalUrl}/${encodeURIComponent(id)}`, { withCredentials: true },
    );
  }

  decideEventApprovalRequest(
    id: string,
    decision: 'approve' | 'reject',
    expectedPlanHash: string,
  ): Observable<AppStoreEventApprovalSummary> {
    return this.withCsrf((headers) => this.http.post<AppStoreEventApprovalSummary>(
      `${this.eventApprovalUrl}/${encodeURIComponent(id)}/${decision}`,
      decision === 'approve' ? { expectedPlanHash } : null,
      { headers, withCredentials: true },
    ));
  }

  getConnections(): Observable<AppStoreConnection[]> {
    return this.http.get<AppStoreConnection[]>(
      `${environment.apiBaseUrl}/api/admin/app-store-connect/connections`,
      { withCredentials: true },
    );
  }

  revokeConnections(subjects: string[]): Observable<{ revokedSubjects: string[] }> {
    return this.withCsrf((headers) =>
      this.http.post<{ revokedSubjects: string[] }>(
        `${environment.apiBaseUrl}/api/admin/app-store-connect/connections/bulk-revoke`,
        { subjects },
        { headers, withCredentials: true },
      ),
    );
  }

  generateReconnectCode(subject: string): Observable<AppStorePairingCode> {
    return this.withCsrf((headers) =>
      this.http.post<AppStorePairingCode>(
        `${environment.apiBaseUrl}/api/admin/app-store-connect/connections/${encodeURIComponent(subject)}/pairing-code`,
        null,
        { headers, withCredentials: true },
      ),
    );
  }

  getRatings(): Observable<AppStoreRatings[]> {
    return this.http.get<AppStoreRatings[]>(`${environment.apiBaseUrl}/api/admin/app-store/ratings`, {
      withCredentials: true,
    });
  }

  compareRatings(id: string, from?: string, to?: string): Observable<AppStoreRatingsComparison> {
    let params = new HttpParams();
    if (from && to) params = params.set('from', from).set('to', to);
    return this.http.get<AppStoreRatingsComparison>(
      `${this.applicationsUrl}/${encodeURIComponent(id)}/ratings/comparison`,
      { params, withCredentials: true },
    );
  }

  refreshRatings(id: string): Observable<AppStoreRatingsRefreshAccepted> {
    return this.withCsrf((headers) =>
      this.http.post<AppStoreRatingsRefreshAccepted>(
        `${this.applicationsUrl}/${encodeURIComponent(id)}/ratings/refresh`, null,
        { headers, withCredentials: true },
      ),
    );
  }

  getApplications(): Observable<AppStoreApplication[]> {
    return this.http.get<AppStoreApplication[]>(this.applicationsUrl, { withCredentials: true });
  }

  getPromotionCampaigns(applicationId: string): Observable<PromotionCampaign[]> {
    return this.http.get<PromotionCampaign[]>(this.promotionUrl(applicationId), { withCredentials: true });
  }

  getPromotionCampaign(applicationId: string, campaignId: string): Observable<PromotionCampaign> {
    return this.http.get<PromotionCampaign>(this.promotionUrl(applicationId, campaignId), { withCredentials: true });
  }

  createPromotionCampaign(applicationId: string, request: PromotionConfiguration): Observable<PromotionCampaign> {
    return this.withCsrf((headers) => this.http.post<PromotionCampaign>(
      this.promotionUrl(applicationId), request, { headers, withCredentials: true },
    ));
  }

  updatePromotionCampaign(applicationId: string, campaignId: string, request: PromotionConfiguration): Observable<PromotionCampaign> {
    return this.withCsrf((headers) => this.http.put<PromotionCampaign>(
      this.promotionUrl(applicationId, campaignId), request, { headers, withCredentials: true },
    ));
  }

  setPromotionEnabled(applicationId: string, campaignId: string, enabled: boolean): Observable<PromotionCampaign> {
    const action = enabled ? 'activate' : 'deactivate';
    return this.withCsrf((headers) => this.http.post<PromotionCampaign>(
      this.promotionUrl(applicationId, campaignId) + '/' + action, null, { headers, withCredentials: true },
    ));
  }

  importPromotionCodes(applicationId: string, campaignId: string, file: File): Observable<PromotionImportResult> {
    const form = new FormData();
    form.append('file', file);
    return this.withCsrf((headers) => this.http.post<PromotionImportResult>(
      this.promotionUrl(applicationId, campaignId) + '/codes/import', form, { headers, withCredentials: true },
    ));
  }

  getPromotionStatistics(applicationId: string, campaignId: string): Observable<PromotionStatistics> {
    return this.http.get<PromotionStatistics>(this.promotionUrl(applicationId, campaignId) + '/statistics', {
      withCredentials: true,
    });
  }

  getPromotionCodes(applicationId: string, campaignId: string, page: number, size: number): Observable<PromotionCodePage> {
    const params = new HttpParams().set('page', page).set('size', size);
    return this.http.get<PromotionCodePage>(this.promotionUrl(applicationId, campaignId) + '/codes', {
      params, withCredentials: true,
    });
  }

  private promotionUrl(applicationId: string, campaignId?: string): string {
    const base = this.applicationsUrl + '/' + encodeURIComponent(applicationId) + '/promotions';
    return campaignId === undefined ? base : base + '/' + encodeURIComponent(campaignId);
  }

  getNotificationTypes(): Observable<string[]> {
    return this.http.get<string[]>(this.notificationTypesUrl, { withCredentials: true });
  }

  createApplication(request: CreateAppStoreApplication): Observable<AppStoreApplication> {
    return this.withCsrf((headers) =>
      this.http.post<AppStoreApplication>(this.applicationsUrl, request, { headers, withCredentials: true }),
    );
  }

  updateApplication(id: string, request: UpdateAppStoreApplication): Observable<AppStoreApplication> {
    return this.withCsrf((headers) =>
      this.http.put<AppStoreApplication>(`${this.applicationsUrl}/${encodeURIComponent(id)}`, request, {
        headers,
        withCredentials: true,
      }),
    );
  }

  getNotifications(filters: AppStoreNotificationFilters): Observable<AppStoreNotificationPage> {
    let params = new HttpParams();
    for (const [name, value] of Object.entries(filters)) {
      if (value !== undefined && value !== '') params = params.set(name, String(value));
    }
    return this.http.get<AppStoreNotificationPage>(this.notificationsUrl, {
      params,
      withCredentials: true,
    });
  }

  getNotification(id: string): Observable<AppStoreNotificationDetail> {
    return this.http.get<AppStoreNotificationDetail>(
      `${this.notificationsUrl}/${encodeURIComponent(id)}`,
      { withCredentials: true },
    );
  }

  private withCsrf<T>(request: (headers: HttpHeaders) => Observable<T>): Observable<T> {
    return this.http
      .get(this.csrfUrl, { observe: 'response', responseType: 'text', withCredentials: true })
      .pipe(
        map((response) => {
          const token = response.headers.get('X-XSRF-TOKEN');
          if (!token) throw new Error('The AppCore CSRF token is missing.');
          return new HttpHeaders({ 'X-XSRF-TOKEN': token });
        }),
        switchMap(request),
      );
  }
}
