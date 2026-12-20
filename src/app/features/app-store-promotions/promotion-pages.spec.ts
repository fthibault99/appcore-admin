import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { AdminAppStoreService } from '../../core/app-store/admin-app-store.service';
import {
  PromotionCampaign,
  PromotionImportResult,
} from '../../core/app-store/app-store-promotion.models';
import { AdminAuthenticationService } from '../../core/authentication/admin-authentication.service';
import { PromotionDetailComponent } from './promotion-detail';
import { PromotionListComponent } from './promotion-list';
import { application, campaign, config, statistics } from './promotion-test-data';

describe('App Store promotions pages', () => {
  const active: PromotionCampaign = {
    ...campaign,
    enabled: true,
    promotion: {
      ...campaign.promotion,
      startsAt: new Date(Date.now() - 3_600_000).toISOString(),
      endsAt: new Date(Date.now() + 3_600_000).toISOString(),
      codeExpiresAt: new Date(Date.now() + 7_200_000).toISOString(),
    },
  };
  const assigned = {
    id: '1',
    maskedCode: '••••',
    assignedAt: '2026-12-15T05:00:00Z',
    createdAt: '2026-12-14T05:00:00Z',
  };
  let api: {
    getApplications: ReturnType<typeof vi.fn>;
    getPromotionCampaigns: ReturnType<typeof vi.fn>;
    getPromotionCampaign: ReturnType<typeof vi.fn>;
    getPromotionStatistics: ReturnType<typeof vi.fn>;
    getPromotionCodes: ReturnType<typeof vi.fn>;
    createPromotionCampaign: ReturnType<typeof vi.fn>;
    updatePromotionCampaign: ReturnType<typeof vi.fn>;
    setPromotionEnabled: ReturnType<typeof vi.fn>;
    importPromotionCodes: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    api = {
      getApplications: vi.fn(() => of([application])),
      getPromotionCampaigns: vi.fn(() => of([active])),
      getPromotionCampaign: vi.fn(() => of(active)),
      getPromotionStatistics: vi.fn(() => of(statistics)),
      getPromotionCodes: vi.fn((_app, _id, page, size) =>
        of({
          page,
          size,
          totalElements: 51,
          content: [assigned, { ...assigned, id: '2', assignedAt: null }],
        }),
      ),
      createPromotionCampaign: vi.fn(() => of(campaign)),
      updatePromotionCampaign: vi.fn(() => of(campaign)),
      setPromotionEnabled: vi.fn(() => of(active)),
      importPromotionCodes: vi.fn(),
    };
    TestBed.configureTestingModule({
      imports: [PromotionListComponent, PromotionDetailComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ applicationId: 'app-1', campaignId: 'gift-1' })),
            snapshot: { queryParamMap: convertToParamMap({}) },
          },
        },
        { provide: AdminAppStoreService, useValue: api },
        { provide: AdminAuthenticationService, useValue: { logout: vi.fn(() => of(undefined)) } },
      ],
    });
  });

  it('lists inventory, applies campaign filters, and distinguishes empty campaigns', () => {
    const fixture = TestBed.createComponent(PromotionListComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('63 distributable');
    const component = fixture.componentInstance;
    component.statusFilter.set('scheduled');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No campaigns match');
    api.getPromotionCampaigns.mockReturnValue(of([]));
    component.load();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No campaigns for this application');
  });

  it('creates once during an in-flight request and reports failed follow-up activation', () => {
    const response = new Subject<PromotionCampaign>();
    api.createPromotionCampaign.mockReturnValue(response);
    api.setPromotionEnabled.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 400,
            error: {
              error: 'PROMOTION_INVALID_CONFIGURATION',
              message: 'Enabled campaign overlaps an existing schedule',
            },
          }),
      ),
    );
    const fixture = TestBed.createComponent(PromotionListComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.create({ configuration: config, enabled: true });
    component.create({ configuration: config, enabled: true });
    expect(api.createPromotionCampaign).toHaveBeenCalledTimes(1);
    response.next(campaign);
    response.complete();
    fixture.detectChanges();
    expect(api.setPromotionEnabled).toHaveBeenCalledWith('app-1', 'gift-1', true);
    expect(fixture.nativeElement.textContent).toContain(
      'Campaign saved as disabled. Enabled campaign overlaps',
    );
  });

  it('shows backend stock and paginates masked codes with a current-page status filter', () => {
    const fixture = TestBed.createComponent(PromotionDetailComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Available in stock363');
    expect(fixture.nativeElement.textContent).toContain('Remaining distributable63');
    fixture.componentInstance.codeFilter.set('assigned');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('tbody tr')).toHaveLength(1);
    ([...fixture.nativeElement.querySelectorAll('button')] as HTMLButtonElement[])
      .find((button) => button.textContent?.trim() === 'Next')
      ?.click();
    expect(api.getPromotionCodes).toHaveBeenLastCalledWith('app-1', 'gift-1', 1, 50);
  });

  it('sends the selected CSV once, clears it and refreshes counts after showing the result', () => {
    const response = new Subject<PromotionImportResult>();
    api.importPromotionCodes.mockReturnValue(response);
    const fixture = TestBed.createComponent(PromotionDetailComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    const file = new File(['FAKE,invalid'], 'fictional.csv', { type: 'text/csv' });
    component.dropFile({
      preventDefault() {},
      dataTransfer: { files: { item: () => file } },
    } as unknown as DragEvent);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('fictional.csv');
    component.importCodes();
    component.importCodes();
    expect(api.importPromotionCodes).toHaveBeenCalledExactlyOnceWith('app-1', 'gift-1', file);
    expect(component.file()).toBeUndefined();
    response.next({
      totalRows: 2,
      importedCount: 1,
      duplicateCount: 0,
      invalidCount: 1,
      errors: [{ line: 2, reason: 'Invalid redemption URL' }],
    });
    response.complete();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Invalid redemption URL');
    expect(fixture.nativeElement.textContent).not.toContain('FAKE');
    expect(api.getPromotionStatistics).toHaveBeenCalledTimes(2);
    expect(api.getPromotionCodes).toHaveBeenCalledTimes(2);
  });

  it('confirms active deactivation and updates the campaign via its application and campaign IDs', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    try {
      const fixture = TestBed.createComponent(PromotionDetailComponent);
      fixture.detectChanges();
      const component = fixture.componentInstance;
      component.toggle();
      expect(api.setPromotionEnabled).not.toHaveBeenCalled();
      confirm.mockReturnValue(true);
      api.setPromotionEnabled.mockReturnValueOnce(of(campaign));
      component.toggle();
      expect(api.setPromotionEnabled).toHaveBeenCalledExactlyOnceWith('app-1', 'gift-1', false);
      component.edit({ configuration: { ...config, name: 'Updated' }, enabled: false });
      expect(api.updatePromotionCampaign).toHaveBeenCalledExactlyOnceWith(
        'app-1',
        'gift-1',
        expect.objectContaining({ name: 'Updated' }),
      );
    } finally {
      confirm.mockRestore();
    }
  });
});
