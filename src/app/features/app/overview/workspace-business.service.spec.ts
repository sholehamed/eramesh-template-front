import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { BffBrowserSessionService } from '../../../shared/services/bff-browser-session.service';
import { TenantWorkspaceService } from '../../../shared/services/tenant-workspace.service';
import { BusinessWrite, WorkspaceBusinessService } from './workspace-business.service';

describe('WorkspaceBusinessService', () => {
  const tenant = '11111111-2222-3333-4444-555555555555';
  const url = environment.apiUrl + '/tenant/workspace/business/profile';
  const profile = { tenantId: tenant, displayName: 'Name', city: 'City', address: 'Address', phone: null, version: 'AQAAAAAAAAA=' };
  let service: WorkspaceBusinessService, http: HttpTestingController, allowed: boolean, afterRefresh: boolean, csrf: number;
  beforeEach(() => {
    allowed = afterRefresh = true;
    csrf = 0;
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(),
      { provide: TenantWorkspaceService, useValue: {
        session: () => ({ user: { id: 'actor' }, context: { tenantId: tenant } }),
        allows: (key: string, kind: string, route: string) => allowed && key === 'TENANT.BUSINESS.UPDATE' && kind === 'ACTION' && route === '/dashboard/business',
        load: () => { allowed = afterRefresh; return of(undefined); },
      } },
      { provide: BffBrowserSessionService, useValue: { csrf: () => { csrf++; return of(undefined); } } },
    ] });
    service = TestBed.inject(WorkspaceBusinessService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  it('only writes display/contact fields and reviewed version after live grant and CSRF', () => {
    service.read().subscribe(result => expect(result).toEqual(profile));
    http.expectOne(url).flush(profile);
    service.update(profile, { displayName: ' New ', city: ' City ', address: ' Address ', phone: ' ',
      slug: 'foreign', requestedPlanKey: 'other' } as BusinessWrite).subscribe();
    const req = http.expectOne(url);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ displayName: 'New', city: 'City', address: 'Address', phone: null, expectedVersion: profile.version });
    expect(csrf).toBe(1);
    req.flush({ ...profile, displayName: 'New', version: 'AgAAAAAAAAA=' });
  });
  it('rejects foreign profile and newly revoked permission without a write', () => {
    let status = 0;
    service.read().subscribe({ error: err => status = err.status });
    http.expectOne(url).flush({ ...profile, tenantId: 'foreign' });
    expect(status).toBe(422);
    afterRefresh = false;
    service.update(profile, profile).subscribe({ error: err => status = err.status });
    expect(status).toBe(403);
    expect(csrf).toBe(0);
    http.expectNone(() => true);
  });
});
