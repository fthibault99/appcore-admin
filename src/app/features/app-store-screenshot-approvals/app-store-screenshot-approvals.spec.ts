import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { AdminAppStoreService } from '../../core/app-store/admin-app-store.service';
import {
  ScreenshotBatch,
  ScreenshotPlacement,
  ScreenshotReconciliationReview,
} from '../../core/app-store/app-store-screenshot.models';
import { AppStoreScreenshotApprovalsComponent } from './app-store-screenshot-approvals';

const old: ScreenshotPlacement = {
  id: 'old-placement',
  locale: 'fr-FR',
  group: 'IPHONE_DUO_INNER',
  type: 'APP_SCREENSHOT',
  assetId: 'old-asset',
};
const video: ScreenshotPlacement = {
  id: 'video-placement',
  locale: 'fr-FR',
  group: old.group,
  type: 'APP_PREVIEW',
  assetId: 'video-asset',
};
const desired = {
  fileName: '01-collection.png',
  fileSize: 123456,
  mimeType: 'image/png',
  width: 1290,
  height: 2796,
  sha256: 'a'.repeat(64),
  assetId: null,
};
const batch: ScreenshotBatch = {
  id: 'batch-id',
  owner: 'screenshots-editor',
  manifestHash: 'a'.repeat(64),
  planHash: 'b'.repeat(64),
  manifest: {
    appId: '123',
    versionId: 'version-id',
    selections: [{ locale: 'fr-FR', placementGroup: old.group, files: [desired] }],
  },
  snapshot: { locales: [{ id: 'locale-id', locale: 'fr-FR' }], placements: [old, video] },
  progress: {
    items: [
      {
        id: 'item-id',
        selection: 0,
        position: 0,
        assetId: null,
        placementId: null,
        state: 'PENDING_APPROVAL',
        error: null,
        uploadReportedAt: null,
      },
    ],
    expected: [old, video],
    pending: null,
    error: null,
  },
  state: 'PENDING_APPROVAL',
  approvedBy: null,
  createdAt: '2026-12-23T12:00:00Z',
  expiresAt: '2099-01-01T00:00:00Z',
  review: [
    {
      locale: 'fr-FR',
      placementGroup: old.group,
      before: [old],
      desired: [desired],
      removals: [old],
      additionPositions: [0],
      orderChange: true,
    },
  ],
  progression: { PENDING_APPROVAL: 1 },
};
const uncertain: ScreenshotBatch = {
  ...batch,
  state: 'UNCERTAIN',
  approvedBy: 'admin@example.com',
  progress: {
    ...batch.progress,
    pending: { operation: 'DELETE', selection: 0, itemId: null, target: old.id, order: [] },
  },
};
const reconciliation: ScreenshotReconciliationReview = {
  observed: { ...batch.snapshot, placements: [video] },
  observedHash: 'c'.repeat(64),
};

describe('AppStoreScreenshotApprovalsComponent', () => {
  let fixture: ComponentFixture<AppStoreScreenshotApprovalsComponent>;
  let component: AppStoreScreenshotApprovalsComponent;
  let service: {
    listScreenshotBatches: ReturnType<typeof vi.fn>;
    getScreenshotBatch: ReturnType<typeof vi.fn>;
    setScreenshotBatchesArchived: ReturnType<typeof vi.fn>;
    approveScreenshotBatch: ReturnType<typeof vi.fn>;
    getScreenshotReconciliation: ReturnType<typeof vi.fn>;
    abandonScreenshotBatch: ReturnType<typeof vi.fn>;
    getConnectApps: ReturnType<typeof vi.fn>;
    getConnectVersions: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    service = {
      listScreenshotBatches: vi.fn(() => of([batch])),
      getScreenshotBatch: vi.fn(() => of(batch)),
      setScreenshotBatchesArchived: vi.fn(),
      approveScreenshotBatch: vi.fn(),
      getScreenshotReconciliation: vi.fn(() => of(reconciliation)),
      abandonScreenshotBatch: vi.fn(),
      getConnectApps: vi.fn(() =>
        of([{ id: '123', name: 'Brick Collector', bundleId: 'example', sku: 'sku' }]),
      ),
      getConnectVersions: vi.fn(() =>
        of([{ id: 'version-id', version: '1.19.3', platform: 'IOS' }]),
      ),
    };
    await TestBed.configureTestingModule({
      imports: [AppStoreScreenshotApprovalsComponent],
      providers: [provideRouter([]), { provide: AdminAppStoreService, useValue: service }],
    }).compileComponents();
    fixture = TestBed.createComponent(AppStoreScreenshotApprovalsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  afterEach(() => vi.restoreAllMocks());

  it('shows each selected locale and group, exact removal and proposed order with the current item state', async () => {
    await component.open(batch.id);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    expect(page.textContent).toContain('Brick Collector');
    expect(page.textContent).toContain('1.19.3');
    expect(page.textContent).toContain('fr-FR');
    expect(page.textContent).toContain(old.group);
    expect(page.textContent).toContain('Remove placement');
    expect(page.textContent).toContain('old-placement');
    expect(page.textContent).toContain('01-collection.png');
    expect(page.textContent).toContain('1290 × 2796');
    expect(page.textContent).toContain('Upload new image and add placement');
    expect(page.textContent).toContain('Order changes');
    expect(component.canApprove()).toBe(true);
    expect(service.getScreenshotBatch).toHaveBeenCalledWith(batch.id);
  });

  it('shows the original positions and upload status for sparse replacements', async () => {
    const retained = { ...old, id: 'retained-placement', assetId: 'retained-asset' };
    const partial: ScreenshotBatch = {
      ...batch,
      manifest: {
        ...batch.manifest,
        selections: [{ ...batch.manifest.selections[0], replacementPositions: [1] }],
      },
      review: [{
        ...batch.review[0],
        before: [retained, old],
        additionPositions: [1],
        replacementPositions: [1],
        orderChange: false,
      }],
    };
    service.getScreenshotBatch.mockReturnValue(of(partial));
    await component.open(batch.id);
    fixture.detectChanges();

    const group = component.groups()[0];
    expect(group.original.map((placement) => placement.removed)).toEqual([false, true]);
    expect(group.files[0]).toMatchObject({
      position: 1,
      added: true,
      item: { id: 'item-id', position: 0 },
    });
    expect(fixture.nativeElement.textContent).toContain('1 of 2 positions replaced');
  });

  it('archives and restores completed batches while keeping active and uncertain ones visible', async () => {
    const finished: ScreenshotBatch = { ...batch, id: 'finished', state: 'COMPLETED' };
    const unresolved: ScreenshotBatch = { ...uncertain, id: 'unresolved' };
    let marked = false;
    service.listScreenshotBatches.mockImplementation((archived: boolean) =>
      of(
        archived
          ? marked
            ? [{ ...finished, archived: true }]
            : []
          : [batch, unresolved, ...(marked ? [] : [finished])],
      ),
    );
    service.setScreenshotBatchesArchived.mockImplementation((ids: string[], archived: boolean) => {
      marked = archived;
      return of({ batchIds: ids });
    });
    await component.reload();
    component.toggleAll(true);
    expect(component.checkedVisibleIds()).toEqual(['finished']);
    await component.archiveSelection();
    expect(service.setScreenshotBatchesArchived).toHaveBeenCalledWith(['finished'], true);
    expect(component.visibleBatches().map((row) => row.id)).toEqual([batch.id, 'unresolved']);
    await component.changeArchiveFilter(true);
    expect(component.visibleBatches().map((row) => row.id)).toEqual(['finished']);
    component.toggleAll(true);
    await component.archiveSelection();
    expect(service.setScreenshotBatchesArchived).toHaveBeenLastCalledWith(['finished'], false);
    await component.changeArchiveFilter(false);
    expect(component.visibleBatches().map((row) => row.id)).toEqual([
      batch.id,
      'unresolved',
      'finished',
    ]);
  });

  it('identifies a custom product page as the approval target', async () => {
    const cpp = {
      ...batch,
      manifest: {
        ...batch.manifest,
        versionId: 'cpp-version',
        customProductPageId: 'cpp-id',
        customProductPageName: 'test',
      },
    };
    service.getScreenshotBatch.mockReturnValue(of(cpp));
    await component.open(batch.id);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Custom product page');
    expect(fixture.nativeElement.textContent).toContain('cpp-id');
    expect(fixture.nativeElement.textContent).toContain('cpp-version');
    const confirmation = vi.spyOn(window, 'confirm').mockReturnValue(false);
    await component.approve();
    expect(confirmation).toHaveBeenCalledWith(expect.stringContaining('custom product page test'));
    expect(service.approveScreenshotBatch).not.toHaveBeenCalled();
  });

  it('approves once with the exact hash from the selected detail after confirmation', async () => {
    const reviewed = { ...batch, planHash: 'd'.repeat(64) };
    service.getScreenshotBatch.mockReturnValue(of(reviewed));
    await component.open(batch.id);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true);
    await component.approve();
    expect(service.approveScreenshotBatch).not.toHaveBeenCalled();
    const result = new Subject<ScreenshotBatch>();
    service.approveScreenshotBatch.mockReturnValue(result);
    const pending = component.approve();
    await component.approve();
    expect(service.approveScreenshotBatch).toHaveBeenCalledExactlyOnceWith(
      batch.id,
      reviewed.planHash,
    );
    expect(confirm).toHaveBeenLastCalledWith(
      expect.stringContaining('1 screenshot placements to remove'),
    );
    result.next({ ...reviewed, state: 'APPROVED', approvedBy: 'admin@example.com' });
    result.complete();
    await pending;
    fixture.detectChanges();
    expect(component.canApprove()).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('Batch approved');
  });

  it('blocks expired batches and requires explicit reload after an ambiguous approval failure', async () => {
    service.getScreenshotBatch.mockReturnValueOnce(
      of({ ...batch, expiresAt: '2000-01-01T00:00:00Z' }),
    );
    await component.open(batch.id);
    expect(component.canApprove()).toBe(false);
    await component.approve();
    expect(service.approveScreenshotBatch).not.toHaveBeenCalled();

    await component.open(batch.id);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    service.approveScreenshotBatch.mockReturnValue(
      throwError(
        () => new HttpErrorResponse({ status: 409, error: { message: 'Apple snapshot changed' } }),
      ),
    );
    await component.approve();
    expect(component.canApprove()).toBe(false);
    expect(component.detailError()).toBe('Apple snapshot changed');
    await component.approve();
    expect(service.approveScreenshotBatch).toHaveBeenCalledTimes(1);
    await component.reload();
    expect(component.canApprove()).toBe(true);
  });

  it('reviews uncertain placements and abandons only with the exact current observed hash', async () => {
    service.getScreenshotBatch.mockReturnValue(of(uncertain));
    await component.open(batch.id);
    expect(component.canApprove()).toBe(false);
    expect(component.canAbandon()).toBe(false);
    await component.abandon();
    expect(service.abandonScreenshotBatch).not.toHaveBeenCalled();
    await component.reviewReconciliation();
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    expect(page.textContent).toContain('Last expected placements');
    expect(page.textContent).toContain('Observed at Apple');
    expect(page.textContent).toContain('video-placement');
    expect(component.canAbandon()).toBe(true);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    service.abandonScreenshotBatch.mockReturnValue(of({ ...uncertain, state: 'CANCELLED' }));
    await component.abandon();
    expect(service.abandonScreenshotBatch).toHaveBeenCalledExactlyOnceWith(
      batch.id,
      reconciliation.observedHash,
    );
    expect(component.canAbandon()).toBe(false);
    expect(component.reconciliation()).toBeNull();
    expect(component.selected()?.state).toBe('CANCELLED');
  });

  it('clears an obsolete reconciliation snapshot when abandonment fails', async () => {
    service.getScreenshotBatch.mockReturnValue(of(uncertain));
    await component.open(batch.id);
    await component.reviewReconciliation();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    service.abandonScreenshotBatch.mockReturnValue(
      throwError(
        () => new HttpErrorResponse({ status: 400, error: { message: 'Apple snapshot changed' } }),
      ),
    );
    await component.abandon();
    expect(component.reconciliation()).toBeNull();
    expect(component.canAbandon()).toBe(false);
    expect(component.detailError()).toBe('Apple snapshot changed');
    await component.reviewReconciliation();
    expect(component.canAbandon()).toBe(true);
  });

  it('filters the inbox by request status or content and distinguishes an unavailable endpoint', async () => {
    component.search.set('DUO');
    expect(component.visibleBatches()).toEqual([batch]);
    component.filter.set('COMPLETED');
    expect(component.visibleBatches()).toEqual([]);
    component.filter.set('ALL');
    service.listScreenshotBatches.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 404 })),
    );
    await component.reload();
    expect(component.listError()).toContain('unavailable');
    expect(component.batches()).toEqual([batch]);
  });
});
