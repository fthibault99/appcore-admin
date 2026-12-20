import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { config } from '../../features/app-store-promotions/promotion-test-data';
import { AdminAppStoreService } from './admin-app-store.service';

describe('Admin App Store promotion API', () => {
  let service: AdminAppStoreService;
  let http: HttpTestingController;
  const url = environment.apiBaseUrl + '/api/admin/app-store/applications/app%2F1/promotions';
  const detail = url + '/campaign%2F1';

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AdminAppStoreService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function csrf(): void {
    const request = http.expectOne(environment.apiBaseUrl + '/api/admin/auth/csrf');
    expect(request.request.withCredentials).toBe(true);
    request.flush('', { headers: { 'X-XSRF-TOKEN': 'fake-csrf' } });
  }

  it('scopes campaign reads, statistics and masked pagination to the application', () => {
    service.getPromotionCampaigns('app/1').subscribe();
    service.getPromotionCampaign('app/1', 'campaign/1').subscribe();
    service.getPromotionStatistics('app/1', 'campaign/1').subscribe();
    service.getPromotionCodes('app/1', 'campaign/1', 2, 50).subscribe();
    for (const endpoint of [
      url,
      detail,
      detail + '/statistics',
      detail + '/codes?page=2&size=50',
    ]) {
      const request = http.expectOne(endpoint);
      expect(request.request.method).toBe('GET');
      expect(request.request.withCredentials).toBe(true);
      expect(request.request.headers.has('X-API-Key')).toBe(false);
      request.flush({});
    }
  });

  it('adds the existing CSRF header for configuration and status mutations', () => {
    const actions = [
      {
        send: () => service.createPromotionCampaign('app/1', config),
        endpoint: url,
        method: 'POST',
        body: config,
      },
      {
        send: () => service.updatePromotionCampaign('app/1', 'campaign/1', config),
        endpoint: detail,
        method: 'PUT',
        body: config,
      },
      {
        send: () => service.setPromotionEnabled('app/1', 'campaign/1', true),
        endpoint: detail + '/activate',
        method: 'POST',
        body: null,
      },
      {
        send: () => service.setPromotionEnabled('app/1', 'campaign/1', false),
        endpoint: detail + '/deactivate',
        method: 'POST',
        body: null,
      },
    ];
    for (const action of actions) {
      action.send().subscribe();
      csrf();
      const request = http.expectOne(action.endpoint);
      expect(request.request.method).toBe(action.method);
      expect(request.request.body).toEqual(action.body);
      expect(request.request.headers.get('X-XSRF-TOKEN')).toBe('fake-csrf');
      expect(request.request.withCredentials).toBe(true);
      request.flush({});
    }
  });

  it('uploads the original CSV as the file multipart part', () => {
    const file = new File(['FAKE,invalid'], 'fictional.csv', { type: 'text/csv' });
    service.importPromotionCodes('app/1', 'campaign/1', file).subscribe();
    csrf();
    const request = http.expectOne(detail + '/codes/import');
    expect(request.request.method).toBe('POST');
    expect(request.request.body.get('file')).toBe(file);
    expect(request.request.headers.has('Content-Type')).toBe(false);
    expect(request.request.headers.get('X-XSRF-TOKEN')).toBe('fake-csrf');
    request.flush({});
  });
});
