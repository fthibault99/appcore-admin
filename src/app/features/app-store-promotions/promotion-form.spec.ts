import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PromotionFormComponent } from './promotion-form';
import { campaign, config } from './promotion-test-data';

describe('PromotionFormComponent', () => {
  let fixture: ComponentFixture<PromotionFormComponent>;
  let component: PromotionFormComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [PromotionFormComponent] });
    fixture = TestBed.createComponent(PromotionFormComponent);
    fixture.componentRef.setInput('application', 'Collector');
    component = fixture.componentInstance;
  });

  it('uses gift defaults and switches to a shared discount with conditional fields', () => {
    fixture.detectChanges();
    expect(component.form.controls.distributionType.value).toBe('UNIQUE_CODE');
    expect(
      fixture.nativeElement.querySelector('[formControlName="maxDistributions"]'),
    ).not.toBeNull();
    const key = fixture.nativeElement.querySelector(
      '[formControlName="promotionKey"]',
    ) as HTMLSelectElement;
    key.value = 'PAYWALL_OFFER';
    key.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(component.form.controls.distributionType.value).toBe('SHARED_CODE');
    expect(fixture.nativeElement.querySelector('[formControlName="sharedCode"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[formControlName="maxDistributions"]')).toBeNull();
  });

  it('rejects invalid time ranges, negative limits and incomplete shared offers', () => {
    fixture.detectChanges();
    const save = vi.fn();
    component.save.subscribe(save);
    component.form.patchValue({
      name: 'Offer',
      startsAt: '2026-12-15T00:00',
      endsAt: '2026-12-14T00:00',
      codeExpiresAt: '2027-01-31T00:00',
    });
    component.submit();
    expect(component.validation()).toContain('Start must precede');
    component.form.patchValue({ endsAt: '2027-01-01T00:00', maxDistributions: -1 });
    component.submit();
    expect(component.validation()).toContain('whole numbers');
    component.form.patchValue({ promotionKey: 'PAYWALL_OFFER' });
    component.setDefaults();
    component.form.patchValue({ sharedCode: 'FAKE' });
    component.submit();
    expect(component.validation()).toContain('both the shared offer code');
    expect(save).not.toHaveBeenCalled();
  });

  it('converts new local dates to UTC and submits the desired enabled state separately', () => {
    fixture.detectChanges();
    const save = vi.fn();
    component.save.subscribe(save);
    component.form.patchValue({
      name: ' Gift ',
      startsAt: '2026-12-15T00:00',
      endsAt: '2027-01-01T00:00',
      codeExpiresAt: '2027-02-01T00:00',
      enabled: true,
      maxDistributions: 500,
    });
    component.submit();
    expect(save).toHaveBeenCalledWith({
      enabled: true,
      configuration: expect.objectContaining({
        name: 'Gift',
        customerType: 'PREMIUM',
        startsAt: new Date(2026, 11, 15).toISOString(),
        maxDistributions: 500,
      }),
    });
  });

  it('preserves unchanged edit timestamps and the backend’s immutable settings', () => {
    fixture.componentRef.setInput('campaign', campaign);
    fixture.detectChanges();
    const save = vi.fn();
    component.save.subscribe(save);
    component.form.controls.description.setValue('Updated');
    component.submit();
    expect(save).toHaveBeenCalledWith({
      enabled: false,
      configuration: { ...config, description: 'Updated' },
    });
    expect(
      fixture.nativeElement.querySelector('select[formControlName="promotionKey"]'),
    ).toBeNull();
  });
});
