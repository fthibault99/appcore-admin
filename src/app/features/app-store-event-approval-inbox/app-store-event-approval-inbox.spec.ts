import { Location } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, Subject, throwError } from 'rxjs';
import { routes } from '../../app.routes';
import { AdminAppStoreService } from '../../core/app-store/admin-app-store.service';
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
    getEventApprovalRequest: ReturnType<typeof vi.fn>;
    decideEventApprovalRequest: ReturnType<typeof vi.fn>;
  };
  let auth: { getCurrentUser: ReturnType<typeof vi.fn>; logout: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    service = {
      getConnections: vi.fn(() => of([])),
      getConnectApps: vi.fn(() => of([])),
      getReleaseNotesBatches: vi.fn(() => of([])),
      listEventApprovalRequests: vi.fn(() => of([pending.request])),
      getEventApprovalRequest: vi.fn(() => of(pending)),
      decideEventApprovalRequest: vi.fn(),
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
        '[aria-label="Selected event request"]',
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
