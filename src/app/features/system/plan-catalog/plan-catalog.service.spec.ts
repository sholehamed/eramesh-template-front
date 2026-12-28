import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import systemRoutes from '../system.routes';
import { systemUiAccessGuard } from '../../../shared/guards/system-ui-access.guard';
import { PlanCatalogService } from './plan-catalog.service';

describe('System plan catalog', () => {
  let service: PlanCatalogService, http: HttpTestingController;
  const root = '/api/system/PlanCatalog';
  const decision = (allowed: boolean) => ({ schemaVersion: 2, entries: [
    { key: 'system.plan-catalog', route: '/system/plan-catalog', type: 'PAGE', allowed },
  ] });
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(PlanCatalogService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('mounts the seeded page behind the exact access guard', () => {
    const route = systemRoutes[0].children?.find(x => x.path === 'plan-catalog');
    expect(route?.canActivate).toContain(systemUiAccessGuard);
    expect(route?.data?.['uiKeys']).toEqual(['system.plan-catalog']);
  });

  it('reads the real catalog, modules and pending orders only after live page access', () => {
    let count = -1;
    service.load().subscribe(result => count = result.plans.length);
    http.expectNone(root);
    http.expectOne('/api/system/UiAccess/me').flush(decision(true));
    http.expectOne({ method: 'GET', url: root }).flush([{ id: 'real' }]);
    http.expectOne({ method: 'GET', url: root + '/commercial-modules' }).flush([]);
    http.expectOne({ method: 'GET', url: root + '/orders/pending' }).flush([]);
    expect(count).toBe(1);
  });

  it('fails closed without access and never calls catalog APIs', () => {
    let failed = false;
    service.load().subscribe({ error: () => failed = true });
    http.expectOne('/api/system/UiAccess/me').flush(decision(false));
    http.expectNone(req => req.url.startsWith(root));
    expect(failed).toBe(true);
  });

  it('reads server preview without inventing publication eligibility', () => {
    let canPublish: boolean | undefined;
    service.review('draft-id').subscribe(result => canPublish = result.preview.canPublish);
    http.expectOne('/api/system/UiAccess/me').flush(decision(true));
    http.expectOne({ method: 'GET', url: root + '/drafts/draft-id' }).flush({ id: 'draft-id', versionNumber: 1 });
    http.expectOne({ method: 'GET', url: root + '/drafts/draft-id/preview' }).flush({
      versionId: 'draft-id', versionNumber: 1, canPublish: false, issues: ['no_commercial_module'],
    });
    expect(canPublish).toBe(false);
  });

  it('rejects mismatched review versions', () => {
    let failed = false;
    service.review('draft-id').subscribe({ error: () => failed = true });
    http.expectOne('/api/system/UiAccess/me').flush(decision(true));
    http.expectOne(root + '/drafts/draft-id').flush({ id: 'draft-id', versionNumber: 1 });
    http.expectOne(root + '/drafts/draft-id/preview').flush({ versionId: 'different', versionNumber: 1 });
    expect(failed).toBe(true);
  });
});
