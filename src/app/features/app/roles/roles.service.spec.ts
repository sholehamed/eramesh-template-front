import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { TenantWorkspaceService } from '../../../shared/services/tenant-workspace.service';
import { RolesService } from './roles.service';

describe('Workspace RolesService', () => {
  const url = environment.apiUrl + '/tenant/workspace/roles';
  let service: RolesService, http: HttpTestingController, allowed: boolean;
  beforeEach(() => {
    allowed = true;
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(),
      { provide: TenantWorkspaceService, useValue: { allows: (key: string, kind: string, route: string) =>
        allowed && key === 'TENANT.ROLES.READ' && kind === 'PAGE' && route === '/dashboard/roles' } },
    ] });
    service = TestBed.inject(RolesService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  it('uses fixed server paging without tenant or auth headers', () => {
    service.list(2).subscribe(data => expect(data.totalCount).toBe(21));
    const req = http.expectOne(url + '?page=2');
    expect(req.request.method).toBe('GET');
    expect(req.request.headers.has('Authorization')).toBe(false);
    expect(req.request.params.keys()).toEqual(['page']);
    req.flush({ items: [], page: 2, hasNext: false, totalCount: 21 });
  });
  it('denies missing permission and invalid pages without a request', () => {
    let status = 0;
    allowed = false;
    service.list(1).subscribe({ error: err => status = err.status });
    expect(status).toBe(403);
    allowed = true;
    service.list(1001).subscribe({ error: err => status = err.status });
    expect(status).toBe(400);
    http.expectNone(() => true);
  });
});
