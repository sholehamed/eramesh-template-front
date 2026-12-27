import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { of } from 'rxjs';
import { BffBrowserSessionService } from '../../../shared/services/bff-browser-session.service';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { TenantWorkspaceService } from '../../../shared/services/tenant-workspace.service';
import { GroupsService } from './groups.service';

describe('Workspace GroupsService', () => {
  const url = environment.apiUrl + '/tenant/workspace/groups';
  const id = 'c0d0e0f0-1234-4321-aaaa-123456789abc';
  const row = { id, name: 'Staff', description: null, isActive: true, version: 'AAAAAAAAAAA=', canModify: true };
  const caps = { canViewGroups: true, canCreateGroups: true, canUpdateGroups: true, canChangeGroupState: true };
  let service: GroupsService, http: HttpTestingController, allowed: boolean, afterRefresh: boolean, csrf: number;
  beforeEach(() => {
    allowed = afterRefresh = true;
    csrf = 0;
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(),
      { provide: TenantWorkspaceService, useValue: {
        session: () => ({ user: { id: 'actor' }, context: { tenantId: 'tenant' } }),
        load: () => { allowed = afterRefresh; return of(undefined); },
        allows: (key: string, kind: string, route: string) =>
          allowed && route === '/dashboard/groups' && (kind === 'PAGE' ? key === 'TENANT.GROUPS.READ' :
            kind === 'ACTION' && ['TENANT.GROUPS.CREATE', 'TENANT.GROUPS.UPDATE', 'TENANT.GROUPS.CHANGE-STATE'].includes(key)),
      } },
      { provide: BffBrowserSessionService, useValue: { csrf: () => { csrf++; return of(undefined); } } },
    ] });
    service = TestBed.inject(GroupsService);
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
  it('reads one scoped group using exact group id and rejects a different returned id', () => {
    let status = 0;
    service.detail(id).subscribe({ error: err => status = err.status });
    http.expectOne(url + '?page=1&groupId=' + id).flush({ items: [{ ...row, id: 'other' }], totalCount: 1, page: 1, hasNext: false });
    expect(status).toBe(404);
  });
  it('whitelists create, versioned edit and state requests after capability and CSRF', () => {
    const value = { name: ' Staff ', description: ' ', tenantId: 'foreign', canModify: false };
    const capUrl = environment.apiUrl + '/tenant/workspace/admin-capabilities';
    service.save(value).subscribe();
    http.expectOne(capUrl).flush(caps);
    const create = http.expectOne(url);
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual({ name: 'Staff', description: null });
    create.flush(row);
    service.save(value, row).subscribe();
    http.expectOne(capUrl).flush(caps);
    const edit = http.expectOne(url + '/' + id);
    expect(edit.request.method).toBe('PUT');
    expect(edit.request.body).toEqual({ name: 'Staff', description: null, expectedVersion: row.version });
    edit.flush(row);
    service.changeState(row, false).subscribe();
    http.expectOne(capUrl).flush(caps);
    const state = http.expectOne(url + '/' + id + '/state');
    expect(state.request.method).toBe('PATCH');
    expect(state.request.body).toEqual({ isActive: false, expectedVersion: row.version });
    state.flush({ ...row, isActive: false });
    expect(csrf).toBe(3);
  });
  it('denies ineligible groups, invalid versions, revoked access and missing capability', () => {
    let status = 0;
    service.changeState({ ...row, canModify: false }, false).subscribe({ error: e => status = e.status });
    expect(status).toBe(403);
    service.save({ name: 'Staff', description: null }, { ...row, version: '' }).subscribe({ error: e => status = e.status });
    expect(status).toBe(403);
    service.changeState(row, false).subscribe({ error: e => status = e.status });
    http.expectOne(environment.apiUrl + '/tenant/workspace/admin-capabilities').flush({ ...caps, canChangeGroupState: false });
    expect(status).toBe(403);
    afterRefresh = false;
    service.save({ name: 'Staff', description: null }).subscribe({ error: e => status = e.status });
    expect(status).toBe(403);
    http.expectNone(() => true);
    expect(csrf).toBe(0);
  });
});
