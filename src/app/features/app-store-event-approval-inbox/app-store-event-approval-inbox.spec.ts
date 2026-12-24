import { Location } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, Subject, throwError } from 'rxjs';
import { routes } from '../../app.routes';
import { AdminAppStoreService } from '../../core/app-store/admin-app-store.service';
import { ScreenshotBatch } from '../../core/app-store/app-store-screenshot.models';
import { AppStoreEventApprovalDetail } from '../../core/app-store/app-store-event-approval.models';
import { AdminAuthenticationService } from '../../core/authentication/admin-authentication.service';
import { AppStoreConnectionsComponent } from '../app-store-connections/app-store-connections';
import { LoginComponent } from '../login/login';

const id = '00000000-0000-4000-8000-000000000011';
const link = `/?appStoreApproval=${id}`;
const pending: AppStoreEventApprovalDetail = {
  request: {
    id,
    tool: 'create_app_event',
    appId: '6503181781',
    subject: 'subject',
    clientId: 'asc-client',
    status: 'PENDING_APPROVAL',
    createdAt: '2030-04-01T00:00:00Z',
    requestExpiresAt: '2030-04-02T00:00:00Z',
    approvalExpiresAt: null,
    decidedAt: null,
    decidedBy: null,
  },
  arguments: { appId: '6503181781', referenceName: 'One Tap Away' },
  planHash: 'reviewed-hash',
  plan: { snapshot: { app: { name: 'Brick Collector' } }, commands: [] },
  previewError: null,
};

describe('In-App Event approval links and inbox', () => {
  let service: {
    getConnections: ReturnType<typeof vi.fn>;
    getConnectApps: ReturnType<typeof vi.fn>;
    getReleaseNotesBatches: ReturnType<typeof vi.fn>;
    listEventApprovalRequests: ReturnType<typeof vi.fn>;
    listScreenshotBatches: ReturnType<typeof vi.fn>;
    getScreenshotBatch: ReturnType<typeof vi.fn>;
    getConnectVersions: ReturnType<typeof vi.fn>;
    getEventApprovalRequest: ReturnType<typeof vi.fn>;
    decideEventApprovalRequest: ReturnType<typeof vi.fn>;
    deleteEventRequests: ReturnType<typeof vi.fn>;
  };
  let auth: { getCurrentUser: ReturnType<typeof vi.fn>; logout: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    service = {
      getConnections: vi.fn(() => of([])),
      getConnectApps: vi.fn(() => of([])),
      getReleaseNotesBatches: vi.fn(() => of([])),
      listScreenshotBatches: vi.fn(() => of([])),
      getScreenshotBatch: vi.fn(),
      getConnectVersions: vi.fn(() => of([])),
      listEventApprovalRequests: vi.fn(() => of([pending.request])),
      getEventApprovalRequest: vi.fn(() => of(pending)),
      decideEventApprovalRequest: vi.fn(),
      deleteEventRequests: vi.fn(),
    };
    auth = { getCurrentUser: vi.fn(() => of({ email: 'admin@example.com' })), logout: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        { provide: AdminAppStoreService, useValue: service },
        { provide: AdminAuthenticationService, useValue: auth },
      ],
    });
  });

  it('opens the requested detail on a direct root URL and retains it for reloads', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(link, AppStoreConnectionsComponent);
    expect(TestBed.inject(Router).url).toBe(link);
    expect(service.getEventApprovalRequest).toHaveBeenCalledExactlyOnceWith(id);
    const rendered = harness.routeNativeElement?.textContent;
    expect(rendered).toContain('One Tap Away');
    expect(rendered).toContain('Brick Collector');
    expect(rendered).toContain('asc-client');
  });

  it('opens a screenshot review directly using the existing App Store approval entry point', async () => {
    const screenshot: ScreenshotBatch = {
      id, owner: 'screenshots-editor', manifestHash: 'a'.repeat(64), planHash: 'b'.repeat(64),
      manifest: { appId: '123', versionId: 'screenshot-version', selections: [] },
      snapshot: { locales: [], placements: [] },
      progress: { items: [], expected: [], pending: null, error: null },
      state: 'PENDING_APPROVAL', approvedBy: null, createdAt: '2026-12-23T12:00:00Z',
      expiresAt: '2099-01-01T00:00:00Z', review: [], progression: {},
    };
    service.getScreenshotBatch.mockReturnValue(of(screenshot));
    const harness = await RouterTestingHarness.create();
    const screenshotLink = `/?appStoreScreenshotBatch=${id}`;
    await harness.navigateByUrl(screenshotLink, AppStoreConnectionsComponent);
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(TestBed.inject(Router).url).toBe(screenshotLink);
    expect(service.getScreenshotBatch).toHaveBeenCalledExactlyOnceWith(id);
    expect(harness.routeNativeElement!.querySelector('app-store-screenshot-approvals')?.textContent).toContain('screenshot-version');
    expect(service.getEventApprovalRequest).not.toHaveBeenCalled();
  });

  it('preserves a screenshot batch link through the authentication guard', async () => {
    auth.getCurrentUser.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 401 })));
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(`/?appStoreScreenshotBatch=${id}`, LoginComponent);
    expect(TestBed.inject(Router).url).toBe(`/login?appStoreScreenshotBatch=${id}`);
    expect(service.listScreenshotBatches).not.toHaveBeenCalled();
  });

  it('displays and approves a metadata change request', async () => {
    const metadata: AppStoreEventApprovalDetail = {
      ...pending,
      request: { ...pending.request, tool: 'update_app_metadata' },
      arguments: {
        appId: '6503181781',
        version: '1.19.1',
        locale: 'pl',
        metadata: { subtitle: 'Zestawy', description: 'Opis', keywords: 'klocki' },
      },
    };
    service.listEventApprovalRequests.mockReturnValue(of([metadata.request]));
    service.getEventApprovalRequest.mockReturnValue(of(metadata));
    service.decideEventApprovalRequest.mockReturnValue(
      of({ ...metadata.request, status: 'APPROVED' }),
    );
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(link, AppStoreConnectionsComponent);
    const inbox = harness.routeNativeElement!.querySelector('app-store-event-approval-inbox')!;
    expect(inbox.textContent).toContain('Update app metadata');
    expect(inbox.textContent).toContain('Zestawy');
    const approve = Array.from(inbox.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === 'Approve',
    )!;
    approve.click();
    expect(service.decideEventApprovalRequest).toHaveBeenCalledExactlyOnceWith(
      id,
      'approve',
      metadata.planHash,
    );
  });

  it('displays and approves multilingual product labels', async () => {
    const labels: AppStoreEventApprovalDetail = {
      ...pending,
      request: { ...pending.request, tool: 'upsert_in_app_product_localizations' },
      arguments: {
        appId: '6503181781',
        kind: 'SUBSCRIPTION',
        productId: 'monthly',
        versionId: 'draft',
        localizations: { 'fr-FR': { name: 'Premium', description: 'Toutes les fonctions' } },
      },
    };
    service.listEventApprovalRequests.mockReturnValue(of([labels.request]));
    service.getEventApprovalRequest.mockReturnValue(of(labels));
    service.decideEventApprovalRequest.mockReturnValue(
      of({ ...labels.request, status: 'APPROVED' }),
    );
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(link, AppStoreConnectionsComponent);
    const inbox = harness.routeNativeElement!.querySelector('app-store-event-approval-inbox')!;
    expect(inbox.textContent).toContain('Update purchase or subscription labels');
    expect(inbox.textContent).toContain('Toutes les fonctions');
    const approve = Array.from(inbox.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === 'Approve',
    )!;
    approve.click();
    expect(service.decideEventApprovalRequest).toHaveBeenCalledExactlyOnceWith(
      id,
      'approve',
      labels.planHash,
    );
  });

  it('preserves the request through the login guard without loading inbox data', async () => {
    auth.getCurrentUser.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 401 })));
    const harness = await RouterTestingHarness.create();
    const location = TestBed.inject(Location);
    location.go(link);
    await harness.navigateByUrl(link, LoginComponent);
    expect(TestBed.inject(Router).url).toBe(`/login?appStoreApproval=${id}`);
    expect(location.path()).toBe(location.normalize(link));
    expect(service.getEventApprovalRequest).not.toHaveBeenCalled();
  });

  it('keeps the normal root URL on the login page', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/', LoginComponent);
    expect(service.listEventApprovalRequests).not.toHaveBeenCalled();
  });

  it('selects requests including those awaiting approval and deletes them after confirmation', async () => {
    const approved = {
      ...pending.request,
      id: '00000000-0000-4000-8000-000000000012',
      status: 'APPROVED',
      approvalExpiresAt: '2030-04-01T00:10:00Z',
    };
    const used = {
      ...approved,
      id: '00000000-0000-4000-8000-000000000013',
      status: 'CONSUMED',
    };
    const response = new Subject<{ deletedIds: string[] }>();
    service.listEventApprovalRequests
      .mockReturnValueOnce(of([pending.request, approved, used]))
      .mockReturnValueOnce(of([]));
    service.getEventApprovalRequest.mockReturnValue(of({ ...pending, request: approved }));
    service.deleteEventRequests.mockReturnValue(response);
    const confirmation = vi
      .spyOn(window, 'confirm')
      .mockReturnValueOnce(false)
      .mockReturnValue(true);

    try {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl(
        `/app-store/connections?appStoreApproval=${approved.id}`,
        AppStoreConnectionsComponent,
      );
      const inbox = harness.routeNativeElement!.querySelector('app-store-event-approval-inbox')!;
      const checkboxes = inbox.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
      const button = inbox.querySelector<HTMLButtonElement>('button.delete')!;
      expect(checkboxes).toHaveLength(4);
      expect(button.disabled).toBe(true);

      checkboxes[1].click();
      harness.detectChanges();
      expect(checkboxes[0].indeterminate).toBe(true);
      checkboxes[0].click();
      harness.detectChanges();
      expect(button.textContent).toContain('(3)');
      button.click();
      expect(service.deleteEventRequests).not.toHaveBeenCalled();
      button.click();
      button.click();
      expect(service.deleteEventRequests).toHaveBeenCalledExactlyOnceWith([
        pending.request.id,
        approved.id,
        used.id,
      ]);

      response.next({ deletedIds: [pending.request.id, approved.id, used.id] });
      response.complete();
      harness.detectChanges();
      expect(inbox.textContent).toContain('App Store change requests deleted: 3.');
      expect(inbox.querySelector('[aria-label="Selected App Store change request"]')).toBeNull();
      expect(inbox.querySelector('button.delete')).toBeNull();
    } finally {
      confirmation.mockRestore();
    }
  });

  it.each(['approve', 'reject'] as const)(
    'sends one %s decision and refreshes the request',
    async (decision) => {
      const status = decision === 'approve' ? 'APPROVED' : 'REJECTED';
      const response = new Subject<AppStoreEventApprovalDetail['request']>();
      const updated: AppStoreEventApprovalDetail['request'] = { ...pending.request, status };
      service.decideEventApprovalRequest.mockReturnValue(response);
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl(link, AppStoreConnectionsComponent);
      const area = harness.routeNativeElement?.querySelector(
        '[aria-label="Selected App Store change request"]',
      );
      const button = Array.from(area?.querySelectorAll('button') ?? []).find(
        (candidate) =>
          candidate.textContent?.trim() === (decision === 'approve' ? 'Approve' : 'Reject'),
      )!;
      button.click();
      button.click();
      expect(service.decideEventApprovalRequest).toHaveBeenCalledExactlyOnceWith(
        id,
        decision,
        pending.planHash,
      );
      response.next(updated);
      response.complete();
      harness.detectChanges();
      expect(harness.routeNativeElement?.textContent).toContain(
        decision === 'approve' ? 'Approved' : 'Rejected',
      );
      expect(service.listEventApprovalRequests).toHaveBeenCalledTimes(2);
    },
  );
});
