import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { AdminAppStoreService } from './admin-app-store.service';

describe('AdminAppStoreService', () => {
  let service: AdminAppStoreService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(AdminAppStoreService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('previews and approves exact changes with the admin session and CSRF', () => {
    const request = { tool: 'update_app_metadata' as const, arguments: { appId: '6503181781', version: 'version-id', locale: 'fr-FR', metadata: { whatsNew: 'Correction.' } } };
    service.previewReleaseNotes(request).subscribe();
    http.expectOne(`${environment.apiBaseUrl}/api/admin/auth/csrf`).flush('', { headers: { 'X-XSRF-TOKEN': 'token' } });
    const preview = http.expectOne(`${environment.apiBaseUrl}/api/admin/app-store-connect/approvals/preview`);
    expect(preview.request.body).toEqual(request);
    expect(preview.request.withCredentials).toBe(true);
    expect(preview.request.headers.get('X-XSRF-TOKEN')).toBe('token');
    preview.flush({});
    const approval = { ...request, subject: 'subject', clientId: 'client', expectedPlanHash: 'hash' };
    service.approveReleaseNotes(approval).subscribe();
    http.expectOne(`${environment.apiBaseUrl}/api/admin/auth/csrf`).flush('', { headers: { 'X-XSRF-TOKEN': 'token2' } });
    const write = http.expectOne(`${environment.apiBaseUrl}/api/admin/app-store-connect/approvals`);
    expect(write.request.body).toEqual(approval);
    expect(write.request.withCredentials).toBe(true);
    expect(write.request.headers.get('X-XSRF-TOKEN')).toBe('token2');
    write.flush({});
  });

  it('stages a binary image with CSRF and sends only its staged ID for review and approval', () => {
    const admin = `${environment.apiBaseUrl}/api/admin`;
    const form = new FormData();
    const file = new File(['image'], 'event.png', { type: 'image/png' });
    form.set('file', file);
    const staged = {
      stagedAssetId: 'staged-id', appId: '123', expiresAt: '2030-01-01T00:30:00Z',
      metadata: { referenceName: 'Event', intendedUsage: 'EVENT_CARD' as const,
        image: { fileName: 'event.png', mimeType: 'image/png', size: 5, width: 1920,
          height: 1080, sha256: 'digest' } },
    };

    service.stageAsset(form).subscribe(result => expect(result).toEqual(staged));
    http.expectOne(`${admin}/auth/csrf`).flush('', { headers: { 'X-XSRF-TOKEN': 'staging-csrf' } });
    const stage = http.expectOne(`${admin}/app-store-connect/assets/staging`);
    expect(stage.request.body.get('file')).toEqual(file);
    expect(stage.request.withCredentials).toBe(true);
    expect(stage.request.headers.get('X-XSRF-TOKEN')).toBe('staging-csrf');
    stage.flush(staged);

    service.getStagedAssetImage(staged, 'subject', 'client').subscribe();
    const image = http.expectOne(request => request.url.endsWith('/staged-id/content'));
    expect(image.request.responseType).toBe('blob');
    expect(image.request.withCredentials).toBe(true);
    expect(image.request.params.get('appId')).toBe('123');
    expect(image.request.params.get('subject')).toBe('subject');
    expect(image.request.params.get('clientId')).toBe('client');
    image.flush(new Blob(['image'], { type: 'image/png' }));

    const draft = { tool: 'upload_app_asset' as const, subject: 'subject', clientId: 'client',
      arguments: { appId: '123', stagedAssetId: 'staged-id' } };
    service.previewAssetApproval(draft).subscribe();
    http.expectOne(`${admin}/auth/csrf`).flush('', { headers: { 'X-XSRF-TOKEN': 'preview-csrf' } });
    const preview = http.expectOne(`${admin}/app-store-connect/approvals/preview`);
    expect(preview.request.body).toEqual(draft);
    expect(preview.request.headers.get('X-XSRF-TOKEN')).toBe('preview-csrf');
    preview.flush({ planHash: 'hash' });

    service.approveAsset(draft, 'hash').subscribe();
    http.expectOne(`${admin}/auth/csrf`).flush('', { headers: { 'X-XSRF-TOKEN': 'approval-csrf' } });
    const approval = http.expectOne(`${admin}/app-store-connect/approvals`);
    expect(approval.request.body).toEqual({ ...draft, expectedPlanHash: 'hash' });
    expect(approval.request.headers.get('X-XSRF-TOKEN')).toBe('approval-csrf');
    expect(approval.request.withCredentials).toBe(true);
    approval.flush({});
  });

  it('loads event requests with the admin session and protects both decisions with CSRF', () => {
    const root = `${environment.apiBaseUrl}/api/admin`;
    const base = `${root}/app-store-connect/approval-requests`;
    service.listEventApprovalRequests().subscribe();
    const list = http.expectOne(base);
    expect(list.request.method).toBe('GET');
    expect(list.request.withCredentials).toBe(true);
    list.flush([]);
    service.getEventApprovalRequest('event-request').subscribe();
    const detail = http.expectOne(`${base}/event-request`);
    expect(detail.request.withCredentials).toBe(true);
    detail.flush({});

    for (const decision of ['approve', 'reject'] as const) {
      service.decideEventApprovalRequest('event-request', decision, 'shown-hash').subscribe();
      http.expectOne(`${root}/auth/csrf`).flush('', { headers: { 'X-XSRF-TOKEN': 'token' } });
      const request = http.expectOne(`${base}/event-request/${decision}`);
      expect(request.request.method).toBe('POST');
      expect(request.request.withCredentials).toBe(true);
      expect(request.request.headers.get('X-XSRF-TOKEN')).toBe('token');
      expect(request.request.body).toEqual(decision === 'approve' ? { expectedPlanHash: 'shown-hash' } : null);
      request.flush({});
    }
  });

  it('bulk deletes selected event requests with the admin session and CSRF token', () => {
    const root = `${environment.apiBaseUrl}/api/admin`;
    const ids = ['first-request', 'second-request'];
    service.deleteEventRequests(ids).subscribe();
    http.expectOne(`${root}/auth/csrf`).flush('', { headers: { 'X-XSRF-TOKEN': 'token' } });
    const request = http.expectOne(`${root}/app-store-connect/approval-requests/bulk-delete`);
    expect(request.request.method).toBe('POST');
    expect(request.request.withCredentials).toBe(true);
    expect(request.request.headers.get('X-XSRF-TOKEN')).toBe('token');
    expect(request.request.body).toEqual({ ids });
    request.flush({ deletedIds: ids });
  });

  it('sends event submission attestation only through the administrator approval request', () => {
    const draft = {
      tool: 'submit_app_event_for_review' as const,
      subject: 'subject',
      clientId: 'client',
      arguments: { appId: '123', eventId: 'event-id' },
    };
    const base = `${environment.apiBaseUrl}/api/admin`;
    service.approveAsset(draft, 'reviewed-hash', true).subscribe();
    http.expectOne(`${base}/auth/csrf`).flush('', { headers: { 'X-XSRF-TOKEN': 'token' } });
    const approval = http.expectOne(`${base}/app-store-connect/approvals`);
    expect(approval.request.withCredentials).toBe(true);
    expect(approval.request.headers.get('X-XSRF-TOKEN')).toBe('token');
    expect(approval.request.body).toEqual({
      ...draft,
      expectedPlanHash: 'reviewed-hash',
      manualChecksAttested: true,
    });
    approval.flush({});
  });

  it('loads Apple apps, versions and actual localizations with the admin session', () => {
    service.getConnectApps().subscribe();
    const apps = http.expectOne(`${environment.apiBaseUrl}/api/admin/app-store-connect/apps`);
    expect(apps.request.withCredentials).toBe(true); apps.flush([]);
    service.getConnectVersions('app/1').subscribe();
    const versions = http.expectOne(`${environment.apiBaseUrl}/api/admin/app-store-connect/apps/app%2F1/versions`);
    expect(versions.request.withCredentials).toBe(true); versions.flush([]);
    service.getConnectLocalizations('app/1', 'version/1').subscribe();
    const locales = http.expectOne(`${environment.apiBaseUrl}/api/admin/app-store-connect/apps/app%2F1/versions/version%2F1/localizations`);
    expect(locales.request.withCredentials).toBe(true); locales.flush([]);
  });

  it('sends one CSRF-protected batch approval with its exact reviewed hash', () => {
    service.approveReleaseNotesBatch('batch/id', 'hash').subscribe();
    http.expectOne(`${environment.apiBaseUrl}/api/admin/auth/csrf`).flush('', { headers: { 'X-XSRF-TOKEN': 'token' } });
    const request = http.expectOne(`${environment.apiBaseUrl}/api/admin/app-store-connect/release-notes/batch%2Fid/approve`);
    expect(request.request.body).toEqual({ expectedPlanHash: 'hash' });
    expect(request.request.withCredentials).toBe(true);
    expect(request.request.headers.get('X-XSRF-TOKEN')).toBe('token'); request.flush({});
  });

  it('reads screenshot batches and sends only the reviewed hash for each privileged decision', () => {
    const root = `${environment.apiBaseUrl}/api/admin`;
    const base = `${root}/app-store-connect/screenshots`;
    service.listScreenshotBatches().subscribe();
    const list = http.expectOne(base);
    expect(list.request.method).toBe('GET');
    expect(list.request.withCredentials).toBe(true);
    list.flush([]);

    service.getScreenshotBatch('batch/id').subscribe();
    const detail = http.expectOne(`${base}/batch%2Fid`);
    expect(detail.request.withCredentials).toBe(true);
    detail.flush({});

    service.approveScreenshotBatch('batch/id', 'reviewed-plan').subscribe();
    http.expectOne(`${root}/auth/csrf`).flush('', { headers: { 'X-XSRF-TOKEN': 'approval-token' } });
    const approval = http.expectOne(`${base}/batch%2Fid/approve`);
    expect(approval.request.method).toBe('POST');
    expect(approval.request.body).toEqual({ expectedPlanHash: 'reviewed-plan' });
    expect(approval.request.headers.get('X-XSRF-TOKEN')).toBe('approval-token');
    expect(approval.request.withCredentials).toBe(true);
    approval.flush({});

    service.getScreenshotReconciliation('batch/id').subscribe();
    const reconciliation = http.expectOne(`${base}/batch%2Fid/reconciliation`);
    expect(reconciliation.request.method).toBe('GET');
    expect(reconciliation.request.withCredentials).toBe(true);
    reconciliation.flush({});

    service.abandonScreenshotBatch('batch/id', 'observed-snapshot').subscribe();
    http.expectOne(`${root}/auth/csrf`).flush('', { headers: { 'X-XSRF-TOKEN': 'abandon-token' } });
    const abandon = http.expectOne(`${base}/batch%2Fid/abandon`);
    expect(abandon.request.method).toBe('POST');
    expect(abandon.request.body).toEqual({ expectedObservedHash: 'observed-snapshot' });
    expect(abandon.request.headers.get('X-XSRF-TOKEN')).toBe('abandon-token');
    expect(abandon.request.withCredentials).toBe(true);
    abandon.flush({});
  });

  it('revokes the selected connections with the admin session and CSRF token', () => {
    const root = `${environment.apiBaseUrl}/api/admin`;
    const subjects = ['first', 'second'];
    service.revokeConnections(subjects).subscribe();
    http.expectOne(`${root}/auth/csrf`).flush('', { headers: { 'X-XSRF-TOKEN': 'token' } });
    const request = http.expectOne(`${root}/app-store-connect/connections/bulk-revoke`);
    expect(request.request.method).toBe('POST');
    expect(request.request.withCredentials).toBe(true);
    expect(request.request.headers.get('X-XSRF-TOKEN')).toBe('token');
    expect(request.request.body).toEqual({ subjects });
    request.flush({ revokedSubjects: subjects });
  });

  it('generates a reconnect code with the admin session and CSRF', () => {
    const result = { code: '583214', expiresAt: '2030-01-01T00:10:00Z' };
    service
      .generateReconnectCode('connection/id')
      .subscribe((value) => expect(value).toEqual(result));
    const csrf = http.expectOne(`${environment.apiBaseUrl}/api/admin/auth/csrf`);
    expect(csrf.request.withCredentials).toBe(true);
    csrf.flush('', { headers: { 'X-XSRF-TOKEN': 'csrf-token' } });
    const request = http.expectOne(
      `${environment.apiBaseUrl}/api/admin/app-store-connect/connections/connection%2Fid/pairing-code`,
    );
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toBeNull();
    expect(request.request.withCredentials).toBe(true);
    expect(request.request.headers.get('X-XSRF-TOKEN')).toBe('csrf-token');
    request.flush(result);
  });

  it('does not request a reconnect code without CSRF', () => {
    let error: unknown;
    service.generateReconnectCode('subject').subscribe({ error: (value) => (error = value) });
    http.expectOne(`${environment.apiBaseUrl}/api/admin/auth/csrf`).flush('');
    expect(error).toBeInstanceOf(Error);
    http.expectNone(
      `${environment.apiBaseUrl}/api/admin/app-store-connect/connections/subject/pairing-code`,
    );
  });

  it('loads App Store Connect connections using the admin session', () => {
    service.getConnections().subscribe(result => expect(result).toEqual([]));
    const request = http.expectOne(`${environment.apiBaseUrl}/api/admin/app-store-connect/connections`);
    expect(request.request.method).toBe('GET');
    expect(request.request.withCredentials).toBe(true);
    request.flush([]);
  });

  it('loads ratings using the admin session', () => {
    service.getRatings().subscribe(result => expect(result).toEqual([]));
    const request = http.expectOne(`${environment.apiBaseUrl}/api/admin/app-store/ratings`);
    expect(request.request.method).toBe('GET');
    expect(request.request.withCredentials).toBe(true);
    request.flush([]);
  });

  it('requests exact comparison dates with the admin session', () => {
    service.compareRatings('app/1', '2026-10-12', '2026-10-14').subscribe();
    const request = http.expectOne(candidate => candidate.url.endsWith('/app%2F1/ratings/comparison'));
    expect(request.request.method).toBe('GET');
    expect(request.request.withCredentials).toBe(true);
    expect(request.request.params.get('from')).toBe('2026-10-12');
    expect(request.request.params.get('to')).toBe('2026-10-14');
    request.flush({});
  });

  it('lets the server choose daily comparison dates by default', () => {
    service.compareRatings('app-1').subscribe();
    const request = http.expectOne(`${environment.apiBaseUrl}/api/admin/app-store/applications/app-1/ratings/comparison`);
    expect(request.request.params.keys()).toEqual([]);
    request.flush({});
  });

  it('requests ratings collection with CSRF and the admin session', () => {
    const accepted = { runId: 'run-1', applicationId: 'app/1', country: null };
    service.refreshRatings('app/1').subscribe(result => expect(result).toEqual(accepted));
    http.expectNone(`${environment.apiBaseUrl}/api/admin/app-store/applications/app%2F1/ratings/refresh`);
    const csrf = http.expectOne(`${environment.apiBaseUrl}/api/admin/auth/csrf`);
    expect(csrf.request.withCredentials).toBe(true);
    csrf.flush('', { headers: { 'X-XSRF-TOKEN': 'csrf-token' } });
    const request = http.expectOne(`${environment.apiBaseUrl}/api/admin/app-store/applications/app%2F1/ratings/refresh`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toBeNull();
    expect(request.request.withCredentials).toBe(true);
    expect(request.request.headers.get('X-XSRF-TOKEN')).toBe('csrf-token');
    request.flush(accepted, { status: 202, statusText: 'Accepted' });
  });

  it('does not send a collection request without a CSRF token', () => {
    let error: unknown;
    service.refreshRatings('app-1').subscribe({ error: value => error = value });
    http.expectOne(`${environment.apiBaseUrl}/api/admin/auth/csrf`).flush('');
    expect(error).toBeInstanceOf(Error);
    http.expectNone(`${environment.apiBaseUrl}/api/admin/app-store/applications/app-1/ratings/refresh`);
  });

  it('loads filtered notifications with the admin session', () => {
    service.getNotifications({ environment: 'Sandbox', page: 0, size: 50, sort: 'receivedAt,desc' }).subscribe();

    const request = http.expectOne(
      (candidate) => candidate.url === `${environment.apiBaseUrl}/api/admin/app-store/notifications`,
    );
    expect(request.request.withCredentials).toBe(true);
    expect(request.request.params.get('environment')).toBe('Sandbox');
    request.flush({ content: [], number: 0, size: 50, totalElements: 0, totalPages: 0, first: true, last: true });
  });

  it('loads distinct notification types stored by AppCore', () => {
    service.getNotificationTypes().subscribe((types) => {
      expect(types).toEqual(['CONSUMPTION_REQUEST', 'ONE_TIME_CHARGE']);
    });

    const request = http.expectOne(
      `${environment.apiBaseUrl}/api/admin/app-store/notifications/filter-options/types`,
    );
    expect(request.request.method).toBe('GET');
    expect(request.request.withCredentials).toBe(true);
    request.flush(['CONSUMPTION_REQUEST', 'ONE_TIME_CHARGE']);
  });

  it('gets CSRF before registering an application', () => {
    service.createApplication({
      applicationKey: 'do-it-tomorrow', displayName: 'Do It Tomorrow',
      bundleId: 'com.fstt.doit', appAppleId: 123456789, ratingsEnabled: true,
    }).subscribe();

    const csrf = http.expectOne(`${environment.apiBaseUrl}/api/admin/auth/csrf`);
    csrf.flush('', { headers: { 'X-XSRF-TOKEN': 'csrf-token' } });
    const request = http.expectOne(`${environment.apiBaseUrl}/api/admin/app-store/applications`);
    expect(request.request.headers.get('X-XSRF-TOKEN')).toBe('csrf-token');
    expect(request.request.body.ratingsEnabled).toBe(true);
    request.flush({});
  });
});
