import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { of } from 'rxjs';
import { BffBrowserSessionService } from '../../../shared/services/bff-browser-session.service';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { TenantWorkspaceService } from '../../../shared/services/tenant-workspace.service';
import { RolePermissionMatrix, RolesService } from './roles.service';

describe('Workspace RolesService', () => {
  const url = environment.apiUrl + '/tenant/workspace/roles';
  const id = 'c0d0e0f0-1234-4321-aaaa-123456789abc';
  const row = { id, name: 'Staff', description: null, isOwner: false, isActive: true, version: 'AAAAAAAAAAA=', canModify: true };
  const caps = { canViewRoles: true, canCreateRoles: true, canUpdateRoles: true, canChangeRoleState: true, canAssignRolePermissions: true };
  let service: RolesService, http: HttpTestingController, allowed: boolean, afterRefresh: boolean, csrf: number;
  beforeEach(() => {
    allowed = afterRefresh = true;
    csrf = 0;
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(),
      { provide: TenantWorkspaceService, useValue: {
        session: () => ({ user: { id: 'actor' }, context: { tenantId: 'tenant' } }),
        load: () => { allowed = afterRefresh; return of(undefined); },
        allows: (key: string, kind: string, route: string) =>
          allowed && route === '/dashboard/roles' && (kind === 'PAGE' ? key === 'TENANT.ROLES.READ' :
            kind === 'ACTION' && ['TENANT.ROLES.CREATE', 'TENANT.ROLES.UPDATE', 'TENANT.ROLES.CHANGE-STATE', 'TENANT.ROLES.ASSIGN-PERMISSIONS'].includes(key)),
      } },
      { provide: BffBrowserSessionService, useValue: { csrf: () => { csrf++; return of(undefined); } } },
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
  it('reads one scoped role using exact role id and rejects a different returned id', () => {
    let status = 0;
    service.detail(id).subscribe({ error: err => status = err.status });
    http.expectOne(url + '?page=1&roleId=' + id).flush({ items: [{ ...row, id: 'other' }], totalCount: 1, page: 1, hasNext: false });
    expect(status).toBe(404);
  });
  it('whitelists create, versioned edit and state requests after capability and CSRF', () => {
    const value = { name: ' Staff ', description: ' ', tenantId: 'foreign', isOwner: true };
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
  it('denies protected roles, invalid versions, revoked access and missing capability', () => {
    let status = 0;
    service.changeState({ ...row, isOwner: true }, false).subscribe({ error: e => status = e.status });
    expect(status).toBe(403);
    service.save({ name: 'Staff', description: null }, { ...row, version: '' }).subscribe({ error: e => status = e.status });
    expect(status).toBe(403);
    service.changeState(row, false).subscribe({ error: e => status = e.status });
    http.expectOne(environment.apiUrl + '/tenant/workspace/admin-capabilities').flush({ ...caps, canChangeRoleState: false });
    expect(status).toBe(403);
    afterRefresh = false;
    service.save({ name: 'Staff', description: null }).subscribe({ error: e => status = e.status });
    expect(status).toBe(403);
    http.expectNone(() => true);
    expect(csrf).toBe(0);
  });
  const matrix: RolePermissionMatrix = { roleId: id, roleName: 'Staff', canEdit: true, version: row.version,
    permissions: [
      { code: 'TENANT.MEMBERS.READ', name: 'Members', kind: 'PAGE', route: '/dashboard/members', registered: true, granted: false },
      { code: 'TENANT.MEMBERS.CREATE', name: 'Create', kind: 'ACTION', route: '/dashboard/members', registered: true, granted: true },
    ] };
  it('reads only the requested role matrix and rejects duplicate codes', () => {
    const endpoint = url + '/' + id + '/permissions';
    service.permissionMatrix(id).subscribe(result => expect(result).toEqual(matrix));
    http.expectOne(endpoint).flush(matrix);
    let status = 0;
    service.permissionMatrix(id).subscribe({ error: err => status = err.status });
    http.expectOne(endpoint).flush({ ...matrix, permissions: [matrix.permissions[0], matrix.permissions[0]] });
    expect(status).toBe(400);
  });
  it('sends exact full replacement (including explicit empty set) with reviewed version', () => {
    const capUrl = environment.apiUrl + '/tenant/workspace/admin-capabilities';
    service.replacePermissions(matrix, ['TENANT.MEMBERS.READ']).subscribe();
    http.expectOne(capUrl).flush(caps);
    const grant = http.expectOne(url + '/' + id + '/permissions');
    expect(grant.request.method).toBe('PUT');
    expect(grant.request.body).toEqual({ expectedVersion: row.version, codes: ['TENANT.MEMBERS.READ'] });
    grant.flush({ version: 'AQAAAAAAAAA=' });
    service.replacePermissions(matrix, []).subscribe();
    http.expectOne(capUrl).flush(caps);
    const revoke = http.expectOne(url + '/' + id + '/permissions');
    expect(revoke.request.body).toEqual({ expectedVersion: row.version, codes: [] });
    revoke.flush({ version: 'AgAAAAAAAAA=' });
    expect(csrf).toBe(2);
  });
  it('blocks protected/incomplete matrix, unknown or duplicate codes, revoked actor capability', () => {
    let status = 0;
    const reject = (m: RolePermissionMatrix, codes: string[]) =>
      service.replacePermissions(m, codes).subscribe({ error: err => status = err.status });
    reject({ ...matrix, canEdit: false }, []);
    expect(status).toBe(403);
    reject({ ...matrix, permissions: [{ ...matrix.permissions[0], registered: false }] }, []);
    expect(status).toBe(403);
    reject(matrix, ['SYSTEM.USERS.READ']);
    expect(status).toBe(403);
    reject(matrix, ['TENANT.MEMBERS.READ', 'TENANT.MEMBERS.READ']);
    expect(status).toBe(403);
    reject(matrix, []);
    http.expectOne(environment.apiUrl + '/tenant/workspace/admin-capabilities').flush({ ...caps, canAssignRolePermissions: false });
    expect(status).toBe(403);
    http.expectNone(() => true);
    expect(csrf).toBe(0);
  });
});
